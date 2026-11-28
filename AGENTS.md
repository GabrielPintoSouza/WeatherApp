# AGENTS.md

## Status

- **Phase 8 automated checks complete; owner-side manual checks pending.** React 19 + Vite 8 + TypeScript 7, npm, oxlint, Prettier, Vitest + Testing Library + MSW; 203 unit tests total.
- Search, selection, current conditions, attribution, the 48-hour timeline, manual refresh, and the error/resilience states are implemented. The `429` contract comes from Open-Meteo's official rate-limiting guide (ADR-018); no live error was forced.
- Phase 2 added `src/types/weather.ts`, `src/config.ts`, and the pure logic in `src/lib/`.
- Phase 3 added `src/services/weatherApi.ts` and `src/services/cache.ts`, covered by MSW tests.
- Phase 4 added `src/hooks/useWeather.ts` with the state machine, cancellation, refresh/retry, and coordinate validation.
- Phase 5 added `src/components/` and the `App` state layouts, with focus management and a single live region.
- Phase 6 added `HourlyTimeline`/`HourlyItem`, hour-bucket "Now" marking, reduced-motion-aware auto-scroll, accessible hour names, and the partial-coverage notice.
- Phase 7 wired the refresh button (`aria-busy`, disabled state, focus return, no re-geocoding), verified the UI error matrix, completed the responsive and accessibility passes, and covered estimated/partial data plus unavailable `sessionStorage`.
- Phase 8 reviewed coverage (95.62% statements, 92.87% branches, 100% functions), verified a clean `npm ci` plus build/lint/format:check/test, documented the `429`, and confirmed attribution on stale-data error screens. Browser/keyboard/offline/mobile and container checks remain owner-side.
- Specification is written and uses **Open-Meteo**. `README.md` describes the product; `docs/` is the source of truth for behavior.
- Docker is set up for development, demo, and the VS Code dev container (ADR-016). Building and running the images is the owner's step; the Phase 1.5 dev-container run is still an owner-side manual check; see `docs/DEPLOYMENT.md`.
- Verify files and scripts before running anything. Update this section when the structure changes.

## Documents map

Always read this file first. Load the rest on demand:

| Read | When |
| --- | --- |
| [`docs/PRD.md`](docs/PRD.md) | scope, user stories, acceptance criteria, definition of done |
| [`docs/API.md`](docs/API.md) | Open-Meteo endpoints, types, WMO codes, errors, cache, attribution |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | folders, state machine, 48-hour window, module boundaries |
| [`docs/UX.md`](docs/UX.md) | layout, states, copy, accessibility, responsive rules |
| [`docs/TESTING.md`](docs/TESTING.md) | Vitest/MSW setup, fixtures, required test cases |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | containers, profiles, ports, nginx, TLS, troubleshooting |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | next task and phase-level definition of done |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | rationale behind existing technical choices |
| [`docs/fixtures/README.md`](docs/fixtures/README.md) | fixture provenance and regeneration |
| [`docs/reports/2026-11-02-api-errors.md`](docs/reports/2026-11-02-api-errors.md) | why Visual Crossing was replaced |

`docs/README.md` is the full index.

## Stack (confirmed with owner)

- React + Vite web app in TypeScript, `strict` and `noUncheckedIndexedAccess` on.
- npm is the package manager. Use `package-lock.json`; do not introduce pnpm or yarn lockfiles.
- CSS Modules + CSS custom properties. No UI kit, no Tailwind, no CSS-in-JS.
- oxlint for linting, Prettier for formatting. There is no ESLint config; do not add one.
- No backend, no API key, no auth, no router, no state library, no date library.
- Metric units only. UI and docs in English.
- Docker packaging only: nginx serves `dist/`, there is no application server.

Do not add a dependency without a concrete need; record the reason in `docs/DECISIONS.md` when it changes the architecture.

## Commands

Verified on the host (Node 24, npm 11):

- `npm ci` — clean install from `package-lock.json` (used in the Phase 8 verification)
- `npm run dev` — Vite dev server on http://localhost:5173
- `npm run build` — `tsc -b && vite build` into `dist/`
- `npm run lint` — oxlint
- `npm run format` — Prettier write (all paths except those in `.prettierignore`)
- `npm run format:check` — Prettier check, used in review
- `npm run preview` — serve the production build locally
- `npm test` — Vitest single run
- `npm run test:watch` — Vitest watch mode
- `npm run test:coverage` — Vitest with the V8 coverage provider

Docker (run with `sudo` on this machine; see `DEPLOYMENT.md`):

- `sudo docker compose --profile dev up --build` — hot reload on 5173
- `sudo docker compose --profile demo up --build -d` — nginx on 8080
- `sudo docker compose --profile demo ps` — container health
- `sudo docker compose --profile demo down` — stop and remove

`docs/` and `*.md` are excluded from Prettier: the spec uses wide tables that would be reflowed.

## Docker gotchas

