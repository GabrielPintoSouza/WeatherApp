# Decisions

Short ADR log. Newest entries go at the top. A decision that changes behavior must also update the affected spec document.

## ADR-018 — 429 contract from documentation, no forced capture

- **Date:** 2026-11-28
- **Status:** Accepted
- **Context:** `ROADMAP.md` Phase 8 asked for a captured `429` body and `Retry-After` behavior. Open-Meteo's official rate-limiting guide documents quota rejections (JSON `reason` naming the minute, hour, or day window, plus `Retry-After` and `X-RateLimit-*` headers) and concurrency rejections (`Too many concurrent requests`, without `Retry-After`). Forcing a live limit would abuse a shared free-tier IP and would not yield a stable fixture. The old UI copy, "Try again in a minute.", was inaccurate for hourly/daily and concurrency rejections.
- **Decision:** Document the `429` contract from the official guide in `API.md` §§8/11 and the fixtures README; keep no `429` fixture and keep mocking it inline in MSW. Classify by HTTP status only, never show `reason` or quota headers, and never auto-retry. Do not consume `Retry-After` in v1: the manual Retry button just sends a new request. Change the `rate_limited` copy to "Open-Meteo is limiting requests right now. Try again shortly."
- **Consequences:** The specification reflects official behavior rather than a local capture, and no rate limit was forced. Retry behaves the same for minute, hour, day, and concurrency rejections. A future auto-retry implementation must honor `Retry-After`, record a new decision, and add tests.

## ADR-017 — Feels-like and humidity in the domain model

- **Date:** 2026-11-15
- **Status:** Accepted
- **Context:** `UX.md` §3.4 requires the current card to show feels-like temperature and humidity when the API provides them. The forecast request already asks for `apparent_temperature` and `relative_humidity_2m`, but `WeatherPoint` did not carry them, so `mapWeather` discarded the values. A second `currentDetails` shape on `WeatherView` would have duplicated the measurement model for no gain.
- **Decision:** Add `feelsLikeC: number | null` and `humidity: number | null` to `WeatherPoint`. `mapWeather` fills both from `response.current`. `zipHourly` fills `humidity` from `hourly.relative_humidity_2m` and leaves `feelsLikeC` null, because the hourly request does not ask for `apparent_temperature`; an estimated current therefore shows `—` for feels-like.
- **Consequences:** Every hourly point carries two extra nullable fields. Asking for hourly feels-like later is a one-line change in `weatherApi.ts` plus the zip. Missing values render `—`, consistent with the rest of the model, instead of breaking the layout.

## ADR-016 — Docker for development, demo, and dev container

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** The developer machine, the VS Code environment, and the demo server must run the same Node and server versions. The app is a static bundle, so this is packaging, not a new tier.
- **Decision:**
  - Multi-stage `Dockerfile`: `node:24-alpine` for `deps`/`build`/`dev`, `nginxinc/nginx-unprivileged:1.31-alpine` for `runtime`.
  - `docker compose` profiles: `dev` (Vite, port 5173) and `demo` (nginx, port 8080). Both publish to `127.0.0.1` only.
  - Security headers and the CSP live in `nginx/security-headers.conf` and are applied only by nginx; the Vite dev server stays free of CSP so HMR works.
  - No CI and no registry: the image is published manually (`docker save` / `docker load` or a repository copy).
  - `.devcontainer/devcontainer.json` reuses the `dev` stage with `remoteUser: node`.
- **Consequences:**
  - Containerization does **not** reopen ADR-001: nginx serves static files, there is no application server, no proxy to Open-Meteo, and no secret in the image.
  - The demo URL carries `:8080`, a direct consequence of running nginx as a non-root user. TLS terminates in a host-side reverse proxy.
  - The dev service needs an anonymous volume on `/app/node_modules`; without it the bind mount hides the installed dependencies.
  - `VITE_*` variables, if ever introduced, are public. Nothing secret may be passed as a build argument.
  - Builds run with `sudo` on this machine until the user joins the `docker` group, so the layer cache is root-owned.

