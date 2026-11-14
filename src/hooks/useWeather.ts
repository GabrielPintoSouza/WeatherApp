import { useCallback, useEffect, useReducer, useRef } from 'react'

import {
  looksLikeCoordinates,
  parseCoordinates,
  placeFromCoordinates,
} from '../lib/coordinates.ts'
import { mapWeather } from '../lib/mapWeather.ts'
import {
  forecastKey,
  getGeocode,
  getView,
  setGeocode,
  setView,
} from '../services/cache.ts'
import { fetchForecast, searchPlaces, WeatherApiError } from '../services/weatherApi.ts'
import type {
  Place,
  WeatherError,
  WeatherErrorKind,
  WeatherView,
} from '../types/weather.ts'

// User-facing copy from docs/UX.md §3.6. `aborted` is never shown.
const ERROR_MESSAGES: Record<WeatherErrorKind, string> = {
  location_not_found: "We couldn't find that place. Check the spelling and try again.",
  rate_limited: 'Open-Meteo is limiting requests right now. Try again in a minute.',
  network: "Couldn't reach Open-Meteo. Check your connection.",
  server: 'Open-Meteo returned an error. Try again.',
  invalid_response: 'We received unexpected weather data. Try again.',
  invalid_coordinates:
    'Enter coordinates as latitude,longitude, for example -25.43,-49.27.',
  aborted: 'Request aborted.',
}

export type WeatherErrorContext =
  { kind: 'search'; query: string } | { kind: 'forecast'; place: Place }

/** docs/ARCHITECTURE.md §6. */
export type WeatherState =
  | { status: 'idle' }
  | { status: 'searching'; query: string; previous?: WeatherView }
  | { status: 'choosing'; query: string; places: Place[]; previous?: WeatherView }
  | { status: 'loading'; place: Place; previous?: WeatherView; refreshing?: true }
  | { status: 'success'; view: WeatherView }
  | {
      status: 'error'
      error: WeatherError
      context: WeatherErrorContext
      previous?: WeatherView
    }

export interface UseWeatherResult {
  state: WeatherState
  search: (query: string) => void
  selectPlace: (place: Place) => void
  refresh: () => void
  retry: () => void
}

type Action =
  | { type: 'searching'; query: string; previous?: WeatherView }
  | { type: 'choosing'; query: string; places: Place[]; previous?: WeatherView }
  | { type: 'loading'; place: Place; previous?: WeatherView; refreshing?: true }
  | { type: 'success'; view: WeatherView }
  | {
      type: 'error'
      error: WeatherError
      context: WeatherErrorContext
      previous?: WeatherView
    }

interface InFlight {
  id: number
  controller: AbortController
}

function reducer(_state: WeatherState, action: Action): WeatherState {
  switch (action.type) {
    case 'searching':
      return { status: 'searching', query: action.query, previous: action.previous }
    case 'choosing':
      return {
        status: 'choosing',
        query: action.query,
        places: action.places,
        previous: action.previous,
      }
    case 'loading':
      return {
        status: 'loading',
        place: action.place,
        previous: action.previous,
        refreshing: action.refreshing,
      }
    case 'success':
      return { status: 'success', view: action.view }
    case 'error':
      return {
        status: 'error',
        error: action.error,
        context: action.context,
        previous: action.previous,
      }
  }
}

/** The last successful view held by the current state, if any. */
function previousView(state: WeatherState): WeatherView | undefined {
  switch (state.status) {
    case 'success':
      return state.view
    case 'searching':
    case 'choosing':
    case 'loading':
    case 'error':
      return state.previous
    case 'idle':
      return undefined
  }
}

/** `trim` plus collapsed internal whitespace; accents are preserved. */
function normalizeQuery(query: string): string {
  return query.trim().replace(/\s+/g, ' ')
}

function toWeatherError(error: unknown): WeatherError | null {
  const kind: WeatherErrorKind =
    error instanceof WeatherApiError ? error.kind : 'invalid_response'
  if (kind === 'aborted') return null
  return { kind, message: ERROR_MESSAGES[kind] }
}

