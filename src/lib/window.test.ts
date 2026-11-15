import { describe, expect, it } from 'vitest'

import { forecastLondon, forecastNycDst } from '../test/fixtures.ts'
import type { WeatherPoint } from '../types/weather.ts'
import { buildWindow, hourStart, zipHourly } from './window.ts'

const NOW = 1793646000000 // 2026-11-02T19:00:00Z
const HOUR = 3_600_000

function point(epochMs: number, overrides: Partial<WeatherPoint> = {}): WeatherPoint {
  return {
    epochMs,
    tempC: 10,
    feelsLikeC: 8,
    windKmh: 5,
    rainChance: 0,
    humidity: 60,
    condition: 'Clear sky',
    icon: 'clear',
    isDay: true,
    ...overrides,
  }
}

describe('zipHourly', () => {
  it('zips parallel arrays using time as the index source', () => {
    const points = zipHourly({
      time: [100, 200],
      temperature_2m: [1, 2],
      relative_humidity_2m: [70, 80],
      wind_speed_10m: [3, 4],
      precipitation_probability: [5, 6],
      weather_code: [0, 61],
      is_day: [1, 0],
    })

    expect(points).toHaveLength(2)
    expect(points[0]).toMatchObject({
      epochMs: 100_000,
      tempC: 1,
      windKmh: 3,
      rainChance: 5,
      humidity: 70,
      condition: 'Clear sky',
      icon: 'clear',
      isDay: true,
    })
    expect(points[1]).toMatchObject({
      epochMs: 200_000,
      tempC: 2,
      windKmh: 4,
      rainChance: 6,
      humidity: 80,
      condition: 'Slight rain',
      icon: 'rain',
      isDay: false,
    })
  })

  it('returns null when a measurement array is shorter than time', () => {
    const points = zipHourly({ time: [100, 200], temperature_2m: [1] })

    expect(points[1]?.tempC).toBeNull()
    expect(points[1]?.windKmh).toBeNull()
    expect(points[1]?.rainChance).toBeNull()
  })

  it('skips points whose time is not finite', () => {
    const points = zipHourly({ time: [100, Number.NaN, 300] })

    expect(points.map((item) => item.epochMs)).toEqual([100_000, 300_000])
  })

  it('returns an empty array when hourly is missing', () => {
    expect(zipHourly(undefined)).toEqual([])
  })
})

describe('buildWindow', () => {
  it('deduplicates by epoch and sorts ascending', () => {
    const points = buildWindow(
      [point(NOW), point(NOW, { tempC: 99 }), point(NOW - HOUR)],
      NOW,
    )

    expect(points).toHaveLength(2)
    expect(points[0]?.epochMs).toBe(NOW - HOUR)
    expect(points[1]?.tempC).toBe(99)
  })

  it('keeps (hourStart − 24h, hourStart + 24h]', () => {
    const start = hourStart(NOW)
    const points = buildWindow(
      [
        point(start - 24 * HOUR),
        point(start - 23 * HOUR),
        point(start + 24 * HOUR),
        point(start + 25 * HOUR),
      ],
      NOW,
    )

    expect(points.map((item) => item.epochMs)).toEqual([
      start - 23 * HOUR,
      start + 24 * HOUR,
    ])
  })

  it('uses the hour bucket, so minutes do not shift the window', () => {
    const points = [point(NOW - HOUR), point(NOW), point(NOW + HOUR)]
    const atHour = buildWindow(points, NOW)

    expect(buildWindow(points, NOW + 20 * 60_000)).toEqual(atHour)
    expect(buildWindow(points, NOW + 59 * 60_000 + 59_000)).toEqual(atHour)
  })

  it('returns 48 points for the London fixture at the frozen instant', () => {
    expect(buildWindow(zipHourly(forecastLondon.hourly), NOW)).toHaveLength(48)
  })

  it('returns 48 unique ascending points for the New York DST fixture', () => {
    const points = buildWindow(zipHourly(forecastNycDst.hourly), NOW)

    expect(points).toHaveLength(48)
    expect(new Set(points.map((item) => item.epochMs)).size).toBe(48)
    for (let index = 1; index < points.length; index += 1) {
      expect(points[index]!.epochMs).toBeGreaterThan(points[index - 1]!.epochMs)
    }
  })

  it('returns fewer points when the data is short, without throwing', () => {
    const points = Array.from({ length: 10 }, (_, index) =>
      point(hourStart(NOW) + (index - 5) * HOUR),
    )

    expect(buildWindow(points, NOW)).toHaveLength(10)
  })

  it('returns an empty array without hourly data', () => {
    expect(buildWindow([], NOW)).toEqual([])
  })
})
