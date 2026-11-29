# 0008: Layered architecture (controller, service, repository, domain)

**Status:** Accepted (2026-11-29). Requested by the product owner.

## Decision

Server code is organised into **feature modules**, and each module is **layered inside**:

```
apps/server/src/modules/<module>/
  <module>.controller.ts   HTTP: parse and validate the request, call the service, shape the response
  <module>.jobs.ts         Queue: the same role as a controller, but triggered by pg-boss instead of HTTP
  <module>.service.ts      Use cases: orchestration, transactions, calling other modules' services
  <module>.repository.ts   Persistence: SQL through Kysely only, returning plain domain types
packages/core/src/<module>/  Domain: pure types, rules and calculations, plus zod contracts
apps/server/src/platform/    Infrastructure the layers use: db, queue, http server, logger, config
apps/server/src/main.ts      Composition root: builds everything and wires it together
```

**Dependency rules.** Imports only point downward. dependency-cruiser enforces these in `npm run deps:check`.

| From | May import | May **not** import |
|---|---|---|
| controller / jobs | its own service, domain, platform | any repository |
| service | its own repository, other modules' **services**, domain, platform | controllers, jobs, another module's repository |
| repository | domain types, `platform/db` | services, controllers, jobs |
| domain (`packages/core`) | `zod` only | anything that does I/O, any framework, any app code, Node built-ins |
| platform | domain | any module |

## Refinements (deliberate departures from a "textbook" layered setup)

1. **Layers live inside feature modules, not in horizontal folders** like `controllers/`, `services/` and `repositories/`. With horizontal folders, every feature is spread across four directories, and any controller can drift into any service. Inside a module, a feature is one folder, and cross-module calls are visible because they must go through another module's service.
2. **Thick domain, thin service.** Decisions go into `packages/core`: bucketing, scoring, deduplication, parsing, health assessment. A service *collects facts*, calls the domain to *decide*, and persists the result. That keeps the important logic pure and quick to unit-test, and avoids "anemic domain" services that do everything.
3. **Repositories are concrete, with no interface per repository.** A repository is a factory function over Kysely. Services and repositories are tested against a real Postgres test database, because mocking a repository would hide the SQL bugs that matter. An interface (port) is introduced only when a second implementation really exists.
4. **No dependency-injection container.** Dependencies are passed as plain factory arguments, and they're wired in one place: `main.ts`.
5. **Mapping happens only at the edge.** The controller validates input and output against the zod contracts in `core`. There are no separate DTO classes for each layer.

## Consequences

- Each feature has a predictable shape. For example, in Phase 1 the `catalog` module gets `catalog.controller.ts`, `catalog.jobs.ts`, `catalog.service.ts` and `catalog.repository.ts`, with its pure logic in `packages/core/src/catalog/`.
- A layering violation fails `npm run check`, not just code review.
