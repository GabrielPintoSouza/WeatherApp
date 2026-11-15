import { useEffect, useId, useRef } from 'react'

import { formatPlaceLabel, formatPopulation } from '../lib/format.ts'
import type { Place } from '../types/weather.ts'
import styles from './SearchResults.module.css'

export interface SearchResultsProps {
  query: string
  places: Place[]
  onSelect: (place: Place) => void
}

/** docs/UX.md §3.2. The whole row is a button; nothing is picked automatically. */
export function SearchResults({ query, places, onSelect }: SearchResultsProps) {
  const headingId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move focus so screen-reader users hear the choice list on arrival.
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const summary =
    places.length === 1
      ? `1 place matches "${query}"`
      : `${places.length} places match "${query}"`

  return (
    <section className={styles.results} aria-labelledby={headingId}>
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className={styles.heading}>
        Choose a location
      </h2>
      <p className={styles.summary}>{summary}</p>

      <ul className={styles.list}>
        {places.map((place) => {
          const label = formatPlaceLabel(place)
          const population = formatPopulation(place.population)
          // The two visible lines are separate elements; spell the whole row out
          // so the accessible name is not glued together.
          const accessibleName =
            population === null ? label : `${label}, ${population} people`
          return (
            <li key={`${place.id}-${place.latitude}-${place.longitude}`}>
              <button
                type="button"
                className={styles.option}
                aria-label={accessibleName}
                onClick={() => onSelect(place)}
              >
                <span className={styles.name}>{label}</span>
                {population !== null && (
                  <span className={styles.population}>≈ {population} people</span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
