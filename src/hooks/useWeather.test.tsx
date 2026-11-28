import { act, renderHook, waitFor } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FORECAST_URL, GEOCODING_URL } from '../config.ts'
import { formatPlaceLabel } from '../lib/format.ts'
import { clear as clearCache, geocodeKey, getGeocode } from '../services/cache.ts'
import { forecastLondon, geocodeEmpty, geocodeLondon } from '../test/fixtures.ts'
import { server } from '../test/server.ts'
import type { Place, WeatherView } from '../types/weather.ts'
import { useWeather, type UseWeatherResult } from './useWeather.ts'

const NOW = Date.parse('2026-11-02T19:00:00Z')

type Hook = { current: UseWeatherResult }

function placesOf(result: Hook): Place[] {
  const { state } = result.current
  if (state.status !== 'choosing') {
    throw new Error(`Expected choosing, got ${state.status}`)
  }
  return state.places
}

function viewOf(result: Hook): WeatherView {
  const { state } = result.current
  if (state.status !== 'success') {
    throw new Error(`Expected success, got ${state.status}`)
  }
  return state.view
}

/** Counts requests per origin; handlers added later still take precedence. */
function countRequests(): { geocode: number; forecast: number } {
  const counts = { geocode: 0, forecast: 0 }
  server.use(
    http.get(GEOCODING_URL, () => {
      counts.geocode += 1
      return HttpResponse.json(geocodeLondon)
    }),
    http.get(FORECAST_URL, () => {
      counts.forecast += 1
      return HttpResponse.json(forecastLondon)
    }),
  )
  return counts
}

async function loadLondon(result: Hook): Promise<WeatherView> {
  act(() => result.current.search('London'))
  await waitFor(() => expect(result.current.state.status).toBe('choosing'))

  act(() => result.current.selectPlace(placesOf(result)[0]!))
  await waitFor(() => expect(result.current.state.status).toBe('success'))
  return viewOf(result)
}

