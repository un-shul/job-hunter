# TOPIC india_market: India SWE market specifics that decide which connectors and ATS adapters to build first (ATS distribution across 32 India-hiring employers, India-specific form fields, discovery/alert channels, DPDP Act/Rules status)

## Greenhouse-hosted India employers (Razorpay, Groww, InMobi, Stripe, Databricks, Coinbase) [ats-public-postings]
- summary: 6 of the 32 sampled employers list India jobs on Greenhouse: 3 Indian (Razorpay, Groww, InMobi) and 3 MNCs (Stripe, Databricks, Coinbase). The public Job Board API returns all their jobs without auth, and ?questions=true returns the application form schema. Groww's board is EU-hosted (job-boards.eu.greenhouse.io) but the global boards-api host still serves it.
- access_and_auth: GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs and /jobs/{id}?questions=true need no auth. Only the application POST needs HTTP Basic Auth with the employer's API key.
- rate_limits: Docs say only 'Requests may be rate limited for security and traffic reasons'. No numbers are given.
- restrictions_and_tos: Not reviewed in this pass. The API is documented for public job-board use.
- india_relevance: Highest-yield ATS for India SWE roles at funded startups and US MNC India offices. The question schema shows India-specific fields such as notice period and total years of experience.
- candidate_application_submission: Employer-only: the docs say the POST needs the board's secret API key ('Any form posts should be proxied by your own servers'). A candidate tool has to fill the hosted form in a browser and let the human submit.
- data_notes: Board tokens: razorpaysoftwareprivatelimited (23 jobs), groww (9), inmobi (63), stripe (771 total, 42 India-located), databricks (889, 59 India), coinbase (257, 10 India). For Stripe, Databricks and Coinbase, absolute_url points to the company's own careers domain with ?gh_jid=, so the apply page may be an embed on the company site. For Groww it points to job-boards.eu.greenhouse.io. Hosted job pages carry reCAPTCHA markers.
- recommendation: Use: build this adapter first. Discover via the public GET API, read form schemas via ?questions=true, and fill the hosted form in the browser for human-approved submission. Handle the job-boards.eu.greenhouse.io host and company-domain embeds (gh_jid).
- docs: https://docs.greenhouse.io/job-board.html
- UNVERIFIED: The careers-page link from coinbase.com/careers to Greenhouse: the page returned HTTP 403 to curl and was not retried. || Whether Greenhouse's EU region has its own documented API host. Only the global host is documented, and it served the EU board.

## Workday-hosted India employers (Postman, BrowserStack, Sprinklr, Salesforce, Adobe, Nvidia) [ats-application-form]
- summary: 6 of the 32 sampled employers use Workday career sites ({tenant}.wd{N}.myworkdayjobs.com/{site}): 3 Indian-origin SaaS firms (Postman, BrowserStack, Sprinklr) and 3 MNCs. Adobe puts a Phenom front-end and Nvidia an Eightfold front-end in front of Workday. Postman moved off Greenhouse to Workday.
- access_and_auth: The career sites are public HTML/SPA pages. No public, documented candidate-facing job API was found. Nvidia's front-end links to a Workday /login page for applying.
- rate_limits: None documented (no official public API reviewed).
- india_relevance: Common at large MNCs and at India-founded SaaS firms that have scaled globally, which are high-value SWE targets in Bengaluru, Hyderabad and Pune.
- candidate_application_submission: No candidate API. Applications go through the per-tenant Workday UI, which (per the Nvidia /login link) involves a candidate sign-in, so it needs browser automation with the human handling account creation, login and submission.
- data_notes: Site URLs confirmed live (HTTP 200, while a bogus site path returns 404): postman.wd108.myworkdayjobs.com/careers, browserstack.wd3.myworkdayjobs.com/External, sprinklr.wd1.myworkdayjobs.com/careers, salesforce.wd12.myworkdayjobs.com/External_Career_Site, adobe.wd5.myworkdayjobs.com/external_experienced, nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite.
- recommendation: Use with caveats: build second, as a browser-automation adapter (listing via the visible site, account and login steps handled by the human). Avoid relying on the undocumented cxs JSON API.
- UNVERIFIED: Workday's JSON search endpoint (the career site's 'cxs' calls). It is undocumented and is a POST, so it was not called. || Whether every Workday tenant requires creating a candidate account before applying. This is prior knowledge plus the Nvidia /login link, not confirmed per tenant. || The India-specific questions on Workday forms.

