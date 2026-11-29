# TOPIC open_feeds: Free/public job feeds, HN "Who is hiring", YC Work at a Startup, and company career pages (JSON-LD JobPosting, robots.txt, sitemaps) for an India-based or remote SWE job agent

## Remotive public API [free-feed]
- summary: Free JSON API with no key at GET https://remotive.com/api/remote-jobs. The optional params are category (slug, e.g. software-development), company_name, search and limit. It returns full HTML descriptions, but the free tier is now a small 24h-delayed sample: on 2026-11-29 it returned only 16 jobs across all categories, and the software-development RSS feed had 4 items.
- access_and_auth: None (public GET).
- rate_limits: Documented: advise max 4 requests/day. More than 2 requests/minute gets blocked.
- restrictions_and_tos: Link back to the Remotive URL and name Remotive as the source. Don't redistribute to third-party job sites. Don't gate listings behind signup.
- india_relevance: Low. Only a few jobs in the sample were 'Worldwide' or APAC-eligible.
- candidate_application_submission: Not applicable. The API is discovery-only; apply via the Remotive job URL.
- data_notes: Full HTML description, tags, candidate_required_location (free-text regions like 'Worldwide', 'USA'), salary as free text. The data is 24h delayed and the job count is tiny.
- recommendation: Use with caveats. It's cheap to poll once or twice a day, but too few jobs to be a primary source.
- docs: https://github.com/remotive-com/remote-jobs-api | https://remotive.com/api/remote-jobs | https://remotive.com/api/remote-jobs/categories | https://remotive.com/remote-jobs/feed/software-development
- UNVERIFIED: Whether the 16-job free sample is permanent or temporary. || Whether an unknown category slug is silently ignored: 'software-dev' returned all categories, but I did not test more.

## Remote OK API (remoteok.com/api) [free-feed]
- summary: GET https://remoteok.com/api returns a JSON array. Element 0 is a legal/attribution notice, and the rest are about 100 recent jobs with full HTML description, tags, location and salary_min/max. No key is needed.
- access_and_auth: None.
- rate_limits: None documented.
- restrictions_and_tos: Followed (dofollow) link back plus naming Remote OK as the source is required where the data is shown. No logo use. robots ai-train=no.
- india_relevance: Low to medium. Most roles in the snapshot were US- or UK-only.
- candidate_application_submission: Not applicable. Discovery only.
- data_notes: The feed holds about 3-4 days of jobs, so polling once or twice a day is enough. The snapshot had many non-tech roles and few dev-tagged ones.
- recommendation: Use with caveats. Poll at low frequency and filter hard on location. Note it gives no ai-input signal for LLM matching.
- docs: https://remoteok.com/api | https://remoteok.com/legal | https://remoteok.com/robots.txt
- UNVERIFIED: No documented rate limit or publication delay found. || Whether tag filtering (e.g. /api?tag=dev) is officially supported.

## Arbeitnow job board API [free-feed]
- summary: GET https://www.arbeitnow.com/api/job-board-api needs no key and returns 300 jobs per page via ?page=N. It supports a visa_sponsorship=true filter. Jobs are mostly in Germany and the EU, with full HTML descriptions.
- access_and_auth: None.
- rate_limits: None documented ('please do not abuse').
- restrictions_and_tos: Link back appreciated. Commercial use needs a paid agreement.
- india_relevance: Low for India-based roles. Medium if the user considers relocating to the EU with visa sponsorship.
- candidate_application_submission: Not applicable.
- data_notes: Hourly updates, no salary field, location as free text. The relocation-friendly visa filter is the main value.
- recommendation: Use with caveats. Optional source for EU relocation roles.
- docs: https://www.arbeitnow.com/api/job-board-api | https://www.arbeitnow.com/blog/job-board-api | https://documenter.getpostman.com/view/18545278/UVJbJdKh
- UNVERIFIED: Rate limits: none documented on the pages I read. I did not read the Postman collection. || Full Arbeitnow.com ToS text on automated access.

