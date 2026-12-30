# Job Hunter

**A free, private job search for software engineers in India, running on your own Mac.**

Job Hunter checks the official job boards of 60+ tech companies every hour: Razorpay, CRED, Meesho and Groww; Stripe, Databricks, Cloudflare and other multinationals with India offices; and remote-first companies like GitLab. It shows you the fresh openings that fit what you're looking for: SDE-1 or SDE-2, backend, frontend, mobile, DevOps, AI/ML, and so on. It ranks them with a score you can read, and lets you mark what you've applied to.

- **Free, with no account:** it runs on your Mac, with no sign-up, no subscription and no AI service.
- **Private:** your searches and the jobs you mark never leave your machine. The app only listens on your own Mac.
- **Fair to the sites it reads:** it uses only official public job APIs, respects robots.txt, identifies itself honestly and waits a second or more between requests. It doesn't touch LinkedIn, Naukri, Indeed or anything that forbids automated access ([how sources are chosen](docs/adr/0005-source-compliance.md)).

## Install (macOS)

You need [Homebrew](https://brew.sh). Then, in Terminal:

```sh
git clone https://github.com/un-shul/job-hunter.git
cd job-hunter
./scripts/setup-mac.sh                # installs Postgres and Node if needed, creates the databases, loads the company list
./scripts/autostart-mac.sh install    # runs it in the background now and at every login
```

Open **http://127.0.0.1:4870**. The first poll fills the list within a few minutes.

- **Polling:** company boards are checked every hour while your Mac is awake. After sleep or a restart, it catches up on its own.
- **Background control:** `./scripts/autostart-mac.sh status` says whether it's running, and `uninstall` stops it. Logs are in `~/Library/Logs/jobhunter.log`.
- **Without auto-start:** run `npm start` in the project folder and leave the window open.
- **Linux and Windows:** not scripted yet. See [Manual setup](#manual-setup-any-os) below.

## Using it

- **Looking for:** pick one or more levels (SDE-1 · SDE-2 · Senior) and one or more kinds of role:
  - any software role · backend · frontend · full stack
  - mobile · DevOps / SRE · AI / ML / data
  - QA / SDET · systems · security

  The list ranks and filters for that. The default is SDE-1, any software role.
- **Best match:** every job has a score out of 100. Hover the score to see where its points came from:
  - level and role, for what you're looking for;
  - location: India, or remote and open to India;
  - whether the company is one you track;
  - how recently the job was posted.

  You can also sort by *Newest posted*.
- **Filters:** Location, Level, Role, Posted and Status. Each shows how many jobs it hides, so nothing disappears silently.
- **Applied and Hide:**
  - Mark a job on its row or its page, and it leaves your *To review* list.
  - Find marked jobs again under **Status**.
  - Undo straight away from the notice that appears.
- **New badge:** jobs that arrived since your last visit are marked **New**. Nothing is hidden because you saw it once.
- **Last checked and Check now:** above the list you can see when the job boards were last checked. **Check now** checks them straight away, and the list refreshes when it's done. To stay polite, it skips any board checked in the last 15 minutes. Feeds wait longer: Himalayas an hour, Adzuna two hours.
- **Freshness:** you see jobs posted in the last 30 days. Jobs posted 30–60 days ago are *archived* (one click away), and older ones are deleted automatically. Jobs you marked *Applied* are kept.
- **Companies page:** add any company by pasting its careers page, its job board or one of its job links. The app checks the board against the provider's API before polling it.
- **Sources page:** when each board last answered, anything failing, and companies the app can't poll (see [Limitations](#limitations)).

## Where jobs come from

| Source | What it covers |
|---|---|
| Company job boards on **Greenhouse, Lever and Ashby** | 60+ companies, listed in [`apps/server/seed/companies.json`](apps/server/seed/companies.json). Every board was verified against its live API. |
| **Himalayas** | Remote jobs open to candidates in India |
| **Adzuna India** (optional) | Indian employers whose own career sites can't be polled. You need a free key from [developer.adzuna.com](https://developer.adzuna.com); put it in `.env` (see `.env.example`) and restart. It's off without a key. Why it's allowed despite its robots.txt: [ADR 0012](docs/adr/0012-keyed-api-robots-exception.md). |

To track more companies, use the Companies page, or add entries to `companies.json` and run `npm run seed`. Seeding is safe to re-run, and every board is verified live before it's saved.

## Limitations

- **Some employers can't be polled.** Companies on Workday, SmartRecruiters, iCIMS, Darwinbox, Eightfold or custom career sites aren't covered directly: for example Swiggy, Flipkart, Microsoft, Google, Atlassian and PhonePe. The Sources page lists them. Adzuna covers some of them.
- **Tags come from rules, not AI.** Level and role are read from job titles and descriptions. They're right most of the time, and each job shows the reason for its level. Expect the odd miss.
- **Duplicates:** a job can appear twice when the company's board and Adzuna both list it.
- **The Mac has to be on.** The app polls only while your Mac is awake, and it's set up for India.

## Manual setup (any OS)

You need PostgreSQL 17 (with `pg_trgm`, included in standard builds) and Node.js 22.12 or newer.

```sh
createdb -h 127.0.0.1 jobhunter
createdb -h 127.0.0.1 jobhunter_test    # only for running the tests
npm ci
cp .env.example .env                    # optional settings
npm run seed                            # load and verify the company list
npm start                               # http://127.0.0.1:4870
```

Settings, all optional, either in `.env` or as environment variables:

| Variable | Default |
|---|---|
| `DATABASE_URL` | `postgres://127.0.0.1:5432/jobhunter` |
| `JOBHUNTER_PORT` | `4870` (bound to 127.0.0.1 only) |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | empty: Adzuna off |
| `JOBHUNTER_WORKERS` | `on` (`off` serves the UI without polling) |
| `LOG_LEVEL` | `info` |
| `TEST_DATABASE_URL` | `postgres://127.0.0.1:5432/jobhunter_test` |

## Troubleshooting

- **The page doesn't load:** run `./scripts/autostart-mac.sh status` and check `~/Library/Logs/jobhunter.log`. If port 4870 is taken, set `JOBHUNTER_PORT` in `.env`.
- **"Cannot reach the database":** run `brew services start postgresql@17`.
- **No jobs yet:** the first poll takes a few minutes after start-up. The Sources page shows progress.
- **Updating to a new version:** run `git pull`, then `./scripts/autostart-mac.sh install` (or restart `npm start`). Database changes apply automatically on start.

## For developers

TypeScript throughout: a Fastify server, a React UI and Postgres, as a small modular monolith.

| Command | What it does |
|---|---|
| `npm run dev` | Server with auto-reload, plus the UI with hot reload on http://127.0.0.1:5173 |
| `npm run check` | Everything CI would run: typecheck, lint, format, architecture rules and about 600 tests |
| `npm test` | Unit and integration tests. The integration tests use the `jobhunter_test` database. |
| `npm run seed` | Import or refresh the company list |
| `npm run db:migrate` | Apply pending SQL migrations without starting the server |

```
packages/core/          Domain logic and contracts, pure TypeScript with no I/O: connectors, location,
                        level and role rules, match scoring. Shared by the server and the UI.
apps/server/            Composition root (src/main.ts), feature modules (controller / service / repository),
                        platform code (database, polite HTTP client, queue), SQL migrations, seed list
apps/web/               React + Vite UI
docs/                   Architecture, decisions (ADRs), source research, plans
```

- **Where to start:** [architecture proposal](docs/architecture-proposal.md), [decisions](docs/adr/README.md), [plans and progress](docs/plans/).
- **Layering is enforced:** for example, a controller importing a repository fails `npm run check` ([ADR 0008](docs/adr/0008-layered-architecture.md)).
- **Migrations:** add `apps/server/migrations/NNNN_name.sql` with the next number, and update `apps/server/src/platform/db/schema.ts`. Never edit an applied migration; the runner checks them.
- **Rules are tested on real data:** level, role and location rules are table-tested on real titles and descriptions. If you find a job tagged wrongly, add it to the relevant test and fix the rule.

## License

[MIT](LICENSE). Use it, change it and share it. Keep the copyright notice.
