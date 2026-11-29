# Job Hunter: Architecture and Stack Evaluation

**Status:** Proposal for discussion. Nothing is implemented or scaffolded.
**Date:** 2026-11-29
**Research basis:** 7 researchers worked from official docs and live public endpoints, and 3 independent fact-checkers then re-checked the high-stakes claims: application APIs, auth, rate limits and terms of service. The raw notes, including what could not be verified, are in [docs/research/](research/). Verdicts: aggregators had 23 claims confirmed and 6 partly correct. ATS APIs had 24 confirmed, 5 partly correct and 2 refuted, and the corrections are applied here. Automation had 31 confirmed and 5 partly correct.

---

## 0. Summary

### Recommendation

The recommendation is a **local-first TypeScript modular monolith** that runs on your Mac:

- **One repository** with three workspace packages: `web`, `server` and `core`.
- **Two runtime processes:**
  - `server`: HTTP API, background workers and the scheduler.
  - `runner`: browser automation, run headed (visible) while you are present.
- **One PostgreSQL database** that also serves as the job queue, via pg-boss.
- **No Redis, Celery, message broker, microservices or cloud infrastructure.**

### Five research findings that shaped the design

1. **No ATS offers a submission API that candidates can use.** Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Personio, JazzHR, BambooHR, Keka and Darwinbox all require credentials issued by the employer or an approved partner. For example, Greenhouse's docs say *"the HTTP Basic Auth API token is a secret key. Any form posts should be proxied by your own servers."* **Every application therefore goes through the hosted form in a browser.**

2. **Every major hosted form we checked runs a risk-scored CAPTCHA when you submit:**
   - Greenhouse: reCAPTCHA Enterprise, falling back to an 8-character emailed code.
   - Lever: hCaptcha on Submit.
   - Ashby: reCAPTCHA plus an employer-set spam threshold that *silently rejects* applications.
   - Workable: Cloudflare Turnstile.
   - SmartRecruiters: DataDome.
   - Workday: Cloudflare plus a candidate account per employer.

   Several ATSs also detect and tag automated or AI-assisted applications. **Realistically, automation can fill everything, but you will still solve the challenge and click Submit.** The design accepts that limit rather than fighting it. Unattended submission is not an MVP goal, and for these forms it may never be appropriate.

3. **The best discovery sources are employers' own public ATS boards.** Greenhouse, Lever, Ashby and SmartRecruiters serve full descriptions with no auth. Aggregators (Adzuna, Jooble) return **snippets only**. Himalayas requires that you apply through its own link. So a **registry of companies and their ATS boards** is a core component, and aggregator or email hits are treated as *leads* to resolve to an employer board.

4. **India's dominant channels have no job-seeker API and prohibit automation.** This covers Naukri, LinkedIn, Indeed, Instahyre, Cutshort, foundit, hirist and Wellfound. Indeed's terms (updated 29 Sep 2026) name *"AI or Agentic AI"* explicitly. The only legitimate path is **their alert emails in your own inbox**, parsed *without* following the links.

5. **Greenhouse's public API returns the full application form.** `GET /jobs/{id}?questions=true` gives questions, required flags, types, options, EEOC questions and GDPR consent. Greenhouse is the largest ATS in our India sample, so for it we can prepare an application completely **before opening a browser**.

### Which ATSs Indian employers use (32 India-hiring employers sampled)

| ATS | Employers |
|---|---|
| Greenhouse (6) | Razorpay, Groww, InMobi, Stripe, Databricks, Coinbase |
| Workday (6) | Postman, BrowserStack, Sprinklr, Salesforce, Adobe, Nvidia |
| Lever (4) | CRED, Meesho, Paytm, Zeta |
| SmartRecruiters (3) | Swiggy, PhonePe, Freshworks |
| TurboHire (2) | Flipkart, Ola |
| Custom (3) | Zerodha, Google, Uber |
| One each | Ashby (Atlan), Eightfold (Microsoft), iCIMS (Atlassian), Avature (Intuit), Zoho Recruit (Zoho), Rippling ATS (Rippling) |
| No public ATS | Eternal/Zomato |

Boards move over time: PhonePe went from Greenhouse to SmartRecruiters, and Postman from Greenhouse to Workday. The company-to-ATS registry must be built from data and re-detected periodically.

---

## 1. Product understanding

### Who and what

You are the only user. You're a software engineer based in India and open to roles in India and internationally or remote. The system should:

1. Find relevant openings continuously.
2. Rank them with an honest, explainable relevance score.
3. Prepare high-quality applications from facts you have confirmed.
4. Fill ATS forms for you.
5. Keep a reliable record of what was actually submitted and what happened afterwards.

It is not a SaaS product, and multi-user support is out of scope. Its data stays on your machine.

### Main workflows

| # | Workflow | Who drives it | Output |
|---|---|---|---|
| W1 | **Onboarding.** Upload a resume. The LLM extracts a profile draft. You review, correct and confirm it. You set preferences and list target companies. | You + system | Confirmed profile v1, preferences v1, company watchlist |
| W2 | **Discovery** (continuous). Poll each source on its own schedule, store raw payloads, normalize, deduplicate, enrich and match. | System (background) | Ranked, explained job list |
| W3 | **Triage.** Review ranked jobs and shortlist or dismiss them, optionally with a reason. Your decisions become labelled data for tuning. | You | Shortlist |
| W4 | **Preparation.** Create an application, get the form's field list (its schema) and map each field to your profile and answer bank. Missing answers become inbox tasks. Open-ended answers become drafts you must approve. | System + you | An *application packet*, ready for review |
| W5 | **Execution** (you must be present). Approve the packet. The runner opens a visible browser and fills the form. You handle any login, CAPTCHA or emailed code, review, and click Submit. The runner records the evidence. | You + runner | Submission record with evidence, or a clear failure |
| W6 | **Tracking.** Confirmation and outcome emails plus your manual updates build a timeline per application. | System + you | Status and outcome history |
| W7 | **Maintenance.** Monitor source and adapter health, re-detect moved boards, purge expired data, take backups. | System | A healthy system |

### Invariants the code must enforce (not just intend)

- **No invented facts.** Anything stated about you comes from your confirmed profile or an answer you approved. Code checks that every LLM-drafted claim cites a fact ID that exists.
- **One application per posting.** This is a database constraint. A second, fuzzy check warns about similar postings at the same company.
- **Prepared is not submitted.** Status `submitted` requires evidence: the confirmation page was observed, a confirmation email arrived, or you confirmed it yourself.
- **Submission is never retried automatically.** If it is unclear whether a submission happened, the system asks you.
- **Discovery is independent of applications.** Discovery and matching work with no browser and no runner.
- **Every automated action is recorded:** attempts, traces, screenshots and LLM calls.
- **We never bypass a protection.** A 403, a challenge page, a CAPTCHA or a login wall stops that path and hands it to you.

### Out of scope for the MVP

Multi-user support, payments, a mobile app, unattended submission, any automation of LinkedIn, Indeed or Naukri, resume rewriting or tailoring (choosing among resumes you supply *is* in scope), and cover letters (possible later through the drafting pipeline).

---

## 2. Stack comparison

Option C, "full-stack TypeScript", is evaluated here as **Next.js**, the most common choice. React Router v8 framework mode and TanStack Start (which reached 1.0 on 2026-10-13) are covered in the notes.

| Criterion | **A: React + Node + PG + Playwright** | **B: React + FastAPI + PG + Playwright** | **C: Next.js full-stack** |
|---|---|---|---|
| Development speed for you | **High.** One language, and the one you're strongest in. Types are shared end to end. | Medium. Two languages, plus regenerating API types on every change (openapi-typescript or Hey API; Hey API is still 0.x). | High at first. Slower once you need things Next doesn't model, such as long-running workers. |
| Maintainability solo | **High.** One toolchain and one validation library (zod 4). | Medium. Two toolchains and two validation layers (Pydantic and zod) that must stay in sync. | Medium. RSC and caching semantics, a new major roughly every year, and monthly security releases. |
| Browser automation | **Best.** Playwright 1.65 for Node has the full toolset. Playwright Test, UI mode and component testing are **Node-only**, and they're useful for testing adapters against saved forms. | Same automation API in Playwright Python 1.65, with codegen, Inspector and trace viewer, but no Playwright Test runner or UI mode. | Same as A, but it must run outside the Next process. |
| Background jobs | **pg-boss 12** (published 2026-11-25): cron, singleton deduplication, retries with backoff, dead-letter queues, throttling, and **enqueue inside your own transaction**. Postgres only. | Procrastinate 3.12 (needs Postgres 15+). Celery, RQ and arq all need Redis or RabbitMQ, and arq is maintenance-only. | No worker model (only `after()` and the `register` hook), so you need a separate process anyway. |
| Data ingestion | Good: fetch, zod, streaming JSON. | Good. Richer data tooling (pandas), which we don't need. | Same as A. |
| LLM integration | `@anthropic-ai/sdk` with zod schemas for structured outputs. | `anthropic` with Pydantic. Equivalent. | Same as A. |
| Resume parsing | unpdf and mammoth for text. **Claude reads PDFs natively**, so we don't need layout-heavy parsers. | Best ecosystem (pdfplumber, docling), but docling pulls in torch and PyMuPDF is AGPL. It's an advantage we mostly don't need. | Same as A. |
| Deployment complexity (local) | One runtime plus Postgres. | Two runtimes plus Postgres. | One runtime plus Postgres plus a framework build. |
| Long-term extensibility | Good. A future browser extension (see §9) would also be TypeScript and could share the form-schema types. | Best if the project ever becomes ML-heavy, for example training models. | Coupled to the framework's release cycle. |

