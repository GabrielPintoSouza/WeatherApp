import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from './App.tsx'
import { FORECAST_URL, GEOCODING_URL, REQUEST_TIMEOUT_MS } from './config.ts'
import { clear as clearCache } from './services/cache.ts'
import {
  forecastError400,
  forecastLondon,
  forecastTruncated,
  geocodeEmpty,
  geocodeLondon,
} from './test/fixtures.ts'
import { server } from './test/server.ts'
import type { ForecastResponse } from './types/weather.ts'

const NOW = Date.parse('2026-11-02T19:00:00Z')

type User = ReturnType<typeof userEvent.setup>

function countRequests(): { geocode: number; forecast: number } {
  const counts = { geocode: 0, forecast: 0 }
  server.use(
    http.get(GEOCODING_URL, () => {
      counts.geocode += 1
      return HttpResponse.json(geocodeLondon)
    }),
    http.get(FORECAST_URL, () => {
      counts.forecast += 1
      return HttpResponse.json(forecastLondon)
    }),
  )
  return counts
}

async function searchFor(user: User, query: string) {
  const input = screen.getByLabelText('Location')
  await user.clear(input)
  await user.type(input, query)
  await user.click(screen.getByRole('button', { name: 'Search' }))
}

async function choosePlace(user: User, index: number) {
  const options = await screen.findAllByRole('button', { name: /London/ })
  await user.click(options[index]!)
}

async function loadLondon(user: User) {
  await searchFor(user, 'London')
  await choosePlace(user, 0)
  await screen.findByRole('heading', { name: 'London, England, United Kingdom' })
}

