import {
  FORECAST_URL,
  GEOCODING_COUNT,
  GEOCODING_URL,
  REQUEST_TIMEOUT_MS,
} from '../config.ts'
import type {
  ForecastResponse,
  GeocodeResponse,
  GeocodeResult,
  Place,
  WeatherErrorKind,
} from '../types/weather.ts'

const CURRENT_FIELDS = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'precipitation',
  'precipitation_probability',
  'weather_code',
  'wind_speed_10m',
  'wind_gusts_10m',
  'wind_direction_10m',
  'is_day',
] as const

const HOURLY_FIELDS = [
  'temperature_2m',
  'relative_humidity_2m',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'wind_speed_10m',
  'wind_gusts_10m',
  'wind_direction_10m',
  'is_day',
] as const

/** A request failure classified per docs/API.md §8. User copy lives in the UI. */
export class WeatherApiError extends Error {
  readonly kind: WeatherErrorKind
  readonly detail?: string

  constructor(kind: WeatherErrorKind, detail?: string) {
    super(`Weather API error: ${kind}`)
    this.name = 'WeatherApiError'
    this.kind = kind
    if (import.meta.env.DEV && detail) this.detail = detail
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException) return error.name === 'AbortError'
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  )
}

function detailOf(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined
}

/** Runs `fetch` with the caller's signal plus the shared 10 s timeout. */
async function request(url: string, signal: AbortSignal): Promise<Response> {
  const controller = new AbortController()
  let timedOut = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const abortFromCaller = () => controller.abort()
  if (signal.aborted) controller.abort()
  else signal.addEventListener('abort', abortFromCaller, { once: true })

  // Racing a timeout promise keeps the rejection deterministic even if a test
  // environment's fetch does not settle promptly when its signal aborts.
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      timedOut = true
      controller.abort()
      reject(new WeatherApiError('network', 'Request timed out'))
    }, REQUEST_TIMEOUT_MS)
  })

  try {
    return await Promise.race([fetch(url, { signal: controller.signal }), timeout])
  } catch (error) {
    if (error instanceof WeatherApiError) throw error
    if (isAbortError(error)) {
      throw new WeatherApiError(
        timedOut ? 'network' : 'aborted',
        timedOut ? 'Request timed out' : 'Request aborted',
      )
    }
    throw new WeatherApiError('network', detailOf(error))
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    signal.removeEventListener('abort', abortFromCaller)
  }
}

function classifyStatus(status: number): WeatherErrorKind {
  if (status === 429) return 'rate_limited'
  if (status >= 500) return 'server'
  return 'invalid_response'
}

async function requestJson(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await request(url, signal)

  if (!response.ok) {
    let detail: string | undefined
    try {
      detail = await response.text()
    } catch {
      detail = undefined
    }
    throw new WeatherApiError(classifyStatus(response.status), detail)
  }

  try {
    return await response.json()
  } catch {
    throw new WeatherApiError('invalid_response', 'Response body is not valid JSON')
  }
}

function geocodingUrl(query: string): string {
  const params = new URLSearchParams({
    name: query.trim(),
    count: String(GEOCODING_COUNT),
    language: 'en',
    format: 'json',
  })
  return `${GEOCODING_URL}?${params.toString()}`
}

function forecastUrl(place: Place): string {
  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: CURRENT_FIELDS.join(','),
    hourly: HOURLY_FIELDS.join(','),
    past_days: '1',
    forecast_days: '2',
    timezone: 'auto',
    timeformat: 'unixtime',
    temperature_unit: 'celsius',
    wind_speed_unit: 'kmh',
    precipitation_unit: 'mm',
  })
  return `${FORECAST_URL}?${params.toString()}`
}

function toPlace(result: GeocodeResult): Place | null {
  if (!isFiniteNumber(result.id)) return null
  if (typeof result.name !== 'string' || result.name.trim() === '') return null
  if (!isFiniteNumber(result.latitude) || result.latitude < -90 || result.latitude > 90) {
    return null
  }
  if (
    !isFiniteNumber(result.longitude) ||
    result.longitude < -180 ||
    result.longitude > 180
  ) {
    return null
  }

  return {
    id: result.id,
    name: result.name,
    admin1: result.admin1,
    country: result.country,
    latitude: result.latitude,
    longitude: result.longitude,
    timezone: result.timezone,
    population: result.population,
  }
}

function hasUsableCurrent(response: ForecastResponse): boolean {
  const current = response.current
  return (
    current !== undefined &&
    isFiniteNumber(current.time) &&
    isFiniteNumber(current.temperature_2m)
  )
}

function hasUsableHour(response: ForecastResponse): boolean {
  const hourly = response.hourly
  const times = hourly?.time
  if (!Array.isArray(times)) return false

  const measurements = [
    hourly?.temperature_2m,
    hourly?.wind_speed_10m,
    hourly?.precipitation_probability,
    hourly?.weather_code,
  ]

  return times.some((time, index) => {
    if (!isFiniteNumber(time)) return false
    return measurements.some(
      (values) => Array.isArray(values) && isFiniteNumber(values[index]),
    )
  })
}

/** Resolves a place name to up to five candidates. An empty list means no match. */
export async function searchPlaces(query: string, signal: AbortSignal): Promise<Place[]> {
  const payload = await requestJson(geocodingUrl(query), signal)
  if (payload === null || typeof payload !== 'object') {
    throw new WeatherApiError('invalid_response', 'Geocoding response is not an object')
  }

  const response = payload as GeocodeResponse
  if (response.results === undefined || response.results === null) return []
  if (!Array.isArray(response.results)) {
    throw new WeatherApiError('invalid_response', 'Geocoding results is not an array')
  }

  return response.results.flatMap((result) => {
    const place = toPlace(result)
    return place === null ? [] : [place]
  })
}

/** Fetches the raw forecast payload. Mapping happens in `lib/mapWeather.ts`. */
export async function fetchForecast(
  place: Place,
  signal: AbortSignal,
): Promise<ForecastResponse> {
  if (!isFiniteNumber(place.latitude) || place.latitude < -90 || place.latitude > 90) {
    throw new WeatherApiError('invalid_response', 'Latitude is out of range')
  }
  if (
    !isFiniteNumber(place.longitude) ||
    place.longitude < -180 ||
    place.longitude > 180
  ) {
    throw new WeatherApiError('invalid_response', 'Longitude is out of range')
  }

  const payload = await requestJson(forecastUrl(place), signal)
  if (payload === null || typeof payload !== 'object') {
    throw new WeatherApiError('invalid_response', 'Forecast response is not an object')
  }

  const response = payload as ForecastResponse
  if (!hasUsableCurrent(response) && !hasUsableHour(response)) {
    throw new WeatherApiError(
      'invalid_response',
      'Forecast response has no usable weather data',
    )
  }

  return response
}