## Himalayas Remote Jobs API [free-feed]
- summary: Free JSON API with three endpoints. Browse: GET https://himalayas.app/jobs/api (cursor pagination, limit max 20). Search: GET https://himalayas.app/jobs/api/search, with q, country (ISO-2), worldwide, timezone, seniority, employment_type, sort and page. Status check: GET /jobs/api/companies/:company/jobs/:slug. It returns full HTML description, structured salary, location/timezone restrictions and expiryDate. The terms explicitly allow a single-user 'Personal Agent'.
- access_and_auth: No key required. A free optional key goes in 'Authorization: Bearer' from a server.
- rate_limits: With a key: 60/min and 10,000/day, cache hits free. Without a key: lower, unquantified.
- restrictions_and_tos: Attribution link required. Use applicationLink unchanged. No redistribution to other boards or aggregators. Personal Agent allowed but no bulk collection.
- india_relevance: High. It has a country=IN filter, timezone filtering (UTC+05:30) and many India-eligible remote roles.
- candidate_application_submission: Not applicable. Discovery only; apply through applicationLink.
- data_notes: Best-structured free feed: ISO country filter, salary with currency and period, expiry date, guid for dedup. Search totalCount can be up to a day old, so dedup on guid.
- recommendation: Use as a primary free source. Search with country=IN plus worldwide, poll at most about hourly (ideally a few times a day), and use the status endpoint for expiry.
- docs: https://himalayas.app/api | https://himalayas.app/terms#api | https://himalayas.app/jobs/rss | https://github.com/Himalayas-App/himalayas-mcp
- UNVERIFIED: The exact unauthenticated (no-key) rate limit numbers ('lower limits' is not quantified).

## The Muse public API v2 [free-feed]
- summary: The documented endpoint is GET https://www.themuse.com/api/public/jobs?page=N, with filters for category (e.g. 'Software Engineering'), level, location (e.g. 'Bengaluru, India', 'Flexible / Remote') and company. On 2026-11-29 both the docs page and the API returned a Cloudflare challenge (HTTP 403, cf-mitigated: challenge) to non-browser clients, so it can't be used without getting past bot protection, which is out of bounds.
- access_and_auth: Optional api_key query param. Registration is required beyond testing.
- rate_limits: 500/hour without a key, 3600/hour with a key (per the archived official docs).
- restrictions_and_tos: Terms and conditions not readable today (behind a Cloudflare challenge).
- india_relevance: Potentially medium, since the docs list Indian locations, but unverified because the endpoint is unreachable.
- candidate_application_submission: Not applicable.
- data_notes: Not verified live. Historically the jobs API returns paged results with contents (HTML), locations, levels, categories and company, but this is from memory.
- recommendation: Avoid for now. The bot challenge is a stop signal under the project's constraints. Re-check later or ask The Muse (api@themuse.com) about key-based access.
- docs: https://www.themuse.com/developers/api/v2 | https://web.archive.org/web/20260716114605/https://www.themuse.com/developers/api/v2
- UNVERIFIED: Whether the API works for registered keys or from other IPs, and whether app registration is still open. || The current text of The Muse API terms and conditions. || Response fields and description completeness. I could not get a live response.

## Jobicy Jobs API and RSS [free-feed]
- summary: Free JSON API at GET https://jobicy.com/api/jobs with count (1-100), geo (region slugs like apac, emea, anywhere), industry (e.g. engineering), tag (keyword) and cursor. There's a status endpoint /api/jobs/status?ids=..., an RSS feed at https://jobicy.com/feed/job_feed and a read-only MCP server. The feed covers the last 7 days with a 3-hour publication delay.
- access_and_auth: None for the public API. A paid Bearer key unlocks direct ATS URLs.
- rate_limits: 30 req/s per IP shared across endpoints. At most one automated pass per hour. Avoid minute :00.
- restrictions_and_tos: Credit Jobicy with a clickable source link. Commercial use and AI-derived outputs are explicitly allowed.
- india_relevance: Medium. It has APAC and Anywhere geo filters, but volume is thin (2 engineering jobs for geo=india in the test).
- candidate_application_submission: Not applicable.
- data_notes: Full HTML description and seniority level, with salary sometimes present. Jobs can stay open after leaving the 7-day window, so use the status endpoint before marking one closed.
- recommendation: Use. Run 2-4 cursor passes a day and use the status endpoint for liveness.
- docs: https://jobicy.com/jobs-rss-feed | https://jobi.cy/apidocs | https://jobicy.com/api/jobs | https://jobicy.com/feed/job_feed
- UNVERIFIED: Exact meaning of geo=india. It returned APAC-tagged jobs; the taxonomy listing shows anywhere, apac and emea slugs.

