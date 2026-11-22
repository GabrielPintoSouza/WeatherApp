# Architecture

## 1. Principles

1. **Client-only.** The browser calls Open-Meteo directly. No backend, no proxy, no secrets.
2. **Small surface.** No state library, no UI kit, no chart library, no date library. React, TypeScript, and the platform.
3. **Pure logic outside React.** Mapping, zipping, window slicing, formatting, and caching are plain functions that can be unit-tested without rendering.
4. **One owner per concern.** Components render; `useWeather` orchestrates; `weatherApi` talks HTTP; `lib/*` transforms.
5. **Degrade, don't crash.** Missing fields, null measurements, storage failures, and partial windows are expected states.

## 2. Stack

| Concern | Choice |
| --- | --- |
| Build | Vite (`react-ts` template) |
| UI | React + TypeScript, strict mode |
| Package manager | npm (`package-lock.json` only) |
| Styling | CSS Modules + CSS custom properties; no UI framework |
| Lint | oxlint (Vite template default; ESLint is not used) |
| Format | Prettier (`src/`, config, root Markdown; `docs/` excluded) |
| Packaging | Multi-stage Docker; nginx-unprivileged serves `dist/` (see `DEPLOYMENT.md`) |
| Tests | Vitest + React Testing Library + MSW |
| HTTP | native `fetch` with `AbortController` |
| Dates | native `Intl.DateTimeFormat` with the location's `timeZone` |
| Icons | emoji/inline glyphs for v1, text condition always present |

## 3. Directory layout

```
src/
  main.tsx
  App.tsx
  config.ts                 # URLs, TTLs, timeout, window size, result count
  components/
    SearchBar.tsx
    SearchResults.tsx       # up to 5 places to choose from
    CurrentWeather.tsx
    HourlyTimeline.tsx
    HourlyItem.tsx
    StatusMessage.tsx       # loading / empty / error / notice
    Attribution.tsx
  hooks/
    useWeather.ts           # state machine + request orchestration
  services/
    weatherApi.ts           # searchPlaces() + fetchForecast(), error classification
    cache.ts                # memory + sessionStorage, two TTLs
  lib/
    coordinates.ts          # parse "lat,lon" input, range validation
    wmo.ts                  # weather_code -> label, icon family, decorative glyph
    mapWeather.ts           # forecast response -> domain view
    window.ts               # zip hourly arrays, sort, slice 48h
    format.ts               # temperature, wind, percent, hour, place label
  types/
    weather.ts              # API types and domain types
  index.css                 # tokens, reset, .visually-hidden utility
```

Rules:

- `components/` never call `fetch` and never read `sessionStorage`.
- `services/` never import React.
- `lib/` functions are deterministic; "now" and timezone are arguments, not globals.
- `types/weather.ts` mirrors `API.md`; do not invent fields.

## 4. Data flow

```
SearchBar ──submit──▶ useWeather.search(query)
                          │
                          ├─ parseCoordinates(query) ──hit──▶ loadForecast(place)
                          │
                          └─ weatherApi.searchPlaces(query)
                                   │
                                   ├─ 0 results ──▶ error: location_not_found
                                   └─ 1..5 results ──▶ state: choosing
                                                          │
SearchResults ──select(place)──────────────────────────────┘
                          │
                          ▼
                  loadForecast(place)
                          │
                          ├─ cache.getView(wx key) ──hit──▶ view
                          └─ weatherApi.fetchForecast(place)
                                   │
                                   ▼
                            mapWeather(response)
                                   │
                                   ├─ zipHourly(response.hourly)
                                   ├─ buildWindow(points, now)
                                   ▼
                            WeatherView ──▶ CurrentWeather
                                        └─▶ HourlyTimeline ──▶ HourlyItem × 48
```

`useWeather` is the only place that owns the request lifecycle. `App` renders based on the discriminated-union state.

## 5. Domain model (`src/types/weather.ts`)

