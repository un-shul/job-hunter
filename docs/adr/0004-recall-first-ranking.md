# 0004: Ranking favours recall

**Status:** Accepted (2026-11-29)

## Context

The user's goal is to see every relevant, newly posted job. A ranking mistake is acceptable. A relevant job hidden by a filter is not.

## Decision

- **Every job is in exactly one bucket, and the reasons are stored.**
  - *Relevant:* the role family matches, no hard rule failed, and the location is compatible or unknown.
  - *Other roles:* the role family doesn't match your targets. These jobs stay searchable.
  - *Filtered:* a hard rule failed. The Filtered tab shows counts per reason, so it can be audited.
- **Hard rules are limited to two kinds:**
  - exclusions you set yourself (companies, keywords, title terms);
  - incompatibilities that are *certain*, such as a job that is on-site only in a location you haven't chosen, or remote only for countries that exclude you.
- **Soft by default:** seniority, years of experience and salary lower the score instead of filtering. You can change this per rule.
- **Missing data never filters a job out.** A job title that is hard to classify leans towards *Relevant*, with a low-confidence marker.
- **"New" means first seen by us** (`first_seen_at`). Vendor posting dates are shown only as secondary information.
- **The score measures relevance, from 0 to 100,** with its parts shown. It is not a probability of getting hired.

## Consequences

- Some irrelevant jobs will appear in *Relevant*. That's acceptable.
- Every job you report as wrongly filtered becomes a regression test.