### Verdict: Option A, refined, with no full-stack framework

Use a Vite React SPA and a Fastify server. You get Option C's single language without its framework overhead.

Option C buys server rendering and routing. A localhost tool used by one person needs neither, and you still need a separate worker process.

Option B would win only if matching became genuinely ML-heavy. The design deliberately avoids that: deterministic rules, an LLM API, and possibly a small local embedding model, which transformers.js can run in Node. If that changes, a Python worker can consume a pg-boss queue later without changing anything else.

### What we don't need at the start

| Technology | Verdict | Why |
|---|---|---|
| Redis | No | pg-boss uses Postgres row locks (`SKIP LOCKED`). Volumes are tiny, around 10³–10⁴ jobs a day at most. |
| Celery, RabbitMQ, a message bus | No | No cross-language consumers and no fan-out at scale. |
| Temporal, Trigger.dev, Inngest, Hatchet | No | Each adds a separate server. Trigger.dev's self-hosted minimum is about 7 vCPU and 14 GB RAM. Temporal's SQLite mode is "only for development". |
| DBOS Transact | Not now | It's a library with no new server, using Postgres-backed durable workflows. If the application state machine ever outgrows a table plus pg-boss, this is the escape hatch. |
| Microservices | No | One codebase. Two processes, for the reasons in §4.1. |
| Docker | Optional | Native Postgres (Postgres.app, which includes pgvector, or Homebrew) is simpler on a Mac. A compose file can come later. |
| A vector database | No | pgvector inside the same Postgres, and only from Phase 6. |
| Kubernetes or cloud hosting | No | Local-first. Discovery can move to a small VPS later without changing the design, but the runner stays on your Mac. |

---

## 3. Recommended stack

All versions were verified on 2026-11-29. Pin exact versions in the lockfile, because several 2026 majors and release candidates are live (for example, `npm i prisma` now installs an RC).

| Concern | Choice | Notes |
|---|---|---|
| Language/runtime | TypeScript (strict), Node **current LTS, ≥22** | Google's client libraries need Node 22 or later. |
| Monorepo | pnpm workspaces | Three packages, see §4.3. |
| UI | React + **Vite** SPA, TanStack Router + TanStack Query | No SSR. Pick your own component kit; shadcn/ui is a sensible default. |
| API | **Fastify 5** + zod 4 type provider, REST/JSON | pino logging is built in. Fastify 6 is in alpha, so expect a migration eventually. |
| Database | **PostgreSQL 17** + pgvector 0.8.x | Postgres 16 or 17 keeps you compatible with pgvector 0.9, which drops Postgres 13 and 14. |
| Data access | **Kysely 0.29** + plain-SQL migrations | SQL stays the source of truth and the query builder adds little magic. Drizzle is a fine alternative, but its 1.0 is still an RC with breaking changes. Avoid Prisma, which is mid-transition from 7 to 8. |
| Queue/scheduler | **pg-boss 12** | Transactional enqueue through the Kysely adapter. Pin the major version, because it moves quickly. |
| Browser automation | **Playwright 1.65** (Chromium, headed, dedicated persistent profile) | No stealth plugins, ever. |
| LLM | Anthropic API via `@anthropic-ai/sdk` | Native PDF input, structured outputs (`output_config.format`), prompt caching, and Message Batches at 50% cost for bulk work. See §5.4. |
| Document text | `unpdf` (PDF) and `mammoth` (DOCX) | Text for hashing, search and DOCX input. Structure comes from the LLM. Avoid `pdf-parse`, which is stale and pins an old pdf.js. |
| Embeddings (Phase 6, optional) | `@huggingface/transformers`, small local model, stored in pgvector | Keeps resume data on the device. Anthropic has no embedding model; its docs point to Voyage AI, which is optional. |
| Mail (Phase 5) | JMAP (Fastmail) / `@googleapis/gmail` / `imapflow` + `postal-mime` | `mailparser` is in maintenance mode. |
| Secrets | macOS Keychain via `@napi-rs/keyring` | `keytar` is archived. |
| Tests | Vitest; Playwright Test for adapter fixtures | See §12.4. |
| Boundary enforcement | dependency-cruiser (or eslint-plugin-boundaries) | `core` may not import I/O, Fastify, Kysely or Playwright. |

**Deliberately rejected:**
- Next.js, because it has no worker model.
- NestJS, because its structure is ceremony for a solo developer.
- Prisma, because of the version churn.
- `browser-use`, Skyvern and Stagehand cloud, because they are built around stealth and CAPTCHA solving, which this project rules out.
- Playwright MCP or any LLM-driven browser on the submit path, because it is nondeterministic and opens a prompt-injection surface.
- PyMuPDF (AGPL) and keytar (archived).

---

## 4. High-level architecture

### 4.1 Runtime view

```mermaid
flowchart LR
  subgraph Mac["Your Mac - everything runs locally"]
    UI["Web UI<br/>React SPA<br/>127.0.0.1 only"]
    subgraph Server["server process"]
      API["HTTP API<br/>Fastify"]
      WK["Workers + scheduler<br/>pg-boss"]
    end
    subgraph Runner["runner process"]
      RN["Application runner<br/>ATS adapters"]
      BR["Headed Chromium<br/>dedicated profile"]
    end
    DB[("PostgreSQL 17<br/>data + queue")]
    FS[("App data dir<br/>resumes, traces, profile")]
    KC["macOS Keychain<br/>API keys, tokens"]
  end
  UI <--> API
  API <--> DB
  WK <--> DB
  RN <--> DB
  RN --> BR
  WK --> X1["ATS public APIs,<br/>aggregators, feeds"]
  WK --> X2["Anthropic API"]
  WK --> X3["Job mailbox<br/>JMAP / Gmail"]
  BR --> X4["ATS hosted<br/>application forms"]
```

**Why the runner is a separate process:**

- It has a different failure mode. A hung page or a browser crash must not take down the API or discovery.
- It needs a display and needs you present.
- It runs one job at a time.
- It lets the `server` move to a small VPS later, so discovery runs while your laptop sleeps, while the runner stays local next to your browser profile.

Both processes come from the same codebase and are started by one command. They coordinate only through Postgres, using pg-boss jobs and table state. There is no direct RPC.

### 4.2 Components

I changed your A–J list in five ways:
- **Added:** a company and ATS registry, an LLM gateway, mail ingestion, and a platform layer.
- **Merged:** ingestion, normalization and deduplication into one job catalog. Deduplication stays a pure library.
- **Renamed:** the notification centre to an **inbox**, because its items are *tasks that block progress*, not just messages.
- **Split:** application preparation (server) from execution (runner).
- **Expanded:** tracking into the application lifecycle.

| Component | Was | Responsibility | Owns (tables) |
|---|---|---|---|
| **Source connectors** | A | One module per source. Fetches pages of raw records and normalizes them with pure functions. No database access. | none |
| **Job catalog** | B + C | Runs ingestion, stores raw payloads, normalizes, resolves identity and deduplicates, detects closed jobs, and keeps provenance and attribution. | `source_target`, `ingestion_run`, `raw_job_record`, `job_posting`, `job_posting_source`, `dedup_review` |
| **Company & ATS registry** | new | Companies, aliases and domains. Detects ATS boards from careers pages, URLs and embeds. Re-detects them and tracks board health. | `company`, `ats_board` |
| **Profile** | D | Resume documents, LLM extraction into a draft, your review, and confirmed **versioned** profiles whose facts have IDs. | `resume_document`, `candidate_profile` |
| **Preferences** | D | Versioned job preferences. | `preference_set` |
| **Answer knowledge base** | G | Canonical questions, aliases that match form wording, and answers with context and a validity window. | `canonical_question`, `question_alias`, `answer` |
| **Matching engine** | E | Stage-1 deterministic filters, requirement extraction (cached), and stage-2 evidence-grounded scoring with explanations. | `job_requirements`, `match_evaluation`, `job_decision` |
| **Application lifecycle** | F + J | Creates applications, gets form schemas, maps fields, assembles the packet, runs the state machine, and records attempts, events and outcomes. | `application`, `application_form`, `application_answer`, `application_attempt`, `application_event` |
| **ATS adapters + runner** | H | Detection, form inspection, filling, read-back checks and submission observation, one adapter per ATS. | none (writes through the lifecycle service) |
| **Inbox** | I | Typed, deduplicated tasks that block progress (a missing answer, a draft to approve, a duplicate to confirm, "did it go through?"). One task can unblock many applications. | `inbox_task`, `inbox_task_link` |
| **Mail ingestion** | new | Reads the job mailbox, parses alert emails into leads (without following links), and turns ATS emails into application signals. | `mail_message` |
| **LLM gateway** | new | The only path to the LLM. Holds the prompt registry, schemas, caching, cost ledger, budget, redaction policy and refusal handling. | `llm_call`, `llm_cache` |
| **Platform** | new | Polite HTTP client, queue, config, secrets, logging and the clock. | none (pg-boss owns its schema) |
| **Web UI** | J | Dashboard, job detail with explanation, inbox, application review, timeline and source health. | none |

