# API contract — Open-Meteo

Official references:

- Forecast: <https://open-meteo.com/en/docs>
- Geocoding: <https://open-meteo.com/en/docs/geocoding-api>
- Rate limiting: <https://github.com/open-meteo/open-meteo/blob/main/docs/api-rate-limiting.md>
- Licence: <https://open-meteo.com/en/licence>
- Terms: <https://open-meteo.com/en/terms>

This document is canonical for **what the app uses**. Do not add endpoints, fields, or models without a product need.

## 1. Access model

| Item | Value |
| --- | --- |
| Forecast host | `https://api.open-meteo.com` |
| Geocoding host | `https://geocoding-api.open-meteo.com` |
| Auth | none — no account, no API key, no `apikey` parameter |
| CORS | `access-control-allow-origin: *` on both hosts (verified 2026-11-02) |
| Data licence | CC BY 4.0 — attribution required |
| Free-tier licence | **non-commercial use only** |

The free tier is allowed for this project because it is non-commercial. Commercial use requires a paid plan on `customer-api.open-meteo.com`, which needs a key and therefore a backend; that is out of scope (see `DECISIONS.md` ADR-011). The app must never request, store, or display a key.

### Rate limits (free tier)

| Window | Limit |
| --- | --- |
| Per minute | 600 weighted calls |
| Per hour | 5,000 weighted calls |
| Per day | 10,000 weighted calls |
| Per month | 300,000 weighted calls |

Limits apply together and are shared by requests from the same public IP. One HTTP request can cost more than one call: the documented weight is `max(1, (V / 10) × max(1, D / 14))`, where `V` counts requested variables (a variable in both `current` and `hourly` counts twice) and `D` is the number of days covered. This app's forecast asks for 10 `current` + 10 `hourly` variables over 3 local days, so it weighs 2 calls; geocoding weighs 1. A name search therefore costs about 3 weighted calls, a refresh 2. The app does not read `X-RateLimit-*` headers and must not poll.

Separately, more than **5 concurrent HTTP requests per client** return `429 Too Many Requests` (`Too many concurrent requests`), even with quota remaining. The app sends requests sequentially per flow and never opens parallel API calls.

## 2. Search flow

Two requests, in order:

```
user input ──▶ geocoding ──▶ coordinates ──▶ forecast ──▶ view
                   │
                   ├─ "lat,lon" input → skip geocoding
                   └─ no results → location_not_found
```

The forecast endpoint cannot resolve a city name, and the geocoding endpoint cannot return weather. Both steps are required unless the user pasted coordinates.

## 3. Geocoding endpoint

```http
GET https://geocoding-api.open-meteo.com/v1/search?name=London&count=5&language=en&format=json
```

| Parameter | Value | Why |
| --- | --- | --- |
| `name` | trimmed user input, URL-encoded | Search text. Minimum 2 characters. |
| `count` | `5` | Enough to disambiguate; the UI shows a selection list. |
| `language` | `en` | Matches the English-only UI. |
| `format` | `json` | Default, but explicit. |

Do not send a postal code or a `lat,lon` string to this endpoint.

### Response

```jsonc
{
  "results": [
    {
      "id": 2643743,
      "name": "London",
      "latitude": 51.50853,
      "longitude": -0.12574,
      "elevation": 25.0,
      "feature_code": "PPLC",
      "country_code": "GB",
      "timezone": "Europe/London",
      "population": 8961989,
      "country": "United Kingdom",
      "admin1": "England",
      "admin2": "Greater London"
    }
  ],
  "generationtime_ms": 0.22
}
```

**No results is not an error.** The API returns `200` with only `generationtime_ms`:

```json
{"generationtime_ms": 0.11634827}
```

Treat a missing or empty `results` array as `location_not_found`.

`postcodes` may appear on some results (mostly US). It is informational only; the endpoint cannot search by postal code. Searching `10115` returns New York, so the app must not offer postal-code search.

Full sample: [`fixtures/geocode-london.json`](./fixtures/geocode-london.json). Empty sample: [`fixtures/geocode-empty.json`](./fixtures/geocode-empty.json).

Ranking is by relevance and population. For `London` the order is United Kingdom, Canada, United States (Ohio), United States (Kentucky), United States (Arkansas). Always let the user choose; never silently pick a result.

## 4. Forecast endpoint

