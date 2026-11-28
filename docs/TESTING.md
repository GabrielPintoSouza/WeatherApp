# Testing strategy

## 1. Tooling

Installed in Phase 2 of `ROADMAP.md`:

| Tool | Purpose |
| --- | --- |
| Vitest | Runner, assertions, fake timers |
| jsdom | DOM environment |
| `@testing-library/react` | Rendering and user interactions |
| `@testing-library/user-event` | Realistic typing/clicking |
| `@testing-library/jest-dom` | DOM matchers |
| MSW | Network mocking at the `fetch` boundary |

No E2E framework in v1. The surface is one page and the API is mocked; add Playwright only if a real-browser concern appears.

Installed: Vitest 5 (on Vite 8), Testing Library 16, MSW 3. MSW 3 names the
unhandled-request option `onUnhandledFrame` (not `onUnhandledRequest`).

## 2. Layout

```
src/
  test/
    setup.ts        # jest-dom, MSW lifecycle, cleanup
    server.ts       # setupServer(...handlers)
    handlers.ts     # default geocoding + forecast handlers, per-test overrides
  lib/
    coordinates.test.ts
    wmo.test.ts
    window.test.ts
    mapWeather.test.ts
    format.test.ts
  services/
    weatherApi.test.ts
    cache.test.ts
  hooks/
    useWeather.test.tsx
  components/
    SearchBar.test.tsx
    SearchResults.test.tsx
    CurrentWeather.test.tsx
    HourlyTimeline.test.tsx
    Attribution.test.tsx
  App.test.tsx
```

Co-locate tests with the unit they cover. Use `.test.ts` for pure logic and `.test.tsx` for components/hooks.

## 3. Determinism

- Set `TZ=UTC` in the Vitest config environment so accidental local-time formatting fails consistently.
- Freeze time in every test that depends on "now":

```ts
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-02T19:00:00Z"));
});
afterEach(() => vi.useRealTimers());
```

`2026-11-02T19:00:00Z` is `current.time` in both forecast fixtures, so the 48-hour window is exactly 48 points.

The UI timeout test fakes all timers and drives the form with `fireEvent` plus explicit timer advances: `userEvent` and `waitFor` polling cannot advance under Vitest's fake timers.

- Never use `Date.now()` inside assertions; use the frozen value.
- Reset the cache and MSW handlers between tests.

## 4. Fixtures

| File | Use |
| --- | --- |
| `fixtures/geocode-london.json` | Real capture, 5 results (UK, Canada, 3× US), includes `timezone` and `population` |
| `fixtures/geocode-empty.json` | Real capture, `200` with no `results` |
| `fixtures/forecast-london-3day.json` | Real capture, 72 hourly points, `Europe/London`, `current.time = 1793646000` |
| `fixtures/forecast-nyc-dst.json` | Real capture, `America/New_York`, 24 local hours per date across the DST change |
| `fixtures/forecast-truncated.json` | Derived from the London capture: 10 hourly points with `null` values in three fields |
| `fixtures/forecast-error-400.json` | Real `{"error":true,"reason":"Latitude must be in range…"}` body |

Fixtures are read at runtime by `src/test/fixtures.ts` with `node:fs` and
`process.cwd()`. Do not import them statically: `docs/` is outside the Docker
build context, so a JSON import would break `tsc -b` in the image build. See
[`fixtures/README.md`](./fixtures/README.md) before editing them.

No `429` fixture exists: the body and headers are documented in [`API.md`](./API.md) §8 from Open-Meteo's official rate-limiting guide, with no live limit forced. Mock `429` inline in MSW (the tests use `{ error: true, reason: "Rate limit exceeded" }`) and classify by status only — never by `reason`, `Retry-After`, or `X-RateLimit-*` headers.

## 5. What to test

### 5.1 Pure functions (`lib/`)

`coordinates.ts`

- [ ] Parses `"-25.43,-49.27"` into `{ latitude: -25.43, longitude: -49.27 }`.
- [ ] Accepts whitespace around the comma and a leading `+`.
- [ ] Rejects `"London"`, `"1,2,3"`, `""`, and `"abc,def"`.
- [ ] Rejects latitude outside `-90..90` and longitude outside `-180..180`.
- [ ] Rejects `NaN`/`Infinity` inputs.

`wmo.ts`

