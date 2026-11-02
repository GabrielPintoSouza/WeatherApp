# AGENTS.md

## Status
- Greenfield repository: only `.git` exists — no commits, `package.json`, source, or tooling yet.
- Do not assume scripts, tests, or structure exist. Verify before running anything, and update this file when scaffolding lands.

## Intended stack (confirmed with owner)
- React + Vite web app in TypeScript.
- npm is the package manager. Use `package-lock.json`; do not introduce pnpm or yarn lockfiles.

## Scaffolding gotcha
- `npm create vite@latest . -- --template react-ts` will prompt because this directory is not empty (it contains this file). Choose "Ignore files and continue" so `AGENTS.md` is preserved.

## Commands (once scaffolded)
- `npm run dev` — start Vite dev server
- `npm run build` — production build (also runs `tsc`)
- `npm test` — only after a test runner (e.g. Vitest) is explicitly added