## Lever-hosted India employers (CRED, Meesho, Paytm, Zeta; Dream Sports link stale) [ats-public-postings]
- summary: 4 Indian product companies in the sample use Lever. The public Postings API returns full descriptions without auth, and the hosted /apply pages carry rich India-specific custom questions. Dream Sports' careers page still links to jobs.lever.co/dreamsports, which now returns 404.
- access_and_auth: GET https://api.lever.co/v0/postings/{site}?mode=json needs no key. The EU base is https://api.eu.lever.co/v0/postings/.
- rate_limits: The README limits application POSTs: a site that 'issues more than 2 application POST requests per second' gets a 429, and the limit 'may also be changed without warning'. No GET limit is documented.
- india_relevance: Popular with Indian unicorns. The custom questions include current and expected CTC, notice period, relocation and Naukri URL (see the form-fields item).
- candidate_application_submission: Employer-only: the README says 'To use the POST API, you need an API key, which a Super Admin of your account can generate.' A candidate has to use the hosted /apply form, which contains hCaptcha markers.
- data_notes: Postings include text, categories.location/team, descriptionPlain, lists, additionalPlain, hostedUrl, applyUrl, workplaceType, createdAt. Counts at call time: cred 10, meesho 63, paytm 198, zeta 38.
- recommendation: Use: build first, alongside Greenhouse. The public GET API covers discovery. Parse /apply HTML for custom questions, fill them in the browser, and leave the CAPTCHA and final submit to the human.
- docs: https://github.com/lever/postings-api
- UNVERIFIED: Dream Sports' current ATS (the board may be paused or moved). || Whether hCaptcha challenges every submission or only conditionally.

## SmartRecruiters-hosted India employers (Swiggy, PhonePe, Freshworks) [ats-public-postings]
- summary: 3 large Indian employers use SmartRecruiters, and the public Posting API returned their India jobs without auth. PhonePe's own careers page is fed by a PhonePe JSON file whose applyUrls point to jobs.smartrecruiters.com/PHONEPELIMITED.
- access_and_auth: GET https://api.smartrecruiters.com/v1/companies/{companyIdentifier}/postings and /postings/{id} worked unauthenticated. The docs page says the Public Posting API 'supports both' API Key and OAuth 2.0 client credentials.
- rate_limits: None documented on the page read.
- india_relevance: Swiggy and PhonePe are top-tier India SWE employers, and identifiers are not guessable from the brand name (PHONEPELIMITED, SWIGGY).
- candidate_application_submission: Screening-question configuration (api.smartrecruiters.com/postings/{uuid}/configuration) returned 401, so submitting through the API needs credentials. A candidate tool has to use the hosted apply UI.
- data_notes: Company identifiers: SWIGGY (totalFound 151), PHONEPELIMITED (163), Freshworks (120). Posting detail includes jobAd sections (jobDescription, qualifications), location with fullLocation, experienceLevel, applyUrl and releasedDate. PhonePe had a 'Software Engineer, Backend (3-5 years)' role in Bengaluru released 2026-11-27.
- recommendation: Use with caveats: build as the third adapter. Use public GET discovery with a hand-maintained company-identifier map, and browser-fill the hosted apply flow.
- docs: https://developers.smartrecruiters.com/docs/posting-api
- UNVERIFIED: The official ToS and rate limits for unauthenticated Posting API use. || SmartRecruiters' India screening questions (CTC, notice period), because the config endpoint needs auth and the apply UI is a SPA.

