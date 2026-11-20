import { useEffect, useId, useRef } from 'react'

import type { WeatherView } from '../types/weather.ts'
import { HourlyItem } from './HourlyItem.tsx'
import styles from './HourlyTimeline.module.css'

const HOUR_MS = 3_600_000

/** docs/ARCHITECTURE.md §9: compare hour buckets, not raw milliseconds. */
function hourStart(fetchedAtMs: number): number {
  return Math.floor(fetchedAtMs / HOUR_MS) * HOUR_MS
}

/** The last point at or before the current hour bucket. */
function nowEpoch(hours: WeatherView['hours'], startMs: number): number | null {
  for (let i = hours.length - 1; i >= 0; i -= 1) {
    const point = hours[i]
    if (point && point.epochMs <= startMs) return point.epochMs
  }
  return null
}

/** docs/UX.md §5 and §3.5. The window itself is built by `mapWeather`. */
export function HourlyTimeline({ view }: { view: WeatherView }) {
  const headingId = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const startMs = hourStart(view.fetchedAt)
  const now = nowEpoch(view.hours, startMs)

  // Bring "Now" roughly one third from the left. Reduced motion is handled both
  // here (no smooth scrolling) and by the global CSS media query.
  useEffect(() => {
    if (now === null) return
    const list = listRef.current
    if (list === null) return

    const index = view.hours.findIndex((point) => point.epochMs === now)
    const item = list.children[index] as HTMLElement | undefined
    if (item === undefined) return

    const left = Math.max(0, item.offsetLeft - list.clientWidth / 3)
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reducedMotion || typeof list.scrollTo !== 'function') {
      list.scrollLeft = left
      return
    }
    list.scrollTo({ left, behavior: 'smooth' })
  }, [now, view.hours])

  return (
    <section className={styles.timeline} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        48-hour window
      </h2>
      <p className={styles.description}>24 hours before and after now</p>

      <ul
        ref={listRef}
        className={styles.list}
        aria-label="Hourly weather, 48 hours"
        tabIndex={0}
      >
        {view.hours.map((point) => (
          <HourlyItem
            key={point.epochMs}
            point={point}
            timeZone={view.timezone}
            isNow={point.epochMs === now}
            isPast={point.epochMs < startMs}
          />
        ))}
      </ul>

      {view.coverage === 'partial' && (
        <p className={styles.notice}>
          Some hours are unavailable for this location. Showing what Open-Meteo returned.
        </p>
      )}
    </section>
  )
}