```http
GET https://api.open-meteo.com/v1/forecast
  ?latitude=51.50853
  &longitude=-0.12574
  &current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day
  &hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day
  &past_days=1
  &forecast_days=2
  &timezone=auto
  &timeformat=unixtime
  &temperature_unit=celsius
  &wind_speed_unit=kmh
  &precipitation_unit=mm
```

| Parameter | Value | Why |
| --- | --- | --- |
| `latitude`, `longitude` | decimal degrees, `-90..90` / `-180..180` | From the selected geocoding result or from a pasted `lat,lon` pair. |
| `current` | field list in §5 | Current conditions card. |
| `hourly` | field list in §5 | 48-hour window. |
| `past_days` | `1` | Guarantees 24 hours of history relative to the **location's** local date. |
| `forecast_days` | `2` | Guarantees 24 hours ahead. Together with `past_days=1` this yields 72 hourly points. |
| `timezone` | `auto` | The response resolves the location's IANA zone; the client never computes it. |
| `timeformat` | `unixtime` | All times become Unix seconds, so no timezone parsing is needed. |
| `temperature_unit` | `celsius` | Metric-only product decision. |
| `wind_speed_unit` | `kmh` | Metric-only product decision. |
| `precipitation_unit` | `mm` | Metric-only product decision. |

Do not request `daily`, `minutely_15`, or additional models; they are unused and only add payload.

Client-side validation before the request: coordinates must be finite numbers inside the valid ranges. This avoids a wasted call; the API rejects out-of-range values with `400`.

### Why there is no corrective request

`past_days` and `forecast_days` are relative to the **location's local date**, resolved server-side. `past_days=1&forecast_days=2` always returns yesterday 00:00 through tomorrow 23:00 local time, which always covers `(now − 24h, now + 24h]`. The client does not need the calendar date, the timezone, or a follow-up request — unlike the previous provider.

## 5. Fields used

All fields are optional on parse. Quantities with a `null` value mean "not available", which is different from `0`.

| Field | Block | Unit | Notes |
| --- | --- | --- | --- |
| `time` | current, hourly | Unix seconds (UTC) | With `timeformat=unixtime`. **Use this for all comparisons.** |
| `temperature_2m` | current, hourly | °C | 2 m above ground. |
| `apparent_temperature` | current | °C | Feels-like; optional display. |
| `relative_humidity_2m` | current, hourly | % | 0–100. |
| `precipitation` | current, hourly | mm | Last hour for `hourly`. |
| `precipitation_probability` | current, hourly | % | 0–100. Can be `null` in some models/locations. |
| `weather_code` | current, hourly | WMO code | Integer; map per §6. |
| `wind_speed_10m` | current, hourly | km/h | 10 m above ground. |
| `wind_gusts_10m` | current, hourly | km/h | Optional display. |
| `wind_direction_10m` | current, hourly | degrees | Optional display. |
| `is_day` | current, hourly | `0` \| `1` | Day/night icon variant only. |
| `timezone` | top level | string | IANA zone, e.g. `Europe/London`. |
| `utc_offset_seconds` | top level | seconds | Offset already applied to `timezone`. |
| `latitude`, `longitude` | top level | degrees | Grid-snapped; may differ slightly from the request. |
| `interval` | current | seconds | `900` — current values are 15-minute interpolations. |

`current` fields are scalars; `hourly` fields are **parallel arrays** indexed by `hourly.time`. That structural difference is the main mapping risk: never assume equal lengths without checking.

## 6. WMO weather codes

`weather_code` is a number; the app supplies the text and the icon. Unknown codes fall back to `Unknown conditions` with the `cloudy` icon.

| Code(s) | Label | `WeatherIcon` |
| --- | --- | --- |
| 0 | Clear sky | `clear` |
| 1 | Mainly clear | `partly-cloudy` |
| 2 | Partly cloudy | `partly-cloudy` |
| 3 | Overcast | `cloudy` |
| 45 | Fog | `fog` |
| 48 | Depositing rime fog | `fog` |
| 51 | Light drizzle | `drizzle` |
| 53 | Moderate drizzle | `drizzle` |
| 55 | Dense drizzle | `drizzle` |
| 56 | Light freezing drizzle | `drizzle` |
| 57 | Dense freezing drizzle | `drizzle` |
| 61 | Slight rain | `rain` |
| 63 | Moderate rain | `rain` |
| 65 | Heavy rain | `rain` |
| 66 | Light freezing rain | `rain` |
| 67 | Heavy freezing rain | `rain` |
| 71 | Slight snow fall | `snow` |
| 73 | Moderate snow fall | `snow` |
| 75 | Heavy snow fall | `snow` |
| 77 | Snow grains | `snow` |
| 80 | Slight rain showers | `showers` |
| 81 | Moderate rain showers | `showers` |
| 82 | Violent rain showers | `showers` |
| 85 | Slight snow showers | `snow` |
| 86 | Heavy snow showers | `snow` |
| 95 | Thunderstorm | `thunder` |
| 96 | Thunderstorm with slight hail | `thunder` |
| 99 | Thunderstorm with heavy hail | `thunder` |
| anything else | Unknown conditions | `cloudy` |

