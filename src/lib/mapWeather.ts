import { WINDOW_HOURS } from '../config.ts'
import type {
  ForecastResponse,
  Place,
  WeatherPoint,
  WeatherView,
} from '../types/weather.ts'
import { describeWeather, iconForWeather } from './wmo.ts'
import { buildWindow, zipHourly } from './window.ts'

const WINDOW_SIZE = WINDOW_HOURS * 2

function measuredCurrent(response: ForecastResponse): WeatherPoint | null {
  const current = response.current
  if (
    !current ||
    typeof current.time !== 'number' ||
    typeof current.temperature_2m !== 'number'
  ) {
    return null
  }

  const isDay =
    current.is_day === null || current.is_day === undefined ? null : current.is_day === 1
  return {
    epochMs: current.time * 1000,
    tempC: current.temperature_2m,
    feelsLikeC: current.apparent_temperature ?? null,
    windKmh: current.wind_speed_10m ?? null,
    rainChance: current.precipitation_probability ?? null,
    humidity: current.relative_humidity_2m ?? null,
    condition: describeWeather(current.weather_code),
    icon: iconForWeather(current.weather_code, isDay),
    isDay,
  }
}

function nearestPoint(points: WeatherPoint[], nowMs: number): WeatherPoint | null {
  let nearest: WeatherPoint | null = null
  for (const point of points) {
    if (
      nearest === null ||
      Math.abs(point.epochMs - nowMs) < Math.abs(nearest.epochMs - nowMs)
    ) {
      nearest = point
    }
  }
  return nearest
}

/** Turns a forecast response into the domain view the UI renders. */
export function mapWeather(
  response: ForecastResponse,
  place: Place,
  nowMs: number,
): WeatherView {
  const hours = buildWindow(zipHourly(response.hourly), nowMs)
  const measured = measuredCurrent(response)
  const current = measured ?? nearestPoint(hours, nowMs)
  if (current === null) {
    throw new Error('Forecast response has no usable weather data')
  }

  const timezone = response.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone
  const coverage = response.timezone && hours.length === WINDOW_SIZE ? 'full' : 'partial'

  return {
    place,
    timezone,
    current,
    currentIsEstimated: measured === null,
    hours,
    fetchedAt: nowMs,
    coverage,
  }
}