### 4.3 Code organisation (proposal, not yet created)

```
job-hunter/
  apps/
    web/                 React + Vite SPA
    server/              Node: three entry points share all modules
      src/entry/api.ts       Fastify HTTP API
      src/entry/worker.ts    pg-boss workers + schedules
      src/entry/runner.ts    Playwright runner (separate process)
      src/modules/<module>/  service.ts, repo.ts, routes.ts, jobs.ts per module
      src/platform/          http client, llm gateway, queue, secrets, config, logging
      migrations/            plain SQL, forward-only
  packages/
    core/                Pure domain: types, zod contracts, normalization, dedup,
                         filters, scoring, field mapping, state machines.
                         No I/O; imports nothing from server or web.
  docs/
    architecture-proposal.md   (this file)
    adr/                       one decision per file, once we agree
    research/                  source notes, verified 2026-11-29
```

**Layering rules (enforced by tooling, not by convention):**
- `core` imports nothing that does I/O.
- `server` modules call each other only through each module's `service.ts`, never through another module's repository.
- `web` imports `core` only for types and zod contracts.

**Ports (interfaces) exist only where there is a real second implementation or a test seam.** Those are `Http`, `LlmClient`, `Clock`, `BrowserSession` and `MailboxReader`. There are no generic repository interfaces "for testability"; repository code is tested against a real Postgres.

---

## 5. Data flow: from discovery to a confirmed application

```mermaid
flowchart TD
  S1["ATS boards<br/>full jobs"] --> P
  S2["Aggregators + feeds<br/>leads"] --> P
  S3["Alert emails<br/>leads"] --> P
  P["source.poll<br/>connector.fetchPage"] --> RAW[("raw_job_record<br/>stored only when changed")]
  RAW --> N["normalize - pure"]
  N --> D{"resolve identity<br/>+ dedup"}
  D -->|new| JP[("job_posting")]
  D -->|same job| JPS[("job_posting_source<br/>provenance")]
  D -->|uncertain| T1["inbox: same job?"]
  JP --> F1{"Stage 1a<br/>deterministic, no LLM"}
  F1 -->|reject + reasons| HID["hidden, explainable"]
  F1 -->|pass or unknown| EN["enrich: LLM extracts requirements<br/>cached per content hash"]
  EN --> F2{"Stage 1b<br/>hard rules on extracted requirements"}
  F2 -->|reject + reasons| HID
  F2 -->|pass| SC["Stage 2: relevance score<br/>evidence-grounded"]
  SC --> DASH["Dashboard: ranked + explained"]
  DASH -->|you shortlist| APP[("application: draft")]
  APP --> PREP["prepare: form schema,<br/>field mapping, answer bank"]
  PREP -->|missing answers / drafts| INB["inbox tasks"]
  INB -->|your answers + approvals| KB[("answer KB")]
  KB --> PREP
  PREP --> REV["ready for review"]
  REV -->|you approve| RUN["runner: open, inspect,<br/>drift check, fill, verify"]
  RUN -->|"you: login / CAPTCHA / code,<br/>review, click Submit"| OBS["observe confirmation"]
  OBS -->|evidence| SUB["submitted"]
  OBS -->|unclear| ASK["inbox: did it go through?"]
  SUB --> TRK["tracking: emails + manual updates"]
```

### 5.1 Discovery and catalog

1. **Schedule.** The scheduler enqueues `source.poll` per target, and its singleton key prevents overlapping runs. A target is one ATS board, or one saved query for an aggregator or feed.
2. **Fetch.** The connector returns pages of `RawRecord`s through the polite HTTP client (§11.6). The ingestion service writes `raw_job_record` and enqueues `job.normalize` **in the same transaction**. A raw record is written only when its content hash changes.
3. **Normalize.** A pure function turns the source payload into a `NormalizedJob`. Raw records are kept, so a better normalizer can be re-run over history.
4. **Resolve identity and deduplicate** (§5.2). The result attaches to an existing `job_posting`, creates a new one, or opens a review task.
5. **Close jobs.** This applies only to sources whose listing is complete (`completeSnapshot`: ATS boards). A job is marked closed only **after a run completes successfully** and the job has been missing from 2 consecutive runs. A failed run never closes anything.

### 5.2 Deduplication strategy

Deduplication is layered, and its policy is conservative.

| Layer | Signal | Action |
|---|---|---|
| 1. Exact | `(ats_provider, board_key, ats_job_id)`, which also covers `gh_jid` on company domains and Lever or Ashby IDs parsed from URLs | Auto-merge |
| 2. Canonical URL | Apply URL with tracking parameters removed and host normalized. EU hosts such as `job-boards.eu.greenhouse.io` and `jobs.eu.lever.co` map to the same identity. | Auto-merge |
| 3. Lead resolution | An aggregator or email lead has company + title + location but no ATS ID. Resolve the company through the registry, then search *that company's* board for a normalized title match within a date window. | Link the lead to the board posting at high confidence, otherwise a review task |
| 4. Fuzzy | Normalized company (legal suffixes removed: Pvt Ltd, Private Limited, Technologies), normalized title (seniority tokens, roman numerals), location overlap, description similarity (shingles; embeddings later) | Score ≥ high: merge. Middle band: review task. Low: keep separate |

The policy is to **prefer a false split over a false merge.** A false merge hides a job. A false split only shows a duplicate, and the application-time guard catches it: before creating an application, look for any application to the same company with a similar title in the last 90 days, and require confirmation if one exists. Deduplication is a pure `core` function, tested with tables of real pairs.

### 5.3 Matching engine

The score measures **relevance to your profile and preferences, from 0 to 100, with a breakdown of its parts. It is not a probability of being hired.**

**Stage 1a: deterministic and cheap.** Runs on every job, with no LLM.
- Your exclusions: company, keyword, job type.
- Employment type.
- Location compatibility, which includes remote eligibility. For example, "Remote – US only" fails for you unless your preferences allow it. Sources: Ashby `isRemote`/`workplaceType`, Himalayas `locationRestrictions`, JSON-LD `applicantLocationRequirements`.
- Title seniority band, from rules on tokens such as intern, junior, senior, staff, principal, lead and manager.
- Years of experience from a regex (`(\d+)\+?\s*(?:-|to)?\s*(\d+)?\s*years`), allowing a +2-year stretch.
- Salary floor, when a salary is known.
- Posting age.
- Already applied or dismissed.

Each job gets `pass`, `reject` with reasons, or `unknown`. Missing data is never a rejection.

**Enrichment: LLM.** Runs once per job *version* (content hash), and only for jobs that passed Stage 1a. It extracts structured requirements: must-have and nice-to-have skills, years, seniority, responsibilities, tech stack, location and visa constraints, and degree requirements. The result is cached in `job_requirements`, keyed by content hash and extractor version.

**Stage 1b: deterministic.** The same hard rules run again on the extracted requirements. Examples: a degree you don't have that is marked mandatory, or a visa you need that the job does not sponsor.

**Stage 2: relevance, evidence-grounded.**
- **Skill overlap** is deterministic. Your skills are matched to required skills through an alias table (JS → JavaScript, Postgres → PostgreSQL). Evidence weighting depends on where the skill appears: in a recent experience bullet, in an older role, or only in your skills list.
- **Requirement evidence.** For each extracted requirement, the LLM returns `met | partial | not_met | unclear` plus the **fact IDs** from your profile that support it. Code rejects any cited ID that doesn't exist, and a requirement whose evidence is invalid becomes `unclear`.
- **The score** is a weighted, *deterministic* formula over must-have coverage, nice-to-have coverage, seniority fit, stack fit and preference bonuses. The weights are versioned (`evaluator_version`).
- **The explanation** is assembled from the structured results: strengths, gaps, and why it passed or failed each filter. An optional one-paragraph LLM summary can be added on top.
- **Re-evaluation** happens automatically when the profile, preferences or evaluator version change, because `match_evaluation` is keyed by all of them.
- **Calibration.** Your shortlist and dismiss decisions build an evaluation set for tuning the weights and choosing models.

In Phase 6, embeddings add a "semantic coverage" component: the best similarity between each job responsibility and your experience bullets. It's a cheap pre-ranking signal, not a replacement for the evidence step.

### 5.4 Where the LLM is used

The principle is that **LLMs extract and draft, and code decides**.

