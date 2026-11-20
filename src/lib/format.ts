import type { Place, WeatherPoint } from '../types/weather.ts'
import { UNKNOWN_CONDITION } from './wmo.ts'

export const EMPTY_VALUE = '—'

const timeFormatters = new Map<string, Intl.DateTimeFormat>()
const weekdayFormatters = new Map<string, Intl.DateTimeFormat>()

const temperatureFormatter = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 })
const windFormatter = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 })
// docs/UX.md §3.2 shows `≈ 8.9M` and `≈ 422K`, which Intl's default rounding
// cannot produce for both values at once.
const POPULATION_UNITS: ReadonlyArray<readonly [number, string]> = [
  [1_000_000_000, 'B'],
  [1_000_000, 'M'],
  [1_000, 'K'],
]

function timeFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = timeFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone,
    })
    timeFormatters.set(timeZone, formatter)
  }
  return formatter
}

function weekdayFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = weekdayFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone })
    weekdayFormatters.set(timeZone, formatter)
  }
  return formatter
}

/** `HH:mm` in the supplied zone. Never uses the process/browser zone implicitly. */
export function formatTime(epochMs: number, timeZone: string): string {
  return timeFormatter(timeZone).format(epochMs)
}

/** `HH:mm`, prefixed with the weekday when the hour crosses midnight: `Tue 00:00`. */
export function formatHourLabel(epochMs: number, timeZone: string): string {
  const time = formatTime(epochMs, timeZone)
  if (time !== '00:00') return time
  return `${weekdayFormatter(timeZone).format(epochMs)} ${time}`
}

export function formatTemperature(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return EMPTY_VALUE
  return `${temperatureFormatter.format(value)}\u00A0°C`
}

export function formatWind(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return EMPTY_VALUE
  return `${windFormatter.format(value)}\u00A0km/h`
}

function clampedPercent(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)))
}

export function formatPercent(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return EMPTY_VALUE
  return `${clampedPercent(value)}%`
}

/**
 * Full spoken name for one timeline hour (docs/UX.md §5). The visible item is
 * compact; the condition and the missing-value wording live here.
 */
export function formatHourAccessibleName(
  point: Pick<WeatherPoint, 'epochMs' | 'tempC' | 'rainChance' | 'condition'>,
  timeZone: string,
): string {
  const temperature =
    typeof point.tempC === 'number' && Number.isFinite(point.tempC)
      ? `${temperatureFormatter.format(point.tempC)} degrees Celsius`
      : 'temperature unavailable'
  const rain =
    typeof point.rainChance === 'number' && Number.isFinite(point.rainChance)
      ? `${clampedPercent(point.rainChance)} percent chance of rain`
      : 'chance of rain unavailable'

  return [
    formatHourLabel(point.epochMs, timeZone),
    point.condition ?? UNKNOWN_CONDITION,
    temperature,
    rain,
  ].join(', ')
}

/** `name, admin1, country`, skipping empty and consecutive duplicate segments. */
export function formatPlaceLabel(
  place: Pick<Place, 'name' | 'admin1' | 'country'>,
): string {
  const parts = [place.name, place.admin1, place.country]
    .map((part) => part?.trim() ?? '')
    .filter(
      (part, index, all) => part.length > 0 && (index === 0 || part !== all[index - 1]),
    )
  return parts.join(', ')
}

/** Compact population (`8.9M`), or null when the API did not provide one. */
export function formatPopulation(value: number | null | undefined): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null

  for (const [factor, suffix] of POPULATION_UNITS) {
    if (value >= factor) {
      const scaled = value / factor
      const rounded = scaled >= 100 ? Math.round(scaled) : Math.floor(scaled * 10) / 10
      return `${rounded}${suffix}`
    }
  }
  return String(Math.round(value))
}
