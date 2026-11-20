import {
  formatHourAccessibleName,
  formatHourLabel,
  formatPercent,
  formatTemperature,
} from '../lib/format.ts'
import { iconGlyph } from '../lib/wmo.ts'
import type { WeatherPoint } from '../types/weather.ts'
import styles from './HourlyItem.module.css'

export interface HourlyItemProps {
  point: WeatherPoint
  timeZone: string
  isNow?: boolean
  isPast?: boolean
}

/** One compact hour of docs/UX.md §5; the full name lives in `aria-label`. */
export function HourlyItem({
  point,
  timeZone,
  isNow = false,
  isPast = false,
}: HourlyItemProps) {
  const className = [styles.item, isNow && styles.now, isPast && styles.past]
    .filter(Boolean)
    .join(' ')

  return (
    <li
      className={className}
      aria-label={formatHourAccessibleName(point, timeZone)}
      aria-current={isNow ? 'time' : undefined}
    >
      <span className={styles.content} aria-hidden="true">
        <span className={styles.hour}>{formatHourLabel(point.epochMs, timeZone)}</span>
        {isNow && <span className={styles.nowLabel}>Now</span>}
        <span className={styles.icon}>{iconGlyph(point.icon, point.isDay)}</span>
        <span className={styles.temperature}>{formatTemperature(point.tempC)}</span>
        <span className={styles.rain}>{formatPercent(point.rainChance)}</span>
      </span>
    </li>
  )
}
