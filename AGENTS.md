# AGENTS.md

## Status

- Specification is written and uses **Open-Meteo**; the app is **not scaffolded** yet (no `package.json`, `src/`, or tooling).
- `README.md` describes the product; `docs/` is the source of truth for behavior.
- Verify files and scripts before running anything. Update this section as soon as scaffolding lands.

## Documents map

Always read this file first. Load the rest on demand:

| Read | When |
| --- | --- |
| [`docs/PRD.md`](docs/PRD.md) | scope, user stories, acceptance criteria, definition of done |
| [`docs/API.md`](docs/API.md) | Open-Meteo endpoints, types, WMO codes, errors, cache, attribution |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | folders, state machine, 48-hour window, module boundaries |
| [`docs/UX.md`](docs/UX.md) | layout, states, copy, accessibility, responsive rules |
| [`docs/TESTING.md`](docs/TESTING.md) | Vitest/MSW setup, fixtures, required test cases |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | next task and phase-level definition of done |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | rationale behind existing technical choices |
| [`docs/fixtures/README.md`](docs/fixtures/README.md) | fixture provenance and regeneration |
| [`docs/reports/2026-11-02-api-errors.md`](docs/reports/2026-11-02-api-errors.md) | why Visual Crossing was replaced |

`docs/README.md` is the full index.

## Intended stack (confirmed with owner)

- React + Vite web app in TypeScript, strict mode.
- npm is the package manager. Use `package-lock.json`; do not introduce pnpm or yarn lockfiles.
- CSS Modules + CSS custom properties. No UI kit, no Tailwind, no CSS-in-JS.
- No backend, no API key, no auth, no router, no state library, no date library.
- Metric units only. UI and docs in English.

Do not add a dependency without a concrete need; record the reason in `docs/DECISIONS.md` when it changes the architecture.

## Scaffolding gotcha

- `npm create vite@latest . -- --template react-ts` will prompt because this directory is not empty (it contains `AGENTS.md`, `README.md`, and `docs/`). Choose **"Ignore files and continue"** so the documentation is preserved.
- After scaffolding, delete the template's demo content, keep `docs/`, and update this file.

## Commands

Not available until Phase 1 of the roadmap. Do not assume they exist.

Once scaffolded:

- `npm run dev` — start Vite dev server
- `npm run build` — production build (runs `tsc` too)
- `npm run lint` — ESLint
- `npm run format` — Prettier
- `npm test` — Vitest single run (added in Phase 2)
- `npm run test:watch` — Vitest watch mode
- `npm run test:coverage` — coverage report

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