| Task | Uses LLM? | Notes |
|---|---|---|
| Resume → structured profile draft | Yes, once per resume | Native PDF input plus a structured-output schema. You review and confirm; nothing is auto-confirmed. |
| Stage-1 filters, skill overlap, score | **No** | Deterministic and unit-tested. |
| Job description → requirements | Yes, once per job version, after Stage 1a | Can use the Batch API at 50% cost, because it isn't latency-sensitive. |
| Requirement evidence | Yes, only for jobs that passed Stage 1b | Fact-ID grounding is validated in code. |
| Mapping a form question to a canonical question | Rules first; the LLM *suggests* only for unknown questions | You confirm each mapping once, and it is saved as an alias. |
| Open-ended answers ("Why us?") | Yes | Grounded drafts, each claim with fact IDs. **Your approval is always required**, and drafts are never reused silently. |
| Parsing HN "Who is hiring" posts | Yes | The posts are free text. |
| Email classification | Rules first (sender and subject patterns); LLM as fallback | |
| Driving the browser | **No** | Deterministic adapters only. |

**Model choice is your decision.** The Anthropic guidance I follow defaults to **Claude Opus 5.5** ($4 in / $20 out per million tokens). A cheaper tier is a cost/quality trade-off you should decide on evidence. Here is a rough estimate for requirement extraction, assuming about 200 new jobs a day past Stage 1a and about 3k input and 0.6k output tokens per job:

- **Opus 5.5:** about $0.024 per job, about **$140/month**, or about $70 with the Batch API.
- **Haiku 5.5** ($0.10 / $0.50): about $0.0006 per job, about **$4/month**.

These are lower bounds, because Opus 5.5 always thinks: thinking can't be disabled, only reduced with `effort`, and thinking tokens bill as output. My proposal is to start on Opus 5.5 and build the small evaluation set in Phase 2, then decide per route whether Haiku 5.5 holds quality for bulk extraction.

**LLM gateway responsibilities:**
- A versioned prompt registry.
- zod schemas converted to JSON Schema for `output_config.format`.
- A cache keyed by (purpose, prompt version, model, input hash).
- A prompt-cache-friendly layout: a stable profile block first, the variable job text last.
- A daily budget with a hard stop.
- A per-call ledger of tokens, cost and latency.
- Typed error handling.
- Checking `stop_reason` (including `refusal`) before reading content, with the server-side fallback option enabled on Opus 5.5.
- A redaction policy per purpose (§10).
- Wrapping untrusted text (job descriptions, emails) as data, never as instructions.

---

## 6. Data model

### 6.1 Entity relationships (core tables)

```mermaid
erDiagram
  company ||--o{ ats_board : has
  company ||--o{ job_posting : posts
  ats_board ||--o{ source_target : "polled as"
  source_target ||--o{ ingestion_run : runs
  ingestion_run ||--o{ raw_job_record : fetched
  job_posting ||--o{ job_posting_source : "seen via"
  raw_job_record ||--o{ job_posting_source : "resolves to"
  job_posting ||--o{ job_requirements : extracted
  job_posting ||--o{ match_evaluation : scored
  candidate_profile ||--o{ match_evaluation : against
  preference_set ||--o{ match_evaluation : against
  resume_document ||--o{ candidate_profile : "parsed into"
  job_posting ||--o| application : "applied via"
  application ||--o| application_form : "has schema"
  application ||--o{ application_answer : contains
  application ||--o{ application_attempt : attempted
  application ||--o{ application_event : timeline
  canonical_question ||--o{ question_alias : "matched by"
  canonical_question ||--o{ answer : "answered by"
  answer ||--o{ application_answer : "reused in"
  inbox_task ||--o{ inbox_task_link : blocks
  application ||--o{ inbox_task_link : "blocked by"
  mail_message }o--o| application : signals
```

### 6.2 Tables and key constraints

All tables have `id`, `created_at` and `updated_at`. `jsonb` columns are validated by zod schemas in `core` when written.

**Profile and preferences**
- `resume_document`: `filename`, `mime`, `sha256 UNIQUE`, `storage_path` (in the app data directory, outside the repo), `extracted_text`, `label`. Example labels: "backend", "full-stack".
- `candidate_profile`: `version`, `status draft|confirmed`, `resume_document_id`, `data jsonb`, `confirmed_at`. A confirmed version is **immutable**. The current profile is the latest confirmed version.
  - `data` is one document: identity, contact, links, `experiences[]` (each with `bullets[]`), `education[]`, `skills[]`, `projects[]`, `certifications[]`. **Every experience, bullet and skill has a stable fact ID** (for example `exp_3.b2`), kept across versions when unchanged. Matching and drafting cite these IDs.
  - *Why a JSONB document rather than normalized tables:* there is one user, the profile is always read whole, versioning is trivial, and fact IDs give the referential handle we need for grounding.
- `preference_set`: `version`, `active`, `data jsonb`. It holds titles, role families, locations, workplace types, seniority band, salary floors per currency, include/exclude companies, exclude keywords, employment types, visa needs and the stretch tolerance.

**Answer knowledge base** (the core of the inbox loop)
- `canonical_question`: `key UNIQUE` (for example `work_authorization`, `requires_sponsorship`, `notice_period_days`, `current_ctc`, `expected_ctc`, `total_experience_years`, `willing_to_relocate`, `current_city`, `gender`, `naukri_profile_url`), `answer_type`, `context_dims` (which context keys matter: `country`, `city`, `role_family`, `company`), `sensitivity normal|sensitive|eeo`, `default_validity` (for example 90 days for `expected_ctc`), `derivation` (optional deterministic rule, for example `based_in_city(X) := current_city == X`).
- `question_alias`: `normalized_text_hash`, `raw_text`, `ats`, `canonical_key`, `mapped_by rule|llm_suggested|you`, `confirmed_at`. This maps "Are you based out of Bangalore ?" to `based_in_city{city:Bengaluru}`.
- `answer`: `canonical_key`, `context jsonb` (for example `{country:"US"}`), `context_hash`, `value jsonb` (typed: INR amounts with a fixed/variable breakdown, days, booleans, enums), `status draft|approved|retired`, `provenance you|derived|llm_draft`, `valid_from`, `valid_until`, `supersedes_id`.
  - **Constraint:** `UNIQUE (canonical_key, context_hash) WHERE status = 'approved'`.
  - Lookup uses the most specific matching context. Answers are never reused across a context that differs: US work authorization ≠ India work authorization.

**Companies and catalog**
- `company`: `name`, `normalized_name`, `aliases[]`, `domains[]`, `careers_url`, `watch`, `excluded`.
- `ats_board`: `company_id`, `provider`, `board_key`, `region`, `detected_from`, `detected_at`, `health ok|stale|gone`, `last_ok_at`. `UNIQUE (provider, board_key, region)`.
- `source_target`: `connector_id`, `ats_board_id NULL`, `query jsonb NULL`, `schedule`, `enabled`, `cursor jsonb`, `health`, `policy_override jsonb`.
- `ingestion_run`: `source_target_id`, `started_at`, `finished_at`, `status`, `counts jsonb`, `error`.
- `raw_job_record`: `source_target_id`, `external_id`, `content_hash`, `payload jsonb`, `fetched_at`, `run_id`. `UNIQUE (source_target_id, external_id, content_hash)`.
- `job_posting`: `company_id`, `title`, `normalized_title`, `description_html`, `description_text`, `locations jsonb`, `workplace_type`, `remote_eligibility jsonb`, `employment_type`, `seniority`, `compensation jsonb`, `apply_url`, `canonical_url`, `ats_provider`, `ats_board_id`, `ats_job_id`, `is_lead` (snippet-only), `status open|closed|unknown`, `first_seen_at`, `last_seen_at`, `closed_at`, `content_hash`. `UNIQUE (ats_provider, ats_board_id, ats_job_id) WHERE ats_job_id IS NOT NULL`.
- `job_posting_source`: `job_posting_id`, `raw_job_record_id`, `match_method exact|url|lead|fuzzy|you`, `confidence`, `source_url`, `attribution jsonb`, `apply_via employer|source_link`. Provenance is kept so per-source terms can be honoured: attribution labels, applying through the source's link, purging on expiry.
- `dedup_review`: `job_a`, `job_b`, `score`, `decision pending|same|different`.

**Matching**
- `job_requirements`: `job_posting_id`, `content_hash`, `extractor_version`, `model`, `data jsonb`. `UNIQUE (job_posting_id, content_hash, extractor_version)`.
- `match_evaluation`: `job_posting_id`, `job_content_hash`, `profile_version`, `preference_version`, `evaluator_version`, `stage1 jsonb` (result + reasons), `components jsonb`, `score`, `explanation jsonb`. A `UNIQUE` index covers all of the version keys.
- `job_decision`: `job_posting_id`, `decision shortlist|dismiss`, `reason`, `at`.

**Applications**
- `application`: `job_posting_id`, `resume_document_id`, `profile_version`, `status` (§9.3), `outcome none|acknowledged|interviewing|offer|rejected|no_response|withdrew`, `ats_provider`, `apply_url`, `submitted_at`, `submission_evidence jsonb`.
  - **Constraint:** `UNIQUE (job_posting_id) WHERE status <> 'withdrawn'`.
- `application_form`: `application_id`, `source public_api|dom`, `schema jsonb`, `schema_hash`, `captured_at`.
- `application_answer`: `application_id`, `field_key`, `canonical_key NULL`, `answer_id NULL`, `value jsonb`, `provenance kb|profile|derived|llm_draft|you`, `status pending|approved`, `approved_at`.
- `application_attempt`: `application_id`, `attempt_no`, `adapter_id`, `adapter_version`, `started_at`, `ended_at`, `last_step`, `outcome`, `fill_report jsonb`, `trace_path`, `screenshots[]`, `error_code`, `error_detail`.
  - **Constraint:** `UNIQUE (application_id) WHERE ended_at IS NULL`, which allows only one live attempt at a time.