## Ashby (Atlan) [ats-public-postings]
- summary: Atlan, an India-founded data startup, uses Ashby. The public job-board API returned 8 jobs, including India-remote SWE roles. It was the only Ashby user in the sample.
- access_and_auth: GET https://api.ashbyhq.com/posting-api/job-board/{org} returned JSON without auth.
- india_relevance: Low share among Indian employers in this sample, but common among US startups hiring remote from India.
- candidate_application_submission: The hosted form at jobs.ashbyhq.com/{org}/{id}/application includes recaptchaUniversalPublicSiteKey in its page data, and its form fields are not in the static HTML. Submission has to go through the browser, with the human approving.
- data_notes: Fields: title, location, secondaryLocations, isRemote, workplaceType, employmentType, department, team, descriptionHtml, descriptionPlain, publishedAt, jobUrl, applyUrl, address. Example: 'Staff Software Engineer - Infrastructure', India, remote.
- recommendation: Use with caveats: cheap to add after Greenhouse and Lever, and more valuable for international remote roles than for India-based employers.
- UNVERIFIED: Ashby's official API docs and ToS were not read this session. || Form-field schema (loaded client-side).

## TurboHire (Flipkart, Ola) [ats-application-form]
- summary: Two large Indian employers link their careers pages to TurboHire, an India-built ATS, at {tenant}.turbohire.co/careerpage/{uuid}. The pages are JS SPAs, and no public TurboHire jobs API documentation was found.
- access_and_auth: Public SPA career pages. No documented API.
- india_relevance: India-specific ATS used by marquee consumer-tech employers. It cannot be covered by the global ATS adapters.
- candidate_application_submission: No candidate API found. Browser-only.
- data_notes: flipkartcareers.com 'Explore Jobs and Teams →' goes to https://flipkart.turbohire.co/careerpage/4d757ba0-3d57-448a-b82c-238ed87ac90f. olacabs.com/careers 'see our openings' goes to https://olacareers.turbohire.co/careerpage/e0c1eb37-eb7a-4ca4-bcc5-d59ce4ce9212.
- recommendation: Use with caveats: low priority. Handle these via email alerts or manual URL import plus a generic browser form-filler, not a dedicated adapter.
- UNVERIFIED: TurboHire public API, ToS, form fields, CAPTCHA use. A web search found no TurboHire developer docs.

## Eightfold (Microsoft; Nvidia front-end) [ats-application-form]
- summary: Microsoft's careers site redirects to apply.careers.microsoft.com, an Eightfold 'PCSX' career site. Nvidia also uses an Eightfold front-end, with Workday behind it for applications.
- access_and_auth: Public career-site HTML. No documented public candidate API was found or used.
- india_relevance: Microsoft is among the largest SWE employers in Hyderabad and Bengaluru.
- candidate_application_submission: Browser-only, with the human handling sign-in and submission.
- data_notes: careers.microsoft.com redirects to careers.microsoft.com/v2/global/en/home.html, which links to https://apply.careers.microsoft.com/careers. That page contains 20 'eightfold' and 23 'pcsx' markers.
- recommendation: Use with caveats: low priority. Handle via a per-company browser adapter or email alerts.
- UNVERIFIED: Eightfold public API or ToS for job listing access. Internal /api/pcsx endpoints were not called.

## Other single-employer ATSs: iCIMS (Atlassian), Avature (Intuit), Zoho Recruit (Zoho), Rippling ATS (Rippling) [ats-application-form]
- summary: Four MNC and Indian employers each use a different ATS. Two of them expose easy public feeds: Zoho Recruit has an RSS feed and Rippling has a public board JSON.
- access_and_auth: Zoho RSS and Rippling board JSON are public GETs. The iCIMS and Avature application flows are browser-only.
- india_relevance: Atlassian (Bengaluru), Intuit (Bengaluru), Zoho (Chennai/Tamil Nadu) and Rippling (Bengaluru) are significant India SWE employers.
- data_notes: Atlassian all-jobs page links to iCIMS hosts: careers-americas (210 links), globalcareers-atlassian (130), careers-apac-atlassian (42), careers-australia-atlassian (22), campus hosts, with Bengaluru roles listed. Intuit's jobs.intuit.com (TalentBrew front-end) job pages link to intuit.avature.net/externalCareers/JobApplication. careers.zohocorp.com is a Zoho Recruit site ('clientSessionData' with a zohorecruit domain) and serves RSS at /jobs/Careers/rss. ats.rippling.com/rippling/jobs redirects to rippling.com/careers/open-roles, and api.rippli…
- recommendation: Use with caveats: add Zoho Recruit RSS and Rippling board JSON as cheap feed connectors. Treat iCIMS and Avature as generic browser-fill targets later.
- UNVERIFIED: Official docs and ToS for the Rippling board endpoint and the Zoho Recruit RSS. || The iCIMS and Avature form fields and CAPTCHA use.

