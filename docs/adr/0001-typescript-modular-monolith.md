# 0001: TypeScript modular monolith that runs locally

**Status:** Accepted (2026-11-29)

## Context

There is one developer and one user, and the app runs on a Mac. The workload is periodic HTTP polling, normalization, deduplication, deterministic ranking and a web UI. The options compared were React + Node, React + FastAPI, and a Next.js full-stack app. See §2 of [architecture-proposal.md](../architecture-proposal.md).

## Decision

- **One repository** with three packages:
  - `packages/core`: pure domain logic and zod contracts, with no I/O.
  - `apps/server`: Fastify API plus pg-boss workers, running in **one process**.
  - `apps/web`: a Vite React SPA.
- **TypeScript in strict mode** throughout.
- **Module boundaries are enforced by dependency-cruiser.** `core` cannot import I/O, and `web` cannot import `server`.

## Alternatives rejected

- **Python backend.** It would mean two languages, generating API types, and keeping two validation layers in sync (Pydantic and zod). Its NLP and ML advantages don't apply, because we use a dictionary, regex and Postgres full-text search.
- **Next.js.** It has no model for long-running workers, which would need a separate process anyway. The app needs no server-side rendering, and Next.js releases are frequent.
- **Microservices.** They add operational cost with nothing gained at this scale.

## Consequences

- One toolchain and one validation library. Types are shared between the UI and the API.
- If workers ever need isolating, `worker.ts` can run as a separate entry point without design changes.
- Discovery could move to a small VPS later. That is the only change that would cost money.
