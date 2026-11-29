# Research notes (2026-11-29)

These are research notes for [../architecture-proposal.md](../architecture-proposal.md). They were generated from a research workflow:

- 7 topic researchers read official docs and terms, and made a few read-only calls to public endpoints.
- 3 independent fact-checkers then re-checked the high-stakes topics: aggregators, ATS posting APIs, and automation/ToS.

Each file lists, per source:
- what was verified, with its URL;
- what could **not** be verified;
- the researcher's recommendation;
- for the three fact-checked topics only, the claims the fact-checker corrected, the unknowns they resolved, and what they found missing.

Only non-confirmed checks are listed; the confirmed/partial/refuted counts are at the end of each verified section.

| File | Topic | Fact-checked? |
|---|---|---|
| [aggregators.md](aggregators.md) | Jooble, Adzuna, Careerjet, platform terms (LinkedIn, Indeed, Naukri, …), commercial job-data APIs | Yes |
| [ats_postings.md](ats_postings.md) | Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Personio, Workday, India ATSs, ATS detection | Yes |
| [automation.md](automation.md) | Playwright and alternatives, browser-extension approach, hosted-form structure and CAPTCHAs, ATS terms | Yes |
| [open_feeds.md](open_feeds.md) | Remote-job feeds, HN Who-is-hiring, YC, JSON-LD on career pages, robots.txt | No |
| [email_ingestion.md](email_ingestion.md) | Gmail API, IMAP, Graph, JMAP, alert emails, ATS confirmation emails | No (the Google AI Tools Addendum and the OAuth "Personal" mode were spot-checked separately) |
| [india_market.md](india_market.md) | ATS used by 32 India-hiring employers, India-specific form fields, alert channels, DPDP | No |
| [stack.md](stack.md) | Queues, frameworks, ORMs, parsing, embeddings, Anthropic data handling, secrets | No |

These notes are a point-in-time snapshot. Re-verify a source's terms and limits before building its connector.