```ts
export type WeatherIcon =
  | "clear"
  | "partly-cloudy"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "showers"
  | "snow"
  | "thunder";

export interface Place {
  id: number;             // geocoding id, or a synthetic id for pasted coordinates
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  population?: number;
}

export interface WeatherPoint {
  epochMs: number;        // absolute UTC instant, from Unix seconds * 1000
  tempC: number | null;
  feelsLikeC: number | null;  // from `current.apparent_temperature`; null on hourly points
  windKmh: number | null;
  rainChance: number | null;  // null means unknown, not 0
  humidity: number | null;    // relative humidity, percent
  condition: string | null;   // label derived from the WMO code
  icon: WeatherIcon;
  isDay: boolean | null;
}

export interface WeatherView {
  place: Place;
  timezone: string;       // IANA zone from the forecast response
  current: WeatherPoint;
  currentIsEstimated: boolean;
  hours: WeatherPoint[];  // sorted, window only, max 48
  fetchedAt: number;      // epoch ms
  coverage: "full" | "partial";
}

export type WeatherErrorKind =
  | "location_not_found"
  | "rate_limited"
  | "network"
  | "server"
  | "invalid_response"
  | "invalid_coordinates"   // client-only: pasted lat,lon failed range validation
  | "aborted";

export interface WeatherError {
  kind: WeatherErrorKind;
  message: string;        // user-facing copy, from UX.md
}
```

## 6. State machine

```ts
type WeatherState =
  | { status: "idle" }
  | { status: "searching"; query: string; previous?: WeatherView }
  | { status: "choosing"; query: string; places: Place[]; previous?: WeatherView }
  | { status: "loading"; place: Place; previous?: WeatherView; refreshing?: true }
  | { status: "success"; view: WeatherView }
  | {
      status: "error";
      error: WeatherError;
      context: { kind: "search"; query: string } | { kind: "forecast"; place: Place };
      previous?: WeatherView;
    };
```

Transitions:

- `idle` → `searching` on submit. No request while idle.
- `searching` → `choosing` when geocoding returns at least one place; → `error(location_not_found)` when it returns none; → `loading` when the input parsed as coordinates.
- `choosing` → `loading` on selection; → `searching` on a new submit. **Never auto-pick a result**, even when only one is returned.
- `loading` → `success` or `error`, keeping `previous` when it exists.
- `error` → `searching` (retry a search) or `loading` (retry a forecast); the previous view stays visible if present.
- A failed refresh lands in `error` with `previous` set, so the last good data remains on screen.

Notes:

- `choosing` carries `previous` so a new search does not drop the card that is
  already on screen (`UX.md` §3.3).
- `loading.refreshing` is set only by the refresh action; the UI uses it to
  announce "Refreshing weather…" while keeping the current data visible.
- Invalid pasted coordinates go straight to `error(invalid_coordinates)`; there
  is no request, no `searching` state, and no retry action.

Use `useReducer` inside `useWeather`: there are now six states and enough transitions to justify it. Do not add a state library.

## 7. Request orchestration

```ts
async function runSearch(query: string, signal: AbortSignal) {
  if (looksLikeCoordinates(query)) {
    const coords = parseCoordinates(query);
    return coords
      ? ({ kind: "place", place: placeFromCoordinates(coords) } as const)
      : ({ kind: "invalid_coordinates" } as const);
  }

  const key = normalizeName(query);
  const cached = cache.getGeocode(key);
  const places = cached ?? (await weatherApi.searchPlaces(query, signal));
  if (!cached && places.length > 0) cache.setGeocode(key, places);

  return places.length > 0
    ? ({ kind: "choices", places } as const)
    : ({ kind: "not_found" } as const);
}

async function loadForecast(place: Place, opts: { force?: boolean; signal: AbortSignal }) {
  const key = forecastKey(place);
  if (!opts.force) {
    const cached = cache.getView(key);
    if (cached) return cached;
  }
  const response = await weatherApi.fetchForecast(place, opts.signal);
  const view = mapWeather(response, place, Date.now());
  cache.setView(key, view);
  return view;
}
```

Rules:

- Normalize the query with `trim` plus collapsed internal whitespace; inputs
  shorter than 2 characters do nothing and make no request.
- Abort the previous request when a new search, a new selection, or a refresh starts.
- Ignore `AbortError`; never show it to the user.
- Ignore late responses from superseded requests (compare request id or rely on abort).
- Cache the mapped view, not the raw response.
- Refresh calls `loadForecast(view.place, { force: true })`; it never re-runs geocoding.
- Retry a failed forecast with `force: true`; retry a failed search by re-running
  the same normalized query. `invalid_coordinates` is not retryable.

## 8. Zipping the hourly arrays

`hourly` is a set of parallel arrays, not a list of records. The only structural risk in the API.