- [ ] Maps every documented code (0–3, 45, 48, 51–57, 61–67, 71–77, 80–86, 95–99) to a non-empty label and a known icon.
- [ ] Maps `null`, `undefined`, `-1`, and `100` to "Unknown conditions" and the `cloudy` icon.
- [ ] Returns `clear` at night for code 0 with `isDay = false`, and `partly-cloudy` for code 2 at night.
- [ ] Maps each icon family to a day and night glyph and falls back to the day glyph when `is_day` is null.
- [ ] Never throws for out-of-range input.

`window.ts`

- [ ] Zips parallel arrays into points using `time` as the index source.
- [ ] Returns `null` (never `undefined`) when a measurement array is shorter than `time`.
- [ ] Skips points whose `time` is not a finite number.
- [ ] Deduplicates overlapping timestamps by epoch.
- [ ] Sorts ascending by `epochMs`.
- [ ] Keeps `(hourStart − 24h, hourStart + 24h]`: the start boundary is excluded, the end boundary included.
- [ ] Uses the hour bucket: `now = 19:20` and `now = 19:59` produce the same window as `19:00`.
- [ ] Returns 48 points for the London fixture at the frozen time.
- [ ] Returns 48 unique, ascending points for the New York DST fixture.
- [ ] Returns fewer than 48 points when the data is short, without throwing.
- [ ] Yields an empty array for missing `hourly` without throwing.

`mapWeather.ts`

- [ ] Converts Unix seconds to milliseconds.
- [ ] Preserves `null` for missing measurements and never produces `NaN`.
- [ ] Keeps `rainChance: null` as `null`, not `0`.
- [ ] Builds the current point from `current` when `time` and `temperature_2m` are numbers.
- [ ] Falls back to the nearest hourly point and sets `currentIsEstimated` when `current` is missing.
- [ ] Sets `coverage: "partial"` when the window has fewer than 48 points.
- [ ] Uses `response.timezone`, falling back to the browser zone and `coverage: "partial"`.
- [ ] Carries the selected `Place` into the view unchanged.

`format.ts`

- [ ] Formats times in the supplied timezone, not the test process zone (use a zone far from UTC, e.g. `Pacific/Auckland`).
- [ ] Formats `10.8` as `11 °C` and handles `null` as `—`.
- [ ] Shows wind with one decimal only when needed.
- [ ] Formats `null` rain chance as `—`, and clamps `-5`/`140` to `0%`/`100%`.
- [ ] Adds a weekday prefix on midnight crossings (`Tue 00:00`).
- [ ] Formats an hour's accessible name with spoken degrees and unavailable wording.
- [ ] Builds the place label without duplicate segments (`New York, United States`).
- [ ] Formats population compactly and omits it when absent.

### 5.2 API client (`services/weatherApi.ts`) with MSW

Handlers live on two origins: `https://geocoding-api.open-meteo.com/v1/search` and `https://api.open-meteo.com/v1/forecast`.

Geocoding:

- [x] Builds the expected URL: `name`, `count=5`, `language=en`, `format=json`.
- [x] Encodes `"São Paulo"` and `"New York"` correctly.
- [x] `200` + `geocode-london.json` → 5 `Place` objects sorted as returned.
- [x] `200` + `geocode-empty.json` → `[]` (not an error).
- [x] `429` → `rate_limited`.
- [x] `500` → `server`.
- [x] Network rejection → `network`.
- [x] `200` + invalid JSON → `invalid_response`.
- [x] Abort signal → `aborted` (and no user-facing error).

Forecast:

