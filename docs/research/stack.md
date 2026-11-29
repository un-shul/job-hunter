# TOPIC stack: Technology-stack facts for a single-developer, local-first modular monolith (TypeScript/Node vs Python), verified 2026-11-29

## pg-boss [queue]
- summary: Postgres-backed job queue for Node. The latest major is v12 (12.40.0, published 2026-11-25). It covers cron and RRULE schedules, singletonKey dedup policies, retries with exponential backoff, dead-letter queues with redrive, throttling and debouncing, group concurrency, and enqueueing inside your own transaction.
- data_notes: Very active: weekly releases, with OpenTelemetry, a dashboard package and a CLI for migrations.
- recommendation: Use. It is the best fit for a TS Postgres-only stack: transactional enqueue, dedup, cron, DLQ and backoff are all first-class, and nothing besides Postgres 13+ is needed. Pin the major version because it moves quickly (v10 to v12 in about 15 months).
- docs: https://github.com/timgit/pg-boss | https://pgboss.io | https://github.com/timgit/pg-boss/blob/master/docs/api/queues.md | https://github.com/timgit/pg-boss/blob/master/docs/api/jobs.md | https://github.com/timgit/pg-boss/blob/master/docs/api/adapters.md | https://github.com/timgit/pg-boss/blob/master/docs/api/scheduling.md
- UNVERIFIED: A dedicated jobs-per-second rate-limit option. The docs offer throttling (singletonSeconds), group/local concurrency and policies, but I found no token-bucket style limiter. || Whether PGlite supports the pgvector extension well enough to replace a Postgres server in this app.

## Graphile Worker [queue]
- summary: Postgres job queue for Node (MIT). Latest is 0.18.0 (2026-09-08), still 0.x. It uses LISTEN/NOTIFY for low latency, has crontab scheduling with backfill, job_key dedup and replacement, and a SQL add_job function you can call inside your own transactions.
- data_notes: Release cadence is slower than pg-boss (0.17 RC in 2025, 0.18 in Sep 2026).
- recommendation: Use with caveats. It is a solid alternative to pg-boss with lower latency and strong SQL-level transactional enqueue, but it is 0.x with occasional breaking minors and has no built-in dead-letter queue.
- docs: https://worker.graphile.org/ | https://github.com/graphile/worker/blob/main/website/docs/requirements.md | https://github.com/graphile/worker/blob/main/website/docs/job-key.md | https://github.com/graphile/worker/blob/main/website/docs/cron.md | https://github.com/graphile/worker/blob/main/website/docs/sql-add-job.md
- UNVERIFIED: The '<3ms' latency is the vendor's own claim; I did not benchmark it. || I did not check whether the JS addJob API takes an external pg client for a transaction directly. I only confirmed that the SQL function can be called from app SQL.

## Procrastinate (Python) [queue]
- summary: Postgres-based task queue for Python, sync and async, with Django integration. It has periodic tasks, retries, locks and queueing locks for dedup. Latest is 3.12.0 (2026-11-19). It requires PostgreSQL 15+ and Python 3.11+.
- recommendation: Use if the backend is Python. It is the closest Python equivalent to pg-boss and needs no Redis, but it needs Postgres 15+.
- docs: https://github.com/procrastinate-org/procrastinate | https://procrastinate.readthedocs.io/en/stable/ | https://procrastinate.readthedocs.io/en/stable/howto/advanced/queueing_locks.html
- UNVERIFIED: Exact API for deferring inside an existing SQLAlchemy or psycopg transaction (the defer docs page I fetched said nothing about transactions). || Retry backoff configuration details and dead-letter semantics.

## Redis/RabbitMQ-backed queues: Celery, arq, RQ, BullMQ [queue]
- summary: All four need an extra broker process (Redis, Valkey or RabbitMQ) next to Postgres. For a single-user local app that is extra infrastructure with no benefit. arq is in maintenance-only mode.
- recommendation: Avoid for this project. They add a Redis or RabbitMQ dependency when a Postgres-backed queue (pg-boss, Graphile Worker or Procrastinate) covers the needs.
- docs: https://docs.celeryq.dev/en/stable/getting-started/backends-and-brokers/index.html | https://github.com/python-arq/arq | https://github.com/rq/rq | https://github.com/taskforcesh/bullmq
- UNVERIFIED: The status of Celery's SQLAlchemy/database transport, which was not shown in the broker table I read.

