import { describe, expect, it } from 'vitest'

import type { WeatherIcon } from '../types/weather.ts'
import { UNKNOWN_CONDITION, describeWeather, iconForWeather, iconGlyph } from './wmo.ts'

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

describe('iconGlyph', () => {
  it('uses the day glyph during the day and the night glyph at night', () => {
    expect(iconGlyph('clear', true)).toBe('☀️')
    expect(iconGlyph('clear', false)).toBe('🌙')
    expect(iconGlyph('partly-cloudy', true)).toBe('⛅')
    expect(iconGlyph('partly-cloudy', false)).toBe('☁️')
  })

  it('falls back to the day glyph when the API omits is_day', () => {
    expect(iconGlyph('clear', null)).toBe('☀️')
  })

  it('gives every icon family a non-empty glyph', () => {
    const icons: WeatherIcon[] = [
      'clear',
      'partly-cloudy',
      'cloudy',
      'fog',
      'drizzle',
      'rain',
      'showers',
      'snow',
      'thunder',
    ]
    for (const icon of icons) {
      expect(iconGlyph(icon, true)).not.toBe('')
      expect(iconGlyph(icon, false)).not.toBe('')
    }
  })
})
