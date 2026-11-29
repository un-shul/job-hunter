# 0003: v1 is search-only, with no LLM and a ₹0 running cost

**Status:** Accepted (2026-11-29). Decided by the product owner.

## Context

The research found two things:
- No ATS offers a submission API that candidates can use.
- Every major hosted application form runs a risk-scored CAPTCHA when you submit, and Ashby can silently reject submissions it scores as spam.

Automating applications is therefore high-risk and of limited value. The user wants to see every relevant job, and wants the tool to be free to run indefinitely.

## Decision

- **Scope:** discovery, deduplication, ranking and a lightweight applied-jobs tracker. You apply yourself through the employer's link.
- **No LLM** anywhere. Matching is deterministic: rules, a skill dictionary and regex.
- **The running cost is ₹0.** Only free, public sources and open-source software, running locally.

## Deferred, not rejected

Application preparation, form filling, the answer bank and LLM features. The design is preserved in [archive/architecture-proposal-v0.1-with-applications.md](../archive/architecture-proposal-v0.1-with-applications.md). Discovery is independent of applications, so these can be added later without a rewrite.

## Consequences

- Ranking will misread some unusually worded requirements. That's accepted, because recall matters more than precision (see [0004](0004-recall-first-ranking.md)).
- If we ever add a paid service or an LLM, it must be an optional switch that is **off by default**.
