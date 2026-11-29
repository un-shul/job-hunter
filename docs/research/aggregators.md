# TOPIC aggregators: Job aggregator and job-search APIs (broad discovery) + platform restrictions (India + remote focus), researched 2026-11-29

## Jooble REST API [aggregator-api]
- summary: A free REST API for publishers that returns Jooble search results. You send a JSON POST with the key in the URL path. Each country domain issues its own key, and results contain snippets only.
- access_and_auth: Self-serve form asking for name, position, email, website and phone; the key arrives by email. Auth is the key in the path: POST https://jooble.org/api/{api_Key} with Content-Type application/json. Body fields: keywords, location, radius, salary, page, ResultOnPage, SearchMode, companysearch.
- rate_limits: Help center (modified 11 Nov 2026): "The free REST API plan includes a limit of 100 requests per day per key for a specific country. This limit resets at midnight UTC." Exceeding it returns HTTP 429. Higher limits are available on request.
- restrictions_and_tos: I found no API-specific terms. The general site terms (in.jooble.org, effective 8 Jan 2019), clause 4(m), say: "You may not use any web spiders, bots, indexers, robots, crawlers, harvesters or any other automatic process to access, acquire, copy or monitor any portion of the Site". Clause 4(i) says site content "may not be copied for republication".
- india_relevance: India has its own registration page (in.jooble.org/api/about). Keys are country-scoped: "a key generated on jooble.org provides access exclusively to US job listings", so India needs a separate key from the regional domain.
- candidate_application_submission: None. Search only.
- data_notes: Response is totalCount plus jobs[] with id, title, location, snippet, salary, source, type, link, company and updated. Docs describe snippet as a "Brief description snippet displayed in search results", so there is no full description. link points to a Jooble job page (jdp), not the employer.
- recommendation: Use with caveats. Suitable as a low-volume India discovery source at 100 requests/day per country key. Treat results as leads only (snippet plus Jooble link) and resolve each to the employer posting for the full description. Confirm with Jooble that a personal, non-website use is acceptable.
- docs: https://jooble.org/api/about | https://in.jooble.org/api/about | https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation | https://in.jooble.org/info/terms
- UNVERIFIED: Which host to POST to with an India key (in.jooble.org/api/{key} or jooble.org/api/{key}). Docs only say to register on the regional domain. || Whether key issuance is automatic or reviewed, and whether a personal tool with no website qualifies || Whether any API-specific terms cover caching or storage || A third-party claim of a '500-request lifetime limit' contradicts the official doc and was not confirmed

## Adzuna API [aggregator-api]
- summary: A self-serve REST API (v1) for job search plus salary and vacancy statistics in 19 countries, including India ('in'). Its terms explicitly list "Personal job search" as a permitted use. Descriptions come back as snippets only.
- access_and_auth: Terms: "Every registered API user receives a free API key immediately, with no payment details required. The free tier is intended for evaluating the API." Auth uses app_id and app_key query parameters, e.g. GET https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=..&app_key=..&what=..&where=..
- rate_limits: The docs give no numbers. Terms: "The plans available to you, and their limits, are shown in your account. We may vary limits from time to time." Paid plans exist "for personal and academic use at higher volumes."
- restrictions_and_tos: Permitted uses include "Personal job search". Commercial analysis, resale and lead generation need written agreement, and revenue-generating products need a licence. Displayed adverts must carry an "Adzuna" label of at least 116x23 px, hyperlinked to Adzuna. On termination you must "immediately remove all ... data acquired from Adzuna". "Creation of multiple accounts for a single entity or individual will immediately be considered misuse", and contacting third-party content providers is forbidden.
- india_relevance: Good. The OpenAPI spec country enum includes "in": [gb, us, at, au, be, br, ca, ch, de, es, fr, in, it, mx, nl, nz, pl, sg, za].
- candidate_application_submission: None. Results link to Adzuna's redirect_url.
- data_notes: Search docs: "Please note we currently only provide a snipped of the job description in the response." Each result has a redirect_url (adzuna.co.uk/jobs/land/ad/...?utm_medium=api), company, location and salary fields. Filters include what, what_and, what_exclude, title_only, where, distance, max_days_old, salary_min/max, full_time, permanent, sort_by and others. The version endpoint reports api_version 1.
- recommendation: Use. This is the best-fitting official aggregator for this project: self-serve, India supported, and personal job search explicitly permitted. Store only what you need, show Adzuna attribution in the UI, keep a single account, and resolve redirect_url to the employer posting for the full description.
- docs: https://developer.adzuna.com/overview | https://developer.adzuna.com/docs/search | https://developer.adzuna.com/docs/terms_of_service | https://developer.adzuna.com/activedocs | https://developer.adzuna.com/swagger/spec/test2.json
- UNVERIFIED: The actual free-tier numbers. Third-party blogs cite 25/min, 250/day, 1,000/week and 2,500/month, but no official page shows them, so they are secondary. || Whether the attribution rule applies to a private local UI that is never published (the terms frame it as 'displayed advert') || How deep Adzuna's India inventory is for software roles