## We Work Remotely RSS feeds [free-feed]
- summary: There's an RSS 2.0 feed for all jobs at https://weworkremotely.com/remote-jobs.rss, plus per-category feeds such as https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss. Items carry title, region, country, state, skills, category, type, pubDate, expires_at and a full HTML description. There is no JSON API.
- access_and_auth: None (public RSS).
- rate_limits: None documented. Intermittent timeouts were observed.
- restrictions_and_tos: Unknown (ToS unreadable). Link back to the WWR job URL as a courtesy.
- india_relevance: Medium. 'Anywhere in the World' and 'Asia Only' regions are common in programming categories.
- candidate_application_submission: Not applicable.
- data_notes: Full descriptions, a region field and expires_at. No structured salary seen.
- recommendation: Use with caveats. Poll the 2-3 programming feeds at most a few times a day, back off on errors, and confirm the ToS manually in a browser.
- docs: https://weworkremotely.com/remote-job-rss-feed | https://weworkremotely.com/remote-jobs.rss | https://weworkremotely.com/robots.txt
- UNVERIFIED: WWR ToS wording on automated access, RSS reuse and attribution (page was behind a challenge). || Secondary claim (Apify listings) that RSS has no salary and that skills/expiry appear only in the all-jobs feed. Skills and expires_at did appear in the category feed I fetched.

## Working Nomads exposed jobs JSON [free-feed]
- summary: GET https://www.workingnomads.com/api/exposed_jobs/ returns a public JSON array without a key: url, title, description (HTML), company_name, category_name, tags, location and pub_date. I found no documentation or API terms.
- access_and_auth: None.
- rate_limits: None documented.
- restrictions_and_tos: Not found. Treat as undocumented.
- india_relevance: Low to medium (small volume).
- candidate_application_submission: Not applicable.
- data_notes: Small, about a 3-week window, full HTML description, no structured salary.
- recommendation: Optional. Use only at very low frequency (daily) until the terms are confirmed.
- docs: https://www.workingnomads.com/api/exposed_jobs/
- UNVERIFIED: Any official docs, rate limit, attribution or ToS covering this endpoint.

## Hacker News official API (Firebase) - 'Ask HN: Who is hiring?' [free-feed]
- summary: Official read-only API at https://hacker-news.firebaseio.com/v0/. To find the thread, call /v0/user/whoishiring.json and read 'submitted', which lists newest IDs first. Monthly threads come in pairs: 'Who is hiring?' and 'Who wants to be hired?'. Then load /v0/item/<id>.json; 'kids' holds the top-level comment IDs (job posts), each fetched with /v0/item/<kid>.json.
- access_and_auth: None.
- rate_limits: "There is currently no rate limit" (official). Still fetch politely and cache.
- restrictions_and_tos: Use the official API rather than HTML scraping. YC ToU (covering ycombinator.com and all subdomains, which includes news.ycombinator.com) forbids 'data mining, robots, scraping'.
- india_relevance: Medium for remote roles. In Nov 2026, 133 of 237 live top-level posts mention 'remote' but only 6 mention an Indian city or 'India'.
- candidate_application_submission: Not applicable. Applying means email or a link in each post.
- data_notes: Posts are free-form HTML text. By convention they use a pipe-separated header (Company | Role | Location | REMOTE | salary), so the agent needs LLM or regex parsing. kids includes deleted/dead items, which should be filtered.
- recommendation: Use. Run monthly, plus a daily refresh for new comments in the first 2 weeks. Parse with an LLM and keep the HN item URL as the source.
- docs: https://github.com/HackerNews/API | https://hacker-news.firebaseio.com/v0/user/whoishiring.json | https://hacker-news.firebaseio.com/v0/jobstories.json
- UNVERIFIED: Any separate content-licensing terms for HN comment text beyond YC's Terms of Use.