## DBOS Transact [framework]
- summary: An open-source (MIT) library for durable workflows, steps, queues, scheduling and notifications. State is checkpointed in Postgres, with no separate orchestration server. SDKs exist for Python, TypeScript, Go, Java and Rust. Latest versions: TS @dbos-inc/dbos-sdk 5.7.0, Python dbos 3.7.0.
- recommendation: Use with caveats. It is the only durable-workflow option here that fits a single-user local app without a new server. It suits multi-step application flows (e.g. prepare, await approval, submit) if pg-boss flows are not enough, but it is another abstraction to learn, and pg-boss alone may be sufficient.
- docs: https://docs.dbos.dev/ | https://docs.dbos.dev/architecture | https://github.com/dbos-inc/dbos-transact-ts | https://github.com/dbos-inc/dbos-transact-py
- UNVERIFIED: Whether DBOS supports SQLite as the system database. The docs pages I read mention only Postgres.

## Temporal [framework]
- summary: A durable execution platform (MIT) that needs a Temporal Service plus persistence: Cassandra, MySQL or PostgreSQL in production, or SQLite for development only. A single-binary dev server (`temporal server start-dev`) exists.
- recommendation: Avoid for this project. Running a separate Temporal Service, whose only production stores are Cassandra, MySQL or PostgreSQL, is not justified for a single-user local app.
- docs: https://docs.temporal.io/self-hosted-guide | https://docs.temporal.io/temporal-service/persistence | https://docs.temporal.io/self-hosted-guide/visibility
- UNVERIFIED: The exact dev-server flags for persisting to a SQLite file across restarts.

## Inngest [framework]
- summary: An event-driven durable functions platform. It can be self-hosted as a single CLI binary that uses SQLite plus an in-process Redis by default, with Postgres and Redis optional. The server is under SSPL with delayed Apache 2.0; the SDKs are Apache 2.0.
- restrictions_and_tos: The server license is SSPL. This does not matter for personal local use, but note it if the app is ever redistributed as a service.
- recommendation: Avoid or not needed. Self-hosting is light, but it still adds a second server process and an HTTP-invocation model, which buys nothing over a Postgres queue for a single user.
- docs: https://www.inngest.com/docs/self-hosting | https://github.com/inngest/inngest

## Trigger.dev (v4) [framework]
- summary: A background-jobs platform (Apache 2.0). Self-hosting runs as Docker containers: a webapp with Postgres, Redis, optional ClickHouse, S3-compatible object storage, a container registry, and a supervisor and worker machine. That is heavy for local use.
- recommendation: Avoid. The self-hosted footprint (at least about 7 vCPU and 14 GB RAM across two roles, plus Docker) is out of proportion for a single-user local app.
- docs: https://trigger.dev/docs/self-hosting/overview | https://trigger.dev/docs/self-hosting/docker

## Hatchet [framework]
- summary: A durable task and workflow engine (MIT) that requires PostgreSQL, with RabbitMQ optional. It offers Hatchet Lite (a single Docker image), `hatchet server start` through the CLI, and an embedded mode for local development.
- recommendation: Avoid or not needed. It still runs a separate engine and API next to your app, while pg-boss or DBOS cover the same needs inside the app process.
- docs: https://docs.hatchet.run/self-hosting | https://github.com/hatchet-dev/hatchet
- UNVERIFIED: Details and production-readiness of the embedded mode.

## Fastify [framework]
- summary: Node web framework. The current major is v5 (5.12.8). v5 was released 2024-09-17 and has no end-of-LTS date yet. v6 is in alpha (6.0.0-alpha.6).
- recommendation: Use. It is a mature, stable choice for a local Node API server with schema-based validation. Expect a v6 migration eventually.
- docs: https://fastify.dev/docs/latest/Reference/LTS/ | https://github.com/fastify/fastify
- UNVERIFIED: The v6 release timeline.

