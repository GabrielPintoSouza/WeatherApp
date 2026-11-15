import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { Place } from '../types/weather.ts'
import { SearchResults } from './SearchResults.tsx'

const PLACES: Place[] = [
  {
    id: 2643743,
    name: 'London',
    admin1: 'England',
    country: 'United Kingdom',
    latitude: 51.50853,
    longitude: -0.12574,
    population: 8_900_000,
  },
  {
    id: 6058560,
    name: 'London',
    admin1: 'Ontario',
    country: 'Canada',
    latitude: 42.98339,
    longitude: -81.23304,
  },
]

describe('SearchResults', () => {
  it('renders one button per place with region, country, and population', () => {
    render(<SearchResults query="London" places={PLACES} onSelect={vi.fn()} />)

    const options = screen.getAllByRole('button')
    expect(options).toHaveLength(2)
    expect(options[0]).toHaveAccessibleName(
      'London, England, United Kingdom, 8.9M people',
    )
    // Population is omitted when the API did not provide it.
    expect(options[1]).toHaveAccessibleName('London, Ontario, Canada')
  })

  it('moves focus to the selection heading', () => {
    render(<SearchResults query="London" places={PLACES} onSelect={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Choose a location' })).toHaveFocus()
  })

  it('passes the chosen place to the callback', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(<SearchResults query="London" places={PLACES} onSelect={onSelect} />)

    await user.click(screen.getByRole('button', { name: /Ontario/ }))

    expect(onSelect).toHaveBeenCalledWith(PLACES[1])
  })

  it('uses the singular summary for one place', () => {
    render(<SearchResults query="London" places={PLACES.slice(1)} onSelect={vi.fn()} />)

    expect(screen.getByText('1 place matches "London"')).toBeInTheDocument()
  })
})
