# WeatherApp documentation

This directory is the specification for the WeatherApp web client. Documents are written in English, matching the UI and code. `AGENTS.md` at the repository root is the always-loaded entry point; everything here is loaded on demand.

## Read this first

| Document | Read it when you are... |
| --- | --- |
| [`PRD.md`](./PRD.md) | deciding what to build, writing acceptance criteria, or checking scope |
| [`API.md`](./API.md) | touching the Open-Meteo integration, types, WMO codes, caching, errors, or attribution |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | creating files, choosing state, or implementing the 48-hour window |
| [`UX.md`](./UX.md) | building screens, components, copy, states, or accessibility |
| [`TESTING.md`](./TESTING.md) | adding tests, fixtures, or a test runner |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | building, running, or publishing the containers |
| [`ROADMAP.md`](./ROADMAP.md) | picking the next task or checking whether a phase is done |
| [`DECISIONS.md`](./DECISIONS.md) | questioning an existing technical choice |
| [`fixtures/README.md`](./fixtures/README.md) | using or regenerating API fixtures |
| [`reports/2026-11-02-api-errors.md`](./reports/2026-11-02-api-errors.md) | understanding why Visual Crossing was replaced |

## Rules

- These documents are the source of truth. If implementation and docs disagree, fix the docs in the same change or open a decision entry.
- Do not duplicate the API documentation that Open-Meteo already publishes. This directory records only the fields and behaviors the app depends on, plus links to the official source.
- Every document must stay short enough to read in one pass. Prefer tables and checklists over prose.
- When a phase in `ROADMAP.md` lands, tick its boxes and update `AGENTS.md` if commands or structure changed.
- The provider is Open-Meteo. Any remaining mention of Visual Crossing is historical and belongs in `reports/`.
