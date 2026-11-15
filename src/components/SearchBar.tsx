import { useId, useRef, useState, type FormEvent } from 'react'

import styles from './SearchBar.module.css'

export interface SearchBarProps {
  onSearch: (query: string) => void
  busy: boolean
}

/**
 * docs/UX.md §6. The trimmed-short and in-flight rules disable the submit
 * button; `useWeather` still ignores anything shorter than two characters.
 */
export function SearchBar({ onSearch, busy }: SearchBarProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('')

  const canSubmit = value.trim().length >= 2 && !busy

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) return

    onSearch(value)
    // Errors that do not move focus must leave the caret in the input
    // (docs/UX.md §3.6). The selection and result headings take focus when
    // they appear, overriding this call.
    inputRef.current?.focus()
  }

  return (
    <form className={styles.form} role="search" onSubmit={handleSubmit}>
      <label className={styles.label} htmlFor={inputId}>
        Location
      </label>
      <div className={styles.row}>
        <input
          ref={inputRef}
          id={inputId}
          className={styles.input}
          type="text"
          name="location"
          placeholder="City name or lat,lon"
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <button
          type="submit"
          className={styles.button}
          disabled={!canSubmit}
          aria-busy={busy || undefined}
        >
          {busy ? 'Searching…' : 'Search'}
        </button>
      </div>
    </form>
  )
}