## Hono [framework]
- summary: A small Web-Standards framework that runs on Node (via its adapter), Bun, Deno and edge runtimes. The latest is 4.13.23 (2026-11-26).
- recommendation: Use with caveats. It is a good fit if portability or Bun matters. Fastify has a deeper Node plugin ecosystem for a long-running local server.
- docs: https://hono.dev/ | https://github.com/honojs/hono
- UNVERIFIED: The current @hono/node-server version and its performance relative to Fastify.

## NestJS [framework]
- summary: An opinionated Node framework built on DI and decorators. v12 was released 2026-08-27 and the latest is 12.6.3. v11 is on the 'legacy' tag.
- recommendation: Avoid for this project. Its structure and DI overhead pay off for teams, and are unnecessary ceremony for a single developer. Fastify or Hono with plain modules is enough.
- docs: https://github.com/nestjs/nest/releases/tag/v12.0.0 | https://docs.nestjs.com/migration-guide

## FastAPI [framework]
- summary: Python async web framework. The latest is 0.165.0 (2026-11-18), still 0.x, requiring Python 3.11+. It generates OpenAPI 3.1 automatically, and its docs recommend Hey API for TypeScript clients.
- recommendation: Use if Python is chosen for the backend. A TS frontend then needs an OpenAPI codegen step in the build.
- docs: https://fastapi.tiangolo.com/advanced/generate-clients/ | https://pypi.org/project/fastapi/

## Next.js [framework]
- summary: Full-stack React framework. The current stable is 16.4.6, and 16.5 is in RC. It supports self-hosting with `next start`, `after()` for post-response work, and an instrumentation `register` hook at startup, but it has no first-class persistent background-worker model.
- recommendation: Use with caveats, for the UI only. Run queue workers and Playwright automation as a separate Node process that shares the same packages, and do not tie them to the Next.js server lifecycle. Budget for frequent security patch upgrades.
- docs: https://nextjs.org/docs/app/guides/self-hosting | https://nextjs.org/blog
- UNVERIFIED: Any official Next.js statement on whether long-running workers belong inside the Next.js process. 'Run workers as a separate Node process' is my inference, not documented guidance.

## React Router framework mode (v7 / v8) [framework]
- summary: React Router v8 shipped 2026-06-17 and the latest is 8.5.3. Framework mode, the former Remix-style full-stack mode, is still supported. v7 (7.18.7) gets only security updates, and v6 and Remix v2 are end-of-life.
- recommendation: Use with caveats. Start on v8, not v7. It is a lighter full-stack option than Next.js, but still run workers separately. Expect a major version every year.
- docs: https://remix.run/blog/react-router-v8 | https://reactrouter.com/changelog
- UNVERIFIED: The v8.5 'API-only Framework Mode' feature. It came from a search summary of the changelog and I did not read it in the changelog myself.

## TanStack Start [framework]
- summary: Full-stack React framework built on TanStack Router and Vite. It was declared stable ('1.0') on 2026-10-13. The first stable npm version is @tanstack/react-start 1.169; the latest is 1.170.0.
- recommendation: Use with caveats. It is newly stable, about 6 weeks before this check, so the ecosystem is smaller and the risk of early churn higher. It is reasonable for a personal UI, with workers in a separate process.
- docs: https://tanstack.com/blog/tanstack-start-1-0 | https://tanstack.com/start/latest/docs/framework/react/migrate-from-release-candidate

## Drizzle ORM [library]
- summary: TypeScript SQL-first ORM. The stable line is 0.45.4, and 1.0 is a release candidate (v1.0.0-rc.6, 2026-11-20) whose RCs still carry breaking changes. It supports pgvector (vector column, distance helpers, HNSW indexes), and drizzle-kit (0.31.11) handles migrations.
- recommendation: Use with caveats. It is a good TS fit, and pg-boss has a Drizzle transaction adapter. Choose deliberately between 0.45 stable and the 1.0 RC, because a 0.x to 1.0 migration is coming.
- docs: https://orm.drizzle.team/docs/guides/vector-similarity-search | https://github.com/drizzle-team/drizzle-orm/releases | https://orm.drizzle.team/roadmap
- UNVERIFIED: The 1.0 GA date. The roadmap page is stale (it mentions beta only) and gives no date.