## Careerjet Job Search API (v4) [aggregator-api]
- summary: A free publisher API at search.api.careerjet.net/v4/query. It needs Basic-auth API keys from a Publisher account and must receive each end user's IP and user agent. The terms are built around websites that drive traffic to Careerjet for a revenue share.
- access_and_auth: "Each publisher website requires a unique API key, which you can obtain from your Publisher account." Auth is HTTP Basic with the API key as username and an empty password. Request: GET https://search.api.careerjet.net/v4/query?locale_code=..&keywords=..&location=..&user_ip=..&user_agent=.. The curl example also sends a Referer header. The v4 docs have no affid, which was the legacy v3 parameter.
- rate_limits: None documented on the API page. Terms forbid you to "Circumvent API access controls, usage limits".
- restrictions_and_tos: "intended for partners who integrate Careerjet job search into their websites ... and drive candidate traffic to Careerjet in exchange for a revenue share." Prohibited uses include building an "independent job database, search index" and to "Train, fine-tune, or evaluate artificial intelligence or machine learning models using Careerjet data." You must pre-declare your IP addresses: "Dynamic IP addresses or serverless environments without fixed outbound IP addresses are not supported."
- india_relevance: locale_code uses the [lang]_[COUNTRY] format and defaults to en_GB. The v4 page does not list locales. The official (2015, v3-era) Python client README lists en_IN mapped to http://www.careerjet.co.in.
- candidate_application_submission: None in the search API. The paid Job Data API mentions "application links" only.
- data_notes: Jobs include title, company, date, description, locations, salary fields and url. description is an excerpt whose length is set by fragment_size (default 120). page_size runs 1-100 and page 1-10. Requests without user_ip or user_agent return 403. Full descriptions are only in the separate paid commercial "Job Data API" ("Job description, including HTML markup").
- recommendation: Avoid, or only after asking Careerjet. Its terms assume a public website, require a declared static IP (a home connection usually has a dynamic one) and require passing end-user IP and user agent. They also prohibit building a job index. A local single-user agent fits poorly.
- docs: https://www.careerjet.com/partners/api/ | https://www.careerjet.com/partners/api/curl | https://www.careerjet.com/partners/api/terms-and-conditions | https://www.careerjet.com/recruiter/jobs-data-api | https://github.com/careerjet/careerjet-api-client-python
- UNVERIFIED: Whether v4 still accepts en_IN (the supported-locale list is not published on the v4 page) || Whether Careerjet grants a Publisher account to a personal tool with no public website || Any numeric rate limit

## Indeed (Publisher / Job Search API status, and Terms) [platform-tos]
- summary: Indeed's current developer portal lists only partner APIs for employers, ATSs and job sites: Job Sync, Indeed Apply, Disposition Sync, Candidate Sync, Employer Data, Hiring Lab and the Publisher JavaScript Plugin. It has no job-search API for new developers. The site terms prohibit bots, scrapers, 'Agentic AI' and automated applications.
- access_and_auth: No self-serve job search API. The Publisher JS Plugin page says: "You must be an Indeed partner. To get access to the plugin, contact your Indeed representative." The docs.indeed.com/job-search-api and /publisher-jobs-api paths return 404.
- rate_limits: Not applicable. The API terms say "We monitor and limit API usage ... in our sole discretion."
- restrictions_and_tos: Terms (Last Updated 29 Sep 2026), section 21 'Site Rules': do not "Use any automated system (bots, scrapers, spiders, AI or Agentic AI) to access, data-mine, or submit content to the Site ... without Indeed's express written permission (we conditionally grant permission to crawl the Site solely as outlined in our robots.txt file)". Also: do not "Submit job applications or other User Content by automated means ... other than by automated tools that the Site explicitly offers". Job Seeker terms: "Use of any automation, scripting, or bots to autom…
- india_relevance: Indeed operates in India, but the same global terms apply and there is no India API.
- candidate_application_submission: No. Indeed Apply is an employer/ATS integration, and automating Indeed Apply is explicitly prohibited.
- data_notes: None available to individual developers.
- recommendation: Avoid as a source. Do not scrape Indeed and do not automate Indeed Apply, even with a human approving each step. Where an Indeed listing links out to an employer ATS, use the ATS page instead.
- docs: https://docs.indeed.com/release-notes | https://docs.indeed.com/indeed-plus/publisher-js-plugin | https://www.indeed.com/legal
- UNVERIFIED: The exact date the legacy Publisher API stopped accepting new publishers (third-party sources say 2022, 2023 or 2024)

## LinkedIn (Job Posting API, Apply Connect, User Agreement) [platform-tos]
- summary: LinkedIn has no official API that lets an individual search jobs or apply. The Job Posting API and Apply Connect are for approved ATS and job-distributor partners, and the Job Posting API is closed to new partnerships. User Agreement section 8.2 bans scraping, bots and browser plug-ins.
- access_and_auth: Job Posting API: "We are currently not accepting new partnerships for LinkedIn's Job Posting API. If you would like to gain access ... please request access to Apply Connect", and "use of these APIs is restricted to those developers approved by LinkedIn". Apply Connect is "an integration between applicant tracking system (ATS) and LinkedIn" for partners posting on behalf of customers.
- rate_limits: Not applicable to individuals.
- restrictions_and_tos: User Agreement (effective 3 Nov 2025), section 8.2 'Don'ts': you will not "Develop, support or use software, devices, scripts, robots or any other means or processes (such as crawlers, browser plugins and add-ons or any other technology) to scrape or copy the Services". You will not "Use bots or other unauthorized automated methods to access the Services". You will not "Copy, use, display or distribute any information ... obtained from the Services, whether directly or through third parties (such as search tools or data aggregators or brokers)"…
- india_relevance: Same global terms apply in India.
- candidate_application_submission: No. Apply Connect sends applications into a partner's ATS; it is not a candidate-side API.
- data_notes: Not available to individuals.
- recommendation: Not applicable / avoid. No official path exists for an individual. Do not scrape LinkedIn and do not automate the browser on linkedin.com. The section 8.2 'data aggregators or brokers' clause also makes LinkedIn-derived data from third-party APIs risky.
- docs: https://learn.microsoft.com/en-us/linkedin/talent/job-postings/api/overview | https://learn.microsoft.com/en-us/linkedin/talent/apply-connect | https://learn.microsoft.com/en-us/linkedin/talent/ | https://www.linkedin.com/legal/user-agreement
- UNVERIFIED: Whether any consumer-tier LinkedIn API (for example a Consumer Solutions product) exposes job search. I saw none in the docs index but did not open every product page.

