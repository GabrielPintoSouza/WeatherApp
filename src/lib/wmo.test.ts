import { describe, expect, it } from 'vitest'

import type { WeatherIcon } from '../types/weather.ts'
import { UNKNOWN_CONDITION, describeWeather, iconForWeather } from './wmo.ts'

const EXPECTED: Array<[number, WeatherIcon]> = [
  [0, 'clear'],
  [1, 'partly-cloudy'],
  [2, 'partly-cloudy'],
  [3, 'cloudy'],
  [45, 'fog'],
  [48, 'fog'],
  [51, 'drizzle'],
  [53, 'drizzle'],
  [55, 'drizzle'],
  [56, 'drizzle'],
  [57, 'drizzle'],
  [61, 'rain'],
  [63, 'rain'],
  [65, 'rain'],
  [66, 'rain'],
  [67, 'rain'],
  [71, 'snow'],
  [73, 'snow'],
  [75, 'snow'],
  [77, 'snow'],
  [80, 'showers'],
  [81, 'showers'],
  [82, 'showers'],
  [85, 'snow'],
  [86, 'snow'],
  [95, 'thunder'],
  [96, 'thunder'],
  [99, 'thunder'],
]

describe('describeWeather', () => {
  it.each(EXPECTED)('maps code %i to a label and the %s icon', (code, icon) => {
    const label = describeWeather(code)
    expect(label).not.toBe('')
    expect(label).not.toBe(UNKNOWN_CONDITION)
    expect(iconForWeather(code)).toBe(icon)
  })

  it.each([null, undefined, -1, 100])('maps %s to unknown conditions', (code) => {
    expect(describeWeather(code)).toBe(UNKNOWN_CONDITION)
    expect(iconForWeather(code)).toBe('cloudy')
  })

  it('keeps the icon family at night', () => {
    expect(iconForWeather(0, false)).toBe('clear')
    expect(iconForWeather(2, false)).toBe('partly-cloudy')
  })

  it('never throws for out-of-range input', () => {
    for (const code of [Number.NaN, Number.POSITIVE_INFINITY, -999, 999]) {
      expect(() => describeWeather(code)).not.toThrow()
      expect(() => iconForWeather(code)).not.toThrow()
    }
  })
})