## Prisma ORM [library]
- summary: Prisma ORM 7 (@prisma/client 7.10.1) is the current stable line. It made the Rust-free TypeScript client the default, generates the client into source rather than node_modules, and adds prisma.config.ts. Prisma ORM 8 is a release candidate with a new package layout (@prisma/orm-postgres), and the `prisma` CLI package's npm `latest` tag now installs the 8.0.0 RC.
- recommendation: Avoid for now. The 7-to-8 transition (new packages, RC on the default npm tag, missing features listed in the docs) is churn a solo developer does not need. If chosen, pin prisma@7 and @prisma/client@7 explicitly.
- docs: https://www.prisma.io/docs/orm/release-status | https://www.prisma.io/docs/orm/supported-versions | https://www.prisma.io/blog/announcing-prisma-orm-7-0-0
- UNVERIFIED: Native pgvector support in Prisma 7 or 8. Historically it needed Unsupported("vector") plus raw SQL, but I did not confirm this today. || The Prisma 8 GA date.

## Kysely [library]
- summary: Type-safe SQL query builder for TS. Still 0.x (0.29.9, 2026-11-12) and actively maintained. pg-boss and pgvector-node both document Kysely integration.
- recommendation: Use with caveats. It is a low-magic alternative to Drizzle if you prefer a query builder over an ORM. It is still 0.x.
- docs: https://github.com/kysely-org/kysely | https://github.com/pgvector/pgvector-node
- UNVERIFIED: A migrations story comparable to drizzle-kit. Kysely has a Migrator, but I did not review it today.

## SQLAlchemy 2 + Alembic (+ pgvector-python) [library]
- summary: SQLAlchemy 2.1 is the current line (2.1.9, 2026-11-16, Python 3.11+). Alembic is 1.20.1. pgvector-python 0.5.1 supports SQLAlchemy, SQLModel, Psycopg 3 and asyncpg.
- recommendation: Use if the backend is Python. It is mature and the standard choice.
- docs: https://pypi.org/project/SQLAlchemy/ | https://pypi.org/project/alembic/ | https://github.com/pgvector/pgvector-python
- UNVERIFIED: Notable SQLAlchemy 2.0 to 2.1 breaking changes (I did not read the 2.1 migration notes).

## pgvector [library]
- summary: Postgres vector extension. The current release is v0.8.7 (2026-10-01). It supports HNSW and IVFFlat indexes, halfvec, sparse and binary vectors, and up to 2,000 dimensions for indexed `vector`. The unreleased 0.9.0 drops Postgres 13 and 14.
- recommendation: Use. Pick Postgres 16 or 17 so it stays compatible with pgvector 0.9, Procrastinate (15+) and Prisma 8 (15+). Voyage and most small local models produce 384 to 2048 dimensions; above 2,000, use halfvec for indexing.
- docs: https://github.com/pgvector/pgvector | https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md

## SQLite + sqlite-vec [library]
- summary: sqlite-vec is a SQLite vector extension (MIT or Apache 2.0) with npm and PyPI packages, version 0.1.9. It is explicitly pre-v1, and its last repo activity and alpha release were in May 2026.
- recommendation: Use with caveats, only if you want zero-server local storage. A single user's job corpus (thousands of rows) is small enough for brute-force search, but the project is pre-v1 and has had about 6 months without activity. Postgres plus pgvector is the safer default if you already run Postgres for queues.
- docs: https://github.com/asg017/sqlite-vec | https://alexgarcia.xyz/sqlite-vec/
- UNVERIFIED: Whether stable sqlite-vec has ANN indexes or only brute-force KNN. I did not confirm this today.