```ts
function zipHourly(hourly: ForecastHourly | undefined): WeatherPoint[] {
  const times = hourly?.time;
  if (!Array.isArray(times)) return [];

  const at = <T>(arr: readonly T[] | undefined, i: number): T | null =>
    Array.isArray(arr) ? (arr[i] ?? null) : null;

  return times.flatMap((seconds, i) => {
    if (typeof seconds !== "number" || !Number.isFinite(seconds)) return [];
    const code = at(hourly?.weather_code, i);
    const isDay = at(hourly?.is_day, i);
    return [{
      epochMs: seconds * 1000,
      tempC: at(hourly?.temperature_2m, i),
      feelsLikeC: null, // the hourly request does not include `apparent_temperature`
      windKmh: at(hourly?.wind_speed_10m, i),
      rainChance: at(hourly?.precipitation_probability, i),
      humidity: at(hourly?.relative_humidity_2m, i),
      condition: describeWeather(code),
      icon: iconForWeather(code, isDay),
      isDay: isDay === null ? null : isDay === 1,
    }];
  });
}
```

- Index safety comes from `at`: a shorter array yields `null`, never `undefined`.
- A point with a valid time but no measurements is still rendered, showing `—`.
- Do not sort inside the zip; the API already returns ascending times, and §9 sorts explicitly.

## 9. The 48-hour window

Guaranteed behavior: `(now − 24h, now + 24h]`, at most 48 hourly points.

```ts
function buildWindow(points: WeatherPoint[], nowMs: number): WeatherPoint[] {
  const hourStart = Math.floor(nowMs / 3_600_000) * 3_600_000;
  const from = hourStart - 24 * 3_600_000;
  const to = hourStart + 24 * 3_600_000;

  const unique = [...new Map(points.map((p) => [p.epochMs, p])).values()]
    .sort((a, b) => a.epochMs - b.epochMs);

  return unique.filter((p) => p.epochMs > from && p.epochMs <= to);
}
```

- Compare hour buckets, not raw milliseconds. At 19:20 the "Now" bucket is 19:00; using raw `now` would shift the boundaries by minutes.
- Use `epochMs` for filtering; never compare formatted strings or local `Date` values.
- The "Now" marker is the last point with `epochMs <= hourStart`.
- `coverage` is `full` when the window contains exactly 48 points, otherwise `partial`.
- No corrective request exists: `past_days=1&forecast_days=2` always spans yesterday 00:00 to tomorrow 23:00 local time (see `API.md` §4).

## 10. Current conditions

1. Build a point from `response.current` when `time` and `temperature_2m` are numbers.
2. Otherwise use the hourly point closest to `nowMs` and set `currentIsEstimated = true`.
3. Only if neither exists does mapping fail. The service rejects that response first as `invalid_response` (see §12); `mapWeather` keeps a defensive guard so the UI never receives an empty view.
4. `current.time` can be up to 15 minutes behind `now` (`interval=900`); never treat that as stale.

## 11. Formatting and timezone

- All displayed times use `Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: view.timezone })`.
- Hour labels in the timeline: `HH:mm`; when the hour crosses midnight, prefix the weekday: `Tue 00:00`.
- "Updated at" uses the same formatter.
- Temperatures: `Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 })` + `" °C"`.
- Wind: one decimal when needed + `" km/h"`.
- Rain chance: integer + `"%"`; clamp `0..100`; `null` renders `—`.
- Feels-like: same formatter as temperature; humidity: integer + `"%"`; both render `—` when null.
- Place label: `name, admin1, country`, skipping empty parts and consecutive duplicates (so New York stays `New York, United States`, not `New York, New York, United States`).
- Never use `new Date().toLocaleString()` without an explicit timezone.
- If `timezone` is missing, fall back to the browser zone and mark `coverage: "partial"`.

## 12. HTTP layer

`weatherApi` exposes two functions:

```ts
searchPlaces(query: string, signal: AbortSignal): Promise<Place[]>
fetchForecast(place: Place, signal: AbortSignal): Promise<ForecastResponse>
```

Shared steps:

1. Build the URL with `URLSearchParams`.
2. `fetch` with `signal`, no custom headers.
3. If `!response.ok`, read `response.text()` and classify by status per `API.md` §8. Throw `WeatherApiError`.
4. Parse JSON in a `try/catch`; throw `invalid_response` on failure.
5. Validate the minimum shape:
   - geocoding: `results` may be absent → return `[]`, which the caller maps to `location_not_found`;
   - forecast: at least one usable hourly point or a usable `current`; otherwise `invalid_response`.
