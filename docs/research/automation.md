# TOPIC automation: Browser automation technology and the reality of candidate-side ATS application forms (as of 2026-11-29)

## Playwright (Node.js and Python) [library]
- summary: The strongest base for a local, headed, human-in-the-loop form filler. Current stable versions are 1.65.1 on npm (published 2026-11-13) and 1.65.2 on PyPI (2026-11-14). The browser automation API is the same in both languages. The Playwright Test runner, UI mode and component testing exist only for Node; Python gets codegen, Inspector and the trace viewer.
- rate_limits: Not applicable (local library).
- restrictions_and_tos: The library itself has no use restrictions. The limits come from the target sites' terms and bot protection.
- india_relevance: Not region-specific. It works the same for Indian and international ATS pages.
- data_notes: Apache-2.0. The GitHub repo has about 101k stars and was pushed 2026-11-27; it is very actively maintained. The Python package bundles a Node driver.
- recommendation: Use. Run Python Playwright with launch_persistent_context on a dedicated profile dir, headed (headless=False), filling with get_by_label/get_by_role and set_input_files. Record a trace per run and stop before Submit (page.pause or your own approval gate). Use the Node version only if you want Playwright Test, UI mode or component testing for developing the filler itself.
- docs: https://playwright.dev/python/docs/api/class-browsertype | https://playwright.dev/python/docs/languages | https://playwright.dev/python/docs/input | https://playwright.dev/python/docs/locators | https://playwright.dev/python/docs/trace-viewer-intro | https://playwright.dev/python/docs/debug
- UNVERIFIED: Whether the trace viewer and Inspector differ in any way between Python and Node beyond the Node-only test-runner integration (UI mode, HTML reporter). || Exact behaviour of page.pause() when called outside PWDEBUG in a non-test Python script (believed to open the Inspector in headed mode; not tested).

## Puppeteer [library]
- summary: Google's JavaScript/TypeScript library for Chrome and Firefox; the latest npm version is 25.19.0 (2026-11-25). It uses CDP by default on Chrome and WebDriver BiDi by default on Firefox. There is no official Python port, and its locator, auto-wait and tracing tooling for form filling is weaker than Playwright's.
- rate_limits: Not applicable.
- restrictions_and_tos: None for the library.
- india_relevance: Not region-specific.
- data_notes: Actively maintained. JS only.
- recommendation: Avoid as the primary choice. It offers nothing over Playwright here, lacks Playwright's first-class Python, codegen, trace viewer and role/label locators, and is JS only.
- docs: https://pptr.dev/webdriver-bidi | https://github.com/puppeteer/puppeteer
- UNVERIFIED: The official BiDi page does not mention any official Python Puppeteer (pyppeteer is a third-party project and was not checked).

## Selenium 4 / WebDriver BiDi [library]
- summary: A mature, standards-based (W3C WebDriver) automation framework with bindings for Java, Python, C#, Ruby and JS. The latest version is 4.54.0 (npm and PyPI, 2026-11-23). It is moving from WebDriver Classic to WebDriver BiDi and keeps CDP only as a temporary stopgap. It works for this use case but needs more manual waiting and debugging plumbing than Playwright.
- rate_limits: Not applicable.
- restrictions_and_tos: None for the library.
- india_relevance: Not region-specific.
- data_notes: Very mature: about 34.6k stars and active. It has no built-in trace viewer or codegen equivalent to Playwright's (Selenium IDE exists separately; not checked).
- recommendation: Use with caveats, and only if a Selenium skill set or grid already exists. Otherwise Playwright is simpler and more reliable for headed, single-user form filling with a human review step.
- docs: https://www.selenium.dev/documentation/webdriver/bidi/ | https://github.com/SeleniumHQ/selenium
- UNVERIFIED: Which specific BiDi features (network interception, log events) are GA in the Python binding as of 4.54.

