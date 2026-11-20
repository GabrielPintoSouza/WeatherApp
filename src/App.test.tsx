import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from './App.tsx'
import { FORECAST_URL, GEOCODING_URL } from './config.ts'
import { clear as clearCache } from './services/cache.ts'
import { forecastLondon, geocodeEmpty, geocodeLondon } from './test/fixtures.ts'
import { server } from './test/server.ts'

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
        'Open-Meteo is limiting requests right now. Try again in a minute.',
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
})