beforeEach(() => {
  // Freeze only `Date`, keeping real timers for MSW, `user-event`, and `waitFor`.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(NOW))
  clearCache()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('App', () => {
  it('shows the idle empty state without making a request', () => {
    const counts = countRequests()
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Search for a city' })).toBeInTheDocument()
    expect(
      screen.getByText(
        'Search for a city to see current conditions and the next 24 hours.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Location')).toBeInTheDocument()
    expect(counts).toEqual({ geocode: 0, forecast: 0 })
  })

  it('has one h1 and announces errors in the single polite live region', async () => {
    server.use(http.get(GEOCODING_URL, () => HttpResponse.json(geocodeEmpty)))
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await searchFor(user, 'Nowhere')

    expect(
      await within(screen.getByRole('status')).findByText(
        "We couldn't find that place. Check the spelling and try again.",
      ),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('lists the matches, announces the count, and focuses the selection heading', async () => {
    const user = userEvent.setup()
    render(<App />)

    await searchFor(user, 'London')

    const heading = await screen.findByRole('heading', { name: 'Choose a location' })
    expect(heading).toHaveFocus()
    expect(screen.getAllByRole('button', { name: /London/ })).toHaveLength(5)
    expect(screen.getByRole('status')).toHaveTextContent('5 places found.')
  })

  it('loads the selected place and focuses its heading', async () => {
    const user = userEvent.setup()
    render(<App />)

    await loadLondon(user)

    const heading = screen.getByRole('heading', {
      name: 'London, England, United Kingdom',
    })
    expect(heading).toHaveFocus()
    const card = screen.getByRole('region', {
      name: 'London, England, United Kingdom',
    })
    expect(within(card).getByText('11 °C')).toBeInTheDocument()
    expect(within(card).getByText('Partly cloudy')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open-Meteo.com' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeInTheDocument()
  })

  it('shows the 48-hour timeline with attribution after a successful load', async () => {
    const user = userEvent.setup()
    render(<App />)

    await loadLondon(user)

    expect(screen.getByRole('heading', { name: '48-hour window' })).toBeInTheDocument()
    expect(
      screen.getByRole('list', { name: 'Hourly weather, 48 hours' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(48)
    expect(screen.getByRole('link', { name: 'Open-Meteo.com' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeInTheDocument()
  })

  it('shows a skeleton and marks the main region busy on first load', async () => {
    server.use(
      http.get(GEOCODING_URL, () => HttpResponse.json(geocodeLondon)),
      http.get(FORECAST_URL, async () => {
        await delay(50)
        return HttpResponse.json(forecastLondon)
      }),
    )
    const user = userEvent.setup()
    render(<App />)

    await searchFor(user, 'London')
    await choosePlace(user, 0)

    expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'true')
    expect(
      await screen.findByRole('heading', { name: 'London, England, United Kingdom' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('main')).not.toHaveAttribute('aria-busy')
  })

  it('reports a missing place in the live region and keeps focus in the input', async () => {
    server.use(http.get(GEOCODING_URL, () => HttpResponse.json(geocodeEmpty)))
    const user = userEvent.setup()
    render(<App />)

    await searchFor(user, 'Nowhere')

    expect(
      await screen.findByText(
        "We couldn't find that place. Check the spelling and try again.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent("We couldn't find that place.")
    expect(screen.getByLabelText('Location')).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
  })

  it('rejects out-of-range coordinates without a request', async () => {
    const counts = countRequests()
    const user = userEvent.setup()
    render(<App />)

    await searchFor(user, '91,0')

    expect(
      await screen.findByText(
        'Enter coordinates as latitude,longitude, for example -25.43,-49.27.',
      ),
    ).toBeInTheDocument()
    expect(counts).toEqual({ geocode: 0, forecast: 0 })
  })

  it('offers a retry for a rate-limited search', async () => {
    let geocodeCalls = 0
    server.use(
      http.get(GEOCODING_URL, () => {
        geocodeCalls += 1
        if (geocodeCalls === 1) {
          return HttpResponse.json(
            { error: true, reason: 'Rate limit exceeded' },
            { status: 429 },
          )
        }
        return HttpResponse.json(geocodeLondon)
      }),
    )
    const user = userEvent.setup()
    render(<App />)

    await searchFor(user, 'London')
    expect(
      await screen.findByText(
        'Open-Meteo is limiting requests right now. Try again shortly.',
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(
      await screen.findByRole('heading', { name: 'Choose a location' }),
    ).toBeInTheDocument()
    expect(geocodeCalls).toBe(2)
  })

  it('keeps the last successful view when a selection fails', async () => {
    const user = userEvent.setup()
    render(<App />)
    await loadLondon(user)

    server.use(http.get(FORECAST_URL, () => new HttpResponse(null, { status: 500 })))
    await searchFor(user, 'London')
    await choosePlace(user, 1)

    expect(
      await screen.findByText('Open-Meteo returned an error. Try again.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'London, England, United Kingdom' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('reports a network failure with a retry action', async () => {
    const user = userEvent.setup()
    render(<App />)
    await loadLondon(user)

    server.use(http.get(FORECAST_URL, () => HttpResponse.error()))
    await searchFor(user, 'London')
    await choosePlace(user, 1)

    expect(
      await screen.findByText("Couldn't reach Open-Meteo. Check your connection."),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('reports an unexpected response with a retry action', async () => {
    const user = userEvent.setup()
    render(<App />)
    await loadLondon(user)

    server.use(http.get(FORECAST_URL, () => HttpResponse.json({})))
    await searchFor(user, 'London')
    await choosePlace(user, 1)

    expect(
      await screen.findByText('We received unexpected weather data. Try again.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('refreshes the forecast without geocoding again and keeps stale data busy', async () => {
    let geocodeCalls = 0
    let forecastCalls = 0
    server.use(
      http.get(GEOCODING_URL, () => {
        geocodeCalls += 1
        return HttpResponse.json(geocodeLondon)
      }),
      http.get(FORECAST_URL, async () => {
        forecastCalls += 1
        if (forecastCalls === 2) await delay(50)
        return HttpResponse.json(forecastLondon)
      }),
    )
    const user = userEvent.setup()
    render(<App />)
    await loadLondon(user)
    const heading = screen.getByRole('heading', {
      name: 'London, England, United Kingdom',
    })

    await user.click(screen.getByRole('button', { name: 'Refresh' }))

    const busyButton = screen.getByRole('button', { name: 'Refreshing…' })
    expect(busyButton).toBeDisabled()
    expect(busyButton).toHaveAttribute('aria-busy', 'true')
    expect(heading).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Refreshing weather…')

    const refreshButton = await screen.findByRole('button', { name: 'Refresh' })
    await waitFor(() => expect(refreshButton).toHaveFocus())
    expect(geocodeCalls).toBe(1)
    expect(forecastCalls).toBe(2)
  })

  it('keeps the last view when a refresh fails and can retry it', async () => {
    let forecastCalls = 0
    server.use(
      http.get(FORECAST_URL, async () => {
        forecastCalls += 1
        if (forecastCalls !== 2) return HttpResponse.json(forecastLondon)
        await delay(20)
        return new HttpResponse(null, { status: 500 })
      }),
    )
    const user = userEvent.setup()
    render(<App />)
    await loadLondon(user)

    await user.click(screen.getByRole('button', { name: 'Refresh' }))

    expect(
      await screen.findByText('Open-Meteo returned an error. Try again.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Open-Meteo returned an error.')
    expect(
      screen.getByRole('heading', { name: 'London, England, United Kingdom' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open-Meteo.com' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByRole('button', { name: 'Refresh' })).toBeEnabled()
    expect(forecastCalls).toBe(3)
  })

  it('shows a generic message for a 400 response without leaking the reason', async () => {
    server.use(
      http.get(FORECAST_URL, () => HttpResponse.json(forecastError400, { status: 400 })),
    )
    const user = userEvent.setup()
    render(<App />)

    await searchFor(user, 'London')
    await choosePlace(user, 0)

    expect(
      await screen.findByText('We received unexpected weather data. Try again.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(forecastError400.reason)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('treats a non-JSON body as an unexpected response', async () => {
    server.use(
      http.get(FORECAST_URL, () =>
        HttpResponse.text('not json', {
          headers: { 'content-type': 'application/json' },
        }),
      ),
    )
    const user = userEvent.setup()
    render(<App />)

    await searchFor(user, 'London')
    await choosePlace(user, 0)

    expect(
      await screen.findByText('We received unexpected weather data. Try again.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('offers a retry for a rate-limited forecast', async () => {
    let forecastCalls = 0
    server.use(
      http.get(FORECAST_URL, () => {
        forecastCalls += 1
        if (forecastCalls === 1) {
          return HttpResponse.json(
            { error: true, reason: 'Rate limit exceeded' },
            { status: 429 },
          )
        }
        return HttpResponse.json(forecastLondon)
      }),
    )
    const user = userEvent.setup()
    render(<App />)

    await searchFor(user, 'London')
    await choosePlace(user, 0)
    expect(
      await screen.findByText(
        'Open-Meteo is limiting requests right now. Try again shortly.',
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(
      await screen.findByRole('heading', { name: 'London, England, United Kingdom' }),
    ).toBeInTheDocument()
    expect(forecastCalls).toBe(2)
  })

  it('shows a retryable network message when a request times out', async () => {
    vi.useRealTimers()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(NOW))
    server.use(
      http.get(GEOCODING_URL, () => HttpResponse.json(geocodeLondon)),
      http.get(FORECAST_URL, () => delay(REQUEST_TIMEOUT_MS + 5_000)),
    )
    render(<App />)

    // `fireEvent` plus explicit microtask flushes avoid waitFor/userEvent polling,
    // which cannot advance under fake timers without a jest global.
    const input = screen.getByLabelText('Location')
    fireEvent.change(input, { target: { value: 'London' } })
    fireEvent.submit(input.closest('form')!)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })

    fireEvent.click(screen.getAllByRole('button', { name: /London/ })[0]!)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)
    })

    expect(
      screen.getByText("Couldn't reach Open-Meteo. Check your connection."),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  }, 10_000)

  it('shows the estimated badge and partial notice when the response is incomplete', async () => {
    // Move the truncated hours into the window and remove `current` so the
    // mapper has to estimate it and reports partial coverage.
    const incomplete: ForecastResponse = {
      ...forecastTruncated,
      current: undefined,
      hourly: {
        ...forecastTruncated.hourly,
        time: forecastTruncated.hourly?.time?.map((seconds) => seconds + 43 * 3600),
      },
    }
    server.use(http.get(FORECAST_URL, () => HttpResponse.json(incomplete)))
    const user = userEvent.setup()
    render(<App />)

    await searchFor(user, 'London')
    await choosePlace(user, 0)

    expect(await screen.findByText('Estimated from hourly data')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Some hours are unavailable for this location. Showing what Open-Meteo returned.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open-Meteo.com' })).toBeInTheDocument()
  })

  it('works when sessionStorage is unavailable', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'sessionStorage')
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get: () => {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })

    try {
      const counts = countRequests()
      const user = userEvent.setup()
      render(<App />)
      await loadLondon(user)

      await user.click(screen.getByRole('button', { name: 'Refresh' }))

      expect(await screen.findByRole('button', { name: 'Refresh' })).toBeEnabled()
      expect(
        screen.getByRole('heading', { name: 'London, England, United Kingdom' }),
      ).toBeInTheDocument()
      expect(counts).toEqual({ geocode: 1, forecast: 2 })
    } finally {
      if (descriptor !== undefined) {
        Object.defineProperty(window, 'sessionStorage', descriptor)
      } else {
        Reflect.deleteProperty(window, 'sessionStorage')
      }
    }
  })
})
