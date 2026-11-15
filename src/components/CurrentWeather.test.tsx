import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { mapWeather } from '../lib/mapWeather.ts'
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
})
