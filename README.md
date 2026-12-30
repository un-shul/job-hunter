# Job Hunter

A personal, local-first job-search tool. It finds every relevant newly posted software engineering job from employers' public ATS boards and free job feeds, ranks them with explainable rules, and tracks what you applied to. It uses no LLM, costs ₹0 to run, and keeps all data on your Mac.

- Design: [docs/architecture-proposal.md](docs/architecture-proposal.md)
- Decisions: [docs/adr/](docs/adr/)
- Source research, with links and what couldn't be verified: [docs/research/](docs/research/)

**Status:** Phase 1 (discovery) is done: 63 company boards on Greenhouse, Lever and Ashby are polled hourly, plus Himalayas and, with a free key, Adzuna India. Phase 2 has started. Every job is tagged by level (fits SDE-1, stretch, not stated, senior, internship) and by role family. By default the list shows SDE-1-level backend, frontend, full-stack, general SWE and data/ML/AI jobs posted in the last 30 days, newest posted first. Jobs posted 30–60 days ago are archived (one click away). Older ones are deleted automatically. Progress and decisions: [phase 1](docs/plans/phase-1-discovery.md), [phase 2](docs/plans/phase-2-search-and-ranking.md).

## Setup on a Mac

On a new Mac, from a terminal:

```sh
git clone https://github.com/un-shul/job-hunter.git
cd job-hunter
./scripts/setup-mac.sh          # Postgres, Node, databases, dependencies, .env, company list. Safe to re-run.
./scripts/autostart-mac.sh install   # run in the background from now on, and at every login
```

The only prerequisite is [Homebrew](https://brew.sh). A new Mac starts with an empty database and fills it on the first polls, within minutes: nothing needs copying from another machine.

**Adzuna India (optional, recommended).** It adds jobs from Indian employers the app can't poll directly. Register for a free key at [developer.adzuna.com](https://developer.adzuna.com), no card needed. Put both values in `.env` (created from `.env.example` by the setup script), then restart: `./scripts/autostart-mac.sh install` again, or stop and rerun `npm start`. The log shows `Adzuna India: on`.

**Running it yourself instead:** `npm start`. `./scripts/autostart-mac.sh status` says whether the background app is running, and `uninstall` removes it. Logs: `~/Library/Logs/jobhunter.log`.

Open **http://127.0.0.1:4870**. Company boards are polled every hour and Adzuna every 3 hours, while the app runs and the Mac is awake. After sleep or a restart it catches up on its own.

- **Jobs** starts with **Looking for**: one or more levels (SDE-1, SDE-2, senior) and one or more kinds of role (any software, backend, frontend, mobile, DevOps, AI/ML, and more). It ranks and filters for that. The default is SDE-1 in any software role: jobs in India or remote-open-to-India, posted in the last 30 days, best match first. Hover a job's score to see why it ranks there. Jobs that arrived since your last visit carry a **New** badge. Four dropdowns (Location, Level, Role, Posted) show what they hide as counts, and nothing is silently dropped.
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
