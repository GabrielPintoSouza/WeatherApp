import { useId, type Ref } from 'react'

import {
  formatPercent,
  formatPlaceLabel,
  formatTemperature,
  formatTime,
  formatWind,
} from '../lib/format.ts'
import { iconGlyph } from '../lib/wmo.ts'
import type { WeatherView } from '../types/weather.ts'
import styles from './CurrentWeather.module.css'

export interface CurrentWeatherProps {
  view: WeatherView
  /** Focus is owned by `App` so a refresh does not steal it. */
  headingRef?: Ref<HTMLHeadingElement>
  refreshButtonRef?: Ref<HTMLButtonElement>
  onRefresh?: () => void
  refreshing?: boolean
  disabled?: boolean
}

/**
 * docs/UX.md §3.4. The place heading is programmatically focusable; `App`
 * decides when to focus it. The refresh button stays rendered while stale data
 * is visible so its busy state is not hidden during a refresh.
 */
export function CurrentWeather({
  view,
  headingRef,
  refreshButtonRef,
  onRefresh,
  refreshing = false,
  disabled = false,
}: CurrentWeatherProps) {
  const headingId = useId()
  const { current } = view

  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <div className={styles.headerRow}>
        <h2 id={headingId} ref={headingRef} tabIndex={-1} className={styles.place}>
          {formatPlaceLabel(view.place)}
        </h2>

        {onRefresh !== undefined && (
          <button
            type="button"
            ref={refreshButtonRef}
            className={styles.refresh}
            onClick={onRefresh}
            disabled={disabled}
            aria-busy={refreshing || undefined}
          >
            <span className={styles.refreshIcon} aria-hidden="true">
              {refreshing ? <span className={styles.spinner} /> : '↻'}
            </span>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        )}
      </div>

      <div className={styles.body}>
        <div className={styles.primary}>
          <span className={styles.icon} aria-hidden="true">
            {iconGlyph(current.icon, current.isDay)}
          </span>
          <p className={styles.temperature}>{formatTemperature(current.tempC)}</p>
        </div>

        <div className={styles.details}>
          <p className={styles.condition}>{current.condition ?? 'Unknown conditions'}</p>
          <p className={styles.metrics}>
            <span>Wind {formatWind(current.windKmh)}</span>
            <span className={styles.separator} aria-hidden="true">
              ·
            </span>
            <span>Rain {formatPercent(current.rainChance)}</span>
            <span className={styles.separator} aria-hidden="true">
              ·
            </span>
            <span>Feels like {formatTemperature(current.feelsLikeC)}</span>
            <span className={styles.separator} aria-hidden="true">
              ·
            </span>
            <span>Humidity {formatPercent(current.humidity)}</span>
          </p>
          <p className={styles.updated}>
            Updated {formatTime(view.fetchedAt, view.timezone)} · local time
          </p>
          {view.currentIsEstimated && (
            <p className={styles.badge}>Estimated from hourly data</p>
          )}
        </div>
      </div>
    </section>
  )
}
