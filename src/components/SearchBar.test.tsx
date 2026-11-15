import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SearchBar } from './SearchBar.tsx'

describe('SearchBar', () => {
  it('associates the visible label with the input', () => {
    render(<SearchBar onSearch={vi.fn()} busy={false} />)

    const input = screen.getByLabelText('Location')
    expect(input).toHaveAttribute('placeholder', 'City name or lat,lon')
  })

  it('does not submit a blank or one-character query', async () => {
    const onSearch = vi.fn()
    const user = userEvent.setup()
    render(<SearchBar onSearch={onSearch} busy={false} />)

    const button = screen.getByRole('button', { name: 'Search' })
    expect(button).toBeDisabled()

    await user.type(screen.getByLabelText('Location'), 'L')
    expect(button).toBeDisabled()

    await user.type(screen.getByLabelText('Location'), '{Enter}')
    expect(onSearch).not.toHaveBeenCalled()
  })

  it('submits the typed value on Enter', async () => {
    const onSearch = vi.fn()
    const user = userEvent.setup()
    render(<SearchBar onSearch={onSearch} busy={false} />)

    await user.type(screen.getByLabelText('Location'), 'London{Enter}')

    expect(onSearch).toHaveBeenCalledWith('London')
  })

  it('submits the typed value on click', async () => {
    const onSearch = vi.fn()
    const user = userEvent.setup()
    render(<SearchBar onSearch={onSearch} busy={false} />)

    await user.type(screen.getByLabelText('Location'), 'São Paulo')
    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(onSearch).toHaveBeenCalledWith('São Paulo')
  })

  it('returns focus to the input after submitting', async () => {
    const user = userEvent.setup()
    render(<SearchBar onSearch={vi.fn()} busy={false} />)

    await user.type(screen.getByLabelText('Location'), 'London{Enter}')

    expect(screen.getByLabelText('Location')).toHaveFocus()
  })

  it('disables the submit button and shows progress while busy', () => {
    render(<SearchBar onSearch={vi.fn()} busy />)

    const button = screen.getByRole('button', { name: 'Searching…' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })
})
