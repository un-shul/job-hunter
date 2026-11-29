# 0005: Source compliance, including SmartRecruiters and Workday

**Status:** Accepted (2026-11-29). The SmartRecruiters and Workday questions were delegated to the architect.

## Context

The project must not violate platform terms, bypass protections or rely on scraping sites that prohibit it. Two sources were ambiguous:

- **SmartRecruiters** documents a public Posting API, but its API host's robots.txt says `User-agent: * Disallow: /`, allowing only LinkedInBot. This affects Swiggy, PhonePe and Freshworks.
- **Workday** has no official public job API. Its career-site JSON (`/wday/cxs/…`) is undocumented, and workday.com's site terms ban robots and unapproved apps. It's unverified whether those terms cover employer career sites. Tenants do publish sitemaps through robots.txt. This affects Postman, BrowserStack, Sprinklr, Salesforce, Adobe and Nvidia.

## Decision

1. **Use only official or explicitly public sources.** Every source has a policy record: request budget, attribution, apply-via rule, purge rule and a link to its terms.
2. **Hard stops.** Any of the following stops polling that source:
   - a robots.txt disallow (cached for 24 hours, following RFC 9309);
   - a challenge page (Cloudflare, DataDome);
   - a 403 or 406;
   - a login wall.

   The case is recorded and shown in the UI, and we never retry with a different client or User-Agent.
3. **SmartRecruiters: honour robots.txt.** We don't poll it automatically. Its companies are covered through aggregator leads, "Did we have this job?" and, later, alert emails. We'll revisit if SmartRecruiters changes its robots.txt or confirms in writing that unauthenticated use of the Posting API is permitted. *Why:* robots.txt is the site's machine-readable statement about automated access. Following it when it's inconvenient is what makes our hard-stop rule mean something.
4. **Workday (Phase 5): use the sitemaps tenants publish in robots.txt, plus manual URL import. Don't use the CXS JSON.** *Why:* the sitemaps are published for crawlers, which makes them the lowest-risk machine-readable route. CXS is undocumented and conflicts with the spirit of Workday's terms. The trade-off is partial coverage: one sitemap was capped at 100 URLs, and the URL-slug parsing still needs verifying.
5. **Never automate:** LinkedIn, Indeed, Naukri, foundit, Instahyre, Cutshort, hirist/iimjobs, Wellfound or YC Work at a Startup. Their URLs can be *parsed* but never *fetched*.
6. **Honest identity.** Use a descriptive User-Agent that is never a browser string or an AI-crawler name.

## Consequences

- There are known blind spots: SmartRecruiters companies, part of Workday, TurboHire and custom career sites. They are shown in the coverage report rather than hidden.
