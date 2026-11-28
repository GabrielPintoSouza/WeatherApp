# Roadmap

Work top to bottom. Do not start a phase until the previous phase's definition of done is met. Each task is small enough for one commit.

## Phase 0 — Specification

- [x] Write `docs/README.md`, `PRD.md`, `API.md`, `ARCHITECTURE.md`, `UX.md`, `TESTING.md`, `ROADMAP.md`, `DECISIONS.md`.
- [x] Add fixtures and their provenance notes.
- [x] Update `AGENTS.md`.
- [x] Migrate the specification from Visual Crossing to Open-Meteo (ADR-010 through ADR-015).
- [x] Replace synthetic fixtures with real Open-Meteo captures.

**Done when:** the documents cross-reference each other and `AGENTS.md` links to them.

## Phase 1 — Scaffold and API spike

The provider uses two endpoints, so the spike must exercise both.

- [x] Scaffold Vite + React + TypeScript in the repository root. Keep `AGENTS.md`, `README.md`, and `docs/`.
- [x] Confirm npm is the package manager and only `package-lock.json` exists.
- [x] Enable TypeScript `strict` and `noUncheckedIndexedAccess`.
- [x] Add `npm run lint` (**oxlint**, the template default) and `npm run format` / `format:check` (Prettier) and make them pass.
- [x] **API spike:** from a browser console on the dev server, call geocoding for `London` and then forecast for `51.50853,-0.12574`. Confirm both are readable cross-origin and match the shapes in `API.md`. Record the result in `API.md` §11.
- [x] If CORS or the response shape differs, stop and update `API.md` before writing API code.
- [x] Update `AGENTS.md` status and commands.

**Done when:** `npm run dev` serves the default app, `npm run build` and `npm run lint` pass, and the spike result is recorded.

## Phase 1.5 — Containerization

- [x] Add a multi-stage `Dockerfile`: `deps` → `build` → `dev` / `runtime`.
- [x] Add `.dockerignore`, `docker-compose.yml` with the `dev` and `demo` profiles, and `.devcontainer/devcontainer.json`.
- [x] Serve the build with `nginx-unprivileged` on 8080, with SPA fallback, gzip, cache rules, and `/healthz`.
- [x] Add security headers and a CSP that allows only `'self'` plus the two Open-Meteo hosts, applied by nginx only.
- [x] Write `DEPLOYMENT.md` and ADR-016.
- [x] Build and run `--profile dev`; check hot reload on `127.0.0.1:5173`.
- [x] Build and run `--profile demo`; check `200`, `healthy`, cache headers, gzip, and no CSP violations in the browser console.
- [ ] Open the project in the dev container and run `npm run dev` there.

**Done when:** both profiles run on this machine, the demo container reports `healthy`, and the checklist in `DEPLOYMENT.md` §11 is complete.

## Phase 2 — Types, fixtures, and pure logic

- [x] Add `src/types/weather.ts` exactly as specified in `API.md` §7 and `ARCHITECTURE.md` §5.
- [x] Add `src/lib/coordinates.ts`, `src/lib/wmo.ts`, `src/lib/mapWeather.ts`, `src/lib/window.ts`, `src/lib/format.ts`.
- [x] Add `src/config.ts`.
- [x] Add Vitest + Testing Library + MSW and the `test`, `test:watch`, `test:coverage` scripts.
- [x] Write unit tests for `coordinates`, `wmo`, `window`, `mapWeather`, and `format` per `TESTING.md` §5.1.

**Done when:** pure logic is implemented and its tests pass with no React involved, including the full WMO table and the null-heavy truncated fixture.

## Phase 3 — API client and cache

- [x] Implement `src/services/weatherApi.ts` with `searchPlaces()` and `fetchForecast()`, shared URL building, timeout, abort, status classification, JSON parsing, and minimum-shape validation.
- [x] Implement `src/services/cache.ts` with the two tiers from `ARCHITECTURE.md` §13.
- [x] Add typed `WeatherApiError` with the kinds from `ARCHITECTURE.md` §5.
- [x] Write MSW tests for every error kind and cache path per `TESTING.md` §5.2–5.3.

**Done when:** all API and cache tests pass and no component imports `fetch` or `sessionStorage` directly.

## Phase 4 — State orchestration

- [x] Implement `useWeather` with the state machine in `ARCHITECTURE.md` §6, including `choosing`.
- [x] Implement request cancellation, cache bypass on refresh, coordinate input, and the "no auto-pick" rule.
- [x] Keep the last successful view on failure.
- [x] Write hook tests per `TESTING.md` §5.4.

**Done when:** the hook covers idle, searching, choosing, loading, success, error, refresh, and superseded-request cases with tests.

## Phase 5 — Search, selection, and current weather

- [x] Build `App`, `SearchBar`, `SearchResults`, `CurrentWeather`, `StatusMessage`, and `Attribution`.
- [x] Implement idle, searching, choosing, loading, success, and error layouts from `UX.md` §3.
- [x] Implement focus management for the selection heading and the results heading, plus the live region.
- [x] Add `SearchResults`, `CurrentWeather`, `SearchBar`, `Attribution`, and the `App` state tests.

**Done when:** a user can search a city, choose the right one, and see current conditions with visible attribution, with tests passing.

## Phase 6 — 48-hour timeline

- [x] Build `HourlyTimeline` and `HourlyItem`.
- [x] Render 48 items from the hook's window, mark "Now", mute past hours.
- [x] Auto-scroll to "Now" (respect `prefers-reduced-motion`).
- [x] Add timezone labels, midnight-crossing labels, and accessible names.
- [x] Show the partial-coverage notice.
- [x] Add timeline tests.

**Done when:** the timeline meets US-3 acceptance criteria and its tests pass.

## Phase 7 — Refresh, resilience, and polish

- [x] Wire refresh with `aria-busy`, disabled state, and stale-data retention; confirm it does not re-geocode.
- [x] Verify 429, 400, 500, network, invalid JSON, timeout, and invalid-coordinate behavior in the UI.
- [x] Responsive pass at 320 px, 768 px, and 1280 px.
- [x] Accessibility pass over `UX.md` §8.
- [x] Add the estimated-current badge and the partial-data notice.
- [x] Handle `sessionStorage` disabled.

**Done when:** every state in `UX.md` is reachable and behaves as specified, with no console errors.

## Phase 8 — Hardening and documentation

- [x] Full test run and coverage review of the critical modules (203 tests; 95.62% statements, 92.87% branches, 100% functions).
- [x] `npm run build`, `npm run lint`, `npm run format:check`, and `npm test` pass from a clean `npm ci`.
- [ ] Manual check: search, selection, coordinate input, refresh, unknown city, offline, throttled network, mobile width, keyboard only — owner-side, still pending.
- [x] Document the `429` contract from Open-Meteo's official rate-limiting guide in `API.md` §§8/11 and the fixtures table; do not force a live error.
- [x] Update `AGENTS.md` with the real structure and commands.
- [x] Sync docs with any behavior change; add decisions for anything that diverged (ADR-018).
- [x] Confirm attribution and the licence link are visible on every data screen.

**Done when:** the v1 definition of done in `PRD.md` §7 is fully checked. The manual checklist above, the Phase 1.5 dev-container run, and the container checks in `DEPLOYMENT.md` §11 are owner-side and still open.

## Global definition of done (per task)

- The change matches the relevant document; if not, the document is updated in the same change.
- `npm run lint` and the affected tests pass.
- No new dependency without a recorded reason.
- No `any`, no secrets, no `console.log` left behind.
- The UI remains usable with keyboard only.