- [x] Builds the expected URL with `current`, `hourly`, `past_days=1`, `forecast_days=2`, `timezone=auto`, `timeformat=unixtime`, and the three unit parameters.
- [x] Sends the selected latitude/longitude, not the place name.
- [x] `200` + `forecast-london-3day.json` → typed response.
- [x] `200` + `forecast-truncated.json` → typed response (short arrays are the mapper's problem).
- [x] `400` + `forecast-error-400.json` → `invalid_response`.
- [x] `429` → `rate_limited` and no automatic retry.
- [x] `500` → `server`.
- [x] Network rejection → `network`.
- [x] `200` + invalid JSON → `invalid_response`.
- [x] `200` + JSON without `hourly.time` and without `current` → `invalid_response`.
- [x] Timeout aborts after 10 s (fake timers).

### 5.3 Cache (`services/cache.ts`)

- [x] Geocoding entries survive within 24 h and expire after.
- [x] Forecast entries survive within 10 min and expire after.
- [x] Geocoding and forecast keys never collide.
- [x] Forecast key uses `toFixed(4)` coordinates.
- [x] Survives `sessionStorage` throwing (quota/private mode).
- [x] Does not store errors.
- [x] `clear()` empties both memory and storage.

### 5.4 Hook (`useWeather`)

- [x] `idle` makes no request.
- [x] Search transitions `idle → searching → choosing` with the fixture results.
- [x] Selecting a place transitions `choosing → loading → success` and exposes the place label.
- [x] Geocoding with no results transitions to `error` with `location_not_found`.
- [x] An empty geocoding result is not written to the cache.
- [x] A single geocoding result still moves to `choosing` and makes no forecast request.
- [x] A `lat,lon` search skips geocoding (assert the geocoding handler received no request).
- [x] Invalid coordinates produce a validation error without any request.
- [x] Cache hit on a repeated forecast skips `fetch`.
- [x] Refresh bypasses the forecast cache, issues one forecast request, and does not geocode again.
- [x] A second search aborts the first request; only the latest result is committed.
- [x] Failure after a success keeps the previous view and exposes the error.
- [x] `429` exposes `rate_limited` and does not retry automatically.
- [x] Unmount aborts the in-flight request.

### 5.5 Components

- [x] `SearchBar`: blank or 1-character submit does nothing; Enter submits; disabled while loading; label is associated.
- [x] `SearchResults`: renders one button per place with `name, admin1, country`; focus lands on the heading; `onSelect` receives the right place.
- [x] `CurrentWeather`: renders temperature, wind, rain chance, condition text, updated time in the location zone, and the estimated badge.
- [x] `CurrentWeather`: `null` values render `—`.
- [x] `CurrentWeather`: refresh calls the handler and exposes disabled, `aria-busy`, and the "Refreshing…" label.
- [x] `App`: refresh issues one forecast request, does not geocode, keeps stale data visible, announces the busy state, and returns focus to the button.
- [x] `HourlyTimeline`: renders 48 items, marks "Now", mutes past items, exposes one accessible name per item.
- [x] `HourlyTimeline`: renders a partial notice when coverage is partial.
- [x] `Attribution`: visible Open-Meteo link, licence link, and `rel="noreferrer"`.
- [x] `App`: idle empty state, choosing, success, and each error kind.
- [x] `App`: 400, 429, 500, network, invalid JSON, timeout, and invalid coordinates produce the specified copy and retry action; a 400 body is never displayed.
- [x] `App`: estimated badge and partial notice appear together for an incomplete response, with attribution still visible.
- [x] `App`: search, selection, and refresh work when `sessionStorage` throws on access.

### 5.6 Accessibility assertions

- [x] Every input has an accessible name.
- [x] Selection heading receives focus when the list appears.
- [x] Results heading receives focus after a successful load.
- [x] Status/error text is inside a live region.
- [x] Timeline is a labeled list and the scroll container is focusable.
- [x] Refresh button exposes `aria-busy` during a request.

Do not add an axe dependency in v1; the assertions above cover the intended behaviors. Revisit if component count grows.

## 6. Commands

```bash
npm test              # single run
npm run test:watch    # watch mode
npm run test:coverage # coverage report
```

These scripts exist since Phase 2.

## 7. Coverage expectations

Focus on behavior, not a global percentage. Target:

- `lib/coordinates.ts`, `lib/wmo.ts`, `lib/window.ts`, `lib/mapWeather.ts`, `lib/format.ts`: 100% of branches.
- `services/weatherApi.ts`, `services/cache.ts`: all error kinds and cache paths.
- `hooks/useWeather.ts`: every state transition.
- Components: states and accessible names, not snapshots.

No snapshot tests of full trees. No tests of implementation details (internal state names, CSS classes).

### Coverage review (2026-11-28)

`npm run test:coverage` passes 203 tests: statements 95.62% (437/457), branches 92.87% (326/351), functions 100% (96/96), lines 99.24% (393/396). All `lib/` modules reach 100% statements and branches; every documented error kind, cache path, and UI state is exercised. The remaining uncovered lines are defensive guards (pre-aborted signals, unreadable error bodies, impossible state transitions), not product states.

## 8. Rules

- Mock at the network boundary with MSW; do not mock `fetch` by hand per test.
- One behavior per test; Arrange–Act–Assert; no logic in assertions.
- Test names read as sentences: `renders 48 hours centered on now`.
- A bug fix includes a failing test first.
- Keep tests independent: reset cache, storage, timers, and handlers.
- If a fixture is regenerated, update tests that depend on its exact values.
