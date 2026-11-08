import { http, HttpResponse } from 'msw'

import { FORECAST_URL, GEOCODING_URL } from '../config.ts'
import { forecastLondon, geocodeLondon } from './fixtures.ts'

// Default responses for the two Open-Meteo origins. Tests override individual
// handlers with `server.use(...)`.
export const handlers = [
  http.get(GEOCODING_URL, () => HttpResponse.json(geocodeLondon)),
  http.get(FORECAST_URL, () => HttpResponse.json(forecastLondon)),
]
