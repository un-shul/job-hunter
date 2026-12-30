# Job Hunter: Architecture and Stack Evaluation (v0.2, search only)

**Status:** Accepted. Phase 0 (foundations) is implemented. Decisions are recorded in [adr/](adr/).
**Date:** 2026-11-29
**What changed since v0.1:**
- Scope is now **job search only**. Application preparation and form filling are deferred.
- **No LLM** is used anywhere.
- **The running cost is ₹0 a month.**
- The top goal is now **seeing every relevant job**. Imperfect ranking is acceptable.

v0.1, which included application automation, is kept in [archive/architecture-proposal-v0.1-with-applications.md](archive/architecture-proposal-v0.1-with-applications.md). The research behind both versions is in [research/](research/). That includes source documentation links, quotes from terms of service, and what could not be verified.

---

## 0. Summary

### The goal

> See every relevant, newly posted software engineering job, in India and remote or international, soon after it is posted. Rank the results well enough to scan quickly. **Missing a relevant job is worse than showing an irrelevant one.**

**Target (confirmed 2026-11-29):**
- **Roles:** SDE-1-equivalent, roughly 0–3 years.
- **Location:** either (a) **any job located in India, at any employer** (Indian companies and multinationals' India offices), or (b) **remote roles open to candidates in India, from any company**.

The Phase 1 plan is in [plans/phase-1-discovery.md](plans/phase-1-discovery.md).

### Design principles that follow from the goal

1. **Recall over precision.** No job is ever dropped silently. Every job lands in exactly one bucket (*Relevant*, *Other roles* or *Filtered*), and you can see why. A job is filtered out only by an exclusion you set yourself, or by an incompatibility that is certain, such as a job that is on-site in San Francisco only. Missing data never filters a job out.
2. **Freshness.** Employer job boards are polled every 1–2 hours. "New" means *first seen by us*, because vendors' own posting dates are unreliable. The home screen is **New since your last visit**.
3. **Coverage is a feature you can measure.** It rests on a registry of companies and the ATS boards they use. That registry grows as new companies turn up in other sources, and a **"Did we have this job?"** check tells you when a job was missed and why.
4. **₹0 running cost.** Every source is free and public. All software is open source. It runs on your Mac, and there is no LLM.
5. **Deterministic and explainable.** Ranking uses rules and a skill dictionary that you can read, test and adjust.

### Recommendation

- A **TypeScript modular monolith**: one server process that runs the API, background workers and scheduler, plus a React UI.
- One **PostgreSQL** database. It holds the data, runs the job queue (pg-boss), and provides full-text search and fuzzy matching through built-in features and the bundled `pg_trgm` extension.
- **No LLM, no Playwright, no Redis, no cloud.**

### Research findings that still drive the design

- **The best sources are employers' own public ATS boards.** Greenhouse, Lever, Ashby and SmartRecruiters return full, up-to-date listings with no authentication. A single Greenhouse request returned all 771 of Stripe's jobs.
- **Aggregators return snippets only.** These are Adzuna and Jooble. Some feeds also require that you apply through their own link; Himalayas does. So these results are **leads**. We match them back to an employer board where we can.
- **India's biggest portals have no job-seeker API and ban automation.** That covers Naukri, LinkedIn, Indeed, Instahyre, Cutshort, foundit, hirist and Wellfound. They stay manual. They become a later, optional channel through their alert emails.
- **Which ATS Indian employers use (32 India-hiring employers sampled):**

  | ATS | Employers |
  |---|---|
  | Greenhouse (6) | Razorpay, Groww, InMobi, Stripe, Databricks, Coinbase |
  | Workday (6) | Postman, BrowserStack, Sprinklr, Salesforce, Adobe, Nvidia |
  | Lever (4) | CRED, Meesho, Paytm, Zeta |
  | SmartRecruiters (3) | Swiggy, PhonePe, Freshworks |
  | TurboHire (2) | Flipkart, Ola |
  | Custom (3) | Zerodha, Google, Uber |
  | One each | Ashby, Eightfold, iCIMS, Avature, Zoho Recruit, Rippling |

- **Companies switch ATS.** PhonePe moved from Greenhouse to SmartRecruiters, and Postman moved from Greenhouse to Workday. The registry therefore re-checks each company's board periodically.

### Out of scope (deferred)

- Preparing and filling applications, and the answer bank. The findings are summarised in Appendix A.
- LLM features.
- Reading your mailbox. This is an optional later phase.
- Multiple users, payments and mobile.

---

## 1. Product understanding

### Workflows

| # | Workflow | Who | Result |
|---|---|---|---|
| W1 | **Set up.** Create your search profile, either pre-filled from your resume using the skill dictionary or entered by hand. Add target companies by pasting a careers URL; the ATS is detected automatically. | You | Search profile v1, company watchlist |
| W2 | **Discover** (continuous). Poll each source, store the raw response, normalize it, deduplicate, analyze, then rank and assign a bucket. | System | An up-to-date catalog |
| W3 | **Browse.** See *New since last visit* and *All relevant*, sorted by match or by newest. Use full-text search and filters. Check the *Other roles* and *Filtered* tabs, which show the reasons. | You | The jobs you care about |
| W4 | **Triage and track.** Save a job, dismiss it with a reason, or mark it applied with a status and notes. You are warned when you've applied to a similar role at the same company. | You | Your shortlist and application log |
| W5 | **Check coverage.** Paste any job URL into **"Did we have this job?"**. Review the coverage report, accept board suggestions, and watch source health. | You + system | Fewer blind spots over time |

### Invariants the code must enforce

- **No job is dropped silently.** Every job has exactly one bucket and reasons for it.
- **Unknown is not a mismatch.** Missing data never filters a job out.
- **Provenance is always visible.** Every job shows where it came from, when it was first seen and when its source was last checked.
- **A failed or partial poll never closes a job.**
- **No protections are bypassed.** A challenge page, a 403 or a robots.txt disallow is a hard stop. The case is recorded and shown to you.
- **Personal data stays on your machine.** The only things sent out are search keywords and locations, to the aggregator APIs.

---

## 2. Stack comparison

Dropping Playwright and the LLM removes two of Option A's advantages: Node-only Playwright tooling and the LLM SDK. The deciding factors remain, though:
- one language for UI, API and shared types;
- your strongest language;
- Postgres-only background jobs.

Python's text-processing ecosystem (spaCy and similar) would only matter if we did real NLP. Our matching is a skill dictionary plus regular expressions, which are trivial in TypeScript. Local embeddings, if we ever want them, also run in Node.

| Criterion | **A: React + Node + PG** | **B: React + FastAPI + PG** | **C: Next.js full-stack** |
|---|---|---|---|
| Development speed for you | **High:** one language | Medium: two languages plus API type generation | Medium–high, but the framework works against long-running workers |
| Maintainability as a solo developer | **High:** one toolchain, zod everywhere | Medium: Pydantic and zod kept in sync, two toolchains | Medium: framework churn and monthly security releases |
| Background jobs | **pg-boss 12** on Postgres: cron, singletons, retries, dead-letter queue, enqueue inside a transaction | Procrastinate (Postgres 15+). Celery and RQ need Redis. | None built in, so a separate process is needed anyway |
| Data ingestion | Good | Good | Same as A |
| Text matching | Regex, a dictionary and Postgres full-text search are enough | Richer NLP that we don't need | Same as A |
| Running it locally | One runtime plus Postgres | Two runtimes plus Postgres | One runtime plus Postgres plus a framework build |

**Verdict: Option A, with no full-stack framework.** That means a Vite React SPA and a Fastify server.

**Infrastructure we don't need:**
- Redis, Celery or a message broker.
- Temporal, Trigger.dev, Inngest or Hatchet. Each is a separate server.
- A search engine such as Elasticsearch. Postgres full-text search and `pg_trgm` are enough at this scale.
- A vector database.
- Microservices.
- Docker, which is optional.
- Cloud hosting. A small VPS can run polling around the clock later if you want, with no design change.

---

## 3. Recommended stack

All versions were verified on 2026-11-29. Exact versions will be pinned in the lockfile.

| Concern | Choice | Notes |
|---|---|---|
| Language/runtime | TypeScript **6.0** in strict mode; Node ≥22.12 | TypeScript 7 (the native compiler) is out, but typescript-eslint supports only versions below 6.1 ([ADR 0006](adr/0006-tooling.md)) |
| Monorepo | **npm workspaces** | Three packages, see §4.3. pnpm through corepack is broken on this Mac; a dependency-cruiser rule replaces pnpm's strictness ([ADR 0006](adr/0006-tooling.md)). |
| UI | React + Vite SPA; TanStack Router + TanStack Query | No server-side rendering |
| API | Fastify 5 + zod 4 | pino logging is built in |
| Database | PostgreSQL 17 with built-in full-text search and `pg_trgm` | `pg_trgm` handles fuzzy title and company matching. pgvector only if embeddings are added later. |
| Data access | Kysely 0.29 + plain-SQL migrations, applied by a small runner we own (checksums, advisory lock, one transaction per file) | Drizzle is an alternative, but its 1.0 is still a release candidate. Avoid Prisma: it is mid-transition from 7 to 8. |
| Queue/scheduler | pg-boss 12 | Retries, backoff, dead-letter queue and singleton jobs. Pin the major version. |
| Resume text (optional pre-fill) | `unpdf` (PDF) + `mammoth` (DOCX) | Local text extraction only |
| HTML safety | A maintained HTML sanitizer, applied when jobs are ingested, plus a strict Content Security Policy | Job descriptions are untrusted HTML (§10) |
| Secrets | macOS Keychain via `@napi-rs/keyring`, **added in Phase 3** | Only the Adzuna and Jooble keys. Nothing earlier needs a secret, and no API token is used ([ADR 0007](adr/0007-localhost-security.md)). |
| Tests | Vitest | §12 |
| Boundary rules | dependency-cruiser | `core` may not import I/O libraries |

---

## 4. High-level architecture

### 4.1 Runtime view

```mermaid
flowchart LR
  subgraph Mac["Your Mac - runs locally"]
    UI["Web UI<br/>React SPA<br/>127.0.0.1 only"]
    subgraph Server["server process"]
      API["HTTP API<br/>Fastify"]
      WK["Workers + scheduler<br/>pg-boss"]
    end
    DB[("PostgreSQL 17<br/>data + queue + search")]
    KC["macOS Keychain"]
  end
  UI <--> API
  API <--> DB
  WK <--> DB
  WK --> X1["ATS public board APIs<br/>Greenhouse, Lever, Ashby, ..."]
  WK --> X2["Aggregators + feeds<br/>Adzuna, Jooble, Himalayas, Jobicy, HN"]
  WK --> X3["Company careers pages<br/>ATS detection only"]
```

There is one process. If workers ever need isolation, `worker.ts` is already a separate entry point and can run on its own.

### 4.2 Components

Your original list was A–J. This version keeps:
- **A** (source connectors);
- **B+C** (ingestion and deduplication), merged into one job catalog;
- **D**, simplified into a *search profile*;
- **E**, now fully deterministic;
- a lighter **J** (the tracker).

F, G, H and I are deferred.

| Component | Responsibility | Tables |
|---|---|---|
| **Source connectors** | One module per source. Fetches raw pages and normalizes them with pure functions. Never touches the database. | none |
| **Job catalog** | Runs ingestion and stores raw records. Normalizes, resolves identity and deduplicates. Applies closure rules and records provenance. | `source_target`, `ingestion_run`, `raw_job_record`, `job_posting`, `job_posting_source`, `dedup_review` |
| **Company & ATS registry** | Holds companies and their aliases. Detects ATS boards, re-detects them, and suggests new boards from leads. | `company`, `ats_board`, `board_suggestion` |
| **Search profile** | Your skills and experience, what you want, and the skill dictionary. | `resume_document`, `search_profile`, `skill` |
| **Job analysis** | Deterministic extraction: role family, seniority, required years, required and preferred skills, locations, remote eligibility and pay. | `job_analysis` |
| **Ranking** | Buckets, score, explanation. | `job_rank` |
| **Tracker** | Saved, dismissed and applied jobs; status; notes; timeline; duplicate warning. | `job_tracking`, `tracking_event` |
| **Coverage** | "Did we have this job?", the coverage report and the blind-spot list. | (queries over the tables above) |
| **Platform** | Polite HTTP client, queue, configuration, secrets, logging and clock. | (pg-boss's own schema) |
| **Web UI** | Home (new since last visit), all relevant jobs, job detail with explanation, Other roles, Filtered, tracker, coverage, sources, settings. | `ui_state` |

### 4.3 Code organisation: layered feature modules ([ADR 0008](adr/0008-layered-architecture.md))

```
job-hunter/
  apps/
    web/                            React + Vite SPA
    server/
      src/main.ts                   Composition root: the only place that wires the layers together
      src/modules/<module>/
        <module>.controller.ts      HTTP: validate input, call the service, shape output (core contracts)
        <module>.jobs.ts            Queue handlers: the same role as a controller, triggered by pg-boss
        <module>.service.ts         Use cases: orchestration, transactions, other modules' services
        <module>.repository.ts      Persistence: Kysely SQL only, returns domain types
      src/platform/                 Infrastructure: db + migrator, queue, HTTP server + guards, logger
      migrations/                   Plain SQL, forward-only
  packages/
    core/src/<module>/              Domain: pure types, rules, calculations, zod contracts. No I/O.
    core/data/skills.yaml           Seed skill dictionary, editable and versioned (Phase 2)
  docs/
```

**Rules, enforced by `npm run deps:check`:**
- Imports point downward only: controller/jobs → service → repository, and everything → domain.
- Controllers never touch a repository.
- A module uses only its own repository and reaches other modules through their service.
- `platform/` never imports a module.
- `core` imports nothing that does I/O (no drivers, frameworks or Node built-ins).

**Thick domain, thin service.** Decisions live in `core`; services collect facts, call the domain and persist the result.

**Repositories are concrete.** Services and repositories are tested against a real Postgres test database. Interfaces (ports) exist only where there is a real seam, such as an HTTP client, a clock or a queue probe.

**Single process.** `main.ts` runs the API and the workers. `JOBHUNTER_WORKERS=off` runs the API alone.

---

## 5. Data flow

```mermaid
flowchart TD
  S1["Employer ATS boards<br/>complete + fresh"] --> P
  S2["Aggregators + feeds<br/>leads"] --> P
  P["source.poll<br/>connector.fetchPage"] --> RAW[("raw_job_record<br/>stored when changed")]
  RAW --> PR["job.process"]
  PR --> N["normalize - pure"]
  N --> D{"identity + dedup"}
  D -->|new| JP[("job_posting")]
  D -->|same job| JPS[("job_posting_source")]
  D -->|uncertain| DR["dedup_review"]
  D -->|lead at unknown company| LS["board suggestion<br/>via careers-page detection"]
  JP --> AN["analyze - pure<br/>role family, skills, years,<br/>seniority, location, remote"]
  AN --> RK{"rank - pure"}
  RK -->|Relevant + score| HOME["Home: new since last visit<br/>All relevant"]
  RK -->|Other roles| OTH["Other roles tab - searchable"]
  RK -->|Filtered + reasons| FIL["Filtered tab - auditable"]
  HOME --> TRK["Tracker: save / dismiss / applied"]
  LS --> REG[("company + ats_board")]
  REG --> P
```

### 5.1 Discovery and catalog

1. **Schedule.** The scheduler enqueues `source.poll` for each target. A target is either an ATS board or a saved query on an aggregator or feed. A singleton key prevents overlapping runs.
2. **Fetch.** The connector returns raw pages through the polite HTTP client (§10.4). The ingestion service writes `raw_job_record` and enqueues `job.process` **in the same transaction**. A record is written only when its content hash changes.
3. **Process.** For each changed record: normalize, resolve identity and deduplicate, analyze, then rank. Every step is a pure `core` function, and each result is cached by content hash plus version.
4. **Close.** This applies only to sources that list everything an employer has open (ATS boards). A job is marked closed only when it has been missing from **2 consecutive successful** runs. Leads with no board expire after N days unless they are seen again.

### 5.2 Deduplication

The policy is conservative. **Showing a duplicate is better than hiding a job.**

| Layer | Signal | Action |
|---|---|---|
| 1. Exact | `(ats_provider, board_key, ats_job_id)`, including `gh_jid` on company domains and Lever or Ashby IDs parsed from URLs | Merge automatically |
| 2. Canonical URL | Tracking parameters removed and host normalized. EU hosts such as `job-boards.eu.greenhouse.io` and `jobs.eu.lever.co` map to the same identity. | Merge automatically |
| 3. Lead resolution | Lead (company, title, location) → company in the registry → that company's board, matched by normalized title within a date window | Link above a high confidence threshold; otherwise send to `dedup_review` |
| 4. Fuzzy | Normalized company name (with "Pvt Ltd", "Private Limited" and "Technologies" removed), `pg_trgm` similarity on normalized titles, overlapping locations | High score: merge. Middle band: review. Low: keep separate. |

### 5.3 Job analysis (deterministic, in `core`, unit-tested on real titles and descriptions)

**Role family, from the title**
- Families: backend, frontend, full-stack, mobile, platform/infrastructure, SRE/DevOps, data engineering, ML engineering, security engineering, QA/SDET, embedded, engineering management, and other.
- The rules are maintained as data, using real titles from your boards: "SDE II", "Member of Technical Staff", "Software Development Engineer", "Forward Deployed Engineer", and so on.
- **When a title is ambiguous, the job leans towards relevant** (for example "Solutions Engineer" with technical content). It is marked as a low-confidence classification.

**Seniority**, from title tokens such as intern, junior, II/III, senior, staff, principal and lead, combined with required years.

**Required years**, from regex patterns such as "3+ years", "3–5 years", "minimum of 3 years" and "at least three years" (numbers written as words are handled). Only requirement sections are used.

**Skills**, by matching the skill dictionary (canonical name plus aliases) against the description text.
- Matching handles awkward tokens such as `C++`, `C#`, `.NET`, `Node.js` and `Go/Golang`.
- Section headings decide the weight. Requirements, qualifications and must-have sections count as *required*. Nice-to-have, bonus and preferred sections count as *preferred*. Anything else counts as *mentioned*.
- Dictionary terms that appear often in job descriptions but are not in your profile are surfaced, so you can add them.

**Location and remote eligibility**
- City aliases are normalized: Bangalore/Bengaluru, Gurgaon/Gurugram, Bombay/Mumbai, Delhi NCR, and others.
- Structured fields are used when the source has them: Ashby `isRemote`/`workplaceType`, Lever `workplaceType`, Himalayas `locationRestrictions`.
- Text patterns cover phrases such as "Remote – US only", "must be based in", "anywhere in India" and "APAC".

**Pay** is parsed when present. It rarely is.

### 5.4 Ranking: recall first

**Buckets:**

| Bucket | Rule |
|---|---|
| **Relevant** | The role family matches your targets, no hard rule fails, and the location is compatible *or unknown* |
| **Other roles** | The role family is not one of your targets. Still searchable and never deleted. |
| **Filtered** | A hard rule failed: an explicit exclusion you set (company, keyword, title term), or a *certain* incompatibility such as on-site only in a city or country you haven't chosen with no remote option, or remote restricted to countries that exclude you. Each job carries its reason, and the tab shows counts per reason so you can audit it. |

**Each preference rule is either `hard` or `soft`:**
- Exclusions are hard.
- Location is hard only when the mismatch is *certain*.
- Seniority, years and pay are soft by default: they lower the score instead of filtering. **Amended by [ADR 0009](adr/0009-level-and-role-filters.md):** level is a default filter, visible as counts and one click away. Senior+ and internships are hidden by default; jobs with no stated level are shown.

You can change any of these.

**Score (0–100, Relevant bucket only).** This is a weighted sum of components, and the weights are versioned:

| Component | What it measures |
|---|---|
| Title fit | Your target titles and keywords |
| Skill fit | Your *core* skills in the required sections count most. Missing required skills subtract a little. |
| Experience fit | Required years against yours, with ±2 years of tolerance. Unknown counts as neutral. |
| Seniority fit | Title seniority against your target band |
| Location fit | Preferred city above acceptable city above remote-eligible |
| Freshness | Boost for jobs first seen in the last 48 hours |
| Company priority | Boost for watchlist companies |

The score measures relevance to your profile. It is **not** a probability of getting hired.

**The explanation** shows matched skills, missing required skills, the years comparison, the location reasoning and why the job is in its bucket.

**Sort options:** *Best match* or *Newest*. Home shows **New since your last visit**, sorted by match.

**Changes:** any change to your profile, the dictionary or the ranker version re-ranks everything in the background.

**Later, optional:** a small local embedding model (free, on-device) can add a "semantic similarity" component, if title and skill rules prove too literal. The architecture leaves a place for it, but we don't build it now.

### 5.5 Freshness

**Default polling intervals.** These can be changed per target. Watchlist companies with "high" priority are polled every hour.

| Source | Interval |
|---|---|
| ATS boards | Every 2 hours (Greenhouse and Ashby need one request per board; Lever and SmartRecruiters paginate). 100 boards is about 1,200–2,400 requests a day across several hosts, well within per-host politeness limits. |
| Adzuna | Twice a day per saved query. Its limits are shown only in your account. |
| Jooble | Within its documented 100 requests per day per key |
| Himalayas | About 3 times a day |
| Jobicy | At most hourly |
| Remotive | At most 4 times a day |
| HN "Who is hiring" | Daily, on days 1–14 of each month |

**How "new" is decided.** "New" uses `first_seen_at`. The vendor's posting date is shown as secondary information, because Lever only has `createdAt` and Workday says things like "Posted Yesterday". **Amended by [ADR 0011](adr/0011-job-age-archive-and-delete.md):** the list sorts by posting date by default. Jobs posted 30–60 days ago are archived and those over 60 are deleted. *New since your last visit* still uses `first_seen_at`.

**How you can trust freshness.** Every board and source shows when it was last checked successfully. Anything that hasn't succeeded in 24 hours is flagged.

**When your Mac sleeps.** Overdue polls catch up on start-up or wake. Nothing is lost, because each poll fetches the current state.

### 5.6 Coverage: how we know we're seeing all relevant jobs

**What "covered" means.** A job is covered if its employer's board is in the registry and healthy, or if it arrived through a lead source.

**Seed list.** Your target companies, plus a starter list we compile. The 32 employers from the research are the first entries.

**Growth from leads.**
1. Leads from Adzuna, Jooble, Himalayas, Jobicy or HN that name an unknown company trigger ATS detection on that company's careers page. This is a single polite fetch that respects robots.txt.
2. That produces a **board suggestion**. You accept it, or turn on auto-accept.
3. The company's whole board is then polled.

**"Did we have this job?"** Paste any job URL, from LinkedIn, Naukri, a friend or anywhere else. The system looks for the job by URL, and otherwise by company and title. If the job is missing, it explains why:
- company unknown;
- board not detected;
- unsupported ATS;
- the job is in **Filtered**, with the reason.

You can add the company in one click.

URLs from platforms that prohibit automation, such as LinkedIn, Naukri and Indeed, are **parsed but never fetched**. For those, you type the company and title.

**Coverage report:**
- board health;
- companies with no detected board;
- unresolved leads;
- jobs per source per day;
- a list of **known blind spots**: Naukri- or LinkedIn-only postings, Workday, TurboHire and custom career sites (see the decisions in §15).

---

## 6. Data model

```mermaid
erDiagram
  company ||--o{ ats_board : has
  company ||--o{ job_posting : posts
  company ||--o{ board_suggestion : "suggested for"
  ats_board ||--o{ source_target : "polled as"
  source_target ||--o{ ingestion_run : runs
  ingestion_run ||--o{ raw_job_record : fetched
  job_posting ||--o{ job_posting_source : "seen via"
  raw_job_record ||--o{ job_posting_source : "resolves to"
  job_posting ||--o{ job_analysis : analyzed
  job_posting ||--o{ job_rank : ranked
  search_profile ||--o{ job_rank : against
  resume_document ||--o{ search_profile : "prefills"
  job_posting ||--o| job_tracking : tracked
  job_tracking ||--o{ tracking_event : history
```

Every table has `id`, `created_at` and `updated_at`. `jsonb` columns are validated by zod schemas in `core`.

### Search profile

**`resume_document`** (optional): `filename`, `mime`, `sha256 UNIQUE`, `storage_path` (in `~/Library/Application Support/JobHunter/`, outside the repo), `extracted_text`.

**`search_profile`**: `version`, `active`, and `data jsonb` with two parts.
- **`me`:** `years_experience`, `current_title`, and `skills[{skill_key, level: core|strong|familiar}]`.
- **`wants`:**
  - `role_families[]`, `title_keywords[]`, `exclude_title_keywords[]`;
  - `locations[{city?, country, rank: preferred|acceptable}]`;
  - `workplace{remote, hybrid, onsite}`, `relocation_countries[]`;
  - `seniority{min, max}`, `employment_types[]`;
  - `exclude_companies[]`, `exclude_keywords[]`;
  - `salary_floor?`;
  - `rule_modes{location, seniority, years, salary: hard|soft}`.

Versions are immutable, and a ranking always records which profile version it was computed against.

**`skill`**: `key UNIQUE`, `label`, `aliases[]`, `category`, `origin seed|you`. Seeded from `core/data/skills.yaml`.

### Catalog and registry

- **`company`**: `name`, `normalized_name`, `aliases[]`, `domains[]`, `careers_url`, `priority normal|high`, `watch`, `excluded`.
- **`ats_board`**: `company_id`, `provider`, `board_key`, `region`, `detected_from`, `detected_at`, `health ok|stale|gone`, `last_ok_at`. `UNIQUE (provider, board_key, region)`.
- **`board_suggestion`**: `company_name`, `company_id NULL`, `provider`, `board_key`, `evidence jsonb`, `status pending|accepted|rejected`.
- **`source_target`**: `connector_id`, `ats_board_id NULL`, `query jsonb NULL`, `interval`, `enabled`, `cursor jsonb`, `health`, `last_ok_at`.
- **`ingestion_run`**: `source_target_id`, `started_at`, `finished_at`, `status`, `counts jsonb`, `error`.
- **`raw_job_record`**: `source_target_id`, `external_id`, `content_hash`, `payload jsonb`, `fetched_at`, `run_id`. `UNIQUE (source_target_id, external_id, content_hash)`. Old versions are pruned after 90 days, keeping the latest.
- **`job_posting`**:
  - `company_id`, `title`, `normalized_title`;
  - `description_html` (sanitized), `description_text`, `search_tsv` (full-text index);
  - `locations jsonb`, `workplace_type`, `remote_eligibility jsonb`, `employment_type`, `compensation jsonb`;
  - `apply_url`, `canonical_url`, `ats_provider`, `ats_board_id`, `ats_job_id`;
  - `is_lead`, `status open|closed|expired`, `first_seen_at`, `last_seen_at`, `closed_at`, `content_hash`.
  - `UNIQUE (ats_provider, ats_board_id, ats_job_id) WHERE ats_job_id IS NOT NULL`.
- **`job_posting_source`**: `job_posting_id`, `raw_job_record_id`, `match_method exact|url|lead|fuzzy|you`, `confidence`, `source_url`, `attribution jsonb`, `apply_via employer|source_link`. This lets us honour each source's terms: attribution labels, Himalayas' "apply via our link" rule, and purging expired jobs.
- **`dedup_review`**: `job_a`, `job_b`, `score`, `decision pending|same|different`.

### Analysis, ranking and tracking

- **`job_analysis`**: `job_posting_id`, `content_hash`, `analyzer_version`, `data jsonb`. The data holds role family and its confidence, seniority, `years_min`/`years_max`, required, preferred and mentioned skills, parsed locations, remote eligibility and pay. `UNIQUE (job_posting_id, content_hash, analyzer_version)`.
- **`job_rank`**: `job_posting_id`, `content_hash`, `profile_version`, `ranker_version`, `bucket relevant|other_roles|filtered`, `reasons jsonb`, `components jsonb`, `score`. It is unique on all four keys, and the newest row wins.
- **`job_tracking`**: `job_posting_id UNIQUE`, `state saved|dismissed|applied|interviewing|offer|rejected|no_response|withdrew`, `dismiss_reason`, `applied_at`, `applied_via`, `notes`.
  - **Duplicate warning:** before a job is marked `applied`, check for applications to the same company with a similar title (`pg_trgm`) in the last 90 days.
- **`tracking_event`**: an append-only history of state changes.
- **`ui_state`**: single-user key/value settings, such as `last_visit_at`.

---

## 7. Job-source connector interface

**Goal:** adding a source means one folder plus one registry line. Connectors use no database. They do I/O only through the context they are given, and they are tested against recorded responses.

```ts
// packages/core/src/sources/connector.ts
import type { z } from "zod";

export type SourceKind = "ats_board" | "aggregator" | "feed";

export interface JobSourceConnector<Config, Cursor = undefined> {
  readonly id: string;                        // "greenhouse" | "lever" | "ashby" | "adzuna" | "himalayas" | "hn_whoishiring" ...
  readonly kind: SourceKind;
  readonly configSchema: z.ZodType<Config>;   // validated when a source_target is saved
  readonly capabilities: SourceCapabilities;
  readonly policy: SourcePolicy;

  /** Fetch one page. All network I/O goes through ctx.http. Must honour ctx.signal. */
  fetchPage(ctx: FetchContext, config: Config, cursor: Cursor | undefined): Promise<FetchPage<Cursor>>;

  /** Pure: raw payload -> normalized job. Re-runnable over stored raw records. */
  normalize(raw: RawRecord): NormalizeResult;
}

export interface SourceCapabilities {
  fullDescription: boolean;   // false for Adzuna/Jooble: jobs are leads (is_lead = true)
  completeSnapshot: boolean;  // true for ATS boards: absence across successful runs => closed
  compensation: "yes" | "sometimes" | "no";
}

export interface SourcePolicy {
  minInterval: { minutes: number };   // e.g. Remotive >= 360 ("max 4 times a day")
  dailyRequestBudget?: number;        // e.g. Jooble free plan: 100 requests/day/key
  attribution?: { label: string; href: string };   // Adzuna, Himalayas, Remotive, Jobicy, Remote OK
  applyVia: "employer" | "source_link";            // Himalayas API terms: Apply must use its applicationLink
  purgeOnExpiry: boolean;                          // Himalayas: remove expired jobs
  termsRef: string;                                // URL of the clause we rely on
}

export interface FetchContext {
  http: PoliteHttpClient;   // per-host rate limits, robots.txt, timeouts, retries, honest User-Agent
  signal: AbortSignal;
  log: Logger;
  now(): Date;
}

export interface FetchPage<Cursor> {
  records: RawRecord[];
  next?: Cursor;            // undefined => listing complete
}

export interface RawRecord {
  externalId: string;
  payload: unknown;         // stored verbatim as jsonb
  sourceUrl?: string;
}

export type NormalizeResult =
  | { ok: true; job: NormalizedJob }
  | { ok: false; reason: string };

export interface NormalizedJob {
  identity: {
    ats?: { provider: AtsId; boardKey: string; jobId: string; region?: "eu" };
    canonicalUrl?: string;
  };
  company: { name: string; domainHint?: string };
  title: string;
  descriptionHtml?: string;               // absent for leads; sanitized before storage
  locations: NormalizedLocation[];        // { city?, region?, country (ISO-2)?, raw }
  workplaceType?: "onsite" | "hybrid" | "remote";
  remoteEligibility?: { countries?: string[]; timezones?: string[]; raw?: string };
  employmentType?: "full_time" | "part_time" | "contract" | "internship";
  postedAt?: Date;                        // vendor's date, shown as secondary; "new" uses first_seen_at
  compensation?: { min?: number; max?: number; currency: string; period: "year" | "month" | "hour" };
  applyUrl: string;
}
```

**The ingestion service** (on the server side, not in the connector):
- loops through pages;
- enforces the policy's request budget;
- writes raw records and enqueues processing in one transaction;
- applies the closure rules after a successful run only;
- updates target health;
- shows repeated failures on the Sources page.

**Phase 1 connectors:** Greenhouse, Lever (global and EU hosts) and Ashby.

---

## 8. ATS detection

The application adapters from v0.1 are deferred. This version only needs to **recognise** an ATS and find a company's board, which is a pure `core` function with a small server-side pipeline around it.

```ts
// packages/core/src/registry/detect.ts
export interface BoardRef { provider: AtsId; boardKey: string; region?: "eu"; jobId?: string }

/** Pure. From a URL alone (job URL, board URL, or embed src). */
export function detectFromUrl(url: URL): BoardRef | null;

/** Pure. From careers-page HTML: embed scripts, iframes, outbound links. Returns candidates with evidence. */
export function detectFromHtml(pageUrl: URL, html: string): Array<BoardRef & { evidence: string }>;
```

**Pipeline (server):**
1. Try `detectFromUrl` on the URL you pasted.
2. Otherwise, fetch the careers page once. Follow redirects, respect robots.txt and stop at any challenge.
3. Run `detectFromHtml` on the page.
4. **Verify** the result by calling the board's public API and expecting an HTTP 200 with a valid response.
5. Save it as an `ats_board`, or as a `board_suggestion` if it came from a lead.

Boards are re-detected weekly, and whenever a board returns 404.

**Patterns.** Those marked ✓ were confirmed live in the research. The rest are from prior knowledge and will be confirmed when built.

| ATS | Host or URL pattern | Embed markers |
|---|---|---|
| Greenhouse ✓ | `boards.greenhouse.io/{token}` → `job-boards.greenhouse.io/{token}`; EU `job-boards.eu.greenhouse.io/{token}`; job URLs on company sites carry `?gh_jid={id}` | `boards.greenhouse.io/embed/job_board/js?for={token}`, iframe `job-boards.greenhouse.io/embed/job_app?for=…` |
| Lever ✓ | `jobs.lever.co/{site}`, `jobs.eu.lever.co/{site}` | iframe `api.lever.co/v0/postings/{site}?mode=iframe` |
| Ashby ✓ | `jobs.ashbyhq.com/{name}` | `jobs.ashbyhq.com/{name}/embed` |
| SmartRecruiters ✓ | `jobs.smartrecruiters.com/{Company}` → `careers.smartrecruiters.com/{Company}` | outbound `applyUrl` links |
| Workday ✓ | `{tenant}.wd{N}.myworkdayjobs.com/{site}` | outbound links |
| Workable | `apply.workable.com/{account}` | widget script |
| Recruitee / Personio / Teamtailor | `{co}.recruitee.com`, `{co}.jobs.personio.de`, `{co}.teamtailor.com` | — |
| Zoho Recruit ✓ (Zoho) | careers site with a `zohorecruit` domain; RSS at `/jobs/Careers/rss` | — |
| TurboHire ✓ | `{tenant}.turbohire.co/careerpage/{uuid}` | — (no public feed: shown as a blind spot) |

---

## 9. Background jobs and scheduling

pg-boss runs inside the server process.

| Queue | Trigger | Concurrency | Idempotency | Failure handling |
|---|---|---|---|---|
| `source.poll` | Per-target interval (§5.5) | 4, plus per-host limits | Singleton per target | Backoff ×3, then the target is marked unhealthy. A challenge or 403 is a **hard stop** with no retry. |
| `job.process` | Enqueued in the same transaction as the raw insert | 8 | Raw record ID | Normalize, then identity, then analyze, then rank. 3 attempts, then the dead-letter queue (visible in the UI). |
| `rank.recompute` | Profile saved, dictionary changed, ranker version bumped | 1 (batched) | Profile version + ranker version | Resumable |
| `board.detect` | Company added, URL pasted, lead at an unknown company | 2 | Normalized company name | 3 attempts |
| `board.redetect` | Weekly, and when a board returns 404 | 2 | Board ID | 3 attempts |
| `maintenance.daily` | Daily | 1 | Date | Expires leads, purges per source policy, prunes old raw versions, makes an encrypted backup |

**Why pg-boss and not a simple timer loop:** it brings persistence across restarts, retries with backoff, a visible dead-letter queue, singleton jobs and enqueueing inside a transaction. It uses the Postgres we already run, so it costs one dependency.

**Idempotency:** every handler is an upsert on natural keys and is safe to run twice.

**Laptop sleep:** overdue targets catch up on start-up. We don't rely on cron backfill.

---

## 10. Security and privacy

### 10.1 Threats and controls

| Threat | Control |
|---|---|
| **Malicious HTML in a job description.** The UI talks to a local API that holds your data, so cross-site scripting could read it. | Sanitize HTML at ingest using an allow-list of tags. Render only sanitized HTML. Use a strict CSP with no inline scripts. Never use `dangerouslySetInnerHTML` on unsanitized content. |
| A web page you visit attacks the local server (CSRF, DNS rebinding) | Bind to `127.0.0.1` only. Allow-list the `Host` header. Require a random per-install API token from the Keychain. No permissive CORS. |
| Lost or stolen laptop | FileVault, which you should confirm is on. Store app data in `~/Library/Application Support/JobHunter/` with 0700 permissions. Encrypt backups (`pg_dump` piped through `age`). |
| Secrets leak | Only the Adzuna and Jooble keys and the local token exist, all in the Keychain. There is no `.env` with real secrets. |
| Personal data committed by accident | Data lives outside the repo, backed by `.gitignore` and a pre-commit secret scan. |
| Personal data sent to third parties | Only your search keywords and locations go to the aggregator APIs. No LLM is used, so your resume and profile never leave your machine. |
| Logs | pino redaction, and request bodies are not logged. |
| Supply chain | Few dependencies, an exact lockfile (`package-lock.json`), and `npm audit` (0 vulnerabilities at Phase 0). |

### 10.2 Platform terms

- Each source has a **policy record**: request budget, attribution, `applyVia`, purge rules and a link to the relevant clause of its terms.
- Attribution is shown in the UI.
- Normalized jobs are **never republished**. Remotive and Himalayas forbid passing their jobs to other boards.
- **Hard stops:** a Cloudflare, DataDome or other challenge; a 403 or 406; a login wall; or a robots.txt disallow (cached 24 hours, per RFC 9309). We record the case and never retry with a "better" client.
- No automation of LinkedIn, Indeed, Naukri, Instahyre, Cutshort, foundit, hirist, Wellfound or YC Work at a Startup. "Did we have this job?" parses their URLs but never fetches them.

### 10.3 DPDP Act 2023 (India)

Section 3(c)(i) excludes *"personal data processed by an individual for any personal or domestic purpose"*. That fits a personal tool for one user. This is not legal advice, and it would need revisiting if the tool were ever shared with other people.

### 10.4 The polite HTTP client

Every connector request goes through one client. It provides:
- per-host token buckets, honouring `Crawl-delay` where present;
- timeouts;
- retries with jitter on 429 and 5xx responses, respecting `Retry-After`;
- conditional GETs (ETag and Last-Modified);
- an honest, descriptive User-Agent that is never a browser or AI-crawler string;
- a robots.txt cache;
- challenge detection that raises a non-retryable `BlockedError`.

---

## 11. Source availability and limitations

Key: ✅ use · ⚠️ use with caveats or a decision · ❌ avoid. The evidence and the items we could not verify are in [research/](research/). Every source below is **free**.

| Source | Access | Documented limits | Full description? | India | Constraints | Phase |
|---|---|---|---|---|---|---|
| [Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html) | GET with no auth: `boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` | None published ("may be rate limited") | Yes | High | EU-hosted boards are served by the global API host | ✅ 1 |
| [Lever Postings API](https://github.com/lever/postings-api) | GET with no auth; EU host `api.eu.lever.co` | Not documented for GET; robots.txt `Crawl-delay: 1` | Yes, plus `salaryRange` | High | robots.txt blocks AI-crawler user agents, so we use an honest non-AI UA at a low rate | ✅ 1 |
| [Ashby Posting API](https://developers.ashbyhq.com/docs/public-job-posting-api) | GET with no auth; `?includeCompensation=true` | None documented | Yes, plus compensation | Medium (remote startups) | — | ✅ 1 |
| [SmartRecruiters Posting API](https://developers.smartrecruiters.com/docs/posting-api) | GET with no auth (a documented public API) | 10 requests/second per credential; unauthenticated use undocumented | Yes | Medium–high (Swiggy, PhonePe, Freshworks) | **The API host's robots.txt disallows everyone except LinkedInBot**, which contradicts its own documentation | ⚠️ decision §15 |
| Workday career sites | No official API. The `/wday/cxs/` JSON is undocumented. Tenants publish sitemaps in robots.txt; one sitemap was truncated at 100 URLs. | None | Through CXS only | High (Postman, BrowserStack, Sprinklr, Salesforce, Adobe, Nvidia) | [Workday site terms](https://www.workday.com/en-us/legal/site-terms.html) ban robots and unapproved apps. Whether they apply to tenant sites is unverified. | ⚠️ decision §15 |
| [Himalayas](https://himalayas.app/api) | No key needed; a free key gives 60/minute and 10k/day | | Yes | `country=IN` returned about 1.2k SWE results | Attribution required. **Apply only through its `applicationLink`.** Purge expired jobs. A "Personal Agent" use is allowed. | ✅ 3 |
| [Jobicy](https://jobi.cy/apidocs) | No key | At most 1 pass per hour | Yes | APAC/anywhere, thin | Credit link required | ✅ 3 |
| [HN "Who is hiring"](https://hn.algolia.com/api) (Algolia, or the [Firebase API](https://github.com/HackerNews/API)) | No key | Algolia: 10k/hour per IP | Free text (parsed with a header-line heuristic and indexed for search) | Mostly remote | Use the APIs, not the HTML pages; YC's terms ban scraping | ✅ 3 |
| [Adzuna](https://developer.adzuna.com/docs/terms_of_service) | Self-serve key. Signup asks for an organisation name and website and offers a "Personal job search" type. | Shown only in your account. The free tier is "intended for evaluating". | **Snippet only** (lead) | `in` supported | "Personal job search" is a permitted use. Requires an Adzuna label (min 116×23 px) and deletion on termination. One account only. | ✅ 3 (optional) |
| [Jooble](https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation) | Key issued by form, **per country** (India via in.jooble.org) | 100/day/key | **Snippet only** (lead) | Yes | API terms are referenced but unpublished, so ask Jooble first. The site's terms ban bots. | ⚠️ 3 |
| Recruitee / Personio XML / Teamtailor RSS / Workable widget / Zoho Recruit RSS / Rippling | Public | — | Yes | Low (Zoho and Rippling are relevant) | Recruitee requires a company token from **10 Feb 2027** | ⚠️ 5, only if your targets use them |
| We Work Remotely RSS, Remote OK, Remotive, Arbeitnow | No key | Remotive: at most 4/day | Yes | Low–medium | Link back required. Remotive's free API has only about 16 jobs and a 24-hour delay. | ⚠️ 5, minor |
| Career pages with [JSON-LD JobPosting](https://developers.google.com/search/docs/appearance/structured-data/job-posting) | Public pages | robots.txt | Usually | Varies | Present on Lever, Ashby and some company sites; absent on Greenhouse-hosted pages | ⚠️ 5, generic fallback |
| Careerjet | Publisher key, plus a **declared static IP**, plus each end user's IP and UA | — | 120-character excerpt | en_IN | Built for websites. Bans building a job index. | ❌ |
| The Muse | Cloudflare challenge on both the API and the docs | | | | Stop signal | ❌ |
| LinkedIn, Indeed, Naukri, foundit, Instahyre, Cutshort, hirist/iimjobs, Wellfound, YC WaaS | **No job-seeker API** | | | | LinkedIn User Agreement §8.2. [Indeed terms](https://www.indeed.com/legal) §21 ban *"AI or Agentic AI"*. Info Edge sites say *"not to circumvent"* their robot blocks. | ❌ automation; optional alert-email leads later (§14, Phase 5) |
| JSearch, SerpApi, TheirStack, Coresignal | Paid, with free tiers | | | | Their data comes from scraping Google, LinkedIn, Indeed or Naukri, and their terms pass compliance to you | ❌ |

**Alert emails (optional, Phase 5).** These are how LinkedIn and Naukri jobs could enter the system legitimately: we parse the alert emails you already receive, without ever following their links. **Free** options:
- **Gmail API:** `gmail.readonly` with Google's OAuth **Personal** mode, which is verified to work for a single account with no app verification and no 7-day token expiry.
- **A dedicated free mailbox** fed by a Gmail forwarding filter.

Google's new [Workspace AI Tools Addendum](https://workspace.google.com/terms/ai-tools) (24 Nov 2026) restricts tools that are *"driven by an AI Agent … or an AI model"*. A **deterministic parser with no AI model** looks outside it on a plain reading, but this is not legal advice. Re-check before Phase 5.

---

## 12. Testing strategy

- **Pure `core`, table-driven:**
  - URL canonicalization and ATS detection, using real URLs;
  - normalization for each connector, using recorded responses;
  - deduplication, using real pairs;
  - role-family classification, using a growing file of real titles and their expected family;
  - years and skill extraction, using real job descriptions;
  - location and remote parsing;
  - bucket assignment and scoring.
  - Every Filtered-bucket mistake you report becomes a regression test.
- **Connectors:** anonymized recorded responses committed as fixtures. An opt-in `test:live` checks the endpoint shape and never loops.
- **Database:** integration tests against a local `jobhunter_test` database, each test in a transaction that is rolled back. Uniqueness and closure rules are tested directly.
- **HTML sanitizer:** a corpus of XSS payloads.

---

## 13. Risks and mitigations

| # | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| 1 | **Coverage gaps.** Jobs posted only on Naukri or LinkedIn, Workday tenants, TurboHire, custom sites, and SmartRecruiters if we honour its robots.txt. | High / High (this is the main goal) | Leads that grow the registry, "Did we have this job?", the coverage report with a blind-spot list, alert-email leads later. Make the gaps visible rather than pretending. |
| 2 | **Over-filtering hides relevant jobs** | Medium / High | Hard rules only for explicit or certain cases. Unknown never filters. Auditable Filtered and Other-roles tabs with reason counts. Every reported miss becomes a test. |
| 3 | Title and skill rules too literal ("Member of Technical Staff", "SDE II") | High / Medium | A real-title test corpus, low-confidence titles lean towards relevant, a list of unknown terms to review, optional embeddings later |
| 4 | Sources change terms or availability (Recruitee token in Feb 2027, Workable redirects, the SmartRecruiters robots.txt conflict) | High / Medium | Isolated connectors, a policy record and kill switch per source, health monitoring |
| 5 | Rate-limited or blocked because of frequent polling | Medium / Medium | Per-host limits, conditional GETs, an honest UA, backoff, configurable intervals, a hard stop on challenges |
| 6 | Deduplication errors | Medium / Low | Conservative merging and a review queue |
| 7 | Stale listings (jobs closed but still shown) | Medium / Low | The closure rule needs 2 successful runs; leads expire |
| 8 | XSS via job HTML | Low / High | Sanitize at ingest, a CSP, a test corpus |
| 9 | Scope creep for a solo developer | High / High | Phases with exit criteria; breadth comes after the core works end to end |
| 10 | Data loss | Low / Medium | Nightly encrypted backups. Raw records allow full reprocessing. |
| 11 | Laptop asleep means no polling | Certain / Low | Catch-up on wake. Optional small VPS later; that is the only thing that would cost money. |

---

## 14. Phased plan

| Phase | Scope | Exit criteria | Core logic you'll own |
|---|---|---|---|
| **0. Foundations ✅ done 2026-11-29** | npm workspaces, strict TypeScript, ESLint and Prettier, layering and boundary rules (dependency-cruiser), Vitest, Postgres 17 plus our own SQL migrator, pg-boss with a cron heartbeat, config, logging with redaction, localhost guards, a health page | Met: `npm run dev` runs the server and UI. Health shows the database, queue and workers end to end. Planted layering and boundary violations fail `npm run check`. | Migration discipline, the layering rules |
| **1. Discovery core** | **The polite HTTP client** (moved from Phase 0, so it's built and tested with its first real consumers); company registry; ATS detection (URL and careers page); Greenhouse, Lever and Ashby connectors; normalization; exact and URL deduplication; closure rules; HTML sanitization; job list with full-text search and filters; *New since last visit*; Sources page with last-checked times. Seed 30–50 companies. | A week of 2-hourly polls with correct new and closed jobs. Every job shows its source and first-seen time. | Normalization, identity and deduplication, closure rules, detection |
| **2. Search profile and ranking** | Profile form, pre-filled from your resume through the skill dictionary; seed dictionary; job analysis; buckets, score and explanation; Filtered and Other-roles tabs with reason counts; save and dismiss with reasons; background re-ranking | You use the home view daily, and a week of auditing the Filtered tab finds no wrongly hidden relevant job | Analysis rules, bucketing, scoring |
| **3. Coverage** | SmartRecruiters (per decision), Himalayas, Jobicy, HN, Adzuna and Jooble; lead resolution and fuzzy deduplication; board suggestions; "Did we have this job?"; coverage report | Most jobs you find elsewhere are already in the system, and the misses are explained | Lead resolution, fuzzy matching, the coverage model |
| **4. Tracker** | Applied, status, notes and timeline; duplicate-application warning; CSV export | You track every application in the app | Tracking state rules |
| **5. Optional extras** | Workday (per decision), more ATS feeds, alert-email leads, local embeddings, a daily digest, a VPS for polling around the clock | Picked based on the gaps the coverage report shows | — |

---

## 15. Decisions

**Decided (2026-11-29).** Each decision has an ADR in [adr/](adr/).

| Decision | Record |
|---|---|
| Search only, no LLM, ₹0 running cost | [0003](adr/0003-search-only-no-llm.md) |
| Recall over precision | [0004](adr/0004-recall-first-ranking.md) |
| TypeScript monolith, run locally | [0001](adr/0001-typescript-modular-monolith.md) |
| Postgres as the only infrastructure (Homebrew `postgresql@17`, no Docker) | [0002](adr/0002-postgres-only-infrastructure.md) |
| **SmartRecruiters:** honour its robots.txt, so no automated polling. Its companies are covered through leads, "Did we have this job?" and, later, alert emails. Revisit if its robots.txt changes or SmartRecruiters confirms in writing that unauthenticated use of the Posting API is allowed. | [0005](adr/0005-source-compliance.md) |
| **Workday:** published sitemaps plus manual URL import (Phase 5). Never the undocumented CXS JSON. | [0005](adr/0005-source-compliance.md) |
| Tooling: npm workspaces, TypeScript 6.0, Kysely with our own SQL migrator, tsx, Vitest, ESLint, Prettier | [0006](adr/0006-tooling.md) |
| Localhost security: loopback only, Host allow-list, Origin and JSON checks, no CORS | [0007](adr/0007-localhost-security.md) |
| Layered architecture inside feature modules (controller, service, repository, domain) | [0008](adr/0008-layered-architecture.md) |
| Level (fits SDE-1, stretch, not stated, senior, internship) and role are visible default filters with counts. This amends 0004's "seniority is soft". | [0009](adr/0009-level-and-role-filters.md) |
| Target roles: general SWE/SDE, backend, frontend, full stack, data/ML/AI. Mobile, DevOps, QA, systems, security and solutions are hidden with counts. | [0010](adr/0010-target-role-families.md) |
| Job age: sort by posted date. Archive at 30 days, delete at 60, and don't re-import. | [0011](adr/0011-job-age-archive-and-delete.md) |
| robots.txt exception for official keyed APIs whose terms permit our use (Adzuna India) | [0012](adr/0012-keyed-api-robots-exception.md) |

**Seed list:** done in Phase 1.7. 115 companies, 63 of them polled. Add your own from the Companies page, or edit `apps/server/seed/companies.json`.

---

## Appendix A: Deferred scope (application automation)

These are kept so we can pick the work up later. The full design is in [archive/architecture-proposal-v0.1-with-applications.md](archive/architecture-proposal-v0.1-with-applications.md), and the evidence is in [research/automation.md](research/automation.md) and [research/ats_postings.md](research/ats_postings.md).

- **No ATS offers a submission API that candidates can use.** Every one requires credentials from the employer or a partner. That includes Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Personio, JazzHR, BambooHR, Keka and Darwinbox.
- **Hosted forms use risk-scored CAPTCHAs** on submit:

  | ATS | Protection |
  |---|---|
  | Greenhouse | reCAPTCHA Enterprise, falling back to an emailed code |
  | Lever | hCaptcha |
  | Ashby | reCAPTCHA plus an employer spam threshold that can silently reject submissions |
  | Workable | Cloudflare Turnstile, plus detection of AI-assisted applications |
  | SmartRecruiters | DataDome |
  | Workday | Cloudflare plus an account per employer |

  The realistic ceiling is: the tool fills the form, and you solve the challenge and click Submit.
- **Greenhouse publishes each form's questions.** `?questions=true` returns the full question list, so an application can be prepared without a browser.
- **Common India-specific form fields:** current and expected CTC, notice period, total and relevant years, "based in X?", willingness to relocate, gender and Naukri URL.
- **If we resume this work,** it plugs in alongside discovery without changes. It would add a runner process and adapters built around a form schema, a fill plan and a fill report. Playwright would come first, with a browser extension as the alternative.

## Appendix B: Not verified

- Adzuna's free-tier numbers.
- Which host to use with an India Jooble key, and Jooble's API terms.
- Whether Workday's terms apply to employer sites under `*.myworkdayjobs.com`.
- Workday's job-URL slug format and how complete its sitemaps are.
- Whether the Google AI Addendum covers consumer Gmail, and its effective date.
- How unauthenticated use of SmartRecruiters' Posting API is treated.
- ATS patterns marked without ✓ in §8.
- Which ATS Uber and Eternal/Zomato use.
