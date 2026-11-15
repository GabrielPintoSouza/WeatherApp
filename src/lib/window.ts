import type { ForecastHourly, WeatherPoint } from '../types/weather.ts'
import { WINDOW_HOURS } from '../config.ts'
import { describeWeather, iconForWeather } from './wmo.ts'

const HOUR_MS = 3_600_000

function at<T>(values: readonly T[] | undefined, index: number): T | null {
  return Array.isArray(values) ? (values[index] ?? null) : null
}

/** Zips the parallel hourly arrays into points, using `time` as the index source. */
export function zipHourly(hourly: ForecastHourly | undefined): WeatherPoint[] {
  const times = hourly?.time
  if (!Array.isArray(times)) return []

  return times.flatMap((seconds, index) => {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return []
    const code = at(hourly?.weather_code, index)
    const isDay = at(hourly?.is_day, index)
    const dayFlag = isDay === null ? null : isDay === 1
    return [
      {
        epochMs: seconds * 1000,
        tempC: at(hourly?.temperature_2m, index),
        // The hourly request does not ask for `apparent_temperature`; the
        // estimated-current fallback therefore shows `—` for feels-like.
        feelsLikeC: null,
        windKmh: at(hourly?.wind_speed_10m, index),
        rainChance: at(hourly?.precipitation_probability, index),
        humidity: at(hourly?.relative_humidity_2m, index),
        condition: describeWeather(code),
        icon: iconForWeather(code, dayFlag),
        isDay: dayFlag,
      },
    ]
  })
}

/** The start of the hour bucket that contains `nowMs`. */
export function hourStart(nowMs: number): number {
  return Math.floor(nowMs / HOUR_MS) * HOUR_MS
}

/** Keeps `(hourStart − 24h, hourStart + 24h]`, deduplicated and sorted ascending. */
export function buildWindow(points: WeatherPoint[], nowMs: number): WeatherPoint[] {
  const start = hourStart(nowMs)
  const from = start - WINDOW_HOURS * HOUR_MS
  const to = start + WINDOW_HOURS * HOUR_MS

  const unique = [
    ...new Map(points.map((point) => [point.epochMs, point])).values(),
  ].sort((a, b) => a.epochMs - b.epochMs)

  return unique.filter((point) => point.epochMs > from && point.epochMs <= to)
}