## Playwright MCP (microsoft/playwright-mcp) [framework]
- summary: An MCP server that lets an LLM drive a browser through accessibility-tree snapshots, so no vision model is required. It is headed by default, supports a persistent profile or --user-data-dir, has a browser_file_upload tool, and can attach to a running Chrome/Edge through an extension. The latest version is @playwright/mcp 0.0.86 (2026-11-18), so it is still 0.0.x.
- rate_limits: Not applicable (local). LLM API costs apply.
- restrictions_and_tos: Not a security boundary. Page content reaches the LLM, so prompt injection from job descriptions is a risk.
- india_relevance: Not region-specific.
- data_notes: The pre-1.0 version number signals API churn. It needs Node 20+.
- recommendation: Use with caveats. It suits exploring new or unknown form layouts, or as a fallback when deterministic selectors fail. Prefer deterministic Playwright scripts per ATS (Greenhouse, Lever, Ashby) for the main path, to avoid LLM nondeterminism and cost, and never let the agent click Submit.
- docs: https://github.com/microsoft/playwright-mcp
- UNVERIFIED: The exact token cost per snapshot on large ATS forms (not measured).

## Stagehand (Browserbase) [framework]
- summary: An MIT SDK with act/observe/extract primitives on a Playwright-style API, available for TypeScript, Python and Go. It runs on local Chrome or on the hosted Browserbase service (which adds verified mode, residential proxies and recordings). npm @browserbasehq/stagehand is at 4.5.0 (2026-11-25) and PyPI stagehand at 4.5.0.
- rate_limits: Not documented for local use. LLM costs apply.
- restrictions_and_tos: Do not use Browserbase stealth or proxy features for this project.
- india_relevance: Not region-specific.
- data_notes: Major versions move fast (v3 to v4). Hosted features such as stealth and proxies conflict with the no-bypass constraint.
- recommendation: Use with caveats, and only locally as an 'observe' helper to propose selectors for unfamiliar forms. Its main value (cloud stealth and scale) is something this project should not use.
- docs: https://github.com/browserbase/stagehand
- UNVERIFIED: The exact list of supported LLM providers (the README examples show only OpenAI models). || Whether the Browserbase 'verified mode' or proxies interact with CAPTCHAs. This is irrelevant here, since bypassing them is out of scope.

## browser-use [framework]
- summary: A Python (3.11+) open-source AI browser-agent library with about 122k stars, now at v1.0.9 on PyPI (2026-11-26). It can drive a fresh local Chromium, attach to the user's open Chrome via remote debugging, or use Browser Use Cloud. The cloud product markets stealth browsers and automatic CAPTCHA solving, which conflicts with this project's constraints.
- rate_limits: Not applicable locally. Cloud usage limits were not checked.
- restrictions_and_tos: Its cloud CAPTCHA-solving and stealth features must not be used under this project's constraints.
- india_relevance: Not region-specific.
- data_notes: Fast-moving; the README itself warns of breaking releases. The README also contained instructions aimed at AI agents, which were ignored.
- recommendation: Avoid for the core submit path: it adds nondeterminism and LLM cost and defaults to the cloud. At most, use it locally (Browser('chromium'), own LLM key) for experiments, with CAPTCHA and stealth features off.
- docs: https://github.com/browser-use/browser-use | https://pypi.org/pypi/browser-use/json
- UNVERIFIED: Form-filling success rates on Greenhouse, Lever or Workday (no official benchmark found).

## Skyvern [framework]
- summary: A vision-LLM browser workflow automation tool (Python, with Python and TypeScript SDKs) licensed AGPL-3.0, at v1.0.58 on PyPI (2026-11-15). It can be self-hosted with pip or Docker. Its anti-bot measures and CAPTCHA solvers are reserved for the managed cloud, and job application automation is listed as an example use.
- rate_limits: Not documented for self-host.
- restrictions_and_tos: Its CAPTCHA-solver and anti-bot features are incompatible with this project's constraints.
- india_relevance: Not region-specific.
- data_notes: The vision-LLM approach means a higher cost per step and nondeterministic results. AGPL licensing matters if the code is ever distributed.
- recommendation: Avoid. It is heavyweight, AGPL, vision-driven and positioned around anti-bot and CAPTCHA solving, which this project must not use.
- docs: https://github.com/Skyvern-AI/skyvern
- UNVERIFIED: Independent accuracy on ATS forms. The WebBench figure is the vendor's own claim.