## Naukri.com [platform-tos]
- summary: I found no public job-search API. Naukri is operated by Info Edge (India) Ltd. Its sibling sites' terms prohibit circumventing anti-robot measures, and its robots.txt blocks AI crawlers.
- access_and_auth: No public API found. Employer and recruiter tooling (RMS/recruit.naukri.com) is employer-side.
- rate_limits: Not applicable.
- restrictions_and_tos: The naukri.com terms page is JavaScript-rendered and returned 403 to the fetcher, so I could not read it directly. The Info Edge terms template on iimjobs and hirist states "[site] uses technological means to exclude Robots etc from crawling the website and scraping content. The user undertakes not to circumvent these methods." robots.txt (edited 13 May 2026) disallows GPTBot, ClaudeBot and other AI agents site-wide.
- india_relevance: Naukri is India's largest job board. TheirStack lists naukri.com as a scraped source (about 4M jobs), which is relevant when judging the commercial APIs.
- candidate_application_submission: None.
- data_notes: Not applicable.
- recommendation: Avoid. No API exists and the terms prohibit robots and scraping. Use Naukri manually if at all.
- docs: https://www.naukri.com/termsconditions | https://www.naukri.com/robots.txt | https://www.iimjobs.com/terms | https://www.hirist.tech/terms
- UNVERIFIED: The exact current wording of the naukri.com terms. The page is JS-rendered and the fetcher got 403. Search-engine snippets say it bars 'automated means to crawl and/or scrape content from Naukri.com', but that is seconda… || Whether Naukri has any private partner API for job seekers

## foundit (formerly Monster India) [platform-tos]
- summary: I found no official public API. The terms reserve action against users who crawl data for non-bona-fide purposes.
- access_and_auth: No official API found. The only integrations I saw were employer-side job posting through ATSs such as Zoho Recruit (secondary).
- rate_limits: Not applicable.
- restrictions_and_tos: Terms: "In the event the user is found to be copying, misusing, transmitting or crawling any data or photographs or graphics or any information available on the Platform for any Purpose other than that being a bonafide Purpose, the Company reserves the right to take such action ... including stopping access and claiming damages."
- india_relevance: A major Indian board, but no legitimate programmatic access.
- candidate_application_submission: None.
- data_notes: Not applicable.
- recommendation: Avoid for automated discovery.
- docs: https://www.foundit.in/info/terms-of-use
- UNVERIFIED: Whether any private partner API exists. A web search found only third-party Apify scrapers.

## Instahyre [platform-tos]
- summary: I found no official public API. The terms page returned 403 to both curl and WebFetch.
- access_and_auth: No official API found. Search results showed only third-party scrapers that describe themselves as unofficial.
- rate_limits: Not applicable.
- restrictions_and_tos: Not verified. The terms page is blocked (403) to automated fetchers.
- india_relevance: An India tech-hiring platform.
- candidate_application_submission: None found.
- data_notes: Not applicable.
- recommendation: Avoid for automation. Use manually.
- docs: https://www.instahyre.com/terms/
- UNVERIFIED: Instahyre's terms on automated access || Whether any partner API exists

## Cutshort [platform-tos]
- summary: Cutshort does offer an API and MCP server, but only for recruiter and employer customers' 'own genuine hiring requirements'. Its terms bar automated access, bots, scraping and browser extensions.
- access_and_auth: "Cutshort may provide access to its API, MCP server, or other programmatic interfaces to eligible customers at its discretion ... subject to approval". Permitted use: "for its own genuine hiring requirements". This is recruiter-side, not for job seekers.
- rate_limits: Plan-specific. Terms say limits "may include limits on candidate searches, candidate profile unlocks or downloads, messages, requests".
- restrictions_and_tos: Terms (last updated 7 Sep 2026) refer to "provisions of these Terms relating to automated access, bots, scraping, browser extensions, data extraction". Attempts to scrape data "will lead to permanent account suspension".
- india_relevance: India startup and tech hiring platform.
- candidate_application_submission: No candidate-side API.
- data_notes: The API exposes candidate and recruiter workflows, not a job feed for candidates.
- recommendation: Not applicable for discovery, since the API is employer-side only. Do not automate the candidate UI.
- docs: https://cutshort.io/terms
- UNVERIFIED: Whether any job-seeker-facing API exists outside the terms page

## Hirist.tech / iimjobs.com (Info Edge) [platform-tos]
- summary: Both are Info Edge (India) Limited properties. I found no public API, and both terms carry the 'exclude Robots ... not to circumvent' clause.
- access_and_auth: No public API found.
- rate_limits: Not applicable.
- restrictions_and_tos: "hirist.tech uses technological means to exclude Robots etc from crawling the website and scraping content. The user undertakes not to circumvent these methods." iimjobs.com has identical wording. Both also restrict deep linking without authorization.
- india_relevance: Hirist covers India tech jobs; iimjobs covers India management roles.
- candidate_application_submission: None.
- data_notes: Not applicable.
- recommendation: Avoid for automated discovery.
- docs: https://www.hirist.tech/terms | https://www.iimjobs.com/terms
- UNVERIFIED: Whether any partner feed exists

