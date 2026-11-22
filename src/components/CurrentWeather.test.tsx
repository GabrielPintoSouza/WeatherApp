import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { mapWeather } from '../lib/mapWeather.ts'
import { iconGlyph } from '../lib/wmo.ts'
import { forecastLondon } from '../test/fixtures.ts'
import type { Place, WeatherView } from '../types/weather.ts'
import { CurrentWeather } from './CurrentWeather.tsx'

const NOW = Date.parse('2026-11-02T19:00:00Z')

const PLACE: Place = {
  id: 2643743,
  name: 'London',
  admin1: 'England',
  country: 'United Kingdom',
  latitude: 51.50853,
  longitude: -0.12574,
  timezone: 'Europe/London',
}

const VIEW: WeatherView = mapWeather(forecastLondon, PLACE, NOW)

describe('CurrentWeather', () => {
  it('renders the place, temperature, condition, and measurements', () => {
    render(<CurrentWeather view={VIEW} />)

    expect(
      screen.getByRole('heading', { name: 'London, England, United Kingdom' }),
    ).toBeInTheDocument()
    expect(screen.getByText('11 °C')).toBeInTheDocument()
    expect(screen.getByText('Partly cloudy')).toBeInTheDocument()
    expect(screen.getByText('Wind 16.2 km/h')).toBeInTheDocument()
    expect(screen.getByText('Rain 0%')).toBeInTheDocument()
    expect(screen.getByText('Feels like 8 °C')).toBeInTheDocument()
    expect(screen.getByText('Humidity 74%')).toBeInTheDocument()
  })

  it('shows the update time in the location timezone', () => {
    render(<CurrentWeather view={VIEW} />)

    expect(screen.getByText('Updated 19:00 · local time')).toBeInTheDocument()
  })

  it('renders an em dash for missing measurements', () => {
    const sparse: WeatherView = {
      ...VIEW,
      current: {
        ...VIEW.current,
        condition: null,
        windKmh: null,
        rainChance: null,
        feelsLikeC: null,
        humidity: null,
      },
    }

    render(<CurrentWeather view={sparse} />)

    expect(screen.getByText('Unknown conditions')).toBeInTheDocument()
    expect(screen.getByText('Wind —')).toBeInTheDocument()
    expect(screen.getByText('Rain —')).toBeInTheDocument()
    expect(screen.getByText('Feels like —')).toBeInTheDocument()
    expect(screen.getByText('Humidity —')).toBeInTheDocument()
  })

  it('shows the estimated badge when the current block is missing', () => {
    render(<CurrentWeather view={{ ...VIEW, currentIsEstimated: true }} />)

    expect(screen.getByText('Estimated from hourly data')).toBeInTheDocument()
  })

  it('hides the estimated badge for measured current conditions', () => {
    render(<CurrentWeather view={VIEW} />)

    expect(screen.queryByText('Estimated from hourly data')).not.toBeInTheDocument()
  })

  it('calls onRefresh from an enabled button', async () => {
    const user = userEvent.setup()
    const onRefresh = vi.fn()
    render(<CurrentWeather view={VIEW} onRefresh={onRefresh} />)

    await user.click(screen.getByRole('button', { name: 'Refresh' }))

    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it('disables the button and exposes a busy label during a refresh', () => {
    const onRefresh = vi.fn()
    const { rerender } = render(<CurrentWeather view={VIEW} onRefresh={onRefresh} />)

    rerender(<CurrentWeather view={VIEW} onRefresh={onRefresh} refreshing disabled />)

    const button = screen.getByRole('button', { name: 'Refreshing…' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })

  it('does not render a refresh button without a handler', () => {
    render(<CurrentWeather view={VIEW} />)

    expect(screen.queryByRole('button', { name: /Refresh/ })).not.toBeInTheDocument()
  })

  it('keeps the glyph decorative while the condition text carries meaning', () => {
    render(<CurrentWeather view={VIEW} />)

    expect(
      screen.getByText(iconGlyph(VIEW.current.icon, VIEW.current.isDay)),
    ).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('Partly cloudy')).toBeInTheDocument()
  })
})
