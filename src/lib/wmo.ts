import type { WeatherIcon } from '../types/weather.ts'

interface WmoCondition {
  label: string
  icon: WeatherIcon
}

// docs/API.md §6.
const CONDITIONS: Readonly<Record<number, WmoCondition>> = {
  0: { label: 'Clear sky', icon: 'clear' },
  1: { label: 'Mainly clear', icon: 'partly-cloudy' },
  2: { label: 'Partly cloudy', icon: 'partly-cloudy' },
  3: { label: 'Overcast', icon: 'cloudy' },
  45: { label: 'Fog', icon: 'fog' },
  48: { label: 'Depositing rime fog', icon: 'fog' },
  51: { label: 'Light drizzle', icon: 'drizzle' },
  53: { label: 'Moderate drizzle', icon: 'drizzle' },
  55: { label: 'Dense drizzle', icon: 'drizzle' },
  56: { label: 'Light freezing drizzle', icon: 'drizzle' },
  57: { label: 'Dense freezing drizzle', icon: 'drizzle' },
  61: { label: 'Slight rain', icon: 'rain' },
  63: { label: 'Moderate rain', icon: 'rain' },
  65: { label: 'Heavy rain', icon: 'rain' },
  66: { label: 'Light freezing rain', icon: 'rain' },
  67: { label: 'Heavy freezing rain', icon: 'rain' },
  71: { label: 'Slight snow fall', icon: 'snow' },
  73: { label: 'Moderate snow fall', icon: 'snow' },
  75: { label: 'Heavy snow fall', icon: 'snow' },
  77: { label: 'Snow grains', icon: 'snow' },
  80: { label: 'Slight rain showers', icon: 'showers' },
  81: { label: 'Moderate rain showers', icon: 'showers' },
  82: { label: 'Violent rain showers', icon: 'showers' },
  85: { label: 'Slight snow showers', icon: 'snow' },
  86: { label: 'Heavy snow showers', icon: 'snow' },
  95: { label: 'Thunderstorm', icon: 'thunder' },
  96: { label: 'Thunderstorm with slight hail', icon: 'thunder' },
  99: { label: 'Thunderstorm with heavy hail', icon: 'thunder' },
}

export const UNKNOWN_CONDITION = 'Unknown conditions'

export function describeWeather(code: number | null | undefined): string {
  if (typeof code !== 'number') return UNKNOWN_CONDITION
  return CONDITIONS[code]?.label ?? UNKNOWN_CONDITION
}

/**
 * `isDay` only affects the glyph the UI renders; the icon family is the same at
 * night. It is part of the signature so callers do not re-derive the code.
 */
export function iconForWeather(
  code: number | null | undefined,
  _isDay?: boolean | null,
): WeatherIcon {
  if (typeof code !== 'number') return 'cloudy'
  return CONDITIONS[code]?.icon ?? 'cloudy'
}

// docs/UX.md §10. The glyph is decorative; the condition text is authoritative.
const GLYPHS: Readonly<Record<WeatherIcon, { day: string; night: string }>> = {
  clear: { day: '☀️', night: '🌙' },
  'partly-cloudy': { day: '⛅', night: '☁️' },
  cloudy: { day: '☁️', night: '☁️' },
  fog: { day: '🌫️', night: '🌫️' },
  drizzle: { day: '🌦️', night: '🌦️' },
  rain: { day: '🌧️', night: '🌧️' },
  showers: { day: '🌧️', night: '🌧️' },
  snow: { day: '🌨️', night: '🌨️' },
  thunder: { day: '⛈️', night: '⛈️' },
}

/** Decorative glyph for an icon family; unknown day/night falls back to the day glyph. */
export function iconGlyph(icon: WeatherIcon, isDay: boolean | null): string {
  const glyph = GLYPHS[icon]
  return isDay === false ? glyph.night : glyph.day
}