## HN Search API by Algolia [free-feed]
- summary: Read-only search over HN. To locate threads, call GET https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring. GET /api/v1/items/<storyId> returns the whole comment tree in one call, with top-level job posts in 'children'. Alternatively, GET /api/v1/search?tags=comment,story_<id> returns paged comments, and top-level ones have parent_id == story id.
- access_and_auth: None.
- rate_limits: 10,000 requests/hour per IP (documented).
- restrictions_and_tos: No specific ToS found. Contact support@algolia.com if blacklisted.
- india_relevance: Same as the HN Firebase API.
- candidate_application_submission: Not applicable.
- data_notes: items/<id> is the most efficient way to get a full month in one request. The count of 237 live top-level posts (vs 300 Firebase kids) suggests dead/deleted posts are excluded.
- recommendation: Use as the primary HN path (1 request per month plus incremental refreshes), with Firebase as a fallback.
- docs: https://hn.algolia.com/api | https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring | https://hn.algolia.com/api/v1/items/50338728
- UNVERIFIED: Max hitsPerPage and pagination depth caps. || Any Algolia terms of use specific to the HN API (none found on the docs page). || Index freshness lag versus Firebase.

## Y Combinator Work at a Startup (workatastartup.com) / ycombinator.com/jobs [platform-tos]
- summary: I found no official API, RSS or JSON feed for Work at a Startup. Login and applying go through account.ycombinator.com. ycombinator.com/jobs is a public HTML page under YC's Terms of Use, which ban scraping. The legitimate programmatic slice of YC startup jobs is HN's /v0/jobstories plus the startups' own ATS boards.
- access_and_auth: Browsing and applying need a YC account login.
- rate_limits: Not applicable.
- restrictions_and_tos: YC ToU bans scraping and bot workarounds on YC sites. Applying requires login, which the agent must not automate around.
- india_relevance: Medium. Some YC startups hire in India or remote-globally, but reaching them programmatically means going through their ATS boards.
- candidate_application_submission: Only manually, by the logged-in candidate in WaaS. No API.
- data_notes: Not applicable (no feed).
- recommendation: Avoid automated access. Use HN jobstories and Who-is-hiring, plus each YC company's public ATS board. The user can browse WaaS manually.
- docs: https://www.ycombinator.com/legal | https://www.workatastartup.com/robots.txt | https://www.ycombinator.com/jobs
- UNVERIFIED: Whether workatastartup.com (a separate domain, not a ycombinator.com subdomain) has its own ToS or is formally covered by the YC ToU. No terms link appeared in the page props. || That no official API exists. I only know that none appeared in search; the results were all third-party Apify scrapers.

## Company career pages: Google JobPosting structured data (schema.org JSON-LD) [ats-public-postings]
- summary: Google's doc (last updated 2026-09-08) lists the required properties as title, description, datePosted, hiringOrganization and jobLocation. jobLocation may be omitted for 100%-remote jobs that set applicantLocationRequirements. Recommended: validThrough, applicantLocationRequirements, jobLocationType=TELECOMMUTE, baseSalary, directApply, identifier and employmentType; education and experience requirements are beta. JSON-LD is widespread and parseable without JS on Lever, Ashby and Workday hosted…
- access_and_auth: Public pages without login. Prefer the ATS's official public JSON API where one exists.
- rate_limits: Site-specific. Follow robots.txt and keep a low fixed per-host rate.
- restrictions_and_tos: Check each company's site ToS and robots.txt. Never fetch pages behind login or bot challenges.
- india_relevance: High. Indian and global companies with India offices use these ATSs and their career pages, so JSON-LD is the generic fallback for any company not on a public ATS API.
- candidate_application_submission: Not applicable. JSON-LD is read-only discovery. directApply only hints that the URL hosts the application form.
- data_notes: JSON-LD gives normalized fields (datePosted, validThrough, employmentType, baseSalary, applicantLocationRequirements, identifier) that map directly onto a canonical job schema. Data quality varies: baseSalary and validThrough are often missing.
- recommendation: Use as a generic extractor for a small watch-list of company career pages, after official ATS APIs. Parse application/ld+json with @type JobPosting.
- docs: https://developers.google.com/search/docs/appearance/structured-data/job-posting | https://schema.org/JobPosting | https://webdatacommons.org/structureddata/2024-12/stats/schema_org_subsets.html
- UNVERIFIED: What share of Indian company career sites embed JSON-LD. I didn't sample any. || Whether Greenhouse injects JSON-LD client-side or on classic boards.greenhouse.io pages. || JobPosting prevalence after Dec 2024.

