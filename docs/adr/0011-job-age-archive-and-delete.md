# 0011: Job age: sort by posted date, archive at 30 days, delete at 60

**Status:** Accepted (2026-11-30). Decided by the product owner. Amends [0004](0004-recall-first-ranking.md), where vendor posting dates were secondary.

## Context

The first import stamped about 9,800 jobs "first seen 13 hours ago", though the sources' own dates put the median job months back. In the default list, half had been posted before 3 September. The product owner's view: an opening that has been up for months rarely leads to a hire, so old jobs should leave the list and then the database.

## Decision

- **A job's age counts from its posting date.** That's the source's date: Greenhouse `first_published`, Lever `createdAt`, Ashby `publishedAt`, Himalayas `pubDate`. If the source gives none, or a date later than our first sighting, the age counts from when we first saw the job (`core/src/catalog/freshness.ts`).
- **Posted within 30 days:** current, shown by default.
- **30–60 days:** archived. Hidden by default and counted in the *Age* filter, one click away. Archive is computed from the date at query time, never stored, so it's always current.
- **Over 60 days:** deleted by the hourly expiry job: the posting, its listings and its raw payloads, in one transaction.
  - A job with no posting date is deleted only once closed. While its source still lists it, deleting it would bring it straight back as new.
- **Jobs posted over 60 days ago aren't stored at ingest.** Without this, a deleted job that its board still lists would return on the next poll as "new".
- **The list sorts by posted date by default.** "Newest to us" (first seen) and "Best match" (when searching) are options. *New since your last visit* still means first seen since then.

## Consequences

- **First run (2026-11-30):**
  - 4,498 of 9,805 jobs were deleted (46% of the jobs still listed by their sources). 5,307 remain.
  - The default list went from 149 to 38, with 19 archived.
- **Some deleted jobs are still hiring.** Big companies keep evergreen openings posted for months, and this rule removes them. The product owner accepted that.
- **Reversible by design.** Nothing is lost that the sources don't still have. If the 60 days is raised, the next poll re-imports whatever the boards still list. Re-imported jobs are first seen at that point, so they're archived by their posted date and don't flood *New*.
- **Space:** Postgres reuses the freed space; the files don't shrink. That's fine at a few hundred MB.

## Addendum (2026-12-30): default sort and the "New" view

- **The default sort is now *Best match*.** That's a 0–100 score: level 30, role 25, location 20, a company you track 10, freshness 15. It's defined in `core/src/catalog/match.ts`, and each job shows the parts of its score. *Newest posted* and *Newest to us* stay one click away.
- **The *New since your last visit* view is gone, by the product owner's decision.** It hid any job you'd once been shown, so a good job missed on one visit stayed hidden. Jobs first seen since your previous visit now get a **New** badge instead, and nothing is hidden.
