import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CACHE_TTL_MS, GEOCODE_CACHE_TTL_MS } from '../config.ts'
import type { Place, WeatherView } from '../types/weather.ts'
import {
  clear,
  forecastKey,
  geocodeKey,
  getGeocode,
  getView,
  setGeocode,
  setView,
} from './cache.ts'

const NOW = Date.parse('2026-11-02T19:00:00Z')

const place: Place = {
  id: 2643743,
  name: 'London',
  admin1: 'England',
  country: 'United Kingdom',
  latitude: 51.50853,
  longitude: -0.12574,
  timezone: 'Europe/London',
}

const places: Place[] = [place]

const view: WeatherView = {
  place,
  timezone: 'Europe/London',
  current: {
    epochMs: NOW,
    tempC: 10.8,
    feelsLikeC: 7.5,
    windKmh: 16,
    rainChance: 0,
    humidity: 74,
    condition: 'Partly cloudy',
    icon: 'partly-cloudy',
    isDay: false,
  },
  currentIsEstimated: false,
  hours: [],
  fetchedAt: NOW,
  coverage: 'partial',
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(NOW))
  clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('keys', () => {
  it('normalizes the geocoding name', () => {
    expect(geocodeKey('  London ')).toBe('geo:v1:london')
  })

  it('rounds forecast coordinates to four decimals', () => {
    expect(forecastKey(place)).toBe('wx:v1:51.5085,-0.1257')
  })

  it('never lets the two tiers collide', () => {
    expect(geocodeKey('london')).not.toBe(forecastKey(place))
  })
})

describe('geocoding cache', () => {
  it('keeps an entry for 24 hours', () => {
    setGeocode('London', places)
    vi.setSystemTime(NOW + GEOCODE_CACHE_TTL_MS - 1)

    expect(getGeocode('London')).toEqual(places)
  })

  it('expires an entry after 24 hours', () => {
    setGeocode('London', places)
    vi.setSystemTime(NOW + GEOCODE_CACHE_TTL_MS)

    expect(getGeocode('London')).toBeNull()
  })

  it('does not cache an empty result', () => {
    setGeocode('Nowhere', [])

    expect(getGeocode('Nowhere')).toBeNull()
    expect(sessionStorage.getItem(geocodeKey('Nowhere'))).toBeNull()
  })

  it('hydrates from sessionStorage', () => {
    sessionStorage.setItem(
      geocodeKey('London'),
      JSON.stringify({ savedAt: Date.now(), data: places }),
    )

    expect(getGeocode('London')).toEqual(places)
  })

  it('removes an expired sessionStorage entry on read', () => {
    const key = geocodeKey('London')
    sessionStorage.setItem(
      key,
      JSON.stringify({ savedAt: Date.now() - GEOCODE_CACHE_TTL_MS, data: places }),
    )

    expect(getGeocode('London')).toBeNull()
    expect(sessionStorage.getItem(key)).toBeNull()
  })
})

describe('forecast cache', () => {
  it('keeps an entry for 10 minutes', () => {
    setView(forecastKey(place), view)
    vi.setSystemTime(NOW + CACHE_TTL_MS - 1)

    expect(getView(forecastKey(place))).toEqual(view)
  })

  it('hydrates a forecast view from sessionStorage', () => {
    sessionStorage.setItem(
      forecastKey(place),
      JSON.stringify({ savedAt: Date.now(), data: view }),
    )

    expect(getView(forecastKey(place))).toEqual(view)
  })

  it('expires an entry after 10 minutes', () => {
    setView(forecastKey(place), view)
    vi.setSystemTime(NOW + CACHE_TTL_MS)

    expect(getView(forecastKey(place))).toBeNull()
  })

  it('shares an entry when coordinates round to the same four decimals', () => {
    const a = { ...place, latitude: 51.5085301, longitude: -0.1257401 }
    const b = { ...place, latitude: 51.5085399, longitude: -0.1257499 }

    setView(forecastKey(a), view)

    expect(getView(forecastKey(b))).toEqual(view)
  })
})

describe('resilience', () => {
  it('survives sessionStorage throwing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError')
    })

    setGeocode('London', places)

    expect(getGeocode('London')).toEqual(places)
    expect(getGeocode('Nowhere')).toBeNull()
  })

  it('clears both memory and storage', () => {
    setGeocode('London', places)
    setView(forecastKey(place), view)

    clear()

    expect(getGeocode('London')).toBeNull()
    expect(getView(forecastKey(place))).toBeNull()
    expect(sessionStorage.getItem(geocodeKey('London'))).toBeNull()
    expect(sessionStorage.getItem(forecastKey(place))).toBeNull()
  })

  it('leaves unrelated storage keys alone', () => {
    sessionStorage.setItem('other', 'keep')

    clear()

    expect(sessionStorage.getItem('other')).toBe('keep')
    sessionStorage.removeItem('other')
  })
})