`is_day` only changes the glyph (day/night). It never changes the label.

## 7. TypeScript types (source of truth for `src/types/weather.ts`)

```ts
export interface GeocodeResponse {
  results?: GeocodeResult[];
  generationtime_ms?: number;
}

export interface GeocodeResult {
  id?: number;
  name?: string;
  latitude?: number;
  longitude?: number;
  elevation?: number;
  feature_code?: string;
  country_code?: string;
  country?: string;
  admin1?: string;
  admin2?: string;
  timezone?: string;
  population?: number;
}

export interface ForecastResponse {
  latitude?: number;
  longitude?: number;
  generationtime_ms?: number;
  utc_offset_seconds?: number;
  timezone?: string;
  timezone_abbreviation?: string;
  elevation?: number;
  current_units?: Record<string, string>;
  current?: ForecastCurrent;
  hourly_units?: Record<string, string>;
  hourly?: ForecastHourly;
}

export interface ForecastCurrent {
  time?: number;
  interval?: number;
  temperature_2m?: number | null;
  relative_humidity_2m?: number | null;
  apparent_temperature?: number | null;
  precipitation?: number | null;
  precipitation_probability?: number | null;
  weather_code?: number | null;
  wind_speed_10m?: number | null;
  wind_gusts_10m?: number | null;
  wind_direction_10m?: number | null;
  is_day?: number | null;
}

export interface ForecastHourly {
  time?: number[];
  temperature_2m?: (number | null)[];
  relative_humidity_2m?: (number | null)[];
  precipitation_probability?: (number | null)[];
  precipitation?: (number | null)[];
  weather_code?: (number | null)[];
  wind_speed_10m?: (number | null)[];
  wind_gusts_10m?: (number | null)[];
  wind_direction_10m?: (number | null)[];
  is_day?: (number | null)[];
}
```

Rules:

- `time` is **seconds**; multiply by 1000 before creating a `Date` or comparing with `Date.now()`.
- A usable hour requires `time` plus at least one numeric measurement; check with `typeof value === "number"` because `0` is valid.
- `precipitation_probability: null` means unknown. Render `—`; never coerce it to `0`.
- The safest hourly read is `const at = (arr, i) => arr?.[i] ?? null`, guarded by `time.length`.

## 8. Errors

Open-Meteo errors are **JSON**, unlike the previous provider:

```json
{"error": true, "reason": "Latitude must be in range of -90 to 90°. Given: 999.0."}
```

```ts
if (!response.ok) {
  const body = await response.text(); // kept for development logging only
  // classify by status; never show `reason` to the user
}
```

| Status | Where | Meaning | App error kind |
| --- | --- | --- | --- |
| `200` without `results` | geocoding | No match | `location_not_found` |
| `400` | either | Invalid parameter (e.g. out-of-range latitude) | `invalid_response` |
| `429` | either | Quota exhausted or too many concurrent requests | `rate_limited` |
| `5xx` | either | Service failure | `server` |
| network rejection | either | DNS/offline/CORS | `network` |
| non-JSON `2xx` | either | Unexpected body | `invalid_response` |

Bodies and headers:

- `400`: verified in [`fixtures/forecast-error-400.json`](./fixtures/forecast-error-400.json).
- `429`: documented by the official rate-limiting guide (2026-11-28); **not captured locally**. No live limit was forced to obtain it.

A quota rejection returns the usual JSON error body and may include `Retry-After` plus quota headers:

```http
HTTP/1.1 429 Too Many Requests
Content-Type: application/json
X-RateLimit-Limit: 600.0
X-RateLimit-Remaining: 0.0
X-RateLimit-Window: 60
X-RateLimit-Reset: 1800000060
Retry-After: 42

{"error":true,"reason":"Minutely API request limit exceeded. Please try again in one minute."}
```