## Node document parsing: unpdf, pdfjs-dist, pdf-parse, mammoth [library]
- summary: unpdf (2.2.3, actively maintained, by UnJS) wraps a serverless PDF.js build and presents itself as the modern replacement for pdf-parse. pdfjs-dist (Mozilla) is at 6.5.438. pdf-parse 2.x has a new maintainer, but its last release was Oct 2025 and it pins an old pdfjs-dist 5.4.296. mammoth 1.13.0 converts DOCX to HTML or Markdown.
- recommendation: Use unpdf and mammoth for a TS stack. Avoid pdf-parse (it pins a stale pdf.js and has a single maintainer). Use pdfjs-dist directly only if you need layout coordinates.
- docs: https://github.com/unjs/unpdf | https://github.com/mozilla/pdf.js | https://github.com/mehmet-kozan/pdf-parse | https://github.com/mwilliamson/mammoth.js
- UNVERIFIED: Extraction quality on multi-column resumes compared with Python tools (not benchmarked).

## Python parsing: pypdf, pdfplumber, python-docx [library]
- summary: pypdf 7.2.0 (BSD-3) and pdfplumber 0.11.11 (MIT) are actively maintained, permissively licensed PDF text extractors, and pdfplumber gives character and table geometry. python-docx 1.2.0 (MIT, June 2025) reads and writes DOCX.
- recommendation: Use. They are permissive and maintained. python-docx has infrequent releases but is stable.
- docs: https://github.com/py-pdf/pypdf | https://github.com/jsvine/pdfplumber | https://github.com/python-openxml/python-docx
- UNVERIFIED: Feature-level claims such as pdfplumber's table extraction quality (from prior knowledge, not re-read today).

## PyMuPDF [library]
- summary: A fast, full-featured PDF library. Version 2.2 (2026-11-25) is dual-licensed under AGPL-3.0 or the Artifex commercial license.
- restrictions_and_tos: AGPL-3.0 copyleft, or buy a commercial license.
- recommendation: Use with caveats. AGPL is acceptable for private personal use, but it would force source disclosure if the tool is ever distributed or offered as a network service. Prefer pypdf, pdfplumber or pypdfium2 unless you need PyMuPDF's speed or rendering.
- docs: https://pypi.org/project/PyMuPDF/ | https://github.com/pymupdf/PyMuPDF

## Docling [library]
- summary: IBM's document conversion toolkit (MIT) for PDF, DOCX, PPTX and HTML to a unified representation and Markdown. Latest is 2.154.0 (2026-11-26). The default `docling` package pulls in torch, torchvision and layout models, so it is a heavy install.
- recommendation: Use with caveats. It is the best-quality option for complex layouts, but it brings a multi-GB ML dependency stack. For a one-time resume parse, simpler extractors plus an LLM may be enough.
- docs: https://github.com/docling-project/docling | https://pypi.org/project/docling/
- UNVERIFIED: Resume-specific extraction accuracy or speed on Apple Silicon.

## Local embeddings: transformers.js (@huggingface/transformers) vs sentence-transformers / fastembed [library]
- summary: transformers.js 4.3.2 runs ONNX models in Node through onnxruntime-node. sentence-transformers 6.3.0 (Hugging Face-maintained, needs PyTorch) is the Python reference. fastembed 0.9.1 (Qdrant) is a lightweight ONNX-based Python option with no torch.
- recommendation: Use. Either stack works for a single user's few-thousand-document corpus. In TS, transformers.js avoids a Python sidecar. In Python, fastembed is lighter than sentence-transformers.
- docs: https://github.com/huggingface/transformers.js | https://huggingface.co/docs/transformers.js | https://github.com/huggingface/sentence-transformers | https://github.com/qdrant/fastembed
- UNVERIFIED: Throughput benchmarks on macOS. Whether voyage-4-nano has an ONNX export usable from transformers.js or fastembed.

