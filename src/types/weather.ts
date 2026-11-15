// API payloads (docs/API.md §7). Fields are optional because the endpoints may
// omit them; mapping is responsible for the null/undefined handling.

export interface GeocodeResponse {
  results?: GeocodeResult[]
  generationtime_ms?: number
}

export interface GeocodeResult {
  id?: number
  name?: string
  latitude?: number
  longitude?: number
  elevation?: number
  feature_code?: string
  country_code?: string
  country?: string
  admin1?: string
  admin2?: string
  timezone?: string
  population?: number
}

export interface ForecastResponse {
  latitude?: number
  longitude?: number
  generationtime_ms?: number
  utc_offset_seconds?: number
  timezone?: string
  timezone_abbreviation?: string
  elevation?: number
  current_units?: Record<string, string>
  current?: ForecastCurrent
  hourly_units?: Record<string, string>
  hourly?: ForecastHourly
}

export interface ForecastCurrent {
  time?: number
  interval?: number
  temperature_2m?: number | null
  relative_humidity_2m?: number | null
  apparent_temperature?: number | null
  precipitation?: number | null
  precipitation_probability?: number | null
  weather_code?: number | null
  wind_speed_10m?: number | null
  wind_gusts_10m?: number | null
  wind_direction_10m?: number | null
  is_day?: number | null
}

export interface ForecastHourly {
  time?: number[]
  temperature_2m?: (number | null)[]
  relative_humidity_2m?: (number | null)[]
  precipitation_probability?: (number | null)[]
  precipitation?: (number | null)[]
  weather_code?: (number | null)[]
  wind_speed_10m?: (number | null)[]
  wind_gusts_10m?: (number | null)[]
  wind_direction_10m?: (number | null)[]
  is_day?: (number | null)[]
}

// Domain model (docs/ARCHITECTURE.md §5).

export type WeatherIcon =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'showers'
  | 'snow'
  | 'thunder'

export interface Place {
  id: number
  name: string
  admin1?: string
  country?: string
  latitude: number
  longitude: number
  timezone?: string
  population?: number
}

export interface WeatherPoint {
  epochMs: number
  tempC: number | null
  feelsLikeC: number | null
  windKmh: number | null
  rainChance: number | null
  humidity: number | null
  condition: string | null
  icon: WeatherIcon
  isDay: boolean | null
}

export interface WeatherView {
  place: Place
  timezone: string
  current: WeatherPoint
  currentIsEstimated: boolean
  hours: WeatherPoint[]
  fetchedAt: number
  coverage: 'full' | 'partial'
}

export type WeatherErrorKind =
  | 'location_not_found'
  | 'rate_limited'
  | 'network'
  | 'server'
  | 'invalid_response'
  // Client-side only: the pasted `lat,lon` pair failed range validation. It never
  // reaches the API and is not retryable (docs/UX.md §3.6).
  | 'invalid_coordinates'
  | 'aborted'

export interface WeatherError {
  kind: WeatherErrorKind
  message: string
}
