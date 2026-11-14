import type { Place } from '../types/weather.ts'

export interface Coordinates {
  latitude: number
  longitude: number
}

// Decimal degrees only: rejects empty segments, hex, and Infinity/NaN spellings.
const DECIMAL_TEXT = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)'
const DECIMAL = new RegExp(`^${DECIMAL_TEXT}$`)
const COORDINATE_SHAPE = new RegExp(`^${DECIMAL_TEXT}\\s*,\\s*${DECIMAL_TEXT}$`)

/**
 * True when the input is shaped like `latitude,longitude`, including pairs that
 * are out of range. The UI uses this to reject coordinates instead of treating
 * them as a place name.
 */
export function looksLikeCoordinates(input: string): boolean {
  return COORDINATE_SHAPE.test(input.trim())
}

/** Parses user input in the `latitude,longitude` form, or returns null. */
export function parseCoordinates(input: string): Coordinates | null {
  const parts = input.split(',')
  if (parts.length !== 2) return null

  const latitudeText = parts[0]!.trim()
  const longitudeText = parts[1]!.trim()
  if (!DECIMAL.test(latitudeText) || !DECIMAL.test(longitudeText)) return null

  const latitude = Number(latitudeText)
  const longitude = Number(longitudeText)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (latitude < -90 || latitude > 90) return null
  if (longitude < -180 || longitude > 180) return null

  return { latitude, longitude }
}

/** Builds the synthetic place used when the user pasted coordinates. */
export function placeFromCoordinates({ latitude, longitude }: Coordinates): Place {
  return {
    id: 0,
    name: `${latitude},${longitude}`,
    latitude,
    longitude,
  }
}