## ADR-015 — Two-tier cache: 24 h geocoding, 10 min forecast

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** Every search now costs two calls. Place names rarely change coordinates; weather changes hourly. Open-Meteo sends `cache-control: max-age=86400` on geocoding and nothing cacheable on forecast.
- **Decision:** Cache geocoding results for 24 hours keyed by the normalized name, and forecast views for 10 minutes keyed by coordinates at 4 decimal places. Refresh bypasses only the forecast cache.
- **Consequences:** Repeated searches and re-selecting the same place are nearly free. A renamed or new place may take up to a day to appear for the same query. Do not key the forecast cache on the response `latitude`/`longitude`, which are grid-snapped.

## ADR-014 — WMO codes translated in the client

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** Open-Meteo returns a numeric `weather_code` (WMO) instead of a human-readable condition string.
- **Decision:** Keep a single table in `src/lib/wmo.ts` mapping code to label and icon, plus `is_day` for the glyph. The label is the accessible source of truth; icons stay decorative. Unknown codes render "Unknown conditions" with the cloudy icon.
- **Consequences:** The app owns 28 mappings and their copy. A table test is mandatory. Wording is English-only, consistent with ADR-009.

## ADR-013 — No postal-code search; accept `lat,lon` instead

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** Open-Meteo geocoding cannot search by postal code: `10115` resolves to New York, and `London,UK` returns no results. Supporting postcodes would require a second geocoding provider.
- **Decision:** Search by place name only, and accept a pasted `lat,lon` pair as an exact alternative. Coordinates are validated client-side and sent directly to the forecast endpoint.
- **Consequences:** Users who only know a postcode cannot search in v1. This removes one API dependency and the ambiguity of postal-code formats.

## ADR-012 — Explicit place selection, never auto-pick

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** Common names are ambiguous: `London` returns the UK, Canada, and three US cities; even `Curitiba` returns a second match in Mexico. The forecast endpoint needs coordinates, so the app must resolve the name first.
- **Decision:** Request up to 5 geocoding results and require the user to choose one. Keep the selection list keyboard accessible and never select automatically, even when only one result is returned.
- **Consequences:** Every text search costs two interactions, but the result cannot silently be the wrong city. The hook gains a `choosing` state.

## ADR-011 — Non-commercial use of the Open-Meteo free tier

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** The free tier is limited to non-commercial use under CC BY 4.0, with limits of 10,000 calls/day, 5,000/hour, and 600/minute. This project is a portfolio/study app.
- **Decision:** Use the free tier without a key and treat the project as non-commercial. Display "Weather data by Open-Meteo.com" and a CC BY 4.0 licence link wherever weather data appears.
- **Consequences:** Commercial use would require a paid plan on `customer-api.open-meteo.com`, whose key cannot be hidden in a static client build — that would reopen ADR-001 and require a backend. This limitation is recorded in the PRD.

## ADR-010 — Open-Meteo replaces Visual Crossing (supersedes ADR-002)

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** The anonymous Visual Crossing endpoint returned `HTTP 429 Maximum daily cost exceeded` for every gzip-compliant request, including a single `current`-only call and a second valid location. The limit is tied to the shared public IP, has no reset header, and made real fixture capture impossible. See [`reports/2026-11-02-api-errors.md`](./reports/2026-11-02-api-errors.md).
- **Decision:** Use Open-Meteo for both geocoding and forecast. Two anonymous, CORS-enabled endpoints, no key, JSON errors, 72 hourly points per request, and documented free-tier quotas.
- **Consequences:**
  - Condition text must be derived from WMO codes (ADR-014).
  - Search becomes a two-step flow (ADR-012).
  - The date-range calculation and the corrective request disappear: `past_days`/`forecast_days` are resolved in the location's timezone by the server.
  - Error handling switches from plain text to JSON, classified by status.
  - The gzip requirement is gone; browsers and CLI both work normally.
  - Commercial use is no longer silent: it requires a paid plan (ADR-011).