## Wellfound (formerly AngelList Talent) [platform-tos]
- summary: I found no official public jobs API. The terms prohibit 'scraping' and limit automated systems to human-like load.
- access_and_auth: No official developer API found. Third-party sources say the old AngelList API (api.angel.co) is gone; that claim is secondary.
- rate_limits: Not applicable.
- restrictions_and_tos: Do not "copy, disclose or distribute Content ... (including through the use of automated or non-automated harvesting, collection or 'scraping')". Do not "use any automated system (including a spider, robot, or offline reader) to access the Site or Services in a manner that takes more bandwidth or produces greater load ... than a human can reasonably produce".
- india_relevance: Lists some India and remote startup jobs.
- candidate_application_submission: None.
- data_notes: Not applicable.
- recommendation: Avoid for automation. Many Wellfound startups use public ATS boards, which can be queried directly instead.
- docs: https://wellfound.com/terms
- UNVERIFIED: Official confirmation that no API exists (api.angel.co returned 301; not followed)

## Google Cloud Talent Solution (CTS) - Job Search [aggregator-api]
- summary: An employer, job-board and ATS-side search engine. You upload your own jobs and CTS indexes them. It is not a source of Google's job data and offers nothing for job seekers.
- access_and_auth: A Google Cloud project with standard GCP auth; paid usage.
- rate_limits: Quotas page 'as of January 5, 2021' gives per-60-second QPS groups (UserfacingGroup for search, PeriodicTaskGroup, defaultGroup for indexing).
- restrictions_and_tos: Docs: "CTS - Job Search is designed to be integrated with your existing job search site" for "Job boards ... Career site providers ... Staffing agencies ... Applicant tracking systems", and "You send a list of jobs and companies to CTS, which stores them and indexes them".
- india_relevance: None as a discovery source.
- candidate_application_submission: None.
- data_notes: It returns only jobs you uploaded yourself.
- recommendation: Not applicable. It has no job data. At most it could serve as a search and ranking backend over jobs you collected legitimately, which a local tool does not need.
- docs: https://cloud.google.com/talent-solution/job-search/docs/basics | https://docs.cloud.google.com/talent-solution/quotas
- UNVERIFIED: Current pricing and whether CTS is still sold to new customers (I did not read the pricing page)

## Google for Jobs (Search job experience) and Google ToS [platform-tos]
- summary: Google offers no official job-seeker API for Google for Jobs. The JobPosting structured data and Indexing API are publisher-side. Google's terms forbid automated access that violates robots.txt, and google.com/robots.txt disallows /search.
- access_and_auth: Publisher-side only: add JobPosting structured data and notify Google through the Indexing API ("For job posting URLs, we recommend using the Indexing API").
- rate_limits: Not applicable.
- restrictions_and_tos: Google ToS (effective 30 Jul 2026) prohibits "using automated means to access content from any of our services in violation of the machine-readable instructions on our web pages (for example, robots.txt files that disallow crawling ...)". google.com/robots.txt has User-agent: * and Disallow: /search.
- india_relevance: Google for Jobs works in India, but there is no API for it.
- candidate_application_submission: None.
- data_notes: Not applicable.
- recommendation: Not applicable. There is no official seeker API, and scraping Google Jobs directly breaks Google's ToS. Any API that resells Google Jobs results (SerpApi, JSearch) inherits that problem.
- docs: https://developers.google.com/search/docs/appearance/structured-data/job-posting | https://policies.google.com/terms | https://www.google.com/robots.txt

## JSearch (OpenWeb Ninja; also on RapidAPI) [aggregator-api]
- summary: A commercial real-time jobs API that says it pulls data 'from Google for Jobs and the open web (covering LinkedIn, Indeed, Glassdoor, ZipRecruiter ...)' using 'advanced scraping technology'. It has a free tier.
- access_and_auth: Self-serve signup. Header x-api-key: GET https://api.openwebninja.com/jsearch/search-v2?query=... The country (ISO) and language parameters cover non-US searches.
- rate_limits: Free: "200 Requests / Month Hard limit", 1000 requests per hour. Pro $25/mo (10,000/mo, 5 req/s). Ultra $75/mo (50,000/mo, 10 req/s). Mega $150/mo (200,000/mo, 20 req/s).
- restrictions_and_tos: Terms (last updated 14 Oct 2026): "API Data may originate from third-party websites ... You are solely responsible for ensuring that your use, storage, and redistribution of API Data complies with ... any terms that apply to the original source of such data". Reselling it as a standalone replicating API is prohibited.
- india_relevance: The country parameter (for example country=in) is documented as an ISO code. I did not test India results.
- candidate_application_submission: None. It returns apply links only.
- data_notes: Fields include job_description, job_apply_link/apply options with publisher, job_is_remote, posted timestamps and salary. The data is a scrape of Google for Jobs results.
- recommendation: Avoid, or use only as a last resort. The provenance is scraping of Google, LinkedIn and Indeed, which conflicts with the project's constraint against relying on scraping platforms whose terms prohibit it. The terms put downstream compliance on you.
- docs: https://www.openwebninja.com/api/jsearch | https://www.openwebninja.com/terms
- UNVERIFIED: Whether job_description is always the full text (the sample on the page is truncated) || Quality of India results with country=in