## Voyage AI (Anthropic-referenced embeddings provider) [llm-api]
- summary: Anthropic's docs say it 'does not offer its own embedding model' and point to Voyage AI by MongoDB, while advising you to assess several vendors. Current models are voyage-4-large, voyage-4, voyage-4-lite and voyage-code-4 (32K context, 1024-dimension default), plus voyage-4-nano with open Apache-2.0 weights. API keys now come from MongoDB Atlas.
- access_and_auth: Bearer API key created in a MongoDB Atlas project ('AI Model APIs').
- recommendation: Use with caveats. It is optional: a local model (or voyage-4-nano run locally) keeps resume data on-device at no cost. Use the hosted API only if match quality clearly improves.
- docs: https://platform.claude.com/docs/en/build-with-claude/embeddings | https://www.mongodb.com/docs/voyageai/
- UNVERIFIED: Pricing, free tier and rate limits (deferred to MongoDB docs, not read). || Voyage's data-retention and training policy.

## Anthropic API commercial data handling (retention and training) [platform-tos]
- summary: Under the Commercial Terms, Anthropic 'may not train models on Customer Content from Services'. The Privacy Center says commercial inputs and outputs are not used for training by default. API inputs and outputs are deleted within 30 days by default, with exceptions for feedback, Usage Policy flags, legal requirements and zero-data-retention agreements.
- restrictions_and_tos: Retention can extend to 2 years if content is flagged under the Usage Policy, and to 5 years for submitted feedback.
- recommendation: Use. Resume and job text sent to the API is not used for training and is kept about 30 days by default. Avoid the feedback and bug-report paths for sensitive data, and avoid Files API retention unless you intend it.
- docs: https://www.anthropic.com/legal/commercial-terms | https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training | https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data
- UNVERIFIED: Whether the same terms apply when Claude is reached through AWS Bedrock or Google Vertex (not researched).

## macOS secret storage: keytar vs @napi-rs/keyring (Node); keyring (Python) [library]
- summary: keytar's GitHub repo (atom/node-keytar) is archived; its last npm release is 7.9.0 (2022). @napi-rs/keyring (2.1.2, MIT, active) binds the Rust keyring-rs crate and uses the macOS Keychain. In Python, jaraco/keyring 25.7.0 supports the macOS Keychain backend.
- recommendation: Use @napi-rs/keyring (Node) or keyring (Python) for API keys and ATS login hints. Avoid keytar because it is archived.
- docs: https://github.com/atom/node-keytar | https://github.com/Brooooooklyn/keyring-node | https://github.com/jaraco/keyring
- UNVERIFIED: How macOS Keychain access prompts behave for an unsigned Node or Python binary (e.g. 'Always Allow' prompts).

## zod v4 and Pydantic v2 [library]
- summary: Zod 4 is stable (latest 4.6.7). It includes zod/mini and first-party JSON Schema conversion via z.toJSONSchema(). Pydantic v2 (2.14.4) is the current line: no intentional breaking changes in v2 minors, v1 gets only critical fixes until v3, and v3 has no date.
- recommendation: Use. Zod 4 for a TS stack (also useful to turn LLM structured-output schemas into JSON Schema). Pydantic v2 for Python.
- docs: https://zod.dev/v4 | https://pydantic.dev/docs/validation/latest/get-started/version-policy/

## OpenAPI to TS codegen: openapi-typescript, orval, Hey API (@hey-api/openapi-ts) [library]
- summary: These are needed only if the backend is Python and the frontend TS. openapi-typescript 7.13.0 generates runtime-free types for OpenAPI 3.0 and 3.1. orval 8.50.0 is very active. Hey API 0.99.0 is still 0.x and is the tool FastAPI's docs recommend.
- recommendation: Use with caveats. A Python-plus-TS split adds a regenerate-on-every-API-change step, version pinning (Hey API is 0.x), and two validation layers (Pydantic and zod). For a solo developer, a single-language TS stack avoids this.
- docs: https://github.com/openapi-ts/openapi-typescript | https://orval.dev/ | https://heyapi.dev/ | https://fastapi.tiangolo.com/advanced/generate-clients/
- UNVERIFIED: Hey API's stated semver or breaking-change policy for 0.x releases (not found in the README text I grepped).

