# 0006: Tooling

**Status:** Accepted (2026-11-29)

## Decisions

| Concern | Choice | Why | Rejected |
|---|---|---|---|
| Package manager | **npm workspaces** | Already installed with Node 22 and needs no global tooling. pnpm through corepack is broken on this machine, because pnpm 12 ships `.mjs` entry files that corepack 0.34 can't load. npm hoists packages, so a dependency-cruiser rule bans importing packages a module hasn't declared. | pnpm: preferable in principle, but an extra tool with a broken bootstrap here |
| Running TypeScript | **tsx** in development and for local use. The web app is built with Vite. | No compile step for the server. Works across symlinked workspace packages. | Node's built-in type stripping, which has caveats inside `node_modules` |
| Type checking | `tsc --noEmit` per package | | |
| Database access | **Kysely** plus **plain-SQL migrations** run by a small runner of our own | SQL stays the source of truth with little magic. The runner (one table, checksums, an advisory lock, one transaction per file) is small enough to own and read. | Drizzle (1.0 still a release candidate), Prisma (mid-transition from 7 to 8), node-pg-migrate and dbmate (extra tools for something we can do in about 80 lines) |
| Tests | **Vitest**. Database tests run against a local `jobhunter_test` database. | | Jest |
| Lint and format | ESLint with typescript-eslint (type-aware rules such as `no-floating-promises`) and Prettier | | Biome: not yet fully at parity on type-aware rules |
| Boundaries | dependency-cruiser | Enforces what `core` and `web` may import | |
| Secrets | Deferred | Nothing in Phase 0 needs a secret. `@napi-rs/keyring` (macOS Keychain) arrives with the first API key, in Phase 3 (Adzuna or Jooble). | keytar (archived) |

## Version policy

- Exact versions are pinned through `package-lock.json`.
- Major versions are upgraded deliberately, one at a time.
