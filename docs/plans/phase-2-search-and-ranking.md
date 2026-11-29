# Phase 2: Search profile and ranking

Scope and exit criteria: [architecture proposal §14](../architecture-proposal.md#14-phased-plan). Steps are agreed one at a time; only 2.1 is decided so far.

## Steps

| Step | What | Status |
|---|---|---|
| 2.1 | **Level and role tags, as default filters** ([ADR 0009](../adr/0009-level-and-role-filters.md)). Every job is tagged *Fits SDE-1 / Stretch (SDE-2) / Level not stated / Senior+ / Internship* and *Software / Support, sales & solutions / Other*, each with a reason shown on the job. The Jobs page filters by them with counts. This replaces the Phase 1 "Engineering roles" toggle. | ✅ done |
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
- **Known limits, to revisit with the score:**
  - The lowest years requirement wins, so "5+ years …, 2+ years with Kafka" reads as fits. This errs toward showing.
  - Years written as words ("three years") aren't read yet.
  - Role families are coarse. Backend, frontend, mobile and so on come with the search profile.
