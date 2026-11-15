import { ATTRIBUTION_URL, LICENCE_URL } from '../config.ts'
import styles from './Attribution.module.css'

/** Required wherever weather data is visible (docs/API.md §10). */
export function Attribution() {
  return (
    <p className={styles.attribution}>
      Weather data by{' '}
      <a href={ATTRIBUTION_URL} target="_blank" rel="noreferrer">
        Open-Meteo.com
      </a>{' '}
      ·{' '}
      <a href={LICENCE_URL} target="_blank" rel="noreferrer">
        CC BY 4.0
      </a>
    </p>
  )
}