## ADR-009 — English-only documentation and UI

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** The repository, README, and API are English; mixing languages increases translation drift for an AI-driven workflow.
- **Decision:** Docs, code identifiers, commit messages, and UI copy are English. No i18n layer in v1.
- **Consequences:** User-facing copy is centralized only when reuse justifies it. A future localization effort gets its own decision.

## ADR-008 — Emoji icons for v1

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** The app needs condition icons but has no design assets or icon dependency.
- **Decision:** Use a small emoji mapping in `lib/wmo.ts`. The text condition is always rendered; icons are decorative.
- **Consequences:** Visual polish is limited and platform emoji differ. Replacing emoji with inline SVG is a contained change.

## ADR-007 — CSS Modules, no UI kit

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** One page, a handful of components, and a strong preference for a small dependency surface.
- **Decision:** CSS Modules plus `styles/tokens.css`. No Tailwind, no component library, no CSS-in-JS.
- **Consequences:** More manual CSS, but no build coupling and no design-system lock-in.

## ADR-006 — `sessionStorage` cache with a 10-minute TTL

- **Date:** 2026-11-02
- **Status:** Accepted — refined by ADR-015
- **Context:** Repeat requests are wasteful and free-tier quotas should be respected.
- **Decision:** Cache successful parsed forecast views in memory and `sessionStorage` for 10 minutes. Errors are never cached.
- **Consequences:** A tab keeps its data across reloads; other tabs do not share it. Storage failures disable persistence silently. Geocoding got its own 24-hour tier in ADR-015.

## ADR-005 — No state management library

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** The app has one data source and a small number of transitions.
- **Decision:** A discriminated-union state in `useWeather`, using `useReducer`. No Redux, Zustand, or React Query.
- **Consequences:** Request lifecycle logic lives in one hook and is unit-tested there. Revisit only if multiple data sources or cross-page state appear.

## ADR-004 — `past_days=1&forecast_days=2`, hour-bucket 48-hour window

- **Date:** 2026-11-02
- **Status:** Accepted — revised for Open-Meteo (was: browser-computed 3-day range with a corrective request)
- **Context:** The product needs 24 hours before and after now. Open-Meteo resolves relative day ranges in the location's timezone, so the client no longer needs the calendar date or a follow-up request.
- **Decision:** Request `past_days=1&forecast_days=2` with `timezone=auto&timeformat=unixtime`, then filter `(hourStart − 24h, hourStart + 24h]` where `hourStart` is `now` floored to the hour. Coverage is `full` when 48 points remain.
- **Consequences:** Exactly one forecast request per load, no timezone or date-line edge cases, and no string date comparison. The response always contains 72 points, so 24 are discarded client-side.

## ADR-003 — Metric units only

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** A unit toggle adds state, formatting branches, persistence, and tests for no core benefit in v1.
- **Decision:** Request `temperature_unit=celsius`, `wind_speed_unit=kmh`, `precipitation_unit=mm`; display °C, km/h, mm, %. No toggle.
- **Consequences:** Users who expect °F are not served in v1. A toggle is a future feature with its own decision.

## ADR-002 — Visual Crossing anonymous API

- **Date:** 2026-11-02
- **Status:** **Superseded by ADR-010**
- **Context:** The project owner initially selected the free, no-key Visual Crossing Timeline API.
- **Decision:** Call the Timeline API directly from the browser with no key, respecting gzip, caching, attribution, and 429 behavior.
- **Consequences:** Usage was limited per shared public IP and the daily budget was already exhausted, making the provider unusable for development. Replaced by Open-Meteo.

## ADR-001 — Client-only architecture

- **Date:** 2026-11-02
- **Status:** Accepted
- **Context:** No secrets are required and the data is public; a backend would add deployment and maintenance for little gain.
- **Decision:** No backend, no proxy, no database. React + Vite static build.
- **Consequences:** The app depends on the API's CORS support. Both Open-Meteo hosts returned `access-control-allow-origin: *` (verified 2026-11-02), so the decision holds. A commercial plan would break it, because its key cannot be shipped in a static bundle.