6. Return typed data. Mapping happens outside this module.

`WeatherApiError` carries `kind` and a development-only `detail`. User copy is selected in the UI layer.

## 13. Cache

`cache.ts` exposes:

```ts
cache.getGeocode(name): Place[] | null
cache.setGeocode(name, places): void
cache.getView(key): WeatherView | null
cache.setView(key, view): void
cache.clear(): void
```

- Geocoding TTL: 24 h. Key: `geo:v1:{name.trim().toLowerCase()}`.
- Forecast TTL: 10 min. Key: `wx:v1:{lat.toFixed(4)},{lon.toFixed(4)}`.
- Empty geocoding results are never cached, so a mistyped name is retried on the next search.
- Values: `{ savedAt: number, data }`. Expired entries are removed on read.
- Memory map first, `sessionStorage` as persistence.
- All storage calls are wrapped; failures are logged only in development.
- Cache is per-tab by design; acceptable for v1.
- Nothing is restored automatically on page load. A reload starts in `idle`; the cache only serves a repeated search for the same place.

## 14. UI composition

```
<header> title, tagline </header>
<SearchBar />
<main aria-busy={first load}>
  <div role="status" aria-live="polite">   // the only live region
    announcement (visually hidden)
    error banner + Retry
  </div>
  idle      -> EmptyState
  choosing  -> SearchResults (up to 5 buttons)
  loading   -> skeleton when there is no previous view; dimmed previous otherwise
  success   -> CurrentWeather + Attribution
  error     -> banner above the previous view when one exists
</main>
```

- `searching` and `loading` with a previous view keep it on screen, dimmed, and keep `Attribution` visible.
- `SearchResults` receives `places` and `onSelect`; it renders a labeled list of buttons with `{name}, {admin1}, {country}` and focuses its heading on arrival.
- `CurrentWeather` receives the `WeatherView`, a ref to its place heading, and the refresh control; `App` moves focus to the heading after a successful load, except when the load is a refresh (focus returns to the refresh button).
- The refresh button stays rendered while stale data is visible, so its disabled, `aria-busy`, and spinner states are not hidden during the request.
- `Attribution` is rendered whenever any weather data is visible, inside or directly under the data block.
- Keep the footer or the area directly under the data for attribution; do not hide it on mobile.

## 15. Styling

- CSS Modules per component plus `styles/tokens.css` for color, spacing, radius, and type scale.
- `styles/globals.css` provides the `.visually-hidden` utility used by the live region.
- Mobile-first; the timeline scrolls horizontally with `scroll-snap-type: x proximity`.
- Past hours use reduced opacity but must keep WCAG AA contrast for text.
- Respect `prefers-reduced-motion` for the loading animation and the auto-scroll.
- No CSS-in-JS dependency.

## 16. Configuration (`src/config.ts`)

```ts
export const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
export const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
export const ATTRIBUTION_URL = "https://open-meteo.com/";
export const LICENCE_URL = "https://open-meteo.com/en/licence";
export const CACHE_TTL_MS = 10 * 60 * 1000;
export const GEOCODE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const REQUEST_TIMEOUT_MS = 10_000;
export const WINDOW_HOURS = 24;
export const GEOCODING_COUNT = 5;
```

No environment variables and no secrets.

## 17. Accessibility architecture

- A single polite live region announces search, selection, loading, and error status; it must not contain the full 48-item timeline.
- The error banner and its Retry button sit inside that same region; errors are never announced through `role="alert"`.
- `SearchResults` is a `<ul>` of `<button>`s with an `<h2>` heading that receives focus on arrival.
- The place heading in `CurrentWeather` receives focus after a successful load.
- Timeline is a `<ul>` with `aria-label="Hourly weather, 48 hours"`; each item is an `<li>`.
- The scroll container is focusable (`tabIndex={0}`) with a visible focus ring and keyboard scrolling.
- Icons are `aria-hidden="true"`; the condition text is always rendered.
- Refresh uses `aria-busy`, stays disabled while any request is in flight, and has an accessible label that changes between "Refresh" and "Refreshing".

## 18. Out of bounds

Do not introduce: router, Redux/Zustand, React Query, Tailwind, chart libraries, date libraries, service workers, backend code, or an API key. If a need appears, record a decision in `DECISIONS.md` first.
