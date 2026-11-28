# Product requirements — WeatherApp v1

## 1. Problem and vision

People want a quick, trustworthy answer to "what is the weather like in this city right now, and how will the next 24 hours look?" without ads, accounts, or a map. WeatherApp is a client-side web app that turns a place name into current conditions and a 48-hour window centered on the current hour.

Data comes from [Open-Meteo](https://open-meteo.com/): forecast from `api.open-meteo.com` and place lookup from `geocoding-api.open-meteo.com`, both anonymous and keyless. Attribution is a product requirement and a licence condition, not an optional credit.

## 2. Target user

- Uses a desktop or mobile browser.
- Searches for a city by name, in English or with its native spelling.
- Cares about temperature, wind, chance of rain, and a plain-language condition.
- Does not want to create an account.

## 3. Scope — v1

### In scope

1. Location search by **place name**, with a selection list when several places match.
2. Direct coordinate input as `lat,lon` (e.g. `-25.43,-49.27`).
3. Current conditions for the selected location.
4. A timeline covering 24 hours before and 24 hours after the current hour.
5. Manual refresh of the current location.
6. Metric units only: °C, km/h, mm, %.
7. Visible Open-Meteo attribution and licence link.
8. Loading, empty, selecting, success, and error states.
9. Responsive layout and keyboard/screen-reader support.
10. Client-side caching to respect free-tier limits.

### Out of scope

- Backend, database, or server-side proxy.
- API key, account, or paid plan.
- Postal-code search: the geocoding API cannot resolve them (see `API.md` §3).
- User accounts, login, favorites, or history.
- Weather maps, radar, alerts, or charts.
- Geolocation of the user's current position.
- °F/°C toggle or other unit systems.
- Multi-language UI. The UI and docs are English.
- PWA/offline mode.
- Native apps.
- Commercial use. The free tier is non-commercial only; commercial use needs a paid plan and a backend (see `DECISIONS.md` ADR-011).

Anything not listed here is out of scope until this document changes.

## 4. User stories and acceptance criteria

### US-1 — Search for a place

As a user, I want to enter a place name and pick the right one.

Acceptance criteria:

- [ ] An input with a visible label and a submit button is present on first load.
- [ ] Submitting a blank or whitespace-only value does nothing and does not call the API.
- [ ] Inputs shorter than 2 characters are treated as blank.
- [ ] A valid search shows a busy state and then up to **5 matching places**, each labeled with name, region, and country.
- [ ] The selection list is operable by keyboard; selecting a place loads its weather.
- [ ] A search never silently picks a result; the user always confirms when at least one match exists.
- [ ] A name with accents (`São Paulo`, `München`) works; the label shows the name as returned by the API.
- [ ] Searching a new place replaces the previous result.
- [ ] A name with no matches shows the `location_not_found` message and keeps the previous result visible.
- [ ] Pasting a valid `lat,lon` pair skips the selection list and loads weather directly.
- [ ] Pasting malformed or out-of-range coordinates shows a validation message without an API call.

### US-2 — Current conditions

As a user, I want the current weather at a glance.

Acceptance criteria:

- [ ] The card shows temperature in °C, wind speed in km/h, chance of rain in %, and a text condition (e.g. "Partly cloudy").
- [ ] A matching icon is shown but is decorative; the text condition carries the meaning.
- [ ] The observation time is shown in the location's timezone, not the browser's.
- [ ] Values the API omits or reports as `null` are shown as "—"; the card never renders `undefined`, `NaN`, or `null`.
- [ ] An unknown WMO code renders "Unknown conditions" rather than breaking.
- [ ] An "Updated HH:mm" label reflects the fetch time.

### US-3 — 48-hour timeline

As a user, I want to see the hours around now, not just today.

Acceptance criteria:

- [ ] The timeline contains the hours in the interval `(now − 24h, now + 24h]`, aligned to hour buckets and using Unix timestamps.
- [ ] With complete API data the timeline renders 48 entries.
- [ ] Entries are sorted ascending by time and labeled in the location's timezone.
- [ ] The entry for the current hour is visually marked "Now".
- [ ] Hours before now are visually muted but remain readable.
- [ ] Each entry shows hour, icon, temperature, and chance of rain.
- [ ] An hour with `null` measurements still renders, with "—" for the missing value.
- [ ] Malformed hours are skipped; they never break the timeline.
- [ ] If fewer than 48 hours are available, the available hours render and an inline notice explains the gap.
- [ ] The timeline is horizontally scrollable on narrow screens and keyboard-scrollable.

### US-4 — Refresh

As a user, I want to update the weather for the current location.

Acceptance criteria:

- [ ] The refresh button is enabled only after a successful load and is disabled while a request is in flight.
- [ ] Refresh bypasses the forecast cache and issues a new forecast request; it does not re-run geocoding.
- [ ] On success, data and "Updated" time are replaced; the timeline re-centers on the new current hour.
- [ ] On failure, the last successful data stays visible and an inline error with a retry action appears.
- [ ] The button exposes `aria-busy` while loading.

### US-5 — Attribution and licence

As a user and as a condition of the free API, I can see where the data comes from.

Acceptance criteria:

- [ ] Every screen that displays weather data shows "Weather data by Open-Meteo.com" as a link to `https://open-meteo.com/`.
- [ ] A licence link to `https://open-meteo.com/en/licence` (CC BY 4.0) is visible next to it.
- [ ] The attribution is near the weather data, not hidden on a separate page.
- [ ] The links open in a new tab with `rel="noreferrer"`.

### US-6 — Errors

As a user, I want to understand what went wrong and what to do next.

Acceptance criteria:

- [ ] Errors are mapped to distinct messages: location not found, rate limited (HTTP 429), network failure, server error (5xx), invalid response, invalid coordinates.
- [ ] A retry action is offered for retryable errors (network, 429, 5xx, invalid response).
- [ ] The raw API error body is never shown to the user; it is logged in development only.
- [ ] The error message is announced through the single polite live region.

### US-7 — First load

As a first-time user, I see a useful empty state.

Acceptance criteria:

- [ ] No API request is made before the first search.
- [ ] The empty state explains what the app does and gives an example search.

### US-8 — Accessibility and responsiveness

- [ ] All interactive elements are reachable by keyboard in a logical order.
- [ ] Focus is visible at all times.
- [ ] The layout works at 320 px width and at desktop widths without horizontal page scroll.
- [ ] Color is never the only carrier of meaning.
- [ ] Motion is limited and respects `prefers-reduced-motion`.

## 5. Edge cases

| Case | Expected behavior |
| --- | --- |
| Name with a comma or accent | Encoded correctly; sent as the `name` query parameter |
| Several places share the name | Selection list with region and country; no auto-pick |
| No geocoding results (`200` without `results`) | `location_not_found` message, previous data kept |
| API returns 429 | `rate_limited` message, retry action, no automatic retry loop |
| API returns 400 (bad coordinates) | `invalid_response`; coordinates are validated before the request |
| Error body is JSON with a `reason` | Classified by status; `reason` never shown |
| `hourly` arrays of different lengths | Shorter arrays yield `null`, never `undefined` |
| `precipitation_probability` is `null` | Render `—`, never `0` |
| Unknown WMO `weather_code` | "Unknown conditions" with the cloudy icon |
| Response has fewer than 48 usable hours | Partial notice; whatever exists still renders |
| Response has no `current` block | Fall back to the hour closest to now and label it "Estimated" |
| Browser timezone differs from location timezone | All displayed times use the location timezone |
| DST change in the location | Window stays 48 epoch-based points; no duplicate or missing hour |
| `sessionStorage` unavailable or full | Cache silently disabled; app still works |
| Slow request | Aborted after 10 s with a retryable error |
| Duplicate submissions | Only the latest request may update state; older responses are discarded |

## 6. Non-functional requirements

- **Performance:** first meaningful render under 2 s on a normal connection; no chart or UI framework dependency; total JS kept small.
- **Reliability:** a failed refresh must not destroy the last good view.
- **Privacy:** no analytics, no accounts, no API key, no data sent anywhere except Open-Meteo.
- **Maintainability:** TypeScript strict mode; pure functions for mapping, zipping, slicing, and formatting; no `any`.
- **API etiquette:** cache geocoding for 24 h and forecast for 10 min, request only needed fields, never poll, handle 429 with a clear message.
- **Legal:** the project is non-commercial; attribution and the CC BY 4.0 licence link are always visible where weather data is shown.

## 7. Definition of done for v1

- [ ] All acceptance criteria above pass — manual browser/keyboard/offline/mobile checks remain owner-side.
- [x] `npm run build`, `npm run lint`, and `npm run format:check` pass (verified after a clean `npm ci` on 2026-11-28).
- [ ] The `demo` container serves the build on `127.0.0.1:8080`, reports healthy, and loads with no CSP violations.
- [x] Tests cover the 48-hour window logic, hourly zipping, WMO mapping, timezone formatting, API error mapping, cache behavior, and the main UI states (203 tests).
- [x] No secrets or API keys in the repository.
- [x] Attribution and licence link are visible in the UI, including when stale data stays on screen after an error.
- [x] `AGENTS.md` and these documents match the implemented app.