## robots.txt (RFC 9309) and Sitemaps protocol for polite fetching [framework]
- summary: RFC 9309 sets the crawler rules. Robots rules "are not a form of access authorization". Cache robots.txt for no more than 24h, and parse at least 500 KiB. A 4xx means the crawler MAY access any resource; a 5xx or network error means assume complete disallow. Non-standard records like Sitemap and Crawl-delay MAY be honored. The Sitemaps protocol gives lastmod per URL and allows up to 50,000 URLs / 50 MB per file, which enables incremental, low-frequency fetching.
- access_and_auth: Not applicable.
- rate_limits: Not set by the RFC. Use a conservative per-host delay (honor Crawl-delay when present) and conditional GETs.
- restrictions_and_tos: robots.txt is advisory, so site ToS still governs. Content-Signal lines (a Cloudflare convention) express use reservations such as ai-train=no.
- india_relevance: Applies to all career-page fetching.
- candidate_application_submission: Not applicable.
- data_notes: Real-world signals seen today: HN 'Crawl-delay: 30'; Remote OK 'Content-Signal: search=yes,ai-train=no,use=reference'; Workday tenants list sitemaps in robots.txt.
- recommendation: Use. Build a robots.txt-aware fetcher (24h cache, 5xx means disallow), discover job URLs via sitemaps and lastmod, and identify the agent with an honest User-Agent.
- docs: https://www.rfc-editor.org/rfc/rfc9309.txt | https://www.sitemaps.org/protocol.html

