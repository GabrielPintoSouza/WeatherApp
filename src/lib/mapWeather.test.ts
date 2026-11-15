import { describe, expect, it } from 'vitest'

import { forecastLondon, forecastTruncated } from '../test/fixtures.ts'
import type { ForecastResponse, Place } from '../types/weather.ts'
import { mapWeather } from './mapWeather.ts'

const NOW = 1793646000000 // 2026-11-02T19:00:00Z

const place: Place = {
  id: 2643743,
  name: 'London',
  admin1: 'England',
  country: 'United Kingdom',
  latitude: 51.50853,
  longitude: -0.12574,
  timezone: 'Europe/London',
}

describe('mapWeather', () => {
  it('converts Unix seconds to milliseconds', () => {
    const view = mapWeather(forecastLondon, place, NOW)

    expect(view.current.epochMs).toBe(1793646000000)
  })

  it('builds a full view from the London fixture', () => {
    const view = mapWeather(forecastLondon, place, NOW)

    expect(view.timezone).toBe('Europe/London')
    expect(view.hours).toHaveLength(48)
    expect(view.coverage).toBe('full')
    expect(view.currentIsEstimated).toBe(false)
    expect(view.fetchedAt).toBe(NOW)
    expect(view.place).toEqual(place)
    expect(view.current.tempC).toBe(10.8)
    expect(view.current.feelsLikeC).toBe(7.5)
    expect(view.current.humidity).toBe(74)
    expect(view.current.rainChance).toBe(0)
  })

  it('preserves null measurements and never produces NaN', () => {
    const view = mapWeather(forecastTruncated, place, 1793500000000)

    expect(view.hours).toHaveLength(10)
    expect(view.hours[4]?.tempC).toBeNull()
    expect(view.hours[3]?.rainChance).toBeNull()
    expect(view.hours[5]?.condition).toBe('Unknown conditions')
    for (const hour of view.hours) {
      expect(hour.tempC === null || Number.isFinite(hour.tempC)).toBe(true)
    }
  })

  it('keeps a null rain chance as null, not 0', () => {
    const view = mapWeather(forecastTruncated, place, 1793500000000)

    expect(view.hours[3]?.rainChance).toBeNull()
  })

  it('keeps missing current fields as null instead of NaN', () => {
    const response: ForecastResponse = {
      ...forecastLondon,
      current: { time: 1793646000, temperature_2m: 11 },
    }

    const view = mapWeather(response, place, NOW)

    expect(view.current.isDay).toBeNull()
    expect(view.current.windKmh).toBeNull()
    expect(view.current.rainChance).toBeNull()
    expect(view.current.feelsLikeC).toBeNull()
    expect(view.current.humidity).toBeNull()
    expect(view.current.condition).toBe('Unknown conditions')
    expect(view.current.icon).toBe('cloudy')
  })

  it('falls back to the nearest hourly point when current is missing', () => {
    const response: ForecastResponse = { ...forecastLondon }
    delete response.current
    const nowMs = 1793649600000 + 10 * 60_000 // 20:10Z, nearest hour is 20:00Z

    const view = mapWeather(response, place, nowMs)

    expect(view.currentIsEstimated).toBe(true)
    expect(view.current.epochMs).toBe(1793649600000)
  })

  it('marks coverage partial when the window has fewer than 48 points', () => {
    const view = mapWeather(forecastTruncated, place, 1793500000000)

    expect(view.hours.length).toBeLessThan(48)
    expect(view.coverage).toBe('partial')
  })

  it('falls back to the browser zone and partial coverage when timezone is missing', () => {
    const response: ForecastResponse = { ...forecastLondon }
    delete response.timezone

    const view = mapWeather(response, place, NOW)

    expect(view.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
    expect(view.coverage).toBe('partial')
  })

  it('throws when there is neither current nor hourly data', () => {
    expect(() => mapWeather({}, place, NOW)).toThrow()
  })
})