## Custom or unknown careers systems (Zerodha, Google, Uber, Eternal/Zomato) [ats-application-form]
- summary: Four employers run in-house careers systems or show no public ATS. Zerodha exposes a simple first-party JSON jobs endpoint. Google's custom site lists India jobs and requires sign-in to apply. Uber blocked plain curl. Eternal (Zomato's parent) shows no listing at all, only an HR email.
- access_and_auth: Zerodha: GET https://careers.zerodha.com/api/jobs returns {count, data[]}, and its SPA posts applications to /api/applications. Google: google.com/about/careers/applications/jobs/results, with an applications /signin link.
- india_relevance: Google, Uber and Zomato/Eternal are top India SWE targets that the generic ATS adapters do not cover.
- candidate_application_submission: All browser-only. Do not call Zerodha's POST /api/applications directly; use the form with human approval.
- data_notes: Zerodha had 2 jobs, with HTML descriptions. Google's India results page HTML showed 45 'Bengaluru, Karnataka, India', 14 Gurugram and 9 Hyderabad location strings. uber.com/careers returned HTTP 406 to curl (not retried). Job URLs follow uber.com/careers/list/{id} (seen via web search). eternal.com/careers (where zomato.com/careers redirects) has no ATS hostnames, and its JS contains mailto:hr@eternal.com.
- recommendation: Use with caveats: cover through email alerts, manual URL import and a generic browser filler. Do not build bespoke adapters, and do not work around Uber's bot response.
- UNVERIFIED: Uber's backend ATS. || Where Eternal, Zomato and Blinkit publish SWE openings (possibly LinkedIn only).

## India-specific application form fields (evidence from live public forms) [ats-application-form]
- summary: Indian employers' forms routinely ask for current CTC, expected CTC, notice period, total or relevant years of experience, current location, whether the candidate is based in the job city, willingness to relocate, gender, and sometimes a Naukri profile URL. MNC India roles on Greenhouse instead ask about work authorization and sponsorship, country of residence, prior employment and compliance items. No 'last working day' field appeared in the forms sampled.
- india_relevance: The profile store needs structured, reusable answers: CTC in INR (fixed vs total, yearly), expected CTC, notice period in days and as bucketed options, total vs relevant experience, current city, relocation per city, gender, current designation and industry, Naukri/LinkedIn/GitHub URLs, BGV consent.…
- data_notes: Meesho (Lever, Engineering Manager - Backend) required: Total Years of experience; 'Are you based out of Bangalore ?'; 'Are you willing to relocate to Bangalore?'; 'Current Compensation (Yearly)'; 'Expected Compensation (Yearly)'; 'Notice Period (In days)'; gender; 'How did you get to know about this role?'. It also had optional LinkedIn, Naukri, GitHub and Portfolio URLs. Zeta (Lever, DevSecOps Engineer II, Hyderabad) required: 'What is your current CTC', 'What is your expected CTC', 'What is your Notice period', 'How many years of relevant ex…
- recommendation: Use: design the profile schema and an answer-bank around these India fields from day one. Store CTC as a structured amount plus a breakdown, and notice period as days plus mappings to option buckets. Always show the human the mapped answers before submission.
- docs: https://docs.greenhouse.io/job-board.html
- UNVERIFIED: A 'last working day' or 'date of joining' field on any sampled form. || Questions on SmartRecruiters, Workday, TurboHire and Ashby forms for Indian roles (auth-gated or client-rendered).

