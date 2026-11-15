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
}

/**
 * docs/UX.md §3.4. The place heading is programmatically focusable; `App`
 * decides when to focus it.
 */
export function CurrentWeather({ view, headingRef }: CurrentWeatherProps) {
  const headingId = useId()
  const { current } = view

  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className={styles.place}>
        {formatPlaceLabel(view.place)}
      </h2>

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
            <span aria-hidden="true">·</span>
            <span>Rain {formatPercent(current.rainChance)}</span>
            <span aria-hidden="true">·</span>
            <span>Feels like {formatTemperature(current.feelsLikeC)}</span>
            <span aria-hidden="true">·</span>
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
