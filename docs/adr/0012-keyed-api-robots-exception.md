# 0012: Keyed APIs whose terms permit our use are exempt from robots.txt (Adzuna)

**Status:** Accepted (2026-12-30). Decided by the product owner. Narrows [0005](0005-source-compliance.md), where robots.txt is a hard stop.

## Context

Adzuna India adds jobs from Indian employers we can't poll directly: companies on Workday, Darwinbox or their own career sites. Its API host, `api.adzuna.com`, serves `robots.txt` with `User-agent: * / Disallow: /`. Under 0005 that's a hard stop. 0005 also made it the reason we don't poll SmartRecruiters, whose public API has the same kind of robots.txt.

The difference is written permission:
- Adzuna issues us a personal API key.
- Its API terms list "Personal job search" as a permitted use: https://developer.adzuna.com/docs/terms_of_service.

0005 already anticipated this. It said SmartRecruiters would be revisited if the company "confirms in writing that unauthenticated use of the Posting API is allowed".

## Decision

- **robots.txt stays a hard stop, with one narrow exception.** The exception covers an official API that issues us a key *and* whose terms permit this use. Each exempt host is named in code (`ADZUNA_HOST_RULES`) with this ADR as the reason. Today that's only `api.adzuna.com`.
- **Everything else still applies to an exempt host:**
  - an honest User-Agent;
  - per-host spacing, slowed here to one request every 3 seconds, under the 25 a minute third parties cite for the free tier;
  - retries that honour Retry-After;
  - challenge and 401/403 hard stops.
- **The key lives in `.env`**, which git ignores. It never enters the database, logs or error messages: the HTTP client masks `app_id`, `app_key` and similar parameters wherever it reports a URL.
- **Adzuna's terms are enforced as connector policy:**
  - Adzuna is credited on every Adzuna job.
  - Apply goes through Adzuna's `redirect_url` (`applyVia: "source_link"`).
  - Jobs are leads, because Adzuna sends a snippet, not the full description.
  - Adzuna's estimated salaries (`salary_is_predicted`) aren't shown as pay.
- **Polling:** 8 searches every 3 hours, each reading up to 3 pages of the 50 newest jobs from the last 2 days. That's at most 192 requests a day; the real limits show only in your Adzuna account.

## Consequences

- **More jobs from India,** including employers that were blind spots: Swiggy, PhonePe and companies on Workday.
- **Some duplicates:** a job may appear twice, once from its company's board and once from Adzuna. Merging them is Phase 3 (fuzzy deduplication).
- **Free-tier use:** Adzuna's free tier is described as being "for evaluating the API". If Adzuna objects to sustained personal use, the keys come out of `.env` and the source turns off. Nothing else depends on it.
- **SmartRecruiters is unchanged.** It issues no key and has given no written permission, so it still isn't polled.