## SerpApi - Google Jobs API [aggregator-api]
- summary: A paid SERP scraping API. Its docs say: "Our Google Jobs API allows you to scrape results from the Google Jobs search page." Google sued SerpApi on 19 Dec 2025 over circumventing its anti-scraping protections.
- access_and_auth: Self-serve API key. GET https://serpapi.com/search?engine=google_jobs&q=..&gl=in&hl=en&api_key=..; pagination via next_page_token, 10 results per page.
- rate_limits: Free $0: 250 searches/month and 50 per hour. Starter $25: 1,000/month and 200 per hour. Developer $75: 5,000/month and 1,000 per hour. Cached searches (1-hour cache) are free.
- restrictions_and_tos: The 'U.S. Legal Shield' covers liability "For all recurring plans except the Free, Starter, and Developer plans", so small-plan users carry the scraping risk themselves. Google's blog (19 Dec 2025) alleges SerpApi is "circumventing our security measures to take websites' content wholesale."
- india_relevance: The Google Jobs countries list includes gl=in (India).
- candidate_application_submission: None.
- data_notes: Returns title, company, location, description (the docs sample shows long text), detected_extensions and apply_options with links to the boards that list the job (e.g. ZipRecruiter).
- recommendation: Avoid. It is explicitly a Google scraping product, is under active litigation, and leaves small-plan users without its liability cover. This conflicts with the project's constraints.
- docs: https://serpapi.com/google-jobs-api | https://serpapi.com/pricing | https://serpapi.com/legal | https://serpapi.com/google-jobs-countries | https://blog.google/technology/safety-security/serpapi-lawsuit/
- UNVERIFIED: The current status of the lawsuit. Secondary press (Search Engine Land/Journal) says the DMCA claims were dismissed in July 2026 and Google amended its complaint in August 2026; I did not confirm this from court records.

## TheirStack Jobs API [aggregator-api]
- summary: A commercial jobs and technographics data API. It discloses that its top sources are indeed.com (39.61%) and linkedin.com (18.64%), with naukri.com among them, collected by scraping. There is a free plan.
- access_and_auth: Self-serve signup. POST /v1/jobs/search with header Authorization: Bearer <token> and a JSON filter body (country, title, technologies, description, dates, easy_apply and more).
- rate_limits: Free tier: 4/second, 10/minute, 50/hour and 400/day; paid: 4/second. The free plan returns up to 25 results per page and includes 350 credits/month. Paid plans start at $19/month for 1,500 credits.
- restrictions_and_tos: Sources page: "We scrape some websites directly, while others are accessed indirectly through job board aggregations." I did not read TheirStack's own ToS.
- india_relevance: "We are strongest in North America, Europe, Australia, Japan, and India" and "India on Naukri" (naukri.com is about 4M jobs, 0.95% of sources).
- candidate_application_submission: None.
- data_notes: Covers 278M job records with 472k new per day, deduplicated, with date_posted, discovered_at and closed_at. Job description text is searchable. Searches and counts cost no credits; revealing records does.
- recommendation: Avoid as a primary source. The data openly comes mostly from scraping Indeed, LinkedIn and Naukri, which conflicts with the project's constraints. At most, use it to find which companies are hiring, then go to their own ATS boards.
- docs: https://theirstack.com/en/docs/data/job/sources | https://theirstack.com/en/pricing | https://theirstack.com/en/docs/api-reference/rate-limit | https://theirstack.com/en/docs/api-reference/jobs/search_jobs_v1
- UNVERIFIED: TheirStack's own terms of service and any personal-use clauses || The full API host URL (the docs show the path /v1/jobs/search)

## Coresignal Multi-source Jobs API [aggregator-api]
- summary: A B2B public-web data vendor. Its jobs data comes 'from company websites, professional networks, ATS platforms, and major jobs data aggregators'. It offers a 7-day trial with 2,000 free credits.
- access_and_auth: Self-serve: "Start 7-day free trial ... 2,000 free credits · No credit card required · Plans from $49/month". Endpoints: POST /v2/job_multi_source/search/es_dsl (free), POST .../semantic_search/es_dsl, POST .../search/es_dsl/preview (20 credits), GET /v2/job_multi_source/collect/{job_id} (1 credit).
- rate_limits: Plan-dependent. The rate-limit doc lists Search (POST) at 50 URLs per minute, and the Growth plan ($1,000/month) lists 20 requests per second.
- restrictions_and_tos: I did not read Coresignal's ToS. Its docs list 'Additional sources' named 'Professional Network Data', Glassdoor and Indeed Data, the first drawn from "one continuously updated professional network".
- india_relevance: Claims 195+ countries. I did not verify India depth.
- candidate_application_submission: None.
- data_notes: 580M+ postings, 52M+ active, 195+ countries, deduplicated with entity resolution; "all active jobs rescraped every 24 hours".
- recommendation: Avoid. It is a B2B scraped-data vendor with likely LinkedIn provenance, priced and positioned for companies, and carries the same constraint conflict as TheirStack and JSearch.
- docs: https://coresignal.com/solutions/jobs-data-api/ | https://coresignal.com/pricing/ | https://docs.coresignal.com/jobs-api/multi-source-jobs-api | https://docs.coresignal.com/additional-sources/professional-network-data.md | https://docs.coresignal.com/api-introduction/rate-limits.md
- UNVERIFIED: Which 'professional network' it is. LinkedIn is the common assumption, but Coresignal does not name it. || The ToS and any personal-use terms || India coverage depth