- Ports are published to `127.0.0.1` only. Change the binding deliberately, never by accident.
- The `dev` service binds the host directory over `/app`; the anonymous volume on `/app/node_modules` is what keeps the installed dependencies alive. Do not remove it.
- The container runs as `node` (uid 1000) to match the host user, so no `root`-owned files appear in the working tree.
- The CSP is served by nginx only, never by Vite. Editing it requires rebuilding the `runtime` stage.
- `add_header` inside a `location` block discards every inherited `add_header`. Caching uses `expires` for that reason; keep security headers in `nginx/security-headers.conf`.
- The image speaks HTTP on 8080. TLS belongs to a host-side reverse proxy.
- Do not pass secrets or `.env` files as build arguments; anything `VITE_*` becomes public.

## Layout on disk

```
index.html            package.json         package-lock.json
vite.config.ts        vitest.config.ts     tsconfig*.json
.oxlintrc.json        .prettierrc          .prettierignore      .gitignore
Dockerfile            .dockerignore        docker-compose.yml
nginx/default.conf    nginx/security-headers.conf
.devcontainer/devcontainer.json
src/main.tsx          src/App.tsx          src/App.module.css
src/index.css         src/config.ts        src/types/weather.ts
src/lib/coordinates.ts  src/lib/wmo.ts     src/lib/window.ts
src/lib/mapWeather.ts   src/lib/format.ts
src/services/weatherApi.ts  src/services/cache.ts
src/hooks/useWeather.ts  src/hooks/useWeather.test.tsx
src/components/SearchBar.tsx         src/components/SearchBar.module.css
src/components/SearchResults.tsx     src/components/SearchResults.module.css
src/components/CurrentWeather.tsx    src/components/CurrentWeather.module.css
src/components/HourlyTimeline.tsx    src/components/HourlyTimeline.module.css
src/components/HourlyItem.tsx        src/components/HourlyItem.module.css
src/components/StatusMessage.tsx     src/components/StatusMessage.module.css
src/components/Attribution.tsx       src/components/Attribution.module.css
src/components/*.test.tsx            src/App.test.tsx
src/lib/*.test.ts       src/services/*.test.ts
src/test/{fixtures,handlers,server,setup}.ts
public/favicon.svg
docs/                 (specification, not shipped in the image)
```

Tests read `docs/fixtures/` with `node:fs` at runtime (see `src/test/fixtures.ts`).
Do not import those JSON files statically: `docs/` is outside the Docker build
context, so a JSON import would break `tsc -b` in the image build.

## Working rules

1. Follow `docs/PRD.md` and `docs/UX.md`. If implementation must diverge, update the document in the same change.
2. Keep pure logic in `src/lib/` and `src/services/`; components do not fetch or touch storage.
3. Use Unix seconds from the API (`time`) for all comparisons; multiply by 1000 at the mapping boundary. Display with the location's `timezone`.
4. Add a test with every behavior change once the runner exists. Bugs get a failing test first.
5. Leave no `any`, no secrets, and no `console.log`.
6. Never request, display, or store an API key. The API is anonymous.
7. Open-Meteo attribution ("Weather data by Open-Meteo.com") and the CC BY 4.0 licence link must be visible wherever weather data is shown.
8. Cache geocoding for 24 h and forecast for 10 min; never cache or auto-retry errors in a loop.
9. Never auto-pick a geocoding result. The user always confirms the place.
10. The project is non-commercial. Do not design for a paid plan or a key-based endpoint.

## Open-Meteo gotchas

- **Two requests per search:** geocoding for coordinates, then forecast for weather. The forecast endpoint cannot resolve names.
- **No results is HTTP 200** with only `generationtime_ms`. Check for a missing `results` array; do not treat it as a server error.
- **No postal-code search.** `10115` resolves to New York. Accept `lat,lon` instead.
- **`hourly` is a set of parallel arrays**, not records. Always index against `hourly.time` and guard shorter arrays.
- **`weather_code` is a WMO number**, not text. Map it in `src/lib/wmo.ts`; use `is_day` only for the glyph.
- **`null` is not `0`.** `precipitation_probability: null` means unknown and must render `—`.
- **Errors are JSON** `{error:true, reason:"…"}`; classify by HTTP status and never show `reason` to the user. A `400` body was captured; the `429` body was not.
- **CORS is open** (`access-control-allow-origin: *`) on both hosts.
- **Free tier is non-commercial**, 10,000 calls/day, 5,000/hour, 600/minute.
- Coordinates in the response are grid-snapped; do not use them as cache keys.
- `past_days=1&forecast_days=2` is resolved in the location's timezone, so no corrective request is needed.

## Fixture gotchas

- All fixtures are real captures except `docs/fixtures/forecast-truncated.json`, which is derived and documented in the fixtures README.
- Forecast fixtures were captured on 2026-11-02 and are centered on `2026-11-02T19:00:00Z`. Freeze time in tests that use them.
- Freezing at that instant yields exactly 48 points in the window for both the London and New York fixtures.
- There is no `429` fixture. Mock it inline in MSW.

## Definition of done per task

- Matches the relevant document.
- `npm run lint` and affected tests pass.
- Keyboard accessible; no new console errors.
- Docs updated if behavior, commands, or structure changed.
