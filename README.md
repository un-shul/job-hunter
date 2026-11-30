# Job Hunter

A personal, local-first job-search tool. It finds every relevant newly posted software engineering job from employers' public ATS boards and free job feeds, ranks them with explainable rules, and tracks what you applied to. It uses no LLM, costs ₹0 to run, and keeps all data on your Mac.

- Design: [docs/architecture-proposal.md](docs/architecture-proposal.md)
- Decisions: [docs/adr/](docs/adr/)
- Source research, with links and what couldn't be verified: [docs/research/](docs/research/)

**Status:** Phase 1 (discovery) is done: 63 company boards on Greenhouse, Lever and Ashby, plus Himalayas, are polled on a schedule. Phase 2 has started. Every job is tagged by level (fits SDE-1, stretch, not stated, senior, internship) and by role family. By default the list shows SDE-1-level backend, frontend, full-stack, general SWE and data/ML/AI jobs posted in the last 30 days, newest posted first. Jobs posted 30–60 days ago are archived (one click away). Older ones are deleted automatically. Progress and decisions: [phase 1](docs/plans/phase-1-discovery.md), [phase 2](docs/plans/phase-2-search-and-ranking.md).

## Setup (macOS)

```sh
# 1. PostgreSQL 17, running as a background service bound to localhost
brew install postgresql@17
brew services start postgresql@17
/opt/homebrew/opt/postgresql@17/bin/createdb -h 127.0.0.1 jobhunter
/opt/homebrew/opt/postgresql@17/bin/createdb -h 127.0.0.1 jobhunter_test

# 2. Dependencies (Node 22.12+)
npm install

# 3. Load the verified company seed list (each board is checked against its live API)
npm run seed

# 4. Use it: builds the UI, then serves the app and runs the pollers
npm start
```

Open **http://127.0.0.1:4870**. Polling runs while the app is running. It catches up when you start it again after your Mac has been asleep or the app was closed.

- **Jobs** opens on *New since your last visit*, filtered to SDE-1-level software jobs in India or remote-open-to-India. Each job says why it got its level ('Title says "SDE II"', 'Asks for "3–6 years"'). Filters show what they hide: senior roles, internships, other roles and mismatched locations are counts you can click, never silently dropped.
- **Companies:** add any company by pasting its careers page, ATS board or a job link.
- **Sources:** when every board and feed last answered, what failed, and known blind spots.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Build the UI and run the app on http://127.0.0.1:4870 (daily use) |
| `npm run dev` | Development: server with auto-reload, plus the Vite UI on http://127.0.0.1:5173 |
| `npm run seed` | Import or refresh `apps/server/seed/companies.json`. Safe to re-run. |
| `npm run db:migrate` | Apply pending SQL migrations without starting the server |
| `npm test` | Unit and integration tests. Integration tests use the `jobhunter_test` database. |
| `npm run check` | Everything CI would run: typecheck, lint, format, architecture rules, tests |
| `npm run deps:check` | Architecture and layering rules only (dependency-cruiser) |
| `npm run format` | Apply Prettier |

## Layout

```
packages/core/            Domain: pure logic and zod contracts. No I/O, also used by the UI.
apps/server/
  src/main.ts             Composition root: wires everything together
  src/modules/<name>/     Feature modules, layered: <name>.controller / .jobs / .service / .repository
  src/platform/           Infrastructure: db + migrator, queue (pg-boss), HTTP server + guards, logger
  migrations/             Plain-SQL, forward-only migrations (NNNN_name.sql)
apps/web/                 React + Vite UI
docs/                     Architecture, ADRs, research
```

Layering is enforced, not just a convention. For example, a controller that imports a repository fails `npm run check` (see [ADR 0008](docs/adr/0008-layered-architecture.md)).

## Configuration

Everything has a local default. Override with environment variables:

| Variable | Default |
|---|---|
| `DATABASE_URL` | `postgres://127.0.0.1:5432/jobhunter` |
| `TEST_DATABASE_URL` | `postgres://127.0.0.1:5432/jobhunter_test` |
| `JOBHUNTER_PORT` | `4870` (API, bound to 127.0.0.1 only) |
| `JOBHUNTER_WEB_DEV_PORT` | `5173` |
| `JOBHUNTER_WORKERS` | `on` (`off` runs the API without background workers) |
| `LOG_LEVEL` | `info` |

## Adding a database migration

1. Add `apps/server/migrations/NNNN_short_name.sql`, using the next number.
2. Update the matching types in `apps/server/src/platform/db/schema.ts`.
3. Never edit a migration that has already been applied. The runner detects edits by checksum and refuses to start. Add a new migration instead.