## Himalayas Remote Jobs API [free-feed]
- summary: A free public JSON API for remote jobs, usable without a key, that returns full descriptions. A country filter works for India. Attribution and no-redistribution rules apply.
- access_and_auth: No key required. An optional free key goes in the Authorization: Bearer header for higher limits. Endpoints: GET https://himalayas.app/jobs/api (cursor feed) and GET https://himalayas.app/jobs/api/search?q=..&country=IN (20 results per page).
- rate_limits: With a key: "60 requests per minute and 10,000 per day". Without a key the limits are lower and not stated. Over the limit you get 429 with Retry-After. Responses are cached for an hour or more.
- restrictions_and_tos: Docs require crediting Himalayas and say: "Show the jobs only on sites and apps you operate. Do not pass them on to other job boards, aggregators, Google Jobs or LinkedIn Jobs ... Remove jobs once they expire." Use is "covered by our API terms", which I did not read in full.
- india_relevance: Good for remote roles open to India. A live call with country=IN&q=python returned totalCount 1230, mostly India-restricted roles.
- candidate_application_submission: None. It returns applicationLink only.
- data_notes: Fields: title, companyName, description (full HTML; about 2.8k characters in the sample), excerpt, applicationLink, locationRestrictions, timezoneRestrictions, min/maxSalary, seniority, pubDate, expiryDate. Total feed is about 120,026 jobs.
- recommendation: Use. A legitimate, free remote-jobs source with an India filter and full descriptions. Credit Himalayas in the UI, keep data local, and purge expired jobs.
- docs: https://himalayas.app/api | https://himalayas.app/jobs/api
- UNVERIFIED: Full text of Himalayas' separate 'API terms' page || The exact limits without a key

## Remotive Remote Jobs API [free-feed]
- summary: A free public JSON API for remote jobs with full HTML descriptions. Jobs are delayed by 24 hours, and there are strict link-back and polling rules.
- access_and_auth: No key. GET https://remotive.com/api/remote-jobs?search=..&category=..&limit=..
- rate_limits: "we advise max. 4 times a day ... excessive requests (more than 2x per minute) will be blocked."
- restrictions_and_tos: "Please do not submit Remotive jobs to third Party websites, including but not limited to: Jooble, Neuvoo, Google Jobs, LinkedIn Jobs. Please link back to the URL found on Remotive AND mention Remotive as a source". "Jobs displayed are delayed by 24 hours". A private paid API is available.
- india_relevance: Remote jobs with a candidate_required_location field. There is no India filter, so filter on that field locally.
- candidate_application_submission: None.
- data_notes: Fields: id, url, title, company_name, category, tags, job_type, publication_date, candidate_required_location, salary, description (full HTML; about 14k characters in the sample).
- recommendation: Use with caveats. Poll at most 4 times a day, link back to Remotive URLs, and attribute. Useful for international remote roles.
- docs: https://remotive.com/api-documentation | https://remotive.com/api/remote-jobs

## CROSS-CUTTING
- Adzuna is the only aggregator whose API terms explicitly permit 'Personal job search'. Jooble and Careerjet are built for publishers with websites, and Careerjet also requires a declared static IP plus each end user's IP and user agent, which fits a local single-user agent poorly.
- Adzuna, Jooble and the free Careerjet API all return snippets only (Careerjet: fragment_size, default 120). The pipeline should treat aggregator hits as leads (title, company, location, URL), then resolve each to the employer's own ATS posting for the full description and the actual application form.
- No aggregator or platform offers a candidate-side application-submission API. LinkedIn's Job Posting API and Apply Connect and Indeed Apply are employer, ATS or partner integrations, and LinkedIn's Job Posting API is not accepting new partners. Browser-automated applying should therefore target employer ATS forms only.
- The platform terms clearly forbid what the project already rules out. Indeed section 21 bans 'bots, scrapers, spiders, AI or Agentic AI' and automated applications. LinkedIn section 8.2 bans scraping tools 'such as crawlers, browser plugins and add-ons'. Naukri's sibling sites (Info Edge) and foundit/Wellfound/Cutshort bar robots and scraping. Even human-approved browser automation on those sites is a violation.
- Commercial job-data APIs get their data by scraping the restricted platforms. TheirStack discloses indeed.com at 39.6%, linkedin.com at 18.6% and naukri.com among its sources. JSearch scrapes Google for Jobs (covering LinkedIn and Indeed). SerpApi scrapes Google and is being sued by Google. Coresignal uses an unnamed 'professional network'. Their terms (e.g. OpenWeb Ninja) shift compliance with the original sources' terms onto the user. LinkedIn section 8.2 also bars using LinkedIn data obtained 'through third parties (such as ... data aggregators or brokers)'. These conflict with the project's constraint against relying on scraping prohibited platforms.
- Legitimate India coverage: Adzuna (country 'in'), Jooble (separate in.jooble.org key, 100 requests/day), Himalayas (country=IN, remote, full descriptions), Remotive (remote, filter locally) and Careerjet (en_IN in the legacy locale list, but restrictive terms). Naukri, foundit, Instahyre, iimjobs, hirist, Cutshort and Wellfound have no job-seeker API.
- Storage and attribution rules to build into the data model: Adzuna requires an 'Adzuna' label and link and deletion of Adzuna data on termination. Himalayas and Remotive require attribution and link-back, forbid passing jobs on to other boards, Google Jobs or LinkedIn, and Himalayas asks that expired jobs be removed. Remotive asks for at most 4 polls a day. Keep a per-source provenance, attribution and expiry field on every normalized job.
- Google offers no job-seeker API. Cloud Talent Solution indexes only jobs you upload, and JobPosting structured data plus the Indexing API are publisher-side. Google's ToS ties automated access to robots.txt, which disallows /search.
## OPEN QUESTIONS
- Adzuna's actual free-tier numeric limits (shown only inside a registered account; third-party figures of 25/min, 250/day, 1,000/week, 2,500/month are unverified).
- Jooble: which host to call with an India key (in.jooble.org/api/{key} or jooble.org/api/{key}), whether key issuance is manual, and whether a personal no-website use is acceptable. Worth asking Jooble directly.
- Careerjet v4: the supported locale list (is en_IN still valid?), any rate limits, and whether a Publisher account is granted to a personal tool without a website or static IP.
- The exact current text of naukri.com's terms (JS-rendered; 403 to automated fetch) and Instahyre's terms (403). Read them manually in a browser.
- The exact date Indeed's legacy Publisher API closed to new publishers. Third-party sources disagree; the current official portal simply has no such API.
- Status of Google v. SerpApi after the August 2026 amended complaint (dismissal of DMCA claims in July 2026 is reported only by secondary press).
- Whether JSearch's job_description is always full text, and the quality of its India results (not tested; no signup performed).
- The full text of Himalayas' separate 'API terms' page and TheirStack's and Coresignal's own ToS (not read).
- Not covered here (likely another topic): public ATS job-board endpoints (Greenhouse, Lever, Ashby, SmartRecruiters, Workable and others), which are the best legitimate source of full descriptions and of the apply forms the agent will fill.

