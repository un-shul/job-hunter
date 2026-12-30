# Phase 1 plan: discovery

**Status:** Proposed (2026-11-29). Waiting for approval before any code.
**Goal:** Jobs from employer boards and one free feed arrive on schedule, are deduplicated, closed correctly, searchable, and filterable to *your* target. You can use it daily, even before ranking exists (Phase 2).

## Target (confirmed 2026-11-29)

| | |
|---|---|
| **Roles** | SDE-1-equivalent software engineering, roughly 0–3 years: SDE 1 / SDE-I, Software Engineer I, Associate Software Engineer, Software Development Engineer, Member of Technical Staff, Engineer I, graduate roles |
| **Location** | (a) any job **located in India**, at any employer (Indian companies *and* multinationals' India offices), **or** (b) **remote roles open to candidates in India**, from any company |
| **Certain mismatch** (the only kind that filters, ADR 0004) | On-site or hybrid outside India with no remote option, or remote restricted to countries that exclude India (for example "Remote – US only") |
| **Unknown location** | Kept |

Phase 1 gives you a simple **"India + remote-open-to-India"** filter and title search. Proper bucketing and scoring arrive in Phase 2.

## Scope

**In Phase 1:**
- Polite HTTP client.
- Catalog and registry tables.
- ATS detection.
- Connectors for **Greenhouse, Lever, Ashby and Himalayas**.
- Ingestion with exact and URL deduplication, and the closure rules.
- A verified seed list of companies.
- UI: jobs list and search, job detail, companies, sources.
- Production serving of the UI with a CSP.

**Moved into Phase 1 from Phase 3:** **Himalayas**. It needs no key, has an India country filter, gives full descriptions, and its terms allow a "Personal Agent". It's the cheapest way to cover "remote roles open to India" at companies we don't know about yet.

**Phase 1b (once you've registered a free key):** **Adzuna India**, which gives broad coverage of Indian employers as snippet leads. It brings in Keychain secret storage. The Adzuna signup form asks for an organisation name and website, and offers "Personal job search" as the application type.

**Not in Phase 1:** ranking and buckets (Phase 2), lead resolution, fuzzy deduplication, board suggestions, "Did we have this job?" (all Phase 3), the tracker (Phase 4), and Workday (Phase 5).

## Steps

Each step is one reviewable change. It must leave `npm run check` green and add tests for its logic.

| # | Change | Main files | Core logic worth reading |
|---|---|---|---|
| 1.1 | **Connector contracts + polite HTTP client.** <br>• `core` defines the *interfaces*: `JobSourceConnector`, `NormalizedJob`, `HttpPort`. <br>• `platform` implements them: per-host token buckets, a robots.txt cache with RFC 9309 rules (4xx means allowed, 5xx means disallowed), timeouts, retries with jitter that honour `Retry-After`, conditional GETs, and challenge detection that raises a non-retryable `BlockedError`. <br>• Tested against a local test HTTP server with an injected clock, so there are no real sleeps. | `core/src/sources/*`, `server/src/platform/http-client/*` | Retry and blocked rules, robots.txt semantics |
| 1.2 | **Catalog and registry schema.** <br>• Migration `0002` adds: `company`, `ats_board`, `source_target`, `ingestion_run`, `raw_job_record`, `job_posting` (with a full-text `tsvector` and a `pg_trgm` index), `job_posting_source` and `ui_state`. <br>• Adds repositories for them. | `migrations/0002_catalog.sql`, `modules/catalog/*.repository.ts`, `modules/registry/*.repository.ts` | Constraints that make duplicates impossible |
| 1.3 | **ATS detection + registry.** <br>• `detectFromUrl` and `detectFromHtml` (pure, with table tests over real URLs). <br>• Registry service: add a company from a careers URL, which fetches the page politely, detects the board, then **verifies it against the live public board API**. <br>• `POST /api/companies`. | `core/src/registry/detect.ts`, `modules/registry/*` | URL and embed patterns, verification |
| 1.4 | **Greenhouse connector + ingestion pipeline.** <br>• Normalizes fixtures recorded from the live API. <br>• Ingestion service: raw records stored only when changed, then normalize, then identity, then upsert, in one transaction with the pg-boss enqueue. <br>• Closure only after 2 consecutive *successful* runs. <br>• HTML sanitized at ingest. <br>• Schedules per target. | `core/src/sources/greenhouse.ts`, `core/src/catalog/{normalize,identity}.ts`, `modules/catalog/*` | Identity, closure, sanitization |
| 1.5 | **Lever and Ashby connectors.** Lever tries the global host, then the EU host; Ashby uses `includeCompensation`. | `core/src/sources/{lever,ashby}.ts` | Per-source normalization |
| 1.6 | **Himalayas connector.** <br>• Queries with `country=IN` and worldwide-remote, and SWE keywords. <br>• Follows its terms: attribution, `applyVia: source_link` (Apply uses its `applicationLink`), purge on expiry, a request budget. | `core/src/sources/himalayas.ts` | Source policy enforcement |
| 1.7 | **Verified seed list.** <br>• `seed/companies.json` in three groups: Indian product companies, multinationals with India offices, and remote-first companies hiring in India. <br>• An import command that **detects and verifies every board live**; a board that doesn't verify is reported and never guessed. <br>• Known blind spots (SmartRecruiters, Workday, TurboHire, custom sites) are recorded as such. | `apps/server/seed/companies.json`, `scripts/seed-companies.ts` | none; this step is data |
| 1.8 | **UI + production serving.** <br>• Jobs page: *New since last visit*, all jobs, full-text search, filters (India / remote-open-to-India / unknown, company, source). <br>• Job detail with sanitized HTML, provenance, attribution and apply link. <br>• Companies page (add by URL, board health) and Sources page (last checked, errors). <br>• `npm start` serves the built UI from Fastify with a strict CSP. | `apps/web/src/features/{jobs,companies,sources}`, `platform/http/static.ts` | Location filter semantics |
| 1b | **Adzuna India + Keychain secrets** (after you register a key). Adds attribution and the snippet-lead display. | `core/src/sources/adzuna.ts`, `platform/secrets.ts` | none |

## Progress

| Step | Status | Notes |
|---|---|---|
| 1.1 | ✅ done | Per-host *spacing* (minimum interval, or Crawl-delay if longer) instead of a token bucket. They're equivalent at 1 request/second, and spacing is simpler. **Conditional GETs are deferred:** content hashing already avoids rewriting unchanged jobs, and caching bodies in memory costs RAM. Greenhouse does send a weak `ETag`, so this is an easy optimisation later. Live smoke test: Razorpay's board returned 23 jobs, and `/embed/` was correctly refused by Greenhouse's robots.txt. |

| 1.2 | ✅ done | Integer IDs (pg returns bigint as a string). jsonb arrays are written as JSON strings. A board with no poll target counts as a blind spot. Migration applied to the dev database. |
| 1.3 | ✅ done | Detection is pure and table-tested on real URL shapes. Verification follows the live behaviour checked on 2026-11-29: all three APIs return 404 for an unknown board, and Lever falls back to its EU instance. **Live finding:** Razorpay's careers page gave up its Greenhouse board, but Atlan, Swiggy and Stripe load their job links with JavaScript, so static HTML shows no board. The API now returns a hint to paste a job or board link instead. **Consequences:** the seed list (1.7) uses board URLs. Name-based board *suggestions* that you confirm (for example "an Ashby board `atlan` exists — is this the company?") go to Phase 3, where lead resolution needs the same thing. |

| 1.4 | ✅ done | **Location parser** built from 407 real location strings on four Greenhouse boards. Auditing all 1,927 real jobs exposed five gaps, now fixed and kept as regression tests. On that sample: India 140, remote-India 9, mismatch 1,728, unknown 50 (all genuinely ambiguous, e.g. "Remote" as a separate option, "N/A"). **Ingestion runs inline in the poll job** (one transaction per record), not as a queue job per record: no overhead at this volume, and crash-safe because unchanged records are detected by hash. **Identity rule:** ATS reference, then canonical URL (only for jobs without an ATS reference), then the listing. **Safety:** an empty listing from a board with 3 or more active jobs skips closure that run. **Clock:** the app clock is authoritative, never the database's `now()`. Live run: Razorpay gave 23 jobs (19 India, 4 Malaysia), and 0 unsafe HTML survived sanitization. |

| 1.5 | ✅ done | Lever (global and EU, skip/limit pagination) and Ashby (unlisted jobs skipped, salary components). **`withStructuredHints`:** a structured workplace type wins; a structured country places locations the text couldn't; structured remote plus a country means remote within that country unless the text says otherwise. Real-data details handled: Lever's per-employer `commitment` wording, and Paytm's 0–0 salary (meaning "not given"). Live run: 6 boards, 340 jobs, every poll succeeded. Paytm took 2 pages. Results: 322 India, 4 remote-India (Atlan), 18 correct mismatches. Includes Meesho's "Software Engineer I – Backend" in Bengaluru. |

| 1.6 | ✅ done | **Robots.txt ruling:** Himalayas disallows `/jobs*&page=`, which literally matches the search API's paging, so we read **page 1 only** (20 newest per query, sorted by recency). That's enough: about 21 new India-eligible "software engineer" jobs a day, against 6 queries polled every 4 hours (36 requests a day). **Eligibility:** country restrictions first, then timezone restrictions (a new `timezones` kind: IST allowed means remote-India, within 2 hours of IST is unknown, otherwise mismatch), then anywhere. Many listings give all 37 offsets, which is effectively worldwide. **Terms enforced:** identity is the canonical URL, while Apply keeps Himalayas' link unchanged. Attribution is stored per listing. No closure by absence. An hourly expiry pass deletes expired Himalayas-only jobs, raw payloads included, and closes other expired postings. Feed jobs link to registry companies by exact name. Live run: 6 queries returned 120 results, which deduplicated to 64 jobs (31 found by several queries), all remote-India. Noise noted for Phase 2: AI-trainer gigs and staffing firms. |

| 1.7 | ✅ done | `npm run seed` imports `apps/server/seed/companies.json` through the same detect-and-verify path as the API (`importSeed`), so a wrong board is reported and never saved, and one failure never stops the rest. **The list (2026-11-29): 115 companies, 63 polled boards** (37 Greenhouse, 16 Ashby, 10 Lever). By segment: 17 Indian, 29 MNCs with India offices, 17 remote-first. Each board was found on the company's own careers page (or confirmed by its board name and job content) and verified against the live API twice: once in research, once by the importer. Each entry keeps its evidence. **Blind spots recorded (52):** Workday (Postman, BrowserStack, Uniphore, Palo Alto Networks, Visa), SmartRecruiters (Swiggy, Freshworks), TurboHire (Navi, Pine Labs, which also covers Setu), iCIMS (Atlassian, Booking.com), Workable (Apna, Hugging Face), Recruitee (Cars24), Avature (Confluent), Eightfold (Microsoft), and 36 careers pages that load jobs with JavaScript, block robots, or sit behind a bot challenge (e.g. Google, Uber, Juspay, Rippling, Darwinbox sites). **Not found (35),** left for Phase 3 name-based suggestions: PhonePe, Zomato, Dream11, Zepto, Nykaa, MakeMyTrip, Nutanix, PayPal, Salesforce and others. **First full poll:** 9,152 open jobs; 2,051 in the default India + remote-India + unknown view. **Bugs found and fixed by the live run:** a body that stalls after the headers escaped the client as a raw `TimeoutError` instead of a retried transient failure (seen on Canonical); and a Workable job short-link (`apply.workable.com/j/…`) was detected as a board called `j` (Innovaccer). |
| 1.8 | ✅ done | **Read API:** `/api/jobs` (new-since-visit, fit filter, `websearch_to_tsquery` search, company filter, engineering toggle, plus `fitCounts` and `totalAllRoles`, so whatever is hidden is shown as a count), `/api/jobs/:id` (detail and provenance), `POST /api/visits` (a 30-minute window so a refresh doesn't reset "new"), `/api/sources` (health, staleness over 24 hours, blind spots). **Defaults follow ADR 0004:** India, remote-India and unknown are shown, and mismatches are one click away. The engineering toggle is visible and labelled with a count of what it hides. Postgres regexes need `\y` rather than `\b`, so `core` exports both forms. **UI:** a hash router (no router dependency) with Jobs, detail, Companies (with add) and Sources pages. **Production:** `npm start` builds the UI and serves it from Fastify with a strict CSP (no inline scripts or styles, no framing, no foreign forms) and `nosniff`, `no-referrer` and `DENY`. Verified live: one external script; 421 for a foreign Host and 403 for a cross-site POST on the served app. **Dependency hygiene:** `@fastify/static` 10.1.12 (a patch on a mature major) rather than 11.0.0, which was 3 days old. |
| 1b | ✅ done | **Adzuna India** ([ADR 0012](../adr/0012-keyed-api-robots-exception.md)): 8 searches every 3 hours, each reading the newest jobs from the last 2 days, stored as leads that link to Adzuna, with Adzuna credited. **Secrets in a git-ignored `.env`, not Keychain:** simpler on a second Mac, and the HTTP client masks credential parameters in every log and error. **Identity:** Adzuna adds per-search parameters (`se`, `v`) to its links. They're dropped, so a job found by two searches, or on the next poll, stays one unchanged job. **Also:** company boards are now polled hourly instead of every 2 hours. |

## Decisions in this plan

- **User-Agent:** a generic, descriptive name such as `JobHunterPersonal/0.1 (single-user job search; respects robots.txt)`. It contains **no personal details**: no name, email or GitHub URL.
- **Polling defaults:**
  - ATS boards every 2 hours; high-priority companies hourly.
  - Himalayas about 3 times a day.
  - Per-host limit of 1 request/second; Lever's `Crawl-delay: 1` is honoured.
- **Seed list strategy:**
  - **Indian product companies.** The ones verified in research: Razorpay, Groww and InMobi (Greenhouse); CRED, Meesho, Paytm and Zeta (Lever); Atlan (Ashby). More are added through detection.
  - **Multinationals with India offices.** For example Stripe, Databricks and Coinbase on Greenhouse.
  - **Remote-first companies hiring in India,** found through detection. GitLab is one (Greenhouse, with 30 India/APAC jobs).
  - Board names are **never guessed**; each must pass live verification.
- **Coverage is honest.** The Sources page will show that Microsoft (Eightfold), Google (custom), Atlassian (iCIMS), Intuit (Avature), Swiggy, PhonePe and Freshworks (SmartRecruiters), Flipkart and Ola (TurboHire), and the Workday companies are **not yet covered**. Adzuna (1b) and Phase 3 narrow that gap.

## Open observations

- **Scheduler stall, 2026-11-29 (cause not found, watching).** Every pg-boss cron, including the per-minute heartbeat, stopped from 21:08:09 to 21:17:06 IST, then resumed by itself. A Postgres checkpoint ran from 21:07:26 to 21:17:06.867, matching the resumption to the second, but nothing we run waits for checkpoints. Ruled out by experiment: queue policy (`exclusive` vs `standard`), cron expression and the start-up send all fire correctly in isolation. **Impact:** one dispatch about 10 minutes late, against a 2-hour poll interval. **If it recurs:** the health panel's heartbeat shows the stall. The fallback is an in-process 5-minute timer that enqueues the dispatch job itself (the `exclusive` queue already dedupes), so polling no longer depends on pg-boss's cron. Note: schedules are evaluated in UTC, so `17 * * * *` is :47 IST.

## Exit criteria

1. A week of scheduled polls with correct new and closed jobs, and no duplicates for the same ATS job.
2. Every job shows its source, when it was first seen and when its source was last checked successfully. Stale sources are flagged.
3. Filtering to *India + remote-open-to-India* and searching "software engineer" gives a list you'd actually scan.
4. A blocked or failing source shows up on the Sources page and never stops other sources.
