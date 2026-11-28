import { delay, http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FORECAST_URL, GEOCODING_URL, REQUEST_TIMEOUT_MS } from '../config.ts'
import {
  forecastError400,
  forecastLondon,
  forecastTruncated,
  geocodeEmpty,
  geocodeLondon,
} from '../test/fixtures.ts'
import { server } from '../test/server.ts'
import type { Place } from '../types/weather.ts'
import { fetchForecast, searchPlaces, WeatherApiError } from './weatherApi.ts'

const place: Place = {
  id: 2643743,
  name: 'London',
  admin1: 'England',
  country: 'United Kingdom',
  latitude: 51.50853,
  longitude: -0.12574,
  timezone: 'Europe/London',
}

function signal(): AbortSignal {
  return new AbortController().signal
}

afterEach(() => {
  vi.useRealTimers()
})

describe('searchPlaces', () => {
  it('builds the documented geocoding URL', async () => {
    let requestUrl = ''
    server.use(
      http.get(GEOCODING_URL, ({ request }) => {
        requestUrl = request.url
        return HttpResponse.json(geocodeLondon)
      }),
    )

    await searchPlaces('  London  ', signal())

    const url = new URL(requestUrl)
    expect(`${url.origin}${url.pathname}`).toBe(GEOCODING_URL)
    expect(url.searchParams.get('name')).toBe('London')
    expect(url.searchParams.get('count')).toBe('5')
    expect(url.searchParams.get('language')).toBe('en')
    expect(url.searchParams.get('format')).toBe('json')
  })

  it.each(['São Paulo', 'New York'])('encodes %s correctly', async (name) => {
    let requestUrl = ''
    server.use(
      http.get(GEOCODING_URL, ({ request }) => {
        requestUrl = request.url
        return HttpResponse.json({ results: [] })
      }),
    )

    await searchPlaces(name, signal())

    expect(new URL(requestUrl).searchParams.get('name')).toBe(name)
  })

  it('returns the five London places in the order the API sent them', async () => {
    const places = await searchPlaces('London', signal())

    expect(places).toHaveLength(5)
    expect(places[0]).toMatchObject({
      id: 2643743,
      name: 'London',
      admin1: 'England',
      country: 'United Kingdom',
      latitude: 51.50853,
      longitude: -0.12574,
      timezone: 'Europe/London',
      population: 8961989,
    })
    expect(places.map((item) => item.id)).toEqual([
      2643743, 6058560, 4517009, 4298960, 4119617,
    ])
  })

  it('returns an empty list when the API has no results', async () => {
    server.use(http.get(GEOCODING_URL, () => HttpResponse.json(geocodeEmpty)))

    await expect(searchPlaces('NotARealCityXYZ123', signal())).resolves.toEqual([])
  })

  it('drops results that cannot form a place', async () => {
    server.use(
      http.get(GEOCODING_URL, () =>
        HttpResponse.json({ results: [{ name: 'Nowhere' }] }),
      ),
    )

    await expect(searchPlaces('Nowhere', signal())).resolves.toEqual([])
  })

  it('keeps only results with valid ids, names, and coordinates', async () => {
    server.use(
      http.get(GEOCODING_URL, () =>
        HttpResponse.json({
          results: [
            { id: 1, name: '', latitude: 0, longitude: 0 },
            { id: 2, name: 'North Pole', latitude: 91, longitude: 0 },
            { id: 3, name: 'East', latitude: 0, longitude: 181 },
            { id: 4, name: 'Valid', latitude: 51.5, longitude: -0.1 },
          ],
        }),
      ),
    )

    await expect(searchPlaces('Valid', signal())).resolves.toMatchObject([
      { id: 4, name: 'Valid' },
    ])
  })

  it('rejects a results field that is not an array', async () => {
    server.use(http.get(GEOCODING_URL, () => HttpResponse.json({ results: 'London' })))

    await expect(searchPlaces('London', signal())).rejects.toMatchObject({
      kind: 'invalid_response',
    })
  })

  it('classifies 429 as rate_limited', async () => {
    server.use(
      http.get(GEOCODING_URL, () =>
        HttpResponse.json(
          { error: true, reason: 'Rate limit exceeded' },
          { status: 429 },
        ),
      ),
    )

    await expect(searchPlaces('London', signal())).rejects.toMatchObject({
      kind: 'rate_limited',
    })
  })

  it('classifies 500 as server', async () => {
    server.use(
      http.get(GEOCODING_URL, () => HttpResponse.json({ error: true }, { status: 500 })),
    )

    await expect(searchPlaces('London', signal())).rejects.toMatchObject({
      kind: 'server',
    })
  })

  it('classifies a network rejection as network', async () => {
    server.use(http.get(GEOCODING_URL, () => HttpResponse.error()))

    await expect(searchPlaces('London', signal())).rejects.toMatchObject({
      kind: 'network',
    })
  })

  it('classifies invalid JSON as invalid_response', async () => {
    server.use(http.get(GEOCODING_URL, () => HttpResponse.text('<!doctype html>')))

    await expect(searchPlaces('London', signal())).rejects.toMatchObject({
      kind: 'invalid_response',
    })
  })

  it('throws a WeatherApiError instance', async () => {
    server.use(
      http.get(GEOCODING_URL, () => HttpResponse.json({ error: true }, { status: 500 })),
    )

    await expect(searchPlaces('London', signal())).rejects.toBeInstanceOf(WeatherApiError)
  })

  it('reports aborted when the caller signal fires', async () => {
    server.use(
      http.get(GEOCODING_URL, async () => {
        await delay('infinite')
        return HttpResponse.json(geocodeLondon)
      }),
    )

    const controller = new AbortController()
    const promise = searchPlaces('London', controller.signal)
    const assertion = expect(promise).rejects.toMatchObject({ kind: 'aborted' })
    controller.abort()
    await assertion
  })

  it('aborts a slow request after the shared timeout', async () => {
    vi.useFakeTimers()
    server.use(
      http.get(GEOCODING_URL, async () => {
        await delay('infinite')
        return HttpResponse.json(geocodeLondon)
      }),
    )

    const promise = searchPlaces('London', signal())
    const assertion = expect(promise).rejects.toMatchObject({ kind: 'network' })
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)
    await assertion
  })
})