## Chrome Manifest V3 extension-assisted autofill (Simplify Copilot style) [framework]
- summary: Content scripts in the user's own everyday browser can read and fill the DOM of ATS pages, including cross-origin iframes such as embedded Greenhouse forms when all_frames is set and the frame URL matches. They can set file inputs programmatically through DataTransfer, because the HTML spec makes input.files settable. The user stays logged in and solves any CAPTCHA or email code naturally, then clicks Submit themselves.
- rate_limits: Not applicable.
- restrictions_and_tos: The extension runs inside the user's real session, so it inherits site terms. LinkedIn explicitly bans extensions that "automate activity" (see the LinkedIn item).
- india_relevance: Not region-specific. The extension works on any ATS page the user opens.
- data_notes: Synthetic events from an extension have isTrusted=false (from prior knowledge, unverified today). The extension must already hold the resume bytes (from bundled storage or a localhost helper); it cannot read arbitrary local paths.
- recommendation: Use with caveats, as a strong complement or alternative to Playwright for human-in-the-loop work. It needs no separate profile, the user handles CAPTCHA and email codes and clicks Submit, and nothing fights bot detection. The trade-off is more work for JS packaging, React input quirks and the file-bytes handoff, and weaker debugging than Playwright traces.
- docs: https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts | https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts | https://html.spec.whatwg.org/multipage/input.html | https://developer.mozilla.org/en-US/docs/Web/API/DataTransfer/DataTransfer | https://simplify.jobs/copilot
- UNVERIFIED: Whether React-controlled inputs (Greenhouse react-select comboboxes, Ashby SPA fields) accept extension-set values without native-setter and input-event tricks. This is general knowledge and was not tested. || Chrome Web Store policy specifics for autofill extensions (not read). || Whether Simplify supports Ashby (its page does not list it).

## Greenhouse hosted application forms (job-boards.greenhouse.io, boards.greenhouse.io, embed iframe) [ats-application-form]
- summary: The application form is server-rendered (Remix) on the job page. It has standard fields, two hidden native file inputs (resume and cover letter, each with an 'Enter manually' text alternative), employer custom questions rendered as react-select comboboxes, and an optional EEOC 'Voluntary Self-Identification' section. Submit runs invisible reCAPTCHA Enterprise (action 'apply_to_job'). If the server returns 'captcha-failed' with a security_code_recipient, the UI asks for an 8-character email secur…
- rate_limits: The Job Board API docs say "Requests may be rate limited for security and traffic reasons" (no numbers).
- restrictions_and_tos: No candidate ToS covers public job boards. MyGreenhouse bans automated means. reCAPTCHA Enterprise is risk-scored against bots, so automation can raise friction (email code) or cause rejection.
- india_relevance: Widely used by global tech companies hiring in India (e.g. GitLab posts Bangalore roles). Location-specific screening questions are common.
- data_notes: The application form is in the initial HTML, so fields and custom questions can be read without JS. The public Job Board API (GET /v1/boards/{token}/jobs/{id}?questions=true) also exposes questions, though that parameter was not re-verified today.
- recommendation: Use: a headed Playwright session (or extension) fills the fields and resume, then the human reviews and clicks Submit. The human must enter the emailed 8-character code when prompted. Never try to obtain or replay reCAPTCHA tokens. Handle embedded career-site forms through frame_locator on the job-boards.greenhouse.io/embed/job_app iframe, or open that URL directly.
- docs: https://job-boards.greenhouse.io/gitlab/jobs/8940982002 | https://support.greenhouse.io/hc/en-us/articles/115005448066 | https://developers.greenhouse.io/job-board.html | https://boards.greenhouse.io/embed/job_board/js?for=gitlab | https://my.greenhouse.io/users/agreement | https://www.greenhouse.com/legal
- UNVERIFIED: Exact score thresholds and how often the email code is triggered for a headed Playwright session (not tested; no submission made). || Whether a visible reCAPTCHA challenge still appears as a fallback (per a 2023 release note surfaced by search, not opened). || Whether individual employers' career sites add their own terms about automated applications.