## National Career Service (NCS) portal, India [free-feed]
- summary: ncs.gov.in is an Angular single-page app. I found no documented public job API or feed, and /robots.txt returns the SPA HTML instead of a robots file. NCS listings skew toward government and non-tech roles, so it isn't a practical programmatic source for a SWE.
- access_and_auth: Job seekers register and log in to apply.
- rate_limits: None documented.
- restrictions_and_tos: Unverified.
- india_relevance: Nominally high (Indian government portal), but low for SWE roles.
- candidate_application_submission: Manual, via a logged-in jobseeker account only.
- data_notes: Its internal backend API is undocumented, so using it would be unsanctioned.
- recommendation: Avoid for automation. At most the user browses it manually.
- docs: https://www.ncs.gov.in/ | https://ncs.gov.in/terms&condition | https://dge.gov.in/ncs
- UNVERIFIED: NCS terms on automated access (the page is JS-rendered and I couldn't read it). || data.gov.in NCS datasets: a search snippet says they are aggregate statistics with no API ('Request API'), but the page is JS-rendered and I couldn't confirm it. || Volume of SWE roles on NCS.

## Curated GitHub job repos (SimplifyJobs/New-Grad-Positions, remoteintech/remote-jobs) [free-feed]
- summary: SimplifyJobs/New-Grad-Positions publishes a machine-readable listings.json (raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json) with company, title, locations, url (often a direct ATS link), active, date_posted and sponsorship. It is US-centric. remoteintech/remote-jobs lists remote-friendly companies, not jobs.
- access_and_auth: Public raw GitHub files. The unauthenticated GitHub API allows 60 req/hr (from memory, not re-verified).
- rate_limits: GitHub raw/CDN limits (not verified).
- restrictions_and_tos: No license on Simplify. Treat it as read-only personal use with attribution.
- india_relevance: Low (US new-grad focus).
- candidate_application_submission: Not applicable.
- data_notes: Updated daily. URLs often point straight to Workday, Greenhouse or Lever postings, which helps cross-source dedup.
- recommendation: Optional, low priority for an India-based user. Useful only for US roles or as a source of ATS company slugs.
- docs: https://github.com/SimplifyJobs/New-Grad-Positions | https://github.com/remoteintech/remote-jobs
- UNVERIFIED: Reuse terms: the Simplify repo has no license file, so reuse rights are unclear. || Existence and quality of India-focused curated repos. I didn't search for them.

## CROSS-CUTTING
- Every free feed I checked is discovery-only. None accepts applications, and several require that Apply go to their own link: Himalayas' applicationLink unchanged, Jobicy's job page (the direct ATS URL only comes with a paid key), and Remote OK's apply_url, which points to remoteOK.com. So the agent will often have to follow a redirect to the employer ATS before filling a form, and should store both URLs.
- Attribution clauses (Remotive, Remote OK, Jobicy, Himalayas, Arbeitnow) are about displaying the data. A local single-user UI should still show source name plus link per job. Remotive and Himalayas also forbid passing jobs on to Google Jobs or LinkedIn or emitting them as JobPosting structured data, so the agent must never republish its normalized jobs.
- Freshness and poll budgets differ a lot. Remotive is delayed 24h (max 4 polls a day). Jobicy has a 3h delay and a 7-day window, at most one pass per hour. Himalayas caches responses for 1h or more. Arbeitnow updates hourly. HN is monthly, fetchable in one Algolia call. A per-source scheduler of 1-4 runs a day covers all of them.
- For an India-based SWE, Himalayas (country=IN, timezone UTC+05:30; 1,325 SWE hits) is the strongest free source. After it come Jobicy (APAC/Anywhere), WWR ('Anywhere in the World' / 'Asia Only') and HN (mostly US/EU; 6 of 237 Nov-2026 posts mention India). Remotive is too small (16 jobs) and Remote OK is mostly US-only.
- Two sources returned Cloudflare bot challenges to plain HTTP clients: The Muse (API and docs) and WWR's ToS and RSS info pages. Under the project's no-bypass rule, treat cf-mitigated: challenge or a 403 as a hard stop, and record the source as unavailable rather than retrying with browser automation.
- Some terms cover agents and AI explicitly. Himalayas ToS clause 30A allows a 'Personal Agent' acting for one person that doesn't bypass limits or collect in bulk. Jobicy explicitly permits AI-derived outputs. Remote OK's robots.txt sets ai-train=no and gives no ai-input signal. Keep LLM use to per-user matching, and never train on the data.
- HN and YC: use the official HN Firebase API or Algolia (both sanctioned). YC's Terms of Use ban scraping on ycombinator.com and all its subdomains, which includes news.ycombinator.com HTML. Work at a Startup has no API and needs login, so reach YC startups through HN jobstories, Who-is-hiring and their public ATS boards.
- Career-page JSON-LD JobPosting is a viable generic fallback. It appears server-side on Lever, Ashby and Workday pages, and WDC 2024 found it on 63k hosts. It maps cleanly onto a canonical schema (identifier, datePosted, validThrough, employmentType, jobLocationType=TELECOMMUTE, applicantLocationRequirements, baseSalary). Not every ATS server-renders it (the Greenhouse job-boards page I tested didn't), so prefer official ATS JSON APIs first.
- Dedup keys: the same job shows up across Himalayas, Jobicy, Remote OK and WWR, and on the employer ATS. Normalize on the canonical employer apply URL (after redirect) plus normalized company and title, keeping each source's guid/id.
## OPEN QUESTIONS
- The Muse: does the API work with a registered api_key, or from a residential IP, without a Cloudflare challenge? Is registration still open? I couldn't read the current terms.
- We Work Remotely: what do the Terms of Service say about RSS reuse and automated access? They were behind a Cloudflare challenge, so I'd need a manual browser read.
- Remotive: is the 16-job public sample permanent? Its paid API starts at about $5k/month, which isn't viable for a personal tool.
- Remote OK and Arbeitnow: neither documents a rate limit or delay. I didn't read Arbeitnow's Postman collection or its site ToS.
- Himalayas: what are the unauthenticated rate limits? 'Lower limits' isn't quantified. It may be worth getting a free key.
- HN Algolia: I didn't verify the max hitsPerPage or pagination caps. items/<id> avoids the question.
- I didn't cover India-specific commercial boards (Naukri, foundit, Instahyre, Cutshort, Wellfound). The Naukri T&C page is JS-rendered and I couldn't read it. Their ToS likely restrict automation, but I couldn't confirm.
- I didn't cover aggregator APIs with India coverage (Adzuna /in, Jooble, Careerjet) or ATS public posting APIs (Greenhouse, Lever, Ashby, SmartRecruiters, Workday). They are presumably separate research topics.
- NCS / data.gov.in: the terms and dataset API availability pages are JS-rendered and I couldn't verify them.
- Working Nomads: I found no docs or terms for /api/exposed_jobs/.
- Are there reputable, maintained India-focused curated GitHub job repos with clear licenses? I didn't search for them.