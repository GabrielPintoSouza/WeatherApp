import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import type { ForecastResponse, GeocodeResponse } from '../types/weather.ts'

// The fixtures live in docs/, which is excluded from the Docker build context.
// Reading them at runtime keeps them out of `tsc -b` and the production bundle.
function load<T>(name: string): T {
  const file = resolve(process.cwd(), 'docs/fixtures', name)
  return JSON.parse(readFileSync(file, 'utf8')) as T
}

export const geocodeLondon = load<GeocodeResponse>('geocode-london.json')
export const geocodeEmpty = load<GeocodeResponse>('geocode-empty.json')
export const forecastLondon = load<ForecastResponse>('forecast-london-3day.json')
export const forecastNycDst = load<ForecastResponse>('forecast-nyc-dst.json')
export const forecastTruncated = load<ForecastResponse>('forecast-truncated.json')
export const forecastError400 = load<{ error: boolean; reason: string }>(
  'forecast-error-400.json',
)
