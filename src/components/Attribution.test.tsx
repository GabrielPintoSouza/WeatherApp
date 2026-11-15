import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ATTRIBUTION_URL, LICENCE_URL } from '../config.ts'
import { Attribution } from './Attribution.tsx'

describe('Attribution', () => {
  it('links to Open-Meteo and the CC BY 4.0 licence in a new tab', () => {
    render(<Attribution />)

    const source = screen.getByRole('link', { name: 'Open-Meteo.com' })
    expect(source).toHaveAttribute('href', ATTRIBUTION_URL)
    expect(source).toHaveAttribute('target', '_blank')
    expect(source).toHaveAttribute('rel', 'noreferrer')

    const licence = screen.getByRole('link', { name: 'CC BY 4.0' })
    expect(licence).toHaveAttribute('href', LICENCE_URL)
    expect(licence).toHaveAttribute('target', '_blank')
    expect(licence).toHaveAttribute('rel', 'noreferrer')
  })

  it('spells out the attribution text', () => {
    render(<Attribution />)

    expect(screen.getByText(/Weather data by/)).toHaveTextContent(
      'Weather data by Open-Meteo.com · CC BY 4.0',
    )
  })
})