The `reason` also names hourly and daily limits; its wording is informational. A concurrency rejection instead uses `{"error":true,"reason":"Too many concurrent requests"}` and has **no** `Retry-After`. Read the body defensively in both cases. A temporarily overloaded service can return `503`, which the app maps to `server`.

Classify by status only; never show `reason`, status codes, or headers to the user. Do not auto-retry any error. A manual retry is allowed. The app does not consume `Retry-After` in v1: the retry button just sends a new request (see `DECISIONS.md` ADR-018).

### Timeout and cancellation

Use `AbortController` with a 10 s timeout. A new search, a new selection, or a refresh aborts the previous request. Only the latest request may commit state. Ignore `AbortError` silently.

An internal timeout is classified as `network` (the user sees the connection copy from `UX.md` §3.6). An abort initiated by the app is classified as `aborted` and is never shown to the user.

## 9. Caching

| Request | TTL | Key |
| --- | --- | --- |
| Geocoding | 24 h | `geo:v1:{name.trim().toLowerCase()}` — the API sends `cache-control: max-age=86400` |
| Forecast | 10 min | `wx:v1:{lat.toFixed(4)},{lon.toFixed(4)}` |

- Cache successful parsed results only; never cache errors. Do not cache an **empty** geocoding result: a corrected spelling must reach the network.
- Memory `Map` plus `sessionStorage`; storage access wrapped in `try/catch`.
- Manual refresh bypasses the forecast cache read and overwrites the entry.
- Do not key the forecast cache on the response `latitude`/`longitude`: those are grid-snapped and could make the key unstable.
- No polling, no prefetching, no duplicate concurrent requests for the same key.

## 10. Attribution and licence

Required, visible wherever weather data is shown:

> Weather data by [Open-Meteo.com](https://open-meteo.com/)

Plus a link to the licence (`https://open-meteo.com/en/licence`, CC BY 4.0). Implementation: `target="_blank"` with `rel="noreferrer"`. Do not move it to a separate page or hide it on small screens.

## 11. Verification status (2026-11-02, updated 2026-11-28)

Confirmed live while writing this document:

- [x] Forecast `200`, 72 hourly points, `timezone=auto`, `timeformat=unixtime`.
- [x] `current` includes `precipitation_probability`; `interval=900`.
- [x] `precipitation_probability` non-null for London and New York in the captured responses.
- [x] CORS `*` on both hosts, including preflight headers.
- [x] Geocoding returns 5 results for `London`, with `timezone` and `population`.
- [x] Geocoding returns `200` with no `results` for an unknown name.
- [x] Geocoding handles accents (`São Paulo`, `München` → `Munich`, `Curitiba`).
- [x] `400` JSON error shape for an out-of-range latitude.
- [x] `America/New_York` returns 24 local hours per date across the DST change.
- [x] Geocoding sends `cache-control: public, max-age=86400`.

### Spike verification (2026-11-07)

Re-checked against the live endpoints with an `Origin` header, which is what a
browser `fetch` sends. The cross-origin contract in §1 is unchanged.

- [x] Geocoding `London` → `200`, 5 results in the documented order, each with
      `timezone` and `population`; `cache-control: public, max-age=86400`.
- [x] Forecast `51.50853,-0.12574` → `200`, 72 hourly points, `timezone=auto`
      resolves to `Europe/London`, `utc_offset_seconds=0`.
- [x] `current` carries every field in §5 with `interval=900`;
      `precipitation_probability` was `0`, not `null`, for London.
- [x] Response coordinates are grid-snapped (`51.51147,-0.13078308`), so they
      must not be used as the cache key.
- [x] CORS `access-control-allow-origin: *` is returned when the request has an
      `Origin` header. `retry-after` appears in
      `access-control-expose-headers`.
- [x] Geocoding with an unknown name → `200` with only `generationtime_ms`.
- [x] Out-of-range latitude → `400` with the JSON error shape.

### 429 documentation (2026-11-28)

Confirmed from the official rate-limiting guide, not from a live error:

- [x] Quota rejections return `429` with `{"error":true,"reason":"…"}`; the
      reason names the minute, hour, or day window.
- [x] `Retry-After` is present on quota rejections (seconds) and absent on
      `Too many concurrent requests` rejections.
- [x] `X-RateLimit-*` headers expose cost, limit, remaining quota, window, and
      reset time; the app does not need them for status-only handling.
- [x] No live `429` was forced. See §8 for the documented example.

Still not verified live:

- [ ] `precipitation_probability` null frequency outside Europe/US.
- [ ] Whether the free tier ever responds without CORS headers under load.
