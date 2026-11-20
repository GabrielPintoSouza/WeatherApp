import { describe, expect, it } from 'vitest'

import {
  EMPTY_VALUE,
  formatHourAccessibleName,
  formatHourLabel,
  formatPercent,
  formatPlaceLabel,
  formatPopulation,
  formatTemperature,
  formatTime,
  formatWind,
} from './format.ts'

const NOW = 1793646000000 // 2026-11-02T19:00:00Z

describe('formatTime', () => {
  it('formats in the supplied timezone, not the process zone', () => {
    expect(formatTime(NOW, 'Pacific/Auckland')).toBe('08:00')
    expect(formatTime(NOW, 'America/New_York')).toBe('14:00')
  })
})

describe('formatHourLabel', () => {
  it('adds the weekday when the hour crosses midnight', () => {
    expect(formatHourLabel(1793664000000, 'UTC')).toBe('Tue 00:00')
    expect(formatHourLabel(1793664000000 + 24 * 3_600_000, 'UTC')).toBe('Wed 00:00')
  })

  it('keeps HH:mm for other hours', () => {
    expect(formatHourLabel(NOW, 'UTC')).toBe('19:00')
  })
})

describe('formatHourAccessibleName', () => {
  const hour = {
    epochMs: NOW,
    tempC: 10.8,
    rainChance: 0,
    condition: 'Partly cloudy',
  }

  it('combines the hour, condition, temperature, and rain chance', () => {
    expect(formatHourAccessibleName(hour, 'UTC')).toBe(
      '19:00, Partly cloudy, 11 degrees Celsius, 0 percent chance of rain',
    )
  })

  it('uses the location timezone and the weekday at midnight', () => {
    expect(formatHourAccessibleName({ ...hour, epochMs: 1793664000000 }, 'UTC')).toBe(
      'Tue 00:00, Partly cloudy, 11 degrees Celsius, 0 percent chance of rain',
    )
  })

  it('spells out missing measurements and the unknown condition', () => {
    const sparse = { ...hour, tempC: null, rainChance: null, condition: null }

    expect(formatHourAccessibleName(sparse, 'UTC')).toBe(
      '19:00, Unknown conditions, temperature unavailable, chance of rain unavailable',
    )
  })

  it('clamps the spoken rain chance to 0..100', () => {
    expect(formatHourAccessibleName({ ...hour, rainChance: 140 }, 'UTC')).toContain(
      '100 percent chance of rain',
    )
    expect(formatHourAccessibleName({ ...hour, rainChance: -5 }, 'UTC')).toContain(
      '0 percent chance of rain',
    )
  })
})

describe('formatTemperature', () => {
  it('rounds to a whole degree', () => {
    expect(formatTemperature(10.8)).toBe('11\u00A0°C')
    expect(formatTemperature(-3.2)).toBe('-3\u00A0°C')
  })

  it('renders a dash for missing values', () => {
    expect(formatTemperature(null)).toBe(EMPTY_VALUE)
    expect(formatTemperature(undefined)).toBe(EMPTY_VALUE)
  })
})

describe('formatWind', () => {
  it('shows one decimal only when needed', () => {
    expect(formatWind(5.8)).toBe('5.8\u00A0km/h')
    expect(formatWind(6)).toBe('6\u00A0km/h')
  })

  it('renders a dash for missing values', () => {
    expect(formatWind(null)).toBe(EMPTY_VALUE)
  })
})

describe('formatPercent', () => {
  it('renders a dash for unknown values', () => {
    expect(formatPercent(null)).toBe(EMPTY_VALUE)
  })

  it('clamps to 0..100 and rounds', () => {
    expect(formatPercent(-5)).toBe('0%')
    expect(formatPercent(140)).toBe('100%')
    expect(formatPercent(10.6)).toBe('11%')
  })
})

describe('formatPlaceLabel', () => {
  it('skips consecutive duplicate segments', () => {
    expect(
      formatPlaceLabel({
        name: 'New York',
        admin1: 'New York',
        country: 'United States',
      }),
    ).toBe('New York, United States')
  })

  it('joins distinct segments', () => {
    expect(
      formatPlaceLabel({ name: 'London', admin1: 'England', country: 'United Kingdom' }),
    ).toBe('London, England, United Kingdom')
  })

  it('skips empty segments', () => {
    expect(
      formatPlaceLabel({ name: 'London', admin1: '', country: 'United Kingdom' }),
    ).toBe('London, United Kingdom')
  })

  it('skips missing segments', () => {
    expect(formatPlaceLabel({ name: 'London' })).toBe('London')
  })
})

describe('formatPopulation', () => {
  it('formats compactly', () => {
    expect(formatPopulation(8961989)).toBe('8.9M')
    expect(formatPopulation(422324)).toBe('422K')
  })

  it('keeps small populations as integers', () => {
    expect(formatPopulation(850)).toBe('850')
  })

  it('returns null when absent', () => {
    expect(formatPopulation(undefined)).toBeNull()
    expect(formatPopulation(null)).toBeNull()
  })
})