## Naukri.com (job alerts and ToS) [email]
- summary: Naukri is India's dominant job portal. Info Edge's Aug 2026 earnings call cites about 118 million resumes and over 25,000 new profiles a day. It offers free email job alerts (up to 5 personalised alerts) and per-category email settings. Its terms reportedly prohibit automated crawling and scraping, so it should be ingested only through alert emails the user receives.
- access_and_auth: No public job API. Alerts are delivered to the user's email after setup on the website or app.
- restrictions_and_tos: The terms page is JS-rendered and could not be read directly. The web-search index snippet of it includes 'Use automated means to crawl and/or scrape content from Naukri.com' among prohibited uses (unverified wording).
- india_relevance: The primary discovery channel for most Indian SWE seekers. Many Lever forms even ask for a Naukri URL.
- candidate_application_submission: Not applicable via API. Applying happens on Naukri (out of scope for automation under the project's constraints).
- data_notes: The alert form fields are Keywords, Location, Work Experience Years, 'Expected Salary in Lakhs', Industry, Job Category, Role, alert name and Email ID. The FAQ describes email categories (job recommendations, application status, profile alerts, promotions) under Settings → Communication and Privacy → Customize.
- recommendation: Use with caveats: top-priority email-ingestion source (parse alert emails from the user's own inbox, then follow links manually or resolve them to the employer's ATS). Never scrape or automate naukri.com.
- docs: https://www.naukri.com/free-job-alerts | https://www.naukri.com/faq/job-seeker-settings | https://www.naukri.com/termsconditions
- UNVERIFIED: The exact current ToS clause text (page is JS-rendered). || The sender addresses and format of Naukri alert emails (needs a real inbox). || Naukri's share of SWE job-search traffic versus LinkedIn, Indeed and others.

## LinkedIn job alerts (email only) [email]
- summary: LinkedIn job alerts deliver matching new postings 'daily or weekly basis through email, app notifications, or both', with up to 20 alerts. Under the project's no-LinkedIn-scraping rule, alert emails in the user's inbox are the only acceptable ingestion path.
- access_and_auth: User-configured alerts are delivered to the user's email. No public jobs API for candidates was considered.
- restrictions_and_tos: The User Agreement was not re-read this session. The project constraint already excludes scraping or automating LinkedIn.
- india_relevance: A major channel for Indian SWE seekers, especially for MNC and startup roles.
- recommendation: Use with caveats: ingest alert emails only. Extract title, company and location, then dedupe against ATS feeds to find the employer's own apply URL. Never fetch LinkedIn pages automatically.
- docs: https://www.linkedin.com/help/linkedin/answer/a511279
- UNVERIFIED: Alert email structure and whether its links resolve to external ATS URLs or only to linkedin.com/jobs/view.

## Indeed India job alerts [email]
- summary: Indeed sends daily or weekly email job alerts for saved searches. Alerts need a signed-in account and are skipped when nothing new matches.
- india_relevance: Widely used in India. A secondary SWE channel next to Naukri and LinkedIn.
- recommendation: Use with caveats: medium-priority email-ingestion source. Do not scrape indeed.com.
- docs: https://in.indeed.com/help/job-seekers/articles/204488890-starting-stopping-and-managing-job-alerts?hl=en&co=IN
- UNVERIFIED: Indeed ToS on automated access (not read). || Alert email format.

## Greenhouse MyGreenhouse job alerts [email]
- summary: Greenhouse lets candidates subscribe to job alerts on boards where the employer enables MyGreenhouse. Alerts arrive daily or weekly at 8:00 am local time, with alerts from all subscribed boards grouped into one email and up to 8 job titles.
- access_and_auth: The candidate signs in with a code sent by email. Site admins enable it per board.
- india_relevance: Covers Greenhouse-hosted India employers. Search results showed PhonePe's old Greenhouse board and Postman's with 'Create a Job Alert'.
- recommendation: Use with caveats: redundant with direct API polling of known boards, but useful for boards the user follows ad hoc. Low priority for the email parser.
- docs: https://support.greenhouse.io/hc/en-us/articles/38047613116443-MyGreenhouse-job-alerts
- UNVERIFIED: Which sampled Indian boards have MyGreenhouse alerts enabled.

## Cutshort job alerts [email]
- summary: Cutshort, an India tech-hiring platform, offers curated 'AI powered job alerts' by email and lets users apply by replying with a resume attached.
- india_relevance: Popular with Indian startup SWE seekers.
- candidate_application_submission: Email-reply apply ('Just attach your resume to apply to a job'). This is a human action and should not be automated without review.
- recommendation: Use with caveats: medium-priority email-ingestion source for startup roles.
- docs: https://cutshort.io/ai-powered-job-alerts
- UNVERIFIED: Cutshort ToS and alert frequency. || Alert email format.

## Wellfound, Instahyre, Hirist (alert features only partly verified) [email]
- summary: Wellfound documents email notification controls but not job-alert cadence. Hirist's homepage promises notifications for relevant jobs, apparently in its app. Instahyre's site returned 403 to curl, so nothing about it was verified.
- india_relevance: Hirist ('India's #1 IT Job Portal' per its title) and Instahyre are India tech-specific portals. Wellfound matters for startup and remote roles.
- recommendation: Use with caveats: support them in the generic email parser once a real sample email exists. Do not scrape their sites.
- docs: https://help.wellfound.com/article/891-how-do-i-control-notifications-or-unsubscribe-from-wellfound-emails | https://www.hirist.tech/
- UNVERIFIED: Whether Wellfound, Hirist and Instahyre send job-alert emails, at what frequency, and in what format. || Their ToS on automated access.

## India Digital Personal Data Protection Act 2023 + DPDP Rules 2025 [platform-tos]
- summary: Section 3(c)(i) says the Act does not apply to 'personal data processed by an individual for any personal or domestic purpose', which on its face covers a single-user tool managing the user's own job search. The Rules (G.S.R. 846(E), dated 13 Nov 2025) phase in: Rules 1, 2 and 17-21 on publication, Rule 4 (consent managers) after one year, and Rules 3, 5-16, 22 and 23 (the core fiduciary duties and Rule 15 transfers) after 18 months, around May 2027. Cross-border transfer works on a negative-lis…
- restrictions_and_tos: s.3(c)(ii) also excludes personal data made publicly available by the Data Principal, which is relevant to recruiter names and emails in public postings. Rule 15: data 'may be transferred outside the territory of India subject to' requirements the Central Government specifies about making it available to foreign States.
- india_relevance: As long as the tool stays personal and single-user, the user's storage of their own and third-party data (recruiters, referrers) falls under the personal/domestic exemption. Sending the user's own data to a foreign LLM API is the user's personal choice, and the LLM provider's own obligations are the…
- recommendation: Not applicable as a blocker for the personal single-user design, which is likely exempt under s.3(c)(i). Even so: keep data local, send the LLM only the fields it needs, avoid sending third-party contact details where possible, and revisit if the tool is ever shared or hosted for others. This is not legal advice.
- docs: https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf | https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf | https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
- UNVERIFIED: Whether MeitY finalised its early-2026 proposal to shorten the compliance timelines. Only secondary law-firm reports (Mondaq, SS Rana, Jan-Feb 2026) were seen. || The content of a 'Removal of Difficulties' Order (Oct 2026) seen only as a web-search snippet of a MeitY PDF. It reportedly makes textual edits to ss.9-10. || Any notified country restrictions under s.16 (none found).

## CROSS-CUTTING
- ATS distribution across 32 India-hiring employers, by primary application system: Greenhouse 6 (Razorpay, Groww, InMobi, Stripe, Databricks, Coinbase); Workday 6 (Postman, BrowserStack, Sprinklr, Salesforce, Adobe, Nvidia); Lever 4 live (CRED, Meesho, Paytm, Zeta) plus Dream Sports' dead link; SmartRecruiters 3 (Swiggy, PhonePe, Freshworks); TurboHire 2 (Flipkart, Ola); custom 3 (Zerodha, Google, Uber); 1 each for Ashby (Atlan), Eightfold (Microsoft), iCIMS (Atlassian), Avature (Intuit), Zoho Recruit (Zoho) and Rippling ATS (Rippling); and Eternal/Zomato with no public ATS. Darwinbox did not appear in this sample.
- Adapter build order: (1) Greenhouse and Lever, then (2) SmartRecruiters and Ashby. All four have public unauthenticated GET APIs and together cover 14 of the 32 employers, including most Indian product startups. (3) Workday as a browser-only adapter, for 6 employers who are mostly MNCs and India-founded SaaS firms. (4) A generic browser form-filler plus email or URL import for TurboHire, Eightfold, iCIMS, Avature and custom sites. Zoho Recruit RSS and the Rippling board JSON are cheap extra feed connectors.
- Indian startups pick from US ATSs (Greenhouse, Lever, SmartRecruiters, Ashby) or Indian ones (TurboHire, Zoho Recruit), while large MNC India offices lean towards enterprise systems (Workday, Eightfold, iCIMS, Avature, custom). Coverage of MNC India roles therefore depends on Workday plus browser automation.
- ATS hosting changes and indexed URLs go stale. PhonePe moved Greenhouse to SmartRecruiters and Postman moved Greenhouse to Workday (both old Greenhouse boards return 404 but are still in search results), and Dream Sports' Lever link is 404. The company-to-ATS registry must be data-driven and re-detected periodically from the careers page.
- Board identifiers often can't be guessed from the brand (razorpaysoftwareprivatelimited, PHONEPELIMITED, SWIGGY), and Greenhouse boards can be EU-hosted (job-boards.eu.greenhouse.io) while still served by the global boards-api host. Store per-company slugs found from careers-page links and expect regional apply hosts.
- Every hosted apply form checked carries CAPTCHA markup: hCaptcha on Lever /apply pages, reCAPTCHA on Greenhouse and Ashby. Account login is expected on Workday and Google. This confirms the design: the agent fills the form and the human solves any CAPTCHA, logs in and clicks submit. All the ATS vendors keep application-submission APIs employer-only (Greenhouse Basic Auth key, Lever Super Admin key, SmartRecruiters config 401).
- The profile and answer bank needs India-specific structured fields: current CTC, expected CTC (yearly INR), notice period (days plus bucket options such as immediate, under 30, 30-60, 60, 90, over 90), total vs relevant experience, current city, 'based in X?', relocation per city, current designation and industry, gender, Naukri, LinkedIn and GitHub URLs, BGV consent. MNC India roles also need work-authorization, sponsorship, country-of-residence and prior-employment answers.
- For the email-ingestion connector, rank sources by Indian SWE reach and alert support: Naukri (dominant, up to 5 email alerts, scraping prohibited) and LinkedIn (daily or weekly email alerts, up to 20; email-only under project rules) first, then Indeed, Cutshort and Greenhouse MyGreenhouse alerts, with Wellfound, Instahyre and Hirist after a real sample email is seen. Alert emails should be resolved to the employer's ATS posting where possible, so the application goes through a supported adapter.
- DPDP: a single-user, personal job-search tool falls within the s.3(c)(i) 'personal or domestic purpose' exclusion. The main DPDP Rules obligations only take effect around May 2027 anyway, and transfers abroad use a negative list that has no countries notified yet. Data minimisation in LLM prompts is still sensible, and turning the tool into a multi-user service would remove the exemption.
## OPEN QUESTIONS
- Which ATS, if any, Eternal/Zomato/Blinkit use for SWE roles. The careers page shows only hr@eternal.com, so openings may be on LinkedIn only.
- Dream Sports' current hiring platform: the Lever board returns 404, and the gaming-law changes may have paused hiring.
- Uber's backend ATS (uber.com returned 406 to curl, and this was not bypassed).
- Whether Workday tenants (Postman, BrowserStack, Sprinklr) ask India-specific questions (CTC, notice period), and whether each requires candidate account creation.
- SmartRecruiters screening questions for Swiggy and PhonePe roles. The configuration endpoint needs auth and the apply UI is client-rendered.
- Whether TurboHire (Flipkart, Ola) forms use CAPTCHA and which fields they ask. No public API docs were found.
- Darwinbox, Keka and other Indian HR-suite ATSs: none showed up in this 32-company sample, but a larger sample of mid-size Indian companies might find them.
- The exact current Naukri ToS wording (JS-rendered page). Only a search-index snippet was seen.
- The format and sender domains of Naukri, LinkedIn, Indeed, Instahyre, Hirist and Wellfound alert emails, which needs sample emails from the user's inbox to build parsers.
- Whether 'last working day' or 'date of joining' fields appear on other Indian forms. None of the 8 forms inspected had them.
- Whether MeitY finalised its 2026 proposal to shorten DPDP compliance timelines, and whether any s.16 country restrictions have been notified.
- The official ToS and rate limits for the Ashby, SmartRecruiters (unauthenticated), Rippling board and Zoho Recruit RSS endpoints, which were not read this session.