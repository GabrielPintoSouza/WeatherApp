import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { mapWeather } from '../lib/mapWeather.ts'
import { forecastLondon, forecastTruncated } from '../test/fixtures.ts'
import type { Place, WeatherView } from '../types/weather.ts'
import { HourlyTimeline } from './HourlyTimeline.tsx'

const NOW = Date.parse('2026-11-02T19:00:00Z')
const PARTIAL_NOTICE =
  'Some hours are unavailable for this location. Showing what Open-Meteo returned.'

const PLACE: Place = {
  id: 2643743,
  name: 'London',
  admin1: 'England',
  country: 'United Kingdom',
  latitude: 51.50853,
  longitude: -0.12574,
  timezone: 'Europe/London',
}

const VIEW = mapWeather(forecastLondon, PLACE, NOW)

describe('HourlyTimeline', () => {
  it('renders the 48-hour window in a focusable labeled list', () => {
    render(<HourlyTimeline view={VIEW} />)

    expect(VIEW.hours).toHaveLength(48)
    expect(screen.getAllByRole('listitem')).toHaveLength(48)
    expect(
      screen.getByRole('list', { name: 'Hourly weather, 48 hours' }),
    ).toHaveAttribute('tabindex', '0')
  })

  it('marks now, mutes past hours, and keeps future hours at full contrast', () => {
    render(<HourlyTimeline view={VIEW} />)
    const items = screen.getAllByRole('listitem')

    expect(items[23]).toHaveAttribute('aria-current', 'time')
    expect(items[23]).toHaveTextContent('Now')
    expect(items[22]!.className).toContain('past')
    expect(items[24]!.className).not.toContain('past')
  })

  it('exposes a full accessible name for each hour', () => {
    render(<HourlyTimeline view={VIEW} />)

    expect(
      screen.getByRole('listitem', {
        name: '19:00, Partly cloudy, 11 degrees Celsius, 0 percent chance of rain',
      }),
    ).toBeInTheDocument()
  })

  it('labels midnight crossings with the weekday', () => {
    render(<HourlyTimeline view={VIEW} />)

    expect(screen.getByText('Tue 00:00')).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: /^Tue 00:00,/ })).toBeInTheDocument()
  })

  it('keeps null measurements as dashes and spells them out for screen readers', () => {
    const hours = [...VIEW.hours]
    hours[0] = { ...hours[0]!, tempC: null, rainChance: null, condition: null }

    render(<HourlyTimeline view={{ ...VIEW, hours }} />)

    const item = screen.getByRole('listitem', {
      name: /Unknown conditions, temperature unavailable, chance of rain unavailable/,
    })
    expect(item).toHaveTextContent('—')
  })

  it('shows the partial notice only when coverage is partial', () => {
    const { unmount } = render(<HourlyTimeline view={VIEW} />)
    expect(screen.queryByText(PARTIAL_NOTICE)).not.toBeInTheDocument()
    unmount()

    const partial: WeatherView = {
      ...mapWeather(forecastTruncated, PLACE, NOW),
      hours: VIEW.hours.slice(0, 6),
    }
    render(<HourlyTimeline view={partial} />)

    expect(screen.getAllByRole('listitem')).toHaveLength(6)
    expect(screen.getByText(PARTIAL_NOTICE)).toBeInTheDocument()
  })

  it('renders an empty partial timeline without scrolling', () => {
    render(<HourlyTimeline view={{ ...VIEW, hours: [], coverage: 'partial' }} />)

    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.getByText(PARTIAL_NOTICE)).toBeInTheDocument()
  })
})

describe('HourlyTimeline auto-scroll', () => {
  const scrollTo = vi.fn()

  beforeEach(() => {
    scrollTo.mockClear()
    Object.defineProperty(Element.prototype, 'scrollTo', {
      configurable: true,
      value: scrollTo,
    })
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(600)
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('aria-current') === 'time' ? 1000 : 0
    })
  })

  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'scrollTo')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('scrolls the current hour roughly one third from the left', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    render(<HourlyTimeline view={VIEW} />)

    expect(scrollTo).toHaveBeenCalledWith({ left: 800, behavior: 'smooth' })
  })

  it('jumps without animation when reduced motion is requested', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
    }))
    render(<HourlyTimeline view={VIEW} />)

    const list = screen.getByRole('list', { name: 'Hourly weather, 48 hours' })
    expect(list.scrollLeft).toBe(800)
    expect(scrollTo).not.toHaveBeenCalled()
  })
})