## CROSS-CUTTING
- A Postgres-only TS stack covers every background need without Redis: pg-boss 12 gives transactional enqueue (with a Drizzle/Kysely/Prisma/Knex adapter), singletonKey dedup, cron and RRULE schedules, retries with backoff, dead-letter queues and throttling. Python's equivalent is Procrastinate. Celery, RQ, arq and BullMQ would all add a Redis or RabbitMQ process, and arq is maintenance-only.
- None of the durable-workflow servers (Temporal, Trigger.dev, Hatchet, Inngest) is justified for a single-user local app, because each adds a separate service. Trigger.dev's documented minimum is about 7 vCPU and 14 GB RAM, and Temporal's SQLite mode is 'only for development'. DBOS Transact is the exception: a library with 'no infrastructure required besides Postgres'. pg-boss's job-dependency flows may already be enough.
- Postgres minimum versions across the candidates: Graphile Worker 12+, pg-boss 13+, Procrastinate 15+, Prisma 8 needs PG 15, and pgvector's next release (0.9.0) drops PG 13 and 14. Standardize on Postgres 16 or 17 (Homebrew or Postgres.app, which ships pgvector).
- Many TS majors landed in 2026: React Router 8 (June), NestJS 12 (Aug), TanStack Start 1.0 (Oct, first stable npm version 1.169), a Prisma 8 RC on npm's `latest` tag for the CLI, and a Drizzle 1.0 RC with breaking changes. Pin exact versions with a lockfile. Plain `npm i prisma` now installs an RC.
- Next.js has no first-class persistent background-worker model (only after() and the register hook), and it now issues monthly security releases. Whatever UI framework you pick, run the queue worker and Playwright automation as a separate long-lived Node process that shares the same packages.
- A single-language TS stack is viable end to end: Fastify or Hono, Drizzle or Kysely, pg-boss, unpdf plus mammoth, @huggingface/transformers for local embeddings, zod 4, and @napi-rs/keyring. A Python backend gains docling-grade parsing but adds an OpenAPI codegen step (FastAPI emits 3.1; Hey API is 0.x), dual validation (Pydantic plus zod), and heavy ML dependencies (the standard docling install pulls torch).
- Licensing traps: PyMuPDF is AGPL-3.0, or a paid Artifex license. The Inngest server is SSPL. keytar is archived. pdf-parse 2.x has a single maintainer, pins pdf.js 5.4.296, and last released in Oct 2025. unpdf explicitly positions itself as pdf-parse's maintained replacement.
- Anthropic API data handling: the Commercial Terms say Anthropic 'may not train models on Customer Content', and API inputs and outputs are deleted within 30 days by default. Exceptions are Usage Policy flags (up to 2 years), feedback (5 years) and Files API retention. Anthropic offers no embedding model; its docs point to Voyage AI (keys via MongoDB Atlas). voyage-4-nano is open-weight under Apache 2.0, which would allow fully local embeddings.
## OPEN QUESTIONS
- Does PGlite (which pg-boss supports as an embedded backend) support pgvector and stay reliable as a long-lived on-disk database? If so, the app would need no Postgres server at all.
- When does Prisma ORM 8 reach GA, and does Prisma 7 or 8 support pgvector natively or only through Unsupported("vector") plus raw SQL?
- When does Drizzle 1.0 reach GA, and how much migration work will the 0.45 to 1.0 move be?
- Does voyage-4-nano have an ONNX export that runs in transformers.js or fastembed? Is it materially better than bge-small or all-MiniLM for resume-to-job matching?
- Does stable sqlite-vec offer ANN indexes or only brute-force KNN, and is it still maintained after its last activity in May 2026?
- Does DBOS support SQLite as a system database, which would matter for a no-Postgres local setup?
- Voyage AI's own data-retention and training policy, pricing and rate limits (on MongoDB's docs, not read).
- Do Anthropic's retention and training terms differ when Claude is accessed through AWS Bedrock or Google Vertex? (Not researched.)
- Python and Node Playwright parity was skipped as instructed; another researcher covers it.