- `application_event`: append-only. `application_id`, `at`, `type`, `from_status`, `to_status`, `payload`, `actor you|system|mail`.

**Inbox, mail and LLM**
- `inbox_task`: `type` (`missing_answer`, `approve_draft`, `confirm_mapping`, `review_application`, `confirm_submission`, `same_job`, `attempt_failed`, `source_broken`, `login_needed`), `status open|resolved|dismissed`, `dedupe_key`, `payload jsonb`, `resolved_at`.
  - **Constraint:** `UNIQUE (dedupe_key) WHERE status = 'open'`. For example, `missing_answer:work_authorization:{country:US}` is asked once even when five applications need it.
- `inbox_task_link`: `inbox_task_id`, `application_id`. Resolving a task re-enqueues `application.prepare` for every linked application.
- `mail_message`: `provider_message_id UNIQUE`, `received_at`, `from_addr`, `subject`, `classification`, `parsed jsonb`, `application_id NULL`, `job_posting_id NULL`. This is minimal storage, not a mail archive.
- `llm_call` / `llm_cache`: `purpose`, `prompt_version`, `model`, `input_hash`, token counts, `cost_usd`, `latency_ms`, `status`.

---

## 7. Job-source connector interface

The design goal is that **adding a source means adding one folder and one registry line.** Connectors are pure apart from I/O through an injected context. They never touch the database, and they are tested against recorded responses.

```ts
// packages/core/src/sources/connector.ts
import type { z } from "zod";

export type SourceKind = "ats_board" | "aggregator" | "feed";

export interface JobSourceConnector<Config, Cursor = undefined> {
  readonly id: string;                        // "greenhouse" | "lever" | "adzuna" | "himalayas" | "hn_whoishiring" ...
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
  fullDescription: boolean;   // false for Adzuna/Jooble: jobs become leads (is_lead = true)
  completeSnapshot: boolean;  // true for ATS boards: absence across successful runs => closed
  formSchema: boolean;        // true for Greenhouse (?questions=true)
  compensation: "yes" | "sometimes" | "no";
}

export interface SourcePolicy {
  minInterval: { hours: number };      // e.g. Remotive >= 6h ("max 4 times a day")
  dailyRequestBudget?: number;         // e.g. Jooble free plan: 100 requests/day/key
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
  descriptionHtml?: string;               // absent for leads
  locations: NormalizedLocation[];        // { city?, region?, country (ISO-2)?, raw }
  workplaceType?: "onsite" | "hybrid" | "remote";
  remoteEligibility?: { countries?: string[]; timezones?: string[] };
  employmentType?: "full_time" | "part_time" | "contract" | "internship";
  postedAt?: Date;
  compensation?: { min?: number; max?: number; currency: string; period: "year" | "month" | "hour" };
  applyUrl: string;
}
```

The **ingestion service** (server side, not the connector) does the following:
- Loops through the pages.
- Enforces the policy budget.
- Persists raw records and enqueues normalization in one transaction.
- Applies `completeSnapshot` closure rules, but only after a successful run.
- Updates the target's health.
- Turns repeated failures into a `source_broken` inbox task.

**Mail is not a `JobSourceConnector`.** It is a `MailboxReader` (JMAP / Gmail / IMAP) plus small per-sender parsers (LinkedIn alert, Naukri alert, Greenhouse confirmation, and so on). Each parser emits either `JobLead`s, which feed the catalog as `is_lead` raw records, or `ApplicationSignal`s, which feed the lifecycle. Parsers read the email text only, and **never fetch or resolve the links**.

---

## 8. ATS adapter interface

The adapter design separates three things:
- **What the form is:** a `FormSchema` that doesn't depend on any ATS.
- **What to put in it:** a `FillPlan`, produced by a pure `core` function from the schema, profile and answer bank.
- **How to drive this ATS's DOM:** the adapter itself.

Only the third part is ATS-specific and browser-bound, and it's the only part that has to be rewritten if the execution host changes from Playwright to an extension (§9.2).

```ts
// packages/core/src/automation/adapter.ts (types; DOM-driving implementations live in apps/server, runner only)
export type AtsId = "greenhouse" | "lever" | "ashby" | "smartrecruiters" | "workday" | "generic";

export interface AtsAdapter {
  readonly id: AtsId;
  readonly version: string;                       // stored on every attempt
  readonly mode: "assisted_fill" | "prepare_only";

  /** Pure. Recognise the platform from a URL (+ optional HTML: embeds, iframes, gh_jid). */
  detect(input: { url: URL; html?: string }): AtsJobRef | null;

  /** Optional, no browser: form definition from a public API (Greenhouse ?questions=true). */
  fetchFormSchema?(ctx: FetchContext, ref: AtsJobRef): Promise<FormSchema>;

  /** Runner. Navigate to the form (handles company-site embeds / iframes). Reports blockers like login. */
  open(session: BrowserSession, ref: AtsJobRef): Promise<OpenResult>;

  /** Runner. Read the live form. At fill time, the DOM is the source of truth. */
  inspect(form: FormHandle): Promise<FormSchema>;

  /** Runner. Apply an approved plan and read values back. Never clicks Submit in the MVP. */
  fill(form: FormHandle, plan: FillPlan, files: ResolvedFiles): Promise<FillReport>;

  /** Runner. Wait for you to submit; decide from evidence whether a submission happened. */
  awaitSubmission(form: FormHandle, opts: { timeoutMs: number }): Promise<SubmissionObservation>;
}

export interface FormSchema {
  source: "public_api" | "dom";
  fields: FormField[];
  hash: string;                                   // stable hash -> drift detection
}

export interface FormField {
  key: string;                                    // adapter-stable, e.g. "first_name", "question_31472"
  label: string;
  kind: "text" | "textarea" | "email" | "phone" | "url" | "number" | "date"
      | "single_select" | "multi_select" | "boolean" | "file" | "location";
  required: boolean;
  options?: { value: string; label: string }[];
  section: "identity" | "documents" | "custom" | "location" | "eeo" | "consent" | "ai_disclosure";
  maxLength?: number;
}

/** Built by core.planFill(schema, profile, answerBank, policies): pure and heavily unit-tested. */
export interface FillPlan {
  entries: { fieldKey: string; value: FieldValue; provenance: Provenance }[];
  unresolved: {
    fieldKey: string;
    reason: "no_answer" | "needs_approval" | "unmapped_question" | "ambiguous_option" | "unsupported_kind";
  }[];
}

export interface FillReport {
  fields: { fieldKey: string; status: "verified" | "filled_unverified" | "failed" | "not_found" | "skipped"; detail?: string }[];
  unexpectedFields: FormField[];   // in the DOM but not in the plan -> stop and ask
  blockers: Array<"captcha_visible" | "email_code_requested" | "login_required" | "bot_challenge" | "unknown_page">;
  screenshots: string[];
}

export type SubmissionObservation =
  | { outcome: "confirmed"; evidence: Evidence }          // confirmation URL / text / network response
  | { outcome: "rejected_by_form"; evidence: Evidence }   // validation errors shown
  | { outcome: "unknown"; evidence: Evidence };           // window closed, timeout -> ask you
```

**`planFill` resolution order.** This is the most important pure function in the system.
1. **Standard fields** come from the profile, via the adapter's semantic hints. For example, `first_name` comes from `identity.firstName`.
2. **Custom questions** go through the alias lookup to a canonical key, then to an answer whose context matches (country or city from the job, role family) and whose validity hasn't expired. The value is then converted to the field's type. Example: `notice_period_days = 60` matches a deterministic option such as "60 days" or "31–60 days".
3. **No approved answer:** `unresolved:no_answer`, which raises a deduplicated `missing_answer` inbox task.
4. **Unknown question:** the LLM may suggest a canonical key, giving `unresolved:unmapped_question`. You confirm the mapping once.
5. **Open-ended question:** a grounded LLM draft, giving `unresolved:needs_approval`.
6. **EEO / demographic / AI-disclosure / consent fields** follow **explicit policies you set** (for example "decline to self-identify where offered"). The system never infers them.
7. **No exact match among options:** `ambiguous_option`, and the system asks rather than guessing.

**Adapter plan (from the India sample):**

| Order | Adapter | Mode | Notes |
|---|---|---|---|
| 1 | Greenhouse (hosted page + company-site embed iframe) | assisted_fill | Schema comes from the API. Custom questions are react-select comboboxes: click, type, pick. Invisible reCAPTCHA may escalate to an emailed code, which you enter. |
| 2 | Lever (`/apply`) | assisted_fill | Server-rendered form with native file inputs. hCaptcha runs on Submit. The schema comes from the DOM at fill time; the public API doesn't expose questions. |
| 3 | Ashby | assisted_fill, **after a friction check** | The form is a client-rendered SPA, so a real browser is mandatory. The employer's spam threshold can **silently reject** submissions, so start in prepare_only until you're confident. |
| 4 | SmartRecruiters | prepare_only | DataDome protects the apply flow. |
| 5 | Workday | assisted_fill with a pause per step, later | You create the per-employer account and sign in. The flow is multi-step. Workday's own site terms ban robots; whether they cover employer career sites is unverified. |
| any | `generic` | prepare_only | Opens the URL in your browser. The packet is shown with copy buttons. You mark it submitted. |

