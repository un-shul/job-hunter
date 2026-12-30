# Architecture Decision Records

One decision per file. Each record covers the context, the decision, the alternatives considered and the consequences. To change a decision, write a new ADR that supersedes the old one; don't edit the old one.

| # | Decision | Status |
|---|---|---|
| [0001](0001-typescript-modular-monolith.md) | TypeScript modular monolith that runs locally | Accepted 2026-11-29 |
| [0002](0002-postgres-only-infrastructure.md) | PostgreSQL is the only infrastructure (data, queue, search) | Accepted 2026-11-29 |
| [0003](0003-search-only-no-llm.md) | v1 is search-only with no LLM and a ₹0 running cost | Accepted 2026-11-29 |
| [0004](0004-recall-first-ranking.md) | Ranking favours recall: buckets, and unknown data never filters | Accepted 2026-11-29; seniority amended by 0009, posting dates by 0011 |
| [0005](0005-source-compliance.md) | Sources: public APIs only; robots.txt and challenges are hard stops (SmartRecruiters and Workday decided) | Accepted 2026-11-29; keyed-API exception in 0012 |
| [0006](0006-tooling.md) | Tooling: npm workspaces, Kysely with plain-SQL migrations, tsx, Vitest | Accepted 2026-11-29 |
| [0007](0007-localhost-security.md) | Local server security model | Accepted 2026-11-29 |
| [0008](0008-layered-architecture.md) | Layered architecture: controller, service, repository, domain (inside feature modules) | Accepted 2026-11-29 |
| [0009](0009-level-and-role-filters.md) | Level (SDE-1 fit) and role are default filters, always counted, re-tagged when rules change | Accepted 2026-11-29; roles superseded by 0010 |
| [0010](0010-target-role-families.md) | Target role families: general SWE/SDE, backend, frontend, full stack, data/ML/AI (13 families, title-based) | Accepted 2026-11-30 |
| [0011](0011-job-age-archive-and-delete.md) | Job age from the posting date: sort by it, archive at 30 days, delete at 60 (and don't re-import) | Accepted 2026-11-30 |
| [0012](0012-keyed-api-robots-exception.md) | Keyed APIs whose terms permit our use are exempt from robots.txt (Adzuna India) | Accepted 2026-12-30 |