beforeEach(() => {
  // Freeze only `Date`, keeping real timers for MSW and `waitFor`.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(NOW))
  clearCache()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('useWeather', () => {
  it('makes no request while idle', () => {
    const counts = countRequests()
    const { result } = renderHook(() => useWeather())

    expect(result.current.state).toEqual({ status: 'idle' })
    expect(counts).toEqual({ geocode: 0, forecast: 0 })
  })

  it('ignores a query shorter than two characters', () => {
    const counts = countRequests()
    const { result } = renderHook(() => useWeather())

    act(() => result.current.search(' L '))

    expect(result.current.state).toEqual({ status: 'idle' })
    expect(counts).toEqual({ geocode: 0, forecast: 0 })
  })

  it('moves from idle to searching and then to choosing', async () => {
    server.use(
      http.get(GEOCODING_URL, async () => {
        await delay(20)
        return HttpResponse.json(geocodeLondon)
      }),
    )
    const { result } = renderHook(() => useWeather())

    act(() => result.current.search('  London  '))
    expect(result.current.state).toMatchObject({ status: 'searching', query: 'London' })

    await waitFor(() => expect(result.current.state.status).toBe('choosing'))
    expect(result.current.state).toMatchObject({ query: 'London' })
    expect(placesOf(result)).toHaveLength(5)
    expect(placesOf(result)[0]).toMatchObject({
      name: 'London',
      admin1: 'England',
      country: 'United Kingdom',
    })
  })

  it('loads the forecast when a place is selected', async () => {
    server.use(
      http.get(GEOCODING_URL, () => HttpResponse.json(geocodeLondon)),
      http.get(FORECAST_URL, async () => {
        await delay(20)
        return HttpResponse.json(forecastLondon)
      }),
    )
    const { result } = renderHook(() => useWeather())

    act(() => result.current.search('London'))
    await waitFor(() => expect(result.current.state.status).toBe('choosing'))

    act(() => result.current.selectPlace(placesOf(result)[0]!))
    expect(result.current.state).toMatchObject({
      status: 'loading',
      place: { name: 'London' },
    })

    await waitFor(() => expect(result.current.state.status).toBe('success'))
    const view = viewOf(result)
    expect(formatPlaceLabel(view.place)).toBe('London, England, United Kingdom')
    expect(view.hours).toHaveLength(48)
    expect(view.currentIsEstimated).toBe(false)
  })

  it('reports a missing place without caching the empty result', async () => {
    server.use(http.get(GEOCODING_URL, () => HttpResponse.json(geocodeEmpty)))
    const { result } = renderHook(() => useWeather())

    act(() => result.current.search('Nowhere'))
    await waitFor(() => expect(result.current.state.status).toBe('error'))

    expect(result.current.state).toMatchObject({
      error: { kind: 'location_not_found' },
      context: { kind: 'search', query: 'Nowhere' },
    })
    expect(getGeocode('Nowhere')).toBeNull()
    expect(sessionStorage.getItem(geocodeKey('Nowhere'))).toBeNull()
  })

  it('never auto-picks a single geocoding result', async () => {
    let forecastCalls = 0
    const single = { results: geocodeLondon.results?.slice(0, 1) }
    server.use(
      http.get(GEOCODING_URL, () => HttpResponse.json(single)),
      http.get(FORECAST_URL, () => {
        forecastCalls += 1
        return HttpResponse.json(forecastLondon)
      }),
    )
    const { result } = renderHook(() => useWeather())

    act(() => result.current.search('London'))
    await waitFor(() => expect(result.current.state.status).toBe('choosing'))

    expect(placesOf(result)).toHaveLength(1)
    expect(forecastCalls).toBe(0)
  })

  it('loads coordinates directly without geocoding', async () => {
    let geocodeCalls = 0
    let forecastCalls = 0
    server.use(
      http.get(GEOCODING_URL, () => {
        geocodeCalls += 1
        return HttpResponse.json(geocodeLondon)
      }),
      http.get(FORECAST_URL, () => {
        forecastCalls += 1
        return HttpResponse.json(forecastLondon)
      }),
    )
    const { result } = renderHook(() => useWeather())

    act(() => result.current.search('-25.43,-49.27'))
    await waitFor(() => expect(result.current.state.status).toBe('success'))

    expect(formatPlaceLabel(viewOf(result).place)).toBe('-25.43,-49.27')
    expect(geocodeCalls).toBe(0)
    expect(forecastCalls).toBe(1)
  })

  it('rejects out-of-range coordinates without a request', async () => {
    const counts = countRequests()
    const { result } = renderHook(() => useWeather())

    act(() => result.current.search('91,0'))
    await waitFor(() => expect(result.current.state.status).toBe('error'))

    expect(result.current.state).toMatchObject({
      error: { kind: 'invalid_coordinates' },
      context: { kind: 'search', query: '91,0' },
    })
    expect(counts).toEqual({ geocode: 0, forecast: 0 })
  })

  it('serves a repeated forecast from the cache', async () => {
    const counts = countRequests()
    const { result } = renderHook(() => useWeather())

    await loadLondon(result)
    await loadLondon(result)

    expect(counts).toEqual({ geocode: 1, forecast: 1 })
  })

  it('bypasses the cache on refresh and never geocodes again', async () => {
    const counts = countRequests()
    const { result } = renderHook(() => useWeather())

    await loadLondon(result)

    act(() => result.current.refresh())
    expect(result.current.state).toMatchObject({ status: 'loading', refreshing: true })

    await waitFor(() => expect(result.current.state.status).toBe('success'))
    expect(counts).toEqual({ geocode: 1, forecast: 2 })
  })

  it('aborts the previous search and commits only the latest result', async () => {
    let geocodeCalls = 0
    server.use(
      http.get(GEOCODING_URL, async ({ request }) => {
        geocodeCalls += 1
        const name = new URL(request.url).searchParams.get('name')
        if (name === 'Lon') {
          await delay(50)
          return HttpResponse.json(geocodeLondon)
        }
        return HttpResponse.json(geocodeEmpty)
      }),
    )
    const { result } = renderHook(() => useWeather())

    act(() => result.current.search('Lon'))
    // Let the first request reach the handler before the second one aborts it.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
    act(() => result.current.search('London'))

    await waitFor(() => expect(result.current.state.status).toBe('error'))
    expect(result.current.state).toMatchObject({ error: { kind: 'location_not_found' } })

    // The first, slower response must not overwrite the latest state.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 80))
    })
    expect(result.current.state).toMatchObject({ error: { kind: 'location_not_found' } })
    expect(geocodeCalls).toBe(2)
  })

  it('keeps the last successful view when a refresh fails', async () => {
    const { result } = renderHook(() => useWeather())
    const view = await loadLondon(result)

    server.use(http.get(FORECAST_URL, () => new HttpResponse(null, { status: 500 })))

    act(() => result.current.refresh())
    await waitFor(() => expect(result.current.state.status).toBe('error'))

    expect(result.current.state).toMatchObject({
      error: { kind: 'server' },
      context: { kind: 'forecast' },
      previous: view,
    })
  })

  it('classifies a 429 as rate_limited and does not retry', async () => {
    let geocodeCalls = 0
    server.use(
      http.get(GEOCODING_URL, () => {
        geocodeCalls += 1
        return HttpResponse.json(
          { error: true, reason: 'Rate limit exceeded' },
          { status: 429 },
        )
      }),
    )
    const { result } = renderHook(() => useWeather())

    act(() => result.current.search('London'))
    await waitFor(() => expect(result.current.state.status).toBe('error'))
    expect(result.current.state).toMatchObject({ error: { kind: 'rate_limited' } })

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
    })
    expect(geocodeCalls).toBe(1)
  })

  it('aborts the in-flight request on unmount', async () => {
    const abort = vi.spyOn(AbortController.prototype, 'abort')
    server.use(
      http.get(GEOCODING_URL, async () => {
        await delay(100)
        return HttpResponse.json(geocodeLondon)
      }),
    )
    const { result, unmount } = renderHook(() => useWeather())

    act(() => result.current.search('London'))
    expect(result.current.state.status).toBe('searching')

    unmount()

    expect(abort).toHaveBeenCalled()
  })
})