---

## 9. Application execution, recovery and the human in the loop

### 9.1 Runner flow for one attempt (`application.fill`, started by you)

1. **Preconditions.** Status is `approved`. Inserting the attempt row fails if another attempt for this application is live, because of the partial unique index.
2. **`open`.** If it reports `login_required`, the inbox and UI say "Log in in the runner window", and the runner waits.
3. **`inspect`, then a drift check against the prepared schema.** A new required field or an unexpected question **stops** the attempt and moves the application back to `needs_input`.
4. **`fill`, then read-back verification and a screenshot.** If any field ends up `failed` or `not_found`, the attempt stops and you see the report.
5. **Status `awaiting_submit`.** The UI says "Review in the browser window, then click Submit." You handle any CAPTCHA or emailed code.
6. **`awaitSubmission`.** Evidence of a confirmation page or response gives `submitted`. A closed window or a timeout gives `submission_unknown` and a `confirm_submission` inbox task.
7. **Always:** save the Playwright trace, end the attempt record and append events.

**Crash recovery** happens at runner start-up. Every attempt with no `ended_at` is marked `interrupted`. Then:
- If the application was in `filling`, nothing was submitted, so it returns to `approved` and is safe to retry.
- If it was in `awaiting_submit`, it moves to **`submission_unknown`** and you are asked. It never resumes automatically past the point where Submit might have been clicked.

### 9.2 Playwright first, with a browser extension as the planned alternative

| | Playwright (headed, dedicated profile) | Chrome MV3 extension (your everyday browser) |
|---|---|---|
| Codebase fit | Same repo and language, run by the server | A second build target (TS), which talks to the local API |
| Tooling | Codegen, trace viewer, Playwright Test against saved form fixtures | Weaker debugging. Playwright can still load the extension for tests. |
| Submission detection | Strong: network and navigation events | Workable: submit events and confirmation-page matching |
| Bot-risk scoring | The browser is visibly automated (navigator.webdriver), which may mean more CAPTCHA friction or emailed codes, and on Ashby, silent spam rejection | Your real session, and you are the one acting. This is the same category as password managers and Simplify Copilot. |
| Logins (Workday, Google) | Stored in the dedicated profile; you log in once per employer | Already logged in |
| Engineering cost | Lower | Higher: React-controlled inputs, file handoff via DataTransfer, MV3 lifecycle |

**My recommendation is to build the first adapter (Greenhouse) on Playwright.** It's the cheapest way to learn the ATS DOMs, and that knowledge carries over to either host. Then **measure friction in Phase 4**: how often an emailed code appears, how often a visible challenge appears, and whether confirmations arrive. If the friction is high, or if Ashby-style silent rejection looks likely, switch the execution host to an extension. The `FormSchema` / `FillPlan` / `FillReport` contracts don't change. Whichever host we use, we **don't** mask automation: no stealth plugins, no fingerprint changes, no reuse of CAPTCHA tokens.

### 9.3 Application state machine

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> preparing
  preparing --> needs_input: missing answers or drafts
  needs_input --> preparing: answers approved
  preparing --> ready_for_review
  ready_for_review --> approved: you approve the packet
  ready_for_review --> manual_apply: prepare-only ATS
  approved --> filling: you click Fill
  filling --> approved: failed or interrupted, nothing submitted
  filling --> needs_input: form changed
  filling --> awaiting_submit: filled and verified
  awaiting_submit --> submitted: confirmation observed
  awaiting_submit --> submission_unknown: window closed or timeout
  submission_unknown --> submitted: you confirm it went through
  submission_unknown --> approved: you confirm it did not
  manual_apply --> submitted: you mark submitted
  draft --> withdrawn
  needs_input --> withdrawn
  ready_for_review --> withdrawn
  approved --> withdrawn
  submitted --> [*]
  withdrawn --> [*]