describe('fetchForecast', () => {
  it('builds the documented forecast URL with the selected coordinates', async () => {
    let requestUrl = ''
    server.use(
      http.get(FORECAST_URL, ({ request }) => {
        requestUrl = request.url
        return HttpResponse.json(forecastLondon)
      }),
    )

    await fetchForecast(place, signal())

    const url = new URL(requestUrl)
    expect(`${url.origin}${url.pathname}`).toBe(FORECAST_URL)
    expect(url.searchParams.get('latitude')).toBe('51.50853')
    expect(url.searchParams.get('longitude')).toBe('-0.12574')
    expect(url.searchParams.get('past_days')).toBe('1')
    expect(url.searchParams.get('forecast_days')).toBe('2')
    expect(url.searchParams.get('timezone')).toBe('auto')
    expect(url.searchParams.get('timeformat')).toBe('unixtime')
    expect(url.searchParams.get('temperature_unit')).toBe('celsius')
    expect(url.searchParams.get('wind_speed_unit')).toBe('kmh')
    expect(url.searchParams.get('precipitation_unit')).toBe('mm')
    expect(url.searchParams.get('current')).toContain('temperature_2m')
    expect(url.searchParams.get('hourly')).toContain('weather_code')
    expect(requestUrl).not.toContain('London')
  })

  it('returns the typed forecast response', async () => {
    const response = await fetchForecast(place, signal())

    expect(response.timezone).toBe('Europe/London')
    expect(response.hourly?.time).toHaveLength(72)
  })

  it('returns a short forecast response without reshaping it', async () => {
    server.use(http.get(FORECAST_URL, () => HttpResponse.json(forecastTruncated)))

    const response = await fetchForecast(place, signal())

    expect(response.hourly?.time).toHaveLength(10)
  })

  it('classifies 400 as invalid_response', async () => {
    server.use(
      http.get(FORECAST_URL, () => HttpResponse.json(forecastError400, { status: 400 })),
    )

    await expect(fetchForecast(place, signal())).rejects.toMatchObject({
      kind: 'invalid_response',
    })
  })

  it('classifies 429 as rate_limited without retrying', async () => {
    let calls = 0
    server.use(
      http.get(FORECAST_URL, () => {
        calls += 1
        return HttpResponse.json(
          { error: true, reason: 'Rate limit exceeded' },
          { status: 429 },
        )
      }),
    )

    await expect(fetchForecast(place, signal())).rejects.toMatchObject({
      kind: 'rate_limited',
    })
    expect(calls).toBe(1)
  })

  it('classifies 500 as server', async () => {
    server.use(
      http.get(FORECAST_URL, () => HttpResponse.json({ error: true }, { status: 500 })),
    )

    await expect(fetchForecast(place, signal())).rejects.toMatchObject({
      kind: 'server',
    })
  })

  it('classifies a network rejection as network', async () => {
    server.use(http.get(FORECAST_URL, () => HttpResponse.error()))

    await expect(fetchForecast(place, signal())).rejects.toMatchObject({
      kind: 'network',
    })
  })

  it('classifies invalid JSON as invalid_response', async () => {
    server.use(http.get(FORECAST_URL, () => HttpResponse.text('not json')))

    await expect(fetchForecast(place, signal())).rejects.toMatchObject({
      kind: 'invalid_response',
    })
  })

  it('rejects a payload with neither current nor hourly data', async () => {
    server.use(
      http.get(FORECAST_URL, () =>
        HttpResponse.json({ latitude: 51.5, longitude: -0.1 }),
      ),
    )

    await expect(fetchForecast(place, signal())).rejects.toMatchObject({
      kind: 'invalid_response',
    })
  })

  it('rejects out-of-range coordinates without a request', async () => {
    let called = false
    server.use(
      http.get(FORECAST_URL, () => {
        called = true
        return HttpResponse.json(forecastLondon)
      }),
    )

    await expect(
      fetchForecast({ ...place, latitude: 999 }, signal()),
    ).rejects.toMatchObject({ kind: 'invalid_response' })
    expect(called).toBe(false)
  })

  it('rejects an out-of-range longitude without a request', async () => {
    let called = false
    server.use(
      http.get(FORECAST_URL, () => {
        called = true
        return HttpResponse.json(forecastLondon)
      }),
    )

    await expect(
      fetchForecast({ ...place, longitude: 181 }, signal()),
    ).rejects.toMatchObject({ kind: 'invalid_response' })
    expect(called).toBe(false)
  })
})