## VERIFICATION (non-confirmed only)
- [partially_correct] Jooble: 'no API-specific terms': The researcher found no API-specific terms. => Jooble's help article (modified 10 Nov 2026) says 'all API requests must comply with the Jooble API Terms of Use'. That document is not linked, and I could not find it published. So API terms exist but are unpublished, and you should ask Jooble for them. (https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60000922689-how-to-connect-to-the-jooble-rest-api-after-receiving-the-key)
- [partially_correct] LinkedIn User Agreement 8.2: 8.2 (effective Nov 3, 2025) bans scraping software including 'crawlers, browser plugins and add-ons', 'bots or other unauthorized automated methods', and bypassing 'access controls or use limits'. It also bars using LinkedIn data obtained through 'da… => The aggregator clause is qualified. It bars copying or using information obtained via 'search tools or data aggregators or brokers' only 'without the consent of the content owner (such as LinkedIn for content it owns)'. That qualifier matters for employer-owned job text. The rest is verbatim. (https://www.linkedin.com/legal/user-agreement)
- [partially_correct] Naukri robots.txt: robots.txt (edited May 13, 2026) disallows GPTBot, ClaudeBot and other AI agents site-wide. => Only GPTBot and ClaudeBot get a bare 'Disallow: /'. The group covering Claude-User, Claude-SearchBot, ChatGPT-User, OAI-SearchBot, PerplexityBot, Perplexity-User, CCBot and others is 'Disallow: /' with Allow exceptions (/blog/, /career-advice/, /code360/, /recruit/, /resume-maker and others). 'User-agent: *' is not blocked from job pages. Job pages are still blocked for user-initiated AI agents. (https://www.naukri.com/robots.txt)
- [partially_correct] Google v. SerpApi lawsuit status: SerpApi is 'under active litigation'. Only secondary press reports the DMCA dismissal in July 2026 and the amended complaint in August 2026. => This is outdated. The court order of Nov 9, 2026 (posted by SerpApi, an interested party) granted SerpApi's motion to dismiss Google's amended complaint with leave to amend 'only for the purpose of curing the deficiencies'. Google has 21 days, and otherwise the case is dismissed with prejudice. The suit was filed Dec 19, 2025 (https://blog.google/technology/safety-security/serpapi-lawsuit/). The avoid verdict still holds because Google's ToS/robo… (https://serpapi.com/blog/court-dismisses-googles-amended-complaint-against-serpapi/)
- [partially_correct] Coresignal rate limits: The rate-limit doc lists Search (POST) at 50 URLs per minute, and the Growth plan ($1,000/month) at 20 requests per second. => '50 URLs per minute' applies to the Real-time Employee API, not the jobs API. The Data API limits are Free trial 5 req/s, Mini 5, Starter 5, Pro 10, Growth 20, Premium 50 and Scale 100. I did not verify the $1,000 Growth price. The product page's 2,000 free credits, 7-day trial, 'Plans from $49/month' and 'one continuously updated professional network' wording are confirmed. (https://docs.coresignal.com/api-introduction/rate-limits.md)
- [partially_correct] Himalayas API: access, limits and usage rules: No key is needed. A free key in 'Authorization: Bearer' gives '60 requests per minute and 10,000 per day', with 429 and Retry-After when exceeded. Jobs must be shown only on your own sites and apps, not passed to other boards, and removed when expire… => The limits and attribution rules are confirmed. But API terms clause 113(a), which the researcher did not read, says: 'Every Apply action for a job from Himalayas must use the applicationLink supplied by the API. Do not replace it with a direct employer or applicant tracking system link.' applicationLink points to a himalayas.app job page (?utm_source=api). General terms clause 30 bans 'robots, screen scraping, or similar automated data gathering… (https://himalayas.app/terms#api)
- verdict counts: {'confirmed': 23, 'partially_correct': 6}
## RESOLVED UNKNOWNS
- Himalayas separate 'API terms' text: These are 'Terms and Conditions for API Users' clause 113 (a)-(f). They permit 'personal and commercial integrations' without approval. They require the API's applicationLink, unchanged, for every Apply action, with no direct employer or ATS link. Users must credit Himalayas with a visible link, show jobs only on their own sites and apps, cache where possible, stay within limits, remove expired jobs, and use keys only from their own servers. Keys… (https://himalayas.app/terms#api)
- TheirStack's own terms of service: The Terms and Conditions list B2B authorized uses: sales, marketing, recruiting, business development, reposting job postings and partial resale. They state that 'The Purpose of TheirStack data obtained while the User is on the free plan or in a free trial ... is evaluating the Services, and paying later does not change the Purpose'. Free-plan data therefore cannot back ongoing personal use. (https://theirstack.com/en/docs/legal/terms-and-conditions)
- Google v. SerpApi status after the August 2026 amended complaint: On Nov 9, 2026 the N.D. Cal. court (Chief Judge Gonzalez Rogers) granted SerpApi's motion to dismiss the amended complaint, with leave to amend within 21 days, after which it would be dismissed with prejudice. The source is SerpApi's blog, which hosts the order PDF; SerpApi is an interested party. Secondary press reports a separate Reddit v. SerpApi case in SDNY proceeding (not verified). (https://serpapi.com/blog/court-dismisses-googles-amended-complaint-against-serpapi/)
- Adzuna: does a personal tool with no website qualify?: Partly resolved. The signup form offers 'Personal job search' as the application type and 'N/A' for monthly visitors. It still marks 'Organisation/Group Name *' and 'Organisation/Group website *' as required, and its geographic-market list has no India option, only 'Other'. (https://developer.adzuna.com/signup)
- Jooble: which host to call with an India key: Not fully resolved. A second official help article (modified 10 Nov 2026) says to 'Ensure that every API request targets the correct regional endpoint', but its only example is 'POST https://jooble.org/api/{api_Key}'. The regional-host question needs Jooble support or a test with a real key. (https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60000922689-how-to-connect-to-the-jooble-rest-api-after-receiving-the-key)
- Greenhouse ?questions=true and submission auth (flagged as out of scope by researcher): GET boards-api.greenhouse.io/v1/boards/stripe/jobs (no auth) returned 771 jobs, about 31 in Bengaluru. GET .../jobs/8358823?questions=true returned 13 questions: first_name, last_name, email and phone required; resume and cover letter as file or text. It also returned location_questions, data_compliance and ai_opt_out_request_url. The docs say 'Only the application submission endpoint (POST ...) requires Basic Auth' using the employer's Job Board… (https://developers.greenhouse.io/job-board.html)
- Naukri programmatic-use posture: naukri.com/llms.txt (LastUpdated 2025-10-15) declares 'AllowDataExtraction: Only for public and non-personal content', 'AllowCommercialUse: No', AllowUseCases 'Career content', and DisallowUseCases including 'Personalized recommendation scraping'. Attribution 'Data sourced from naukri.com' is required. This is not a grant of API access, and the Terms page remains unreadable (403). (https://www.naukri.com/llms.txt)
## MISSED ITEMS
- Himalayas API terms 113(a) require the API's applicationLink, unchanged, for every Apply action, with no direct employer or ATS link. General terms clause 30 bans robots and screen scraping on himalayas.app. This breaks the cross-cutting plan to resolve every aggregator hit to the employer ATS for Himalayas-sourced jobs. Model 'apply via the source link' per source, and never browser-automate himalayas.app pages.
- Adzuna's free tier is 'intended for evaluating the API'. Sustained personal use may need a paid plan ('Paid plans are available for personal and academic use at higher volumes'). The API terms also incorporate Adzuna's general T&C (adzuna.co.uk/terms-and-conditions.html), which returned 403 to automated fetch, so it was not read by either of us. Read it manually before relying on Adzuna.
- Adzuna signup requires an Organisation/Group name and website. For a personal tool this is a practical eligibility question to settle before choosing Adzuna as the primary source.
- The Jooble help center says requests 'must comply with the Jooble API Terms of Use', which are not published or linked, and the api/about page targets 'webmasters of an internet portal or search engine'. Ask Jooble for the API terms before use.
- Careerjet terms ban using its data to 'Train, fine-tune, or evaluate artificial intelligence or machine learning models'. That is a further risk for an LLM-based matching pipeline, on top of the static-IP and website requirements.
- Indeed section 21 also bars access 'through any means other than the public interfaces provided by Indeed' and use of the Site for ML/AI development. Even reading Indeed pages through an LLM-driven browser is outside its terms.
- Naukri robots.txt blocks user-initiated AI agents (Claude-User, ChatGPT-User, Perplexity-User) from job pages, not just training crawlers. naukri.com/llms.txt states AllowCommercialUse: No, and 'Personalized recommendation scraping' is a disallowed use.
- Greenhouse (the likely main apply target) has a public, unauthenticated GET Job Board API that returns full descriptions and form questions via ?questions=true. Application POST requires the employer's secret API key, so the agent must fill the hosted form in a browser. Greenhouse says the hosted form has 'built-in spam protection', which the agent must not bypass. Job JSON also carries an ai_opt_out_request_url field, a signal about employer AI policies.
- Remotive's free API inventory is small: total-job-count 16 for both search=python and category=software-dev today, and 'limit' was ignored. Jobs are also delayed 24h, so treat Remotive as a minor source. The private API starts at $5k/mo per the API's legal notice.
- Coresignal's '50 URLs per minute' belongs to the Real-time Employee API. Jobs Data API limits are plan-based at 5 req/s on the free trial.
- SerpApi's hourly limits are 'guaranteed throughput', not hard caps. The Google lawsuit's status changed on Nov 9, 2026 (second dismissal, with leave to amend), but Google's ToS and robots.txt still prohibit the underlying scraping, so the avoid verdict holds.
- TheirStack's terms limit free-plan data to 'evaluating the Services', and authorized uses are B2B. That is another reason, beyond provenance, not to use it for a personal agent.