/** State orchestration for docs/ARCHITECTURE.md §4 and §6. */
export function useWeather(): UseWeatherResult {
  const [state, dispatch] = useReducer(reducer, { status: 'idle' })
  const inFlight = useRef<InFlight | null>(null)
  const sequence = useRef(0)

  const beginRequest = useCallback((): InFlight => {
    inFlight.current?.controller.abort()
    sequence.current += 1
    const request = { id: sequence.current, controller: new AbortController() }
    inFlight.current = request
    return request
  }, [])

  const finishRequest = useCallback((request: InFlight) => {
    if (inFlight.current?.id === request.id) inFlight.current = null
  }, [])

  const cancelInFlight = useCallback(() => {
    sequence.current += 1
    inFlight.current?.controller.abort()
    inFlight.current = null
  }, [])

  const isCurrent = useCallback((id: number) => sequence.current === id, [])

  // A request resolved after unmount must not reach React.
  useEffect(
    () => () => {
      cancelInFlight()
    },
    [cancelInFlight],
  )

  const runForecast = useCallback(
    async (place: Place, previous: WeatherView | undefined, force: boolean) => {
      const request = beginRequest()
      dispatch({
        type: 'loading',
        place,
        previous,
        refreshing: force ? true : undefined,
      })

      try {
        const key = forecastKey(place)
        let view = force ? null : getView(key)
        if (view === null) {
          const response = await fetchForecast(place, request.controller.signal)
          view = mapWeather(response, place, Date.now())
          setView(key, view)
        }

        if (!isCurrent(request.id)) return
        dispatch({ type: 'success', view })
      } catch (error) {
        if (!isCurrent(request.id)) return
        const weatherError = toWeatherError(error)
        if (weatherError === null) return
        dispatch({
          type: 'error',
          error: weatherError,
          context: { kind: 'forecast', place },
          previous,
        })
      } finally {
        finishRequest(request)
      }
    },
    [beginRequest, finishRequest, isCurrent],
  )

  const runSearch = useCallback(
    async (query: string, previous: WeatherView | undefined) => {
      if (looksLikeCoordinates(query)) {
        const coordinates = parseCoordinates(query)
        if (coordinates === null) {
          cancelInFlight()
          dispatch({
            type: 'error',
            error: {
              kind: 'invalid_coordinates',
              message: ERROR_MESSAGES.invalid_coordinates,
            },
            context: { kind: 'search', query },
            previous,
          })
          return
        }
        await runForecast(placeFromCoordinates(coordinates), previous, false)
        return
      }

      const request = beginRequest()
      dispatch({ type: 'searching', query, previous })

      try {
        let places = getGeocode(query)
        if (places === null) {
          places = await searchPlaces(query, request.controller.signal)
          if (places.length > 0) setGeocode(query, places)
        }

        if (!isCurrent(request.id)) return
        if (places.length === 0) {
          dispatch({
            type: 'error',
            error: {
              kind: 'location_not_found',
              message: ERROR_MESSAGES.location_not_found,
            },
            context: { kind: 'search', query },
            previous,
          })
          return
        }

        // Never auto-pick a result, even when geocoding returns a single place.
        dispatch({ type: 'choosing', query, places, previous })
      } catch (error) {
        if (!isCurrent(request.id)) return
        const weatherError = toWeatherError(error)
        if (weatherError === null) return
        dispatch({
          type: 'error',
          error: weatherError,
          context: { kind: 'search', query },
          previous,
        })
      } finally {
        finishRequest(request)
      }
    },
    [beginRequest, cancelInFlight, finishRequest, isCurrent, runForecast],
  )

  const search = useCallback(
    (query: string) => {
      const normalized = normalizeQuery(query)
      if (normalized.length < 2) return
      void runSearch(normalized, previousView(state))
    },
    [runSearch, state],
  )

  const selectPlace = useCallback(
    (place: Place) => {
      if (state.status !== 'choosing') return
      void runForecast(place, previousView(state), false)
    },
    [runForecast, state],
  )

  const refresh = useCallback(() => {
    if (state.status !== 'success') return
    void runForecast(state.view.place, state.view, true)
  }, [runForecast, state])

  const retry = useCallback(() => {
    if (state.status !== 'error') return
    if (state.error.kind === 'invalid_coordinates') return

    if (state.context.kind === 'search') {
      void runSearch(state.context.query, state.previous)
      return
    }
    void runForecast(state.context.place, state.previous, true)
  }, [runForecast, runSearch, state])

  return { state, search, selectPlace, refresh, retry }
}