```

`outcome` is tracked separately once an application is `submitted`: `acknowledged`, `interviewing`, `offer`, `rejected`, `no_response` (derived after N days) or `withdrew`. Signals from ATS emails are **corroborating evidence matched to the submission log**. Each employer configures its own email templates, so a rejection is shown as "suggested" until you confirm it.

---

## 10. Background jobs and scheduling

pg-boss runs inside the `server` process, except for `application.fill`, which runs in the `runner`.

| Queue | Trigger | Concurrency | Idempotency | Failure handling |
|---|---|---|---|---|
| `source.poll` | Per-target schedule: ATS boards every 6–12h; Adzuna twice a day; Jooble within 100 req/day; Himalayas about 3×/day; Remotive ≤4×/day; Jobicy ≤ hourly; HN daily during days 1–14 of each month | 4 (plus per-host limits in the HTTP client) | Singleton key = target | Backoff ×3. Then the target is marked unhealthy and a `source_broken` task is raised. A challenge or 403 is a hard stop, with no retry. |
| `job.normalize` | Enqueued in the same transaction as the raw insert | 8 | Raw record ID | 3 tries, then the dead-letter queue |
| `job.enrich` | New or changed content that passed Stage 1a | 2 | Job + content hash + extractor version | Backoff. Respects the LLM budget and pauses at the cap. |
| `match.evaluate` | After enrichment. Also fans out when the profile or preferences change. | 4 | Job + profile v + preferences v + evaluator v | 3 tries |
| `application.prepare` | You create an application, or an inbox task linked to it is resolved | 2 | Singleton per application | 3 tries |
| `application.fill` | **You click Fill.** Never on a schedule. | **1** (runner) | Live-attempt unique index | **No automatic retry** |
| `mail.poll` | Every 10–15 min | 1 | Singleton | Backoff |
| `board.redetect` | Weekly, and when a board returns 404 | 2 | Board ID | 3 tries |
| `maintenance.daily` | Daily | 1 | Date | Expires and purges jobs per source policy, takes an encrypted backup, resets the budget |

**Notes:**
- **Transactional enqueue** removes the "row written but job lost" class of bugs, so we don't need an outbox.
- **Handlers are idempotent** through natural-key upserts. Any handler can run twice safely, except a Submit, which is never automated.
- **When the laptop sleeps**, schedules are missed. Polls are idempotent, so a start-up catch-up pass simply runs anything overdue. Discovery isn't time-critical at hourly granularity. Don't rely on cron backfill.
- **The dead-letter queue is visible in the UI.** Nothing fails silently.

---

## 11. Security and privacy

### 11.1 Threat model and controls

| Threat | Control |
|---|---|
| Laptop lost or stolen | FileVault, which you should confirm is on. The app data directory (`~/Library/Application Support/JobHunter/`) has 0700 permissions. Backups are encrypted (`pg_dump` piped through `age`). |
| A malicious web page attacks the local server (CSRF, DNS rebinding) | Bind to `127.0.0.1` only. Use a strict `Host` header allowlist. A random per-install token, kept in the Keychain, is required on every API call. No permissive CORS. |
| Secrets leak | API keys and mail tokens are stored in the macOS Keychain (`@napi-rs/keyring`). There is no `.env` with real secrets. **ATS passwords are never stored.** You log in, and the session lives in the dedicated browser profile. |
| Browser profile theft (it holds ATS session cookies) | The profile sits in the app data directory, separate from your everyday Chrome profile; Chrome 136+ refuses automation of the default profile anyway. It's excluded from the repo, and you can wipe it with one command. |
| Personal data in logs | pino redaction paths for contact fields and answer values, and a ban on logging request bodies by default. |
| Personal data accidentally committed | The data directory is outside the repo. Add a `.gitignore` and a secret scanner as a pre-commit hook. |
| Personal data sent to the LLM provider | Minimize per purpose. Resume parsing sends the full resume, once. Matching and drafting send a **redacted profile view**, with no phone, address, email or salary unless the task needs it. Anthropic's commercial terms say it *"may not train models on Customer Content"*, and API inputs and outputs are deleted within 30 days by default (longer if flagged under the Usage Policy). |
| Prompt injection from job descriptions or emails | The LLM has **no tools and no side effects**. Outputs are schema-validated. Untrusted text is wrapped and treated as data. LLM output never drives the browser. Every drafted answer needs your approval. Fact-ID grounding stops invented qualifications. |
| Supply chain | Few dependencies, an exact lockfile, and `pnpm audit` in the local check. |

### 11.2 Mailbox access (Phase 5): a constraint that only appeared this week

- **Gmail API:** reading message bodies needs `gmail.readonly`, which is a restricted scope. Google's OAuth **Personal** user type (verified) *"limit[s] authorization requests exclusively to the single Google Account that created the application"*. Such apps *"do not require OAuth app verification, are not subject to the OAuth user cap or 7-day test user token expiration"*. That fits a single user well. External + Testing apps get refresh tokens that expire after 7 days.
- **Google's [Workspace AI Tools Addendum](https://workspace.google.com/terms/ai-tools)** ("Last modified: November 24, 2026"; verified). It says: *"The GWS Access Tool must use a Google MCP where the GWS Access Tool is or is driven by an AI Agent, an AI Harness or an AI model or service employing an AI model."* It also bans using user data for *"model training, fine-tuning, evaluation dataset building, or model distillation"*, and bans retaining data after access is revoked. **The page does not say** whether it covers consumer @gmail.com accounts, what its effective date is (a researcher reported 1 Feb 2027 from another Google page, which is unverified), or whether a deterministic poller feeding an LLM counts as "driven by" an AI.
- **My recommendation:** use a **dedicated job mailbox outside Google**, such as Fastmail with a read-only JMAP API token. Use it for new alert subscriptions and ATS applications, and add a Gmail filter that *forwards* existing alerts to it. That gives least privilege (the agent never sees your personal mail) and avoids the Addendum's ambiguity. The alternative is the Gmail MCP in Personal mode. IMAP with an app password works, but it grants full mailbox access with a static secret.

### 11.3 Compliance with platform terms

- Each source keeps a **policy record**: budget, attribution, `applyVia`, purge rules and a link to the terms clause. Attribution is shown in the UI. Normalized jobs are **never republished**, because Remotive and Himalayas forbid passing their jobs to other boards.
- **Hard stops:** a Cloudflare, DataDome or other challenge, a 403 or 406, a login wall, or a robots.txt disallow (cached for 24h, per RFC 9309). The path is recorded as unavailable and handed to you. It is never retried with a "better" client.
- We never automate LinkedIn, Indeed, Naukri, Instahyre, Cutshort, foundit, hirist, Wellfound or YC Work at a Startup, and never follow their email links programmatically.

### 11.4 India's data protection law (DPDP Act 2023)

Section 3(c)(i) excludes *"personal data processed by an individual for any personal or domestic purpose"*, which on its face covers a single-user personal tool. The core obligations under the DPDP Rules phase in around May 2027. This is not legal advice, and the exemption would no longer apply if the tool were offered to other people.

### 11.5 The polite HTTP client (`platform/http`)

Every connector request goes through this client. It provides:
- Per-host token buckets, with Crawl-delay honoured where present.
- Timeouts on every request.
- Retries with jitter on 429 and 5xx that respect `Retry-After`.
- Conditional GETs (ETag and Last-Modified).
- An honest, descriptive User-Agent, never a crawler or AI-bot name, and never a spoofed browser.
- A robots.txt cache.
- Challenge detection (for example `cf-mitigated: challenge` or a DataDome page), which raises a non-retryable `BlockedError`.

---

## 12. Source APIs: availability and limitations

Key: ✅ use · ⚠️ use with caveats or a decision · ❌ avoid. The full evidence, quotes and unverified items are in [docs/research/](research/).

### 12.1 Discovery sources

| Source | Access | Documented limits | Full description? | India | Constraints that matter | Verdict |
|---|---|---|---|---|---|---|
| [Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html) | GET, no auth: `boards-api.greenhouse.io/v1/boards/{token}/jobs` | None published ("may be rate limited") | Yes. Also the form schema (`questions=true`) and pay ranges | High | POST needs the employer's secret key. EU-hosted boards are served by the global API host. | ✅ Phase 1 |
| [Lever Postings API](https://github.com/lever/postings-api) | GET, no auth; EU host `api.eu.lever.co` | Not documented for GET; robots.txt `Crawl-delay: 1` | Yes, plus `salaryRange` | High | No public questions. POST needs a Super Admin key. robots.txt blocks AI crawler user agents (so: honest, non-AI UA, low rate). | ✅ Phase 1 |
| [Ashby Posting API](https://developers.ashbyhq.com/docs/public-job-posting-api) | GET, no auth | None documented | Yes, plus compensation | Medium (remote startups) | Form definitions need an employer key. | ✅ Phase 1 |
| [SmartRecruiters Posting API](https://developers.smartrecruiters.com/docs/posting-api) | GET, no auth (a documented public API) | 10 rps per *credential*; unauthenticated use undocumented | Yes | Medium-high (Swiggy, PhonePe, Freshworks) | **The API host's robots.txt disallows everyone except LinkedInBot**, which contradicts its own docs. | ⚠️ needs your decision |
| Workday career sites | No official API. The `/wday/cxs/` JSON is undocumented. Sitemaps exist (one was truncated at 100 URLs). | None | Through CXS only | High (Postman, BrowserStack, Sprinklr, Salesforce, Adobe, Nvidia) | [Workday's site terms](https://www.workday.com/en-us/legal/site-terms.html) ban robots and unapproved apps. Applicability to employer career sites is unverified. | ⚠️ hosted pages plus you; no CXS by default |
| Recruitee / Personio XML / Teamtailor RSS / Workable widget | Public | None | Yes | Low | Recruitee needs a company token from **10 Feb 2027**. | ⚠️ only if your targets use them |
| Zoho Recruit RSS, Rippling board JSON | Public | n/a | Partly | Zoho, Rippling | Not officially documented | ⚠️ later |
| [Adzuna](https://developer.adzuna.com/docs/terms_of_service) | Self-serve key. The signup form asks for an organisation name and website, and offers a "Personal job search" type. | Shown in your account only. The free tier is "intended for evaluating the API". | **Snippet only** | `in` supported | "Personal job search" is a permitted use. Requires an Adzuna label of at least 116×23 px, deleting data on termination, and a single account. | ✅ Phase 5 (leads) |
| [Jooble](https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation) | Key issued by form, **per country** (India via in.jooble.org) | 100 requests/day/key | **Snippet only** | Yes | API terms are referenced but unpublished, so ask Jooble. The site terms ban bots. | ⚠️ ask first |
| [Himalayas](https://himalayas.app/api) | No key; a free key gives 60/min and 10k/day | | Yes | `country=IN`, about 1.2k SWE hits | Attribution. **Apply only through its `applicationLink`.** Purge expired jobs. "Personal Agent" use is allowed. | ✅ Phase 5 |
| [Jobicy](https://jobi.cy/apidocs) | No key | At most one pass per hour | Yes | APAC/Anywhere, thin | Credit link. AI-derived outputs are explicitly allowed. | ✅ Phase 5 |
| [HN "Who is hiring"](https://hn.algolia.com/api) (Algolia, or the [Firebase API](https://github.com/HackerNews/API)) | No key | Algolia 10k/hour/IP | Free text, parsed by the LLM | Remote; few India mentions (6 of 237 in Nov) | Use the APIs, not HTML (the YC Terms of Use ban scraping) | ✅ Phase 5 |
| We Work Remotely RSS, Remote OK, Remotive, Arbeitnow | No key | Remotive: ≤4/day | Yes | Low–medium | Link back. Remotive's free API has only about 16 jobs and a 24h delay. | ⚠️ minor |
| Career pages with [JSON-LD JobPosting](https://developers.google.com/search/docs/appearance/structured-data/job-posting) | Public pages | robots.txt | Usually | Varies | Present on Lever, Ashby and some company sites; absent on Greenhouse hosted pages | ⚠️ generic fallback |
| Careerjet | Publisher key + **declared static IP** + each end user's IP and UA | n/a | 120-char excerpt | en_IN (legacy) | Built for websites. Bans building a job index and AI/ML evaluation. | ❌ |
| The Muse | Cloudflare challenge on the API and docs | | | | Treated as a stop signal | ❌ for now |
| LinkedIn, Indeed, Naukri, foundit, Instahyre, Cutshort, hirist/iimjobs, Wellfound, YC WaaS | **No job-seeker API** | | | | LinkedIn User Agreement §8.2; [Indeed](https://www.indeed.com/legal) §21 (*"AI or Agentic AI"*, and no automated applications); Info Edge: *"not to circumvent"* robot exclusion | ❌ automation · ✅ **alert emails only** |
| JSearch, SerpApi, TheirStack, Coresignal | Paid, with free tiers | | | | Their data comes from scraping Google, LinkedIn, Indeed and Naukri, and their terms push compliance onto you. TheirStack's free-plan data is for "evaluating" only. | ❌ |
| Google Cloud Talent Solution, Google for Jobs | Employer-side only | | | | No job-seeker API | ❌ n/a |

### 12.2 Application submission: no candidate path exists anywhere

Each of these needs a credential issued by the employer or a partner:
- Greenhouse: `POST /v1/boards/{token}/jobs/{id}` with the Job Board API key, which must stay server-side.
- Lever: `POST /v0/postings/{site}/{id}?key=`, with a Super Admin key.
- Ashby: `applicationForm.submit`, which needs `candidatesWrite`.
- SmartRecruiters: Application API, "for our customers and partners".
- Workable: SPI `w_candidates`.
- Recruitee: company-user token.
- Personio: OAuth `personio:recruiting:write`.
- JazzHR: partner credentials.
- BambooHR, Keka, Darwinbox, iCIMS, Eightfold, Oracle (whose endpoint is labelled "only for Oracle internal use"): employer credentials.
- LinkedIn Apply Connect and Indeed Apply: ATS-partner integrations.

### 12.3 Bot protection on hosted forms (observed 2026-11-29, read-only)

| ATS | Protection | What you'll do |
|---|---|---|
| Greenhouse | Invisible reCAPTCHA Enterprise (a per-board setting). If it fails: an 8-character emailed security code. | Sometimes enter a code |
| Lever | hCaptcha `execute()` on Submit | Solve a challenge if one appears |
| Ashby | reCAPTCHA plus an employer-set spam threshold (silent rejection), and optional fraud detection on device and IP | Watch outcomes; prepare-only to start |
| Workable | Cloudflare Turnstile; AI-assisted applications are detected and tagged | Not in the first adapters |
| SmartRecruiters | DataDome on the apply flow | Prepare-only |
| Workday | Cloudflare; a candidate account per employer; email verification | Create accounts and log in yourself |
| Oracle Recruiting Cloud | Optional hCaptcha | Prepare-only |

### 12.4 Testing strategy

- **Pure `core`:** table-driven unit tests for deduplication, normalization, Stage-1 filters, scoring, `planFill`, option matching, answer resolution (context and validity), and state-machine transitions, which are written as an explicit transition table.
- **Connectors:** anonymized recorded responses committed as fixtures, plus normalize tests. An opt-in `test:live` suite checks endpoint shapes against live APIs. It is never run in a loop.
- **Database:** integration tests against a local `jobhunter_test` database, each test inside a transaction that is rolled back. Constraints such as duplicate applications and live attempts are tested directly.
- **Adapters:** Playwright Test against **saved HTML snapshots** of real forms, served locally, covering inspect, fill and read-back. Tests never submit anywhere live.
- **LLM:** schema-validation tests with recorded outputs, plus a small evaluation set built from your shortlist and dismiss decisions, used for prompt and model changes.

---

## 13. Major risks and mitigations

| # | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| 1 | CAPTCHA friction or **silent spam rejection** of automated sessions (Ashby threshold, Workable AI tagging) | High / High: you think you applied but you didn't really | A human submits. Automation is never masked. Measure friction per ATS in Phase 4 and switch to an extension host if needed. Ashby stays prepare-only until you're confident. Compare outcome rates by channel. |
| 2 | ATS markup changes break adapters | High / Medium | API-derived schemas where possible. Label- and role-based locators. A schema drift check before every fill. Fixture tests. Adapter versions recorded on attempts. A health view. |
| 3 | Duplicate application | Medium / High | A database unique constraint. A fuzzy same-company check before creating an application. Uncertain submissions are never retried. |
| 4 | The LLM invents qualifications | Medium / High | Fact-ID grounding validated in code. Drafts always need approval. The profile only changes through your confirmation. |
| 5 | Prompt injection via job descriptions or emails | Medium / Medium | No tools, schema-only outputs, LLM output never touches the browser, and you approve. |
| 6 | Source terms or availability change: Recruitee token (Feb 2027), Workable redirect, Freshteam sunset, Google's AI Addendum, SmartRecruiters robots.txt | High / Medium | Isolated connectors, per-source policy and kill switch, health monitoring, `source_broken` tasks. |
| 7 | Gaps in India coverage: Naukri dominates; TurboHire, Darwinbox and custom sites have no feeds | Certain / Medium | Alert-email leads, importing a job by pasting its URL, and the generic prepare-only path. Accept that some channels stay manual. |
| 8 | Aggregator hits are snippets only | Certain / Low | Treated as leads and resolved to employer boards. A lead's match is shown as low-confidence. |
| 9 | Deduplication errors | Medium / Low–Medium | A conservative merge policy, a review queue, and the application-time guard. |
| 10 | LLM costs run away | Medium / Medium | Stage 1a runs before any LLM call. Content-hash caching. The Batch API for bulk work. A daily hard cap. A cost ledger. |
| 11 | Scope creep for a solo developer | High / High | Phases with exit criteria. Working end to end on a thin slice early. Postpone breadth (more sources and adapters) until depth works. |
| 12 | Data loss | Low / High | Nightly encrypted backups, forward-only migrations, and raw payloads kept for reprocessing. |
| 13 | Legal ambiguity: Workday CXS, the Gmail Addendum | Medium / Medium | Don't use CXS by default. Use a dedicated non-Google mailbox. Record each policy decision as an ADR. |

---

## 14. Phased MVP plan

Each phase ends with something you can use, and with tests for the logic it introduces. You write the core logic and I pair with you: I propose the design for each feature, then we implement it.

| Phase | Scope | Exit criteria | Core logic you'll own |
|---|---|---|---|
| **0. Foundations** | Workspace, strict TS, lint and boundary rules, Vitest, Postgres + migrations, pg-boss, config and Keychain secrets, logging with redaction, polite HTTP client, LLM gateway skeleton, localhost hardening | `pnpm dev` starts the API, worker and web. A health page shows the database and queue. The boundary rule fails CI on a bad import. | HTTP client policy, migration discipline |
| **1. Discovery, end to end** | Company registry, ATS detection from careers URLs; Greenhouse, Lever and Ashby connectors for a watchlist of about 20–30 companies; normalization; exact and URL deduplication; closure rules; dashboard list with filters; source health | Polls run on schedule. New and closed jobs are correct over a week. Every job shows where it came from. | Normalization, identity and deduplication, closure rules |
| **2. Profile + matching v1** | Resume upload, LLM PDF extraction into a draft profile, review/edit/confirm UI with fact IDs; preferences; Stage 1a/1b; requirement extraction; Stage-2 scoring and explanations; shortlist and dismiss feedback; first evaluation set | A ranked, explained list you trust enough to triage from. Score components are visible. | Filters, scoring formula, grounding validation |
| **3. Answer bank + inbox + preparation (no browser automation)** | Canonical questions (India set seeded), aliases, answers with context and validity; Greenhouse schema from the API; `planFill`; inbox tasks with deduplication and unblocking; grounded drafts with approval; packet review; "open and apply manually", then mark submitted; application state machine, events and the duplicate guard | You can apply to any job using a prepared packet, and each question is asked only once. | `planFill`, answer resolution, state machine |
| **4. Assisted fill** | Runner process; Playwright headed with a dedicated profile; Greenhouse adapter (including the embed iframe), then Lever; inspect, drift check, fill, verify, you submit, observe; traces and screenshots; crash recovery; **friction measurement** | About 10 real assisted applications with recorded evidence. A per-ATS friction report. **A decision: Playwright or extension host.** | Adapter contracts, recovery rules |
| **5. Breadth** | Adzuna, Himalayas, Jobicy and HN connectors (leads) and lead resolution plus fuzzy deduplication; SmartRecruiters discovery; Ashby filling (after the friction decision); job mailbox ingestion (alert leads and ATS signals) | Leads resolve to employer boards. Confirmation and rejection emails attach to applications. | Lead resolution, email parsers |
| **6. Hardening and selective autonomy** | Workday assisted mode (pause per step); generic adapter with LLM-*suggested* mappings that you confirm once; local embeddings for semantic coverage; outcome analytics; backup and restore drill | Stable for weeks of daily use. Unattended submission is reconsidered only for an adapter and form with a track record **and** no challenge, which is probably rare. | Embedding signal, analytics |

---

## 15. Decisions I need from you

1. **Stack.** Do you agree with a TypeScript monolith (Vite React, Fastify, Postgres with pg-boss, Playwright), with no Next.js and no Python? *Recommended.*
2. **Execution host.** Playwright first and measure, or go straight to an extension? *I recommend Playwright first (§9.2).*
3. **LLM models.** Opus 5.5 everywhere, or Opus 5.5 for drafting and evidence with Haiku 5.5 for bulk extraction if the evaluation shows quality holds? See the costs in §5.4.
4. **Mailbox.** A dedicated non-Google mailbox (for example Fastmail, paid), the Gmail MCP in Personal mode, or no mail ingestion until Phase 5 and a fresh look then? *I recommend a dedicated mailbox.*
5. **SmartRecruiters.** Honour the API host's robots.txt (skip it, use alert emails or manual import), or treat the documented public Posting API as permission and poll it gently? *This is your call. I'd lean towards honouring robots.txt and revisiting it later.*
6. **Workday.** Hosted pages plus you only (no CXS)? *Recommended.*
7. **Postgres install.** Postgres.app or Homebrew (recommended on a Mac), or Docker?
8. **Kysely or Drizzle.** *I recommend Kysely with SQL migrations.* This is a low-stakes choice.
9. **Inputs I'll need from you later:** a seed list of target companies (Phase 1), your resume or resumes (Phase 2), and in Phase 5, a few anonymized sample alert emails from Naukri, LinkedIn and Indeed so we can build the parsers.

### Things that remain unverified (being explicit)

- Adzuna's actual free-tier numbers.
- Which host to call with an India Jooble key, and Jooble's API terms.
- Whether Workday's site terms apply to `*.myworkdayjobs.com` employer sites.
- Whether the Google AI Addendum covers consumer Gmail, and its effective date.
- Lever and SmartRecruiters confirmation-email sender addresses, which are based on search snippets.
- How often Greenhouse's emailed code or Lever's visible hCaptcha triggers for a headed Playwright session. This can only be measured by real use, which is Phase 4.
- Ashby's rendered form structure.
- Which ATS Uber and Eternal/Zomato use.
