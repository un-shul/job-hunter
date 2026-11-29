# 0002: PostgreSQL is the only infrastructure

**Status:** Accepted (2026-11-29)

## Context

The system needs:
- a durable job queue with schedules, retries, deduplication and visible failures;
- full-text search over job descriptions;
- fuzzy matching of company names and titles;
- relational data with constraints.

It must cost ₹0 to run and stay simple for one developer to operate.

## Decision

- **PostgreSQL 17**, installed locally with Homebrew (`postgresql@17`) and running as a `brew services` launchd service bound to localhost.
- **Queue and scheduler:** pg-boss, which stores its own schema in the same database. Jobs are enqueued **inside the same transaction** as the data that triggers them.
- **Search:** Postgres full-text search (`tsvector`) for the search box, and the `pg_trgm` extension for fuzzy matching.
- **Embeddings, if ever added:** pgvector in the same database.

## Alternatives rejected

- **Redis/BullMQ, Celery or RabbitMQ.** An extra service with no benefit at around 10³–10⁴ jobs a day.
- **Temporal, Inngest, Trigger.dev or Hatchet.** Each needs a separate server, and Trigger.dev's self-hosted minimum is about 7 vCPU and 14 GB of RAM.
- **Elasticsearch or a vector database.** Unnecessary at this scale.
- **SQLite.** pg-boss needs Postgres, and the server and workers would contend for one SQLite writer.
- **Docker.** Docker isn't installed, and native Postgres is simpler on a Mac.

## Consequences

- One thing to back up (`pg_dump`) and one thing to monitor.
- Homebrew's Postgres trusts local connections by default. That's acceptable on a single-user Mac, where any local process could read the data directory anyway.