## Lever hosted application forms (jobs.lever.co/{company}/{id}/apply) [ats-application-form]
- summary: The form is server-rendered as a classic multipart POST. It has a native hidden resume file input, standard fields (name, email, phone, current location, company, URLs) and employer 'cards[...]' custom questions. hCaptcha (js.hcaptcha.com/1/secure-api.js) runs hcaptcha.execute() when the Submit button is clicked, and a challenge may appear then.
- rate_limits: 2 POST/s per customer for the employer API (documented). Nothing documented for the hosted form.
- restrictions_and_tos: No candidate ToS found. The protection is hCaptcha on submit.
- india_relevance: Used by many startups and global firms. Location fields are free text with autocomplete.
- data_notes: The public GET postings API (api.lever.co/v0/postings/{company}?mode=json) returned applyUrl links ending in /apply.
- recommendation: Use: the headed Playwright fill is straightforward (native inputs and set_input_files on #resume-upload-input). The human clicks Submit and solves any hCaptcha challenge that appears. Never automate the captcha.
- docs: https://jobs.lever.co/palantir/6ed76ce8-4156-4b60-b120-403538bd66cd/apply | https://github.com/lever/postings-api | https://www.lever.co/legal/terms-of-service | https://www.lever.co/legal | https://www.lever.co/job-seeker-support | https://jobs.lever.co/robots.txt
- UNVERIFIED: How often the hCaptcha challenge becomes visible for a headed human-paced session (not tested). || Whether Lever has a separate candidate terms-of-use page (none found).

## Ashby hosted application forms (jobs.ashbyhq.com/{company}/{id}/application) [ats-application-form]
- summary: The application page is a client-rendered SPA. The initial HTML is a shell with window.__appData and <noscript>You need to enable JavaScript to run this app</noscript>, and no <form> or <input> elements. It configures Google reCAPTCHA (recaptchaUniversalPublicSiteKey) with the badge hidden. Employer admins choose a spam-protection level (Strict, Less Permissive, Permissive, None) that can reject submissions it suspects come from bots.
- rate_limits: None documented for the posting API.
- restrictions_and_tos: No candidate ToS found. Risk-scored reCAPTCHA plus employer-set rejection thresholds mean automation-like behaviour can cause silent rejection.
- india_relevance: Common among AI/tech startups that hire remotely, including in India.
- data_notes: Because the form only exists after JS runs, a real browser is mandatory; curl or static parsing cannot see the fields.
- recommendation: Use with caveats: run a headed Playwright session, wait for the SPA to render, locate fields by role and label, and use set_input_files or file_chooser. The human reviews and clicks Submit. Keep interaction human-paced, and if submission is rejected, fall back to 'prepare and open the page' so the human applies manually.
- docs: https://jobs.ashbyhq.com/openai/240d459b-696d-43eb-8497-fab3e56ecd9b/application | https://developers.ashbyhq.com/docs/public-job-posting-api | https://developers.ashbyhq.com/reference/applicationformsubmit | https://docs.ashbyhq.com/job-board-application-spam-protection | https://www.ashbyhq.com/resources/terms
- UNVERIFIED: The rendered field structure, file upload widget and whether an email or OTP step exists. Rendering needs JS; the internal GraphQL API was deliberately not called. || What a failed spam check looks like to the candidate (block versus challenge).

## Workday career sites (*.myworkdayjobs.com) [ats-application-form]
- summary: Each employer tenant (e.g. nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite) is a JS SPA shell behind Cloudflare, served with X-Frame-Options: DENY. Applying usually requires creating a Candidate Home account per tenant (tenant-configurable) or verifying by email. The flow is multi-step and is where automation is most brittle. Workday announced a reusable Candidate Profile with OTP sign-in, expected in early 2027.
- rate_limits: None documented for candidates. Cloudflare bot management is present.
- restrictions_and_tos: Cloudflare bot management plus per-tenant accounts and email verification. The workday.com terms prohibit unapproved applications that interact with the Sites, though whether they cover tenant career sites is unverified.
- india_relevance: Very common among large multinationals hiring in India (e.g. NVIDIA, banks, consultancies).
- data_notes: Per-tenant accounts mean many passwords and email verifications. Resume parsing prefill is unreliable according to a university notice found via search (secondary).
- recommendation: Use with caveats, or fall back. The human creates or signs in to the tenant account and handles email verification in the headed persistent profile. Automation may then help fill the steps and upload the resume, pausing at every page for review. Default to 'prepare (answers and tailored resume) plus open the page' when the flow breaks or Cloudflare challenges. Never create accounts automatically.
- docs: https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite | https://doc.workday.com/admin-guide/en-us/human-capital-management/recruiting/career-sites/gtv1538650489786.html | https://blog.workday.com/en-us/workday-candidate-profile.html | https://www.workday.com/en-us/legal/site-terms.html
- UNVERIFIED: Whether myworkdayjobs.com tenant sites 'directly reference' the workday.com Terms, so whether those terms apply there (the SPA shell shows no terms link; tenant apply terms are employer-configured). || Workday CAPTCHA on account creation or sign-in (no official doc found; third-party reports only). || The exact step names (My Information, My Experience, Application Questions, Voluntary Disclosures, Self Identify, Review) and the 'Autofill with Resume' / 'Apply Manually' options, which come only from third-party guides…

## SmartRecruiters (jobs.smartrecruiters.com) [ats-application-form]
- summary: Job detail pages (jobs.smartrecruiters.com/{Company}/{postingId}) load normally. The 'oneclick-ui' apply flow is protected by DataDome: a plain GET returned 403 with a DataDome challenge (geo.captcha-delivery.com). The public Posting API is open for discovery; the candidate terms (2019) prohibit using "automatic means to access content or data from other users".
- rate_limits: None documented on the posting API (not checked in depth).
- restrictions_and_tos: DataDome bot protection on apply. The candidate ToS bans automatic means to access other users' data and is a non-exhaustive list.
- india_relevance: Used by large employers with many Indian roles (e.g. Bosch: 702 India postings).
- data_notes: Good public discovery API. The apply flow sits behind active anti-bot protection.
- recommendation: Use the Posting API for discovery. For applying, use 'prepare plus open the page in the user's normal browser'. If a headed session is attempted, any DataDome challenge must be handled by the human or abandoned, never bypassed.
- docs: https://api.smartrecruiters.com/v1/companies/BoschGroup/postings | https://jobs.smartrecruiters.com/BoschGroup/744000164171864 | https://www.smartrecruiters.com/legal/terms-of-use/
- UNVERIFIED: Whether DataDome challenges a normal headed browser session on oneclick-ui. The 403 was to curl, not a real browser. || The apply form's structure (not visible without passing DataDome).

## LinkedIn (Easy Apply) automation restrictions [platform-tos]
- summary: LinkedIn's User Agreement and help center explicitly prohibit bots, scripts, scrapers and browser extensions that automate activity on LinkedIn. Automating Easy Apply in any form, Playwright or extension, is off-limits. This matches the project's no-LinkedIn constraint.
- rate_limits: Not applicable.
- restrictions_and_tos: Explicit ban on automation, bots and extensions that automate activity.
- india_relevance: LinkedIn is a major job channel in India, but it must remain a manual channel.
- data_notes: Not applicable.
- recommendation: Not applicable / avoid: do not automate or scrape LinkedIn. At most, the user can paste a LinkedIn job URL manually, and the agent prepares materials without touching LinkedIn.
- docs: https://www.linkedin.com/legal/user-agreement | https://www.linkedin.com/help/linkedin/answer/a1341387
- UNVERIFIED: The User Agreement section numbering (the text references Section 8.2, but the quoted list's exact section number was not confirmed).

## Indeed (Indeed Apply) automation restrictions [platform-tos]
- summary: Indeed's Terms of Service (last updated September 29, 2026) prohibit any automated system, explicitly including AI and Agentic AI, from accessing or submitting content to the site without express written permission. Automating Indeed Apply is off-limits unless the user goes through an Indeed-permitted AI connector.
- rate_limits: Not applicable.
- restrictions_and_tos: Explicit ban on automated or agentic submission without written permission.
- india_relevance: Indeed is widely used in India. The same global terms were served.
- data_notes: The fetch was geo-served (India locale indicator) but resolved to the global indeed.com/legal terms.
- recommendation: Not applicable / avoid automation. Treat Indeed as manual-only: the agent may prepare materials, and the user opens and applies themselves.
- docs: https://www.indeed.com/legal
- UNVERIFIED: Which AI platforms are currently Permitted AI Connectors, and whether any applies to a self-built local agent.

## CROSS-CUTTING
- Recommended tooling: deterministic Python Playwright (1.65.x) run headed with launch_persistent_context on a dedicated profile directory (Chrome 136+ blocks automating the default profile), with per-ATS fillers using get_by_label/get_by_role and set_input_files. Record a trace on every run and add a hard approval gate before Submit. AI agents (Playwright MCP, Stagehand observe) are optional helpers for unknown layouts and should never click Submit. browser-use and Skyvern push cloud CAPTCHA solving and stealth, which this project must not use.
- Greenhouse and Lever are the best fit for a headed session where the human clicks Submit. Both serve real HTML forms with native file inputs. Greenhouse runs invisible reCAPTCHA Enterprise on submit and can switch to an 8-character emailed security code, which the human must enter. Lever runs hCaptcha execute() when Submit is clicked, so any visible challenge must be solved by the human. Greenhouse custom questions are react-select comboboxes (role=combobox), so select_option will not work: click, type, then pick the option.
- Ashby needs a real browser because the form is a JS SPA with nothing in the initial HTML. It uses Google reCAPTCHA with an employer-set spam threshold that can reject submissions it suspects come from bots, so stay human-paced and fall back to manual if rejected.
- Workday is the hardest case. Each tenant usually requires its own Candidate Home account plus email verification, the site is a multi-step SPA behind Cloudflare bot management (__cf_bm), and the workday.com terms forbid unapproved applications that interact with the Sites (whether they apply to tenant sites is unverified). The human should create accounts and sign in; automation can at most prefill steps with pauses, and 'prepare plus open the page' is the default fallback. Workday's reusable OTP-based Candidate Profile is expected in early 2027.
- SmartRecruiters apply (oneclick-ui) sits behind DataDome (403 challenge to a plain GET), and Indeed and LinkedIn explicitly ban automation, so use 'prepare plus open in the user's own browser' only.
- Embedded Greenhouse forms on company career sites are cross-origin iframes from job-boards.greenhouse.io/embed/job_app?for={token}&token={id}. Either open that URL directly or use Playwright frame_locator. An MV3 extension needs all_frames:true and a match or host permission for job-boards.greenhouse.io.
- An MV3 extension running in the user's everyday browser is the most ToS-friendly and CAPTCHA-friendly human-in-the-loop design: the user's real session, the human solves the challenge and clicks Submit. It can set file inputs through DataTransfer (input.files is writable per the WHATWG spec). It costs more engineering for React-controlled inputs and gives weaker debugging than Playwright traces. A hybrid is viable: a Python backend for discovery, matching and answer prep, plus either Playwright or an extension for filling.
- Application-submission APIs are employer-only on every platform: Greenhouse POST /v1/boards/{token}/jobs/{id} (Basic auth with the employer key, 'must be proxied by your own servers'), Lever POST /v0/postings/SITE/ID?key= (Super Admin key, 2 POST/s), and Ashby applicationForm.submit (candidatesWrite permission). The candidate path is always the hosted form.
- Terms reality: Greenhouse, Lever and Ashby publish customer-facing terms and no candidate terms of use for their hosted boards. The MyGreenhouse agreement (covering only MyGreenhouse) bans automated means, and SmartRecruiters' 2019 candidate terms ban 'automatic means to access content or data from other users'. Restrictions on these ATSs therefore come mainly from their bot protection and from employer settings. LinkedIn and Indeed prohibit automation explicitly.
## OPEN QUESTIONS
- Ashby rendered form structure and any email/OTP step: not inspected, because it needs JS rendering in a real browser (the internal GraphQL API was deliberately not called).
- Workday: whether any tenant enables CAPTCHA on account creation or sign-in, and whether the workday.com Online Terms legally extend to *.myworkdayjobs.com tenant sites. No official doc confirmed either.
- How often Greenhouse's email security code or Lever's visible hCaptcha challenge is triggered for a headed, human-paced Playwright session compared with a normal browser. This cannot be tested without submitting applications, which was out of scope.
- Whether DataDome on SmartRecruiters oneclick-ui challenges a normal headed browser (only curl was tested).
- Whether employers' own career-site terms (on top of the ATS) restrict automated or assisted applications. This varies by employer and was not surveyed.
- Whether React-controlled inputs on Greenhouse and Ashby accept values set by an extension content script without native-setter and event workarounds (not tested).
- iCIMS, Taleo/Oracle, SuccessFactors and Indian portals (Naukri, foundit, Instahyre) were not examined in this topic.

## VERIFICATION (non-confirmed only)
- [partially_correct] Greenhouse application-submission API: POST https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs/{id} needs the employer's Job Board API key via HTTP Basic, the docs say it 'must be proxied by your own servers', and it is employer-only. => The substance holds. The docs say "Only the application submission endpoint ... requires Basic Auth" and that the key is "a secret key". The prose actually says posts "should be proxied by your own servers"; only the sample form's action placeholder says "!!REQUEST MUST BE PROXIED ON YOUR SERVERS!!". Verified by downloading and grepping the docs. (https://developers.greenhouse.io/job-board.html)
- [partially_correct] Greenhouse India relevance example: Greenhouse is widely used by global firms hiring in India, e.g. GitLab posts Bangalore roles (cited from job 8940982002). => The cited job 8940982002 is 'Abuse Investigator' located in 'Seattle, San Francisco, New York City'; 'Are you currently based in Bangalore?' is only a screening question on it. GitLab does post India roles: 30 of 244 board jobs have India, Bangalore or APAC in the location name (counted from the API today). (https://boards-api.greenhouse.io/v1/boards/gitlab/jobs)
- [partially_correct] Playwright 1.65 release notes: The 1.65.0 Python release adds locator.normalize() code generation and page.get_by_ref(). => The API docs mark page.get_by_ref as 'Added in: v1.64'. The 1.65.0 notes add normalize() converting to Python code and only reference get_by_ref(). (https://playwright.dev/python/docs/api/class-page)
- [partially_correct] browser-use README claims: The cloud solves CAPTCHAs automatically and offers stealth and proxies. The default Browser() is a cloud browser. The local modes "open a debugging port with no authentication on 127.0.0.1". Version 1.0.9 requires Python >=3.11. => The CAPTCHA, stealth, cloud-default and version claims are confirmed in the README and on PyPI. The debugging-port warning is in MIGRATING.md, not the README, and applies to Browser('chromium') and Browser('chrome', profile=...). Browser('chrome') attaches to the user's open Chrome after a one-time chrome://inspect/#remote-debugging toggle and an 'Allow remote debugging?' prompt. (https://github.com/browser-use/browser-use/blob/main/MIGRATING.md)
- [partially_correct] Cross-cutting: submission APIs employer-only everywhere: Application-submission APIs are employer-only on every platform: Greenhouse, Lever and Ashby. The candidate path is always the hosted form. => True for the three platforms checked, but incomplete. SmartRecruiters also has an Application API "for our customers and partners" (OAuth scope candidate_applications_manage, limited to 8 concurrent requests with 429 above that). An individual candidate cannot use it either, so the conclusion stands. (https://developers.smartrecruiters.com/docs/application-api)
- verdict counts: {'partially_correct': 5, 'confirmed': 31}
## RESOLVED UNKNOWNS
- Greenhouse visible reCAPTCHA fallback: The official article (updated 2026-03-02) describes no visible puzzle. A 'protected by reCAPTCHA' graphic shows briefly, and users who are not cleared "may be asked to submit a code from their email". The client bundle implements that email code as 8 single-character inputs. (https://support.greenhouse.io/hc/en-us/articles/115005448066)
- Greenhouse ?questions=true: Re-called today. The response returns questions (15 for GitLab job 8940982002, including first_name, resume input_file and resume_text, and question_<id> multi_value_single_select), location_questions, compliance (EEOC) and data_compliance (GDPR consent flags). (https://boards-api.greenhouse.io/v1/boards/gitlab/jobs/8940982002?questions=true)
- LinkedIn User Agreement section number: The prohibited-automation list is Section 8.2 'Don'ts' of the User Agreement effective November 3, 2025. (https://www.linkedin.com/legal/user-agreement)
- Indeed Permitted AI Connectors: The only documented connector is the Indeed app in ChatGPT, which needs an Indeed account. Indeed's FAQ says applications cannot be made inside ChatGPT: "You will be redirected to Indeed to start your application." No other platforms are named, and nothing covers self-built local agents. (https://in.indeed.com/help/job-seekers/articles/43197872743565-about-the-indeed-app-on-chatgpt)
- page.pause() outside PWDEBUG: Official API docs: execution pauses until the user presses 'Resume' in the page overlay or calls playwright.resume(), and "This method requires Playwright to be started in a headed mode, with a falsy headless option." Nothing says PWDEBUG is required. (https://playwright.dev/python/docs/api/class-page)
- browser-use unauthenticated debugging port source: The warning is in MIGRATING.md: Browser('chromium') and Browser('chrome', profile=...) "listen on a 127.0.0.1 debugging port with no authentication, so any local account can attach". (https://github.com/browser-use/browser-use/blob/main/MIGRATING.md)
- What an Ashby spam or fraud check does: Spam protection sets "the threshold at which Ashby rejects applications", with no challenge step described. Separately, the admin opt-in Candidate Fraud Detection checks Device, IP address, email and phone, and segments flagged applications "for manual review". Neither doc describes an email or OTP step. (https://docs.ashbyhq.com/candidate-fraud-detection)
- Workday CAPTCHA and terms scope: Still unresolved. The Candidate Home admin page does not mention CAPTCHA, and the workday.com Online Terms never mention career sites, myworkdayjobs.com or applicants. No official Workday CAPTCHA document was found. (https://www.workday.com/en-us/legal/site-terms.html)
- Simplify support for Ashby: Unresolved: the Copilot page HTML has 0 occurrences of 'ashby'. The page says the listed sites are "just to name a few". (https://simplify.jobs/copilot)
## MISSED ITEMS
- Chrome 144+ auto-connect (official): the user enables chrome://inspect/#remote-debugging and approves a per-session dialog. An agent (Chrome DevTools MCP --autoConnect, or browser-use Browser('chrome')) can then attach to the user's running everyday Chrome and logged-in session, while Chrome shows 'Chrome is being controlled by automated test software'. This middle path between a dedicated Playwright profile and an MV3 extension was not considered. Whether Playwright connect_over_cdp works with …
- ATS-side detection of AI or automated applications: Workable "detects AI-assisted applications by analyzing application metadata", tags them, and lets recruiters exclude them (https://help.workable.com/hc/en-us/articles/35293126257815). Ashby Candidate Fraud Detection checks Device and IP signals (https://docs.ashbyhq.com/candidate-fraud-detection). Greenhouse Real Talent adds fraud signals and CLEAR ID verification through MyGreenhouse on Plus and Pro tiers (https://support.greenhouse.io/hc/en-…
- SmartRecruiters Application API (customers and partners; OAuth scope candidate_applications_manage; 8 concurrent requests, 429 above that) was omitted from the list of employer-only submission APIs. https://developers.smartrecruiters.com/docs/application-api
- Oracle Recruiting Cloud (successor to Taleo) can enable hCaptcha on 'Apply to Job' and talent-community pages. Candidates with an active 'Keep Me Signed In' and 'Apply with Indeed' flows are not challenged. This adds an hCaptcha-protected ATS family that the researcher did not examine. https://docs.oracle.com/en/cloud/saas/talent-management/faimh/enable-hcaptcha.html
- The Lever form posts hidden metadata fields (timezone, viewport, origin, referer, source) alongside the application, which exposes browser and automation environment details. Lever also runs an EU instance (jobs.eu.lever.co), which needs separate host matching. https://github.com/lever/postings-api
- The Lever robots.txt content signals are framed as "a condition of accessing this website" (ai-train=no, use=reference). ai-input is unspecified, and ClaudeBot and GPTBot are disallowed. Any fetcher should use a normal browser session, never an AI-crawler user-agent.
- The Greenhouse job API now returns ai_disclaimer, include_ai_disclaimer and ai_opt_out_request_url, plus data_compliance GDPR consent flags (requires_consent, requires_processing_consent and others). The filler must handle consent checkboxes per job.
- The Indeed ToS also bans causing "fraudulent or otherwise invalid Site activity such as ... Started Applications, or Applications" and accessing the Site to develop or train third-party ML or AI models. This reinforces manual-only use of Indeed.
- Ashby's public posting API docs are silent on auth and rate limits. Its isListed field means unlisted jobs can still be reached by direct link. The Ashby robots.txt disallows /api/ on jobs.ashbyhq.com, the internal GraphQL host path, which supports not calling it.