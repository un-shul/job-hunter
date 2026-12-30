# 0010: Target role families

**Status:** Accepted (2026-11-30). Decided by the product owner. Supersedes the *role* part of [0009](0009-level-and-role-filters.md); 0009's level rules are unchanged.

## Context

0009 split roles into three: software, support/sales/solutions, and other. Its "software" family took any engineer-titled job, so the default list still held security engineers, Linux kernel engineers, forward-deployed engineers and even a UX designer. The product owner's targets are narrower: software engineers and SDEs building backend, frontend and full-stack software, plus data/ML/AI engineering.

## Decision

Thirteen role families, from the title alone (`core/src/catalog/roles.ts`):

| Shown by default (targets) | Hidden by default, one click away, with a count |
|---|---|
| Software engineer (general), Backend, Frontend, Full stack, Data / ML / AI | Mobile, DevOps / SRE / platform, QA / SDET, Systems / Linux / embedded, Security, Support / sales / solutions, Other roles |
| *Engineer, type unclear:* engineer-titled jobs the rules can't place | |

"Unclear" is shown because unknown never hides a job ([0004](0004-recall-first-ranking.md)). It held 10 jobs on 2026-11-30.

How a title is read:

1. **Find the role.** Use the first title segment that has a role noun. "Staff, Software Engineer (L4)" is a software engineer. "Executive Assistant - Developer Platform" is an assistant.
2. **Only engineers get engineering families.** "Data Analyst", "Talent Scientist" and "Product Management - AI Payments" are *other*, whatever they mention.
3. **Specific beats general.** "Security Software Engineer" is security, "Golang Software Engineer" is backend, and "Linux Kernel Engineer" is systems.
4. **A team name can say what a general software engineer builds:** "Software Engineer - Backend" is backend, "SDE II - AI" is data/ML. It **never** makes them security, DevOps or systems: "Software Engineer - IAM" and "Software Engineer (Infrastructure)" stay software engineers. The one exception is customer-facing teams: "Software Engineer - Solutions Engineering" and "Software Engineer - L3 Support" are solutions.

The targets live in core (`TARGET_ROLE_FAMILIES`) until the search profile makes them editable.

## Consequences

- On 2026-11-30 the default view went from 241 jobs to 149: 64 general, 29 backend, 7 frontend, 13 full stack, 26 data/ML/AI and 10 unclear.
- Canonical's "Ubuntu Software Engineer" roles, including 2 junior ones, count as systems (hidden), as decided. They're one click away.
- Changing families needed a migration (`0006_role_families.sql`) and a rules-version bump to 2. Existing rows were re-tagged on start-up.

## Addendum (2026-12-30): AI-training gigs

The family *AI-training gigs* is added, hidden by default. It covers paid tasks writing code to train AI models, posted as engineering jobs by data-labelling platforms: Mercor, micro1, Alignerr, G2i, SME Careers, Invisible Technologies, Outlier and DataAnnotation. A listing counts if it comes from one of these platforms, or if its title gives it away ("AI Task Creation", "Codebase Specialist", "Up to $140/hr").

On 2026-12-30 these were 40 of the 141 jobs in the default view, about 28%. Rules version 3 re-tagged every stored job.
