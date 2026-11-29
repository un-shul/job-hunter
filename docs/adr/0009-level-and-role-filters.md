# 0009: Level and role are default filters, always counted

**Status:** Accepted (2026-11-29). Decided by the product owner. Amends [0004](0004-recall-first-ranking.md) for seniority.

## Context

After the seed list (Phase 1.7), the default view held 874 engineering jobs. Most were not SDE-1 roles: in that view, 516 titles said Senior, Staff, Principal, Lead or Architect, and 102 said Manager, Director or Head. The Phase 1 "Engineering roles" toggle also let in Sales, Presales and Technical Support Engineers. The product owner asked to separate SDE-1 roles.

ADR 0004 made seniority and years *soft*: they would lower a score, never filter. There is no score yet (that's Phase 2), and a list sorted by recency where 70% of jobs are senior is not scannable.

## Decision

Every job gets two tags, computed by pure rules in `core` (`catalog/level.ts`, `catalog/roles.ts`) at ingest. Each tag comes with a reason that the UI shows:

- **Level:** *Fits SDE-1*, *Stretch (SDE-2)*, *Level not stated*, *Senior+* or *Internship*.
  - The title decides first. Senior words beat level numbers ("Staff Engineer I" is senior). A range counts by its lowest level ("I/II" fits).
  - Otherwise the description's years of experience decide: **0–2 fits, 3–4 is a stretch, 5+ is senior.** The lowest requirement in the description wins, so a job counts as senior only when every requirement is 5+ years.
- **Role:** *Software engineering*, *Support, sales & solutions*, or *Other roles*. A title that says "Software Engineer" or "SDE" is always software.

**Defaults:** Fits, Stretch and Not stated, in software roles. **Senior+, internships and non-software roles are hidden by default.** That's what amends 0004.

What still holds from 0004, and is enforced:

- **Never silent.** Every filter value shows its count, with the other filters applied, and is one click away.
- **Missing data never hides a job.** "Level not stated" is shown by default.
- **Where signals disagree, the reading that shows the job wins.** The exception is an explicit senior title.
- **Durations aren't requirements.** "Up to 15 years of security maintenance" or "over the past 3 years" are skipped, which errs toward showing.

**Rules can change without re-fetching.** Each row stores the rules version that tagged it (`tag_rules_version`). On start-up, the app re-tags rows from an older version using the stored title and description. That takes about 3 seconds for 10,000 jobs.

## Alternatives considered

- **Wait for the Phase 2 score** (0004 as written). Rejected: the list is unusable until then, and a score still needs a level signal.
- **Hide only by title** (ignore years). Rejected: 214 titles stated no level, and 47 of those asked for 4+ years.
- **Classify in SQL** (as the Phase 1 toggle did). Rejected: the rules belong in `core`, where they're unit-tested on real titles and descriptions.

## Consequences

- On 2026-11-29 the default view went from 874 jobs to 241: 43 fit, 76 stretch and 122 not stated.
- A wrongly hidden job is the costly mistake. Each one found becomes a regression test. Auditing all 9,787 stored jobs before release found 4 rule gaps that hid jobs: "SDE2 - API Platform" and "Software Maintenance Engineer" read as non-software, "Software Engineer - Solutions Engineering" read as support, and Canonical's "up to 15 years of security maintenance" read as a requirement. It also found gaps that made jobs look less specific than they were, such as "3–6 years in frontend engineering" without the word "experience".
- When the Phase 2 score arrives, level may become a score component as well as a filter. That decision is open.
