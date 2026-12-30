# Phase 2: Search profile and ranking

Scope and exit criteria: [architecture proposal §14](../architecture-proposal.md#14-phased-plan). Steps are agreed one at a time; only 2.1 is decided so far.

## Steps

| Step | What | Status |
|---|---|---|
| 2.1 | **Level and role tags, as default filters** ([ADR 0009](../adr/0009-level-and-role-filters.md)). Every job is tagged *Fits SDE-1 / Stretch (SDE-2) / Level not stated / Senior+ / Internship* and *Software / Support, sales & solutions / Other*, each with a reason shown on the job. The Jobs page filters by them with counts. This replaces the Phase 1 "Engineering roles" toggle. | ✅ done |
| 2.2 | **Target role families** ([ADR 0010](../adr/0010-target-role-families.md)). Thirteen families from the title. Targets are general SWE/SDE, backend, frontend, full stack and data/ML/AI, plus "unclear" engineer titles. Mobile, DevOps/SRE, QA, systems, security, solutions and other roles are hidden with counts. | ✅ done |
| 2.3 | **Job age** ([ADR 0011](../adr/0011-job-age-archive-and-delete.md)). Each job shows its posted date, and the list sorts by it (or by first seen, or best match). Jobs posted 30–60 days ago are archived: hidden by default, counted, one click away. Over 60 days they're deleted hourly and skipped at ingest, so they don't come back. First run deleted 4,498 of 9,805 jobs; the default list went from 149 to 38, with 19 archived. | ✅ done |
| 2.4 | **AI-training gigs** get their own role family, hidden by default ([ADR 0010 addendum](../adr/0010-target-role-families.md)). On 2026-12-30 they were 40 of the 141 default-view jobs. With them hidden, the list is 101 real jobs posted in the last 30 days. | ✅ done |
| 2.5 | **Best match and a calmer UI.** An explainable match score (0–100: level, role, location, company you track, freshness) is the default sort and works without a search; each job shows its score and parts. *New since last visit* is replaced by a **New** badge that hides nothing. The filters are four compact dropdowns with counts, instead of 25 chips. | ✅ done |
| 2.6 | **Looking for: what you're after sets the ranking.** A level (SDE-1 · SDE-2 · Senior) and a kind of role (any software · backend · frontend · full stack · mobile · DevOps/SRE · AI/ML/data · QA · systems · security). Each choice has its own points in `core/src/catalog/match.ts` and starts the Level and Role filters from what it scores. Specialised targets give generic software roles only a few points, so the specialty ranks first. The default is SDE-1 in any software role (the previous behaviour), remembered in the browser. Level labels became neutral: "SDE-1 level" and "SDE-2 level". | ✅ done |
| 2.7 | **Looking for takes several choices**, for example SDE-1 + SDE-2, or Backend + AI/ML. Each job gets the best score among your choices, and the default filters cover all of them. The match score explains itself in a card on hover or keyboard focus, instead of the browser's "?" help tooltip. | ✅ done |
| 2.8 | **Applied and Hide** (an early piece of the Phase 4 tracker). Each job has Applied and Hide buttons on its row and its page. Marked jobs leave *To review* and are counted under a **Status** filter. An Undo notice follows each change. Marks live in their own table (`job_mark`, migration 0008), so polling never overwrites them. **Applied jobs are never deleted for age:** they're your application history. | ✅ done |
| 2.9 | **Last checked and Check now.** `GET /api/freshness` gives the latest successful check, the sources due or running, and the failing ones. `POST /api/refresh` makes every source due, except ones checked more recently than their connector's `minIntervalMinutes`, then dispatches the polls at once. Board connectors' minimum went from 60 to 15 minutes: they're public, cached board APIs, and the old value was our own conservative choice. Himalayas stays at 60 and Adzuna at 120. | ✅ done |
| next | To agree: search profile (target titles, cities, skills), skill dictionary, score and explanation, saved and dismissed jobs. | — |

## 2.1 notes

- **Rules** (`core/src/catalog/level.ts`, `roles.ts`, `tags.ts`). Pure functions, table-tested on real titles and description lines from the 63 seeded boards.
  - **Title first.** Senior words beat level numbers ("Staff Engineer I" is senior). A range counts by its lowest level ("Engineer I/II" fits). "Member of Technical Staff" is not "staff".
  - **Then years.** A number counts only when it reads as a requirement: "experience" nearby, "years in", "years building", or "at least". Durations like "up to 15 years", "over the past 3 years" or "for 90 years" don't count. The lowest requirement wins.
  - **Thresholds:** 0–2 fits, 3–4 stretch, 5+ senior.
  - **Internships** are read from the title or the source's structured employment type.
  - **Role:** "Software Engineer" or "SDE" in a title is software. Then support, sales and solutions titles are *adjacent*. Hardware and other engineering disciplines, DBAs, AI-trainer gigs and talent pools are *other*.
- **Storage.** Migration `0005_job_tags.sql` adds `level_fit`, `level_reason`, `role_family` and `tag_rules_version`. Tags are written at ingest. **On start-up, rows tagged by an older `JOB_TAG_RULES_VERSION` are re-tagged** from stored data, in batches of 500, with no re-fetch. 9,787 rows took about 3 seconds.
- **API.** `/api/jobs` takes `level` and `role` (CSV; defaults `fits,stretch,unstated` and `software`) and returns `levelCounts` and `roleCounts`. Each facet's counts apply every other filter, so a hidden value always shows how many jobs it would add. `engineeringOnly` and `totalAllRoles` are gone.
- **UI.** Three chip rows: Location, Level, Role. The job row shows the level badge and its reason ('Title says "SDE II"', 'Asks for "3–6 years"'). Non-software roles get a role badge. The detail page shows both.
- **Audit on real data (9,787 jobs), 2026-11-29.**
  - Default view: **874 → 241 jobs** (43 fit, 76 stretch, 122 not stated).
  - Hidden by level in the default locations: 679 Senior+ and 9 internships. Senior+ came mostly from the title: Senior 248, Staff 139, Manager 108, Principal 33, Sr 29, Lead 20, Architect 17. About 46 came from 5+ years in the description.
  - The audit found 4 gaps that hid jobs wrongly, now fixed and kept as regression tests: "SDE2", "Software Maintenance Engineer", "Software Engineer - Solutions Engineering", and Canonical's "up to 15 years" boilerplate.
- **2.2 audit (9,805 jobs, 2026-11-30).**
  - Default view: **241 → 149** (64 general, 29 backend, 7 frontend, 13 full stack, 26 data/ML/AI, 10 unclear).
  - Checking every visible title found non-engineers counted as data/ML ("Data Analyst", "Talent Scientist", "Product Management - AI Payments"). Engineering families now need an engineering noun in the role.
  - Checking every hidden family found three target jobs wrongly hidden, now fixed and kept as tests: "Software Maintenance Engineer" (read as facilities), "Python and Kubernetes Software Engineer" (read as DevOps), and "Open Source Networking Software Engineer" (read as general; now systems, as decided).
- **Known limits, to revisit with the score:**
  - The lowest years requirement wins, so "5+ years …, 2+ years with Kafka" reads as fits. This errs toward showing.
  - Years written as words ("three years") aren't read yet.
  - Target families are fixed in core (`TARGET_ROLE_FAMILIES`) until the search profile makes them editable.
