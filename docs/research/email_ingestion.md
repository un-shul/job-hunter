# TOPIC email_ingestion: Ingesting job-alert emails and ATS confirmation/outcome emails from the user's own mailbox (Gmail API, IMAP, Microsoft Graph, dedicated mailbox, job-alert content and ToS, ATS sender patterns, libraries). Researched 2026-11-29.

## Gmail API (REST): scopes, OAuth audience modes, quotas, push vs. polling [email-api]
- summary: Reading message bodies needs gmail.readonly, gmail.modify or https://mail.google.com/, and all three are Restricted. gmail.metadata excludes bodies and also blocks the `q` search parameter. A newer OAuth user type called "Personal" lets the account that created the client authorize restricted scopes with no verification, no unverified-app screen and no 7-day token expiry. That makes it a better fit than External + Testing for a single-user app.
- access_and_auth: OAuth 2.0 installed-app (Desktop) client, ideally created through the Personal mode onboarding page (console.cloud.google.com/auth/overview/personal). Requested scope: gmail.readonly. Endpoints: GET https://gmail.googleapis.com/gmail/v1/users/me/messages?q=..., messages/{id}?format=full|raw, and history?startHistoryId=...
- rate_limits: 6,000 quota units/min per user and 1.2M/min per project. Polling history.list (2 units) every 1-5 minutes plus messages.get (20 units) per new message is far below these limits.
- restrictions_and_tos: Restricted scopes come under the Google API Services User Data Policy and Limited Use rules. A personal-use or Personal-mode app is exempt from verification and CASA, but the policy still applies. From Feb 1, 2027 the Workspace AI Tools Addendum also applies; see the separate item.
- india_relevance: Gmail is the most likely primary mailbox. Naukri, LinkedIn and Instahyre alerts and ATS mail will land there.
- candidate_application_submission: Not applicable (this covers mailbox read access only).
- data_notes: format=full returns a MIME part tree with base64url bodies, and format=raw returns RFC 2822 text you can feed to a MIME parser. history.list returns only message IDs and change types, so a messages.get is still needed per message.
- recommendation: Use with caveats. Create the OAuth client in Personal mode (not External/Testing) to avoid the 7-day refresh-token expiry, request only gmail.readonly, and poll history.list instead of setting up Pub/Sub, which needs a GCP topic and adds little at one user's volume. Read the AI Tools Addendum item before building on direct REST calls.
- docs: https://developers.google.com/workspace/gmail/api/auth/scopes | https://developers.google.com/identity/protocols/oauth2 | https://support.google.com/cloud/answer/15549945 | https://support.google.com/cloud/answer/15544987#personal-mode-onboarding | https://support.google.com/cloud/answer/13464323 | https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification
- UNVERIFIED: Whether an External app In Production but unverified, using restricted scopes and staying under the 100-user cap, gets non-expiring refresh tokens. My memory says yes, but I did not confirm it today. || Whether a consumer @gmail.com account can create a Personal-mode project with no restrictions. The docs say "single Google Account" and do not mention any Workspace requirement. || Cloud Pub/Sub pricing and free-tier volume for Gmail watch (not checked).

## Google Workspace AI Tools Addendum, usage tiers and the Gmail MCP server (new rules for AI agents) [platform-tos]
- summary: A Workspace AI Tools Addendum was published on Nov 24, 2026 and takes effect Feb 1, 2027. It requires any "GWS Access Tool" that is or is driven by an AI agent, AI harness or AI model to use a Google MCP server (or the gwscli CLI, which calls the MCP servers). It also bans using user data for training or evaluation datasets. This directly affects a job-application *agent* that reads Gmail through the REST API.
- access_and_auth: Gmail MCP: an OAuth client (Personal mode for a single user) used by the MCP host. gwscli is the CLI alternative.
- rate_limits: Standard Tier MCP: 5,000 requests/day/project/product. search_threads counts as 10, which allows roughly 500 searches a day.
- restrictions_and_tos: MCP use is mandatory for AI-driven tools from Feb 1, 2027. Data may be used only for active, user-authorized tasks. No training or eval datasets may be built from it, and nothing may be retained after the tool is disconnected.
- india_relevance: Same as the Gmail API item.
- candidate_application_submission: Not applicable.
- data_notes: The MCP returns thread and message content through tool calls rather than raw MIME. Whether raw headers (DKIM, Return-Path) are exposed for sender classification was not checked.
- recommendation: Treat this as a design constraint. Put mailbox ingestion behind a swappable adapter (Gmail MCP / Gmail REST / IMAP / JMAP). Plan to use the Gmail MCP in Personal mode if the agent touches Gmail after Feb 1, 2027, or route job mail to a non-Google dedicated mailbox. Never reuse email content for evals or fine-tuning, and delete stored mail-derived data if access is revoked.
- docs: https://workspace.google.com/terms/ai-tools | https://developers.google.com/workspace/guides/quota-usage-tiers | https://developers.google.com/workspace/gmail/api/guides/configure-mcp-server | https://developers.google.com/workspace/gmail/api/reference/mcp | https://developers.google.com/workspace/workspace-api-user-data-developer-policy | https://workspaceupdates.googleblog.com/2026/05/agent-tools-and-security-updates-for-workspace-developers.html
- UNVERIFIED: Whether the Addendum covers consumer @gmail.com mailboxes. Inference: probably yes, because it governs "GWS APIs" and the Gmail API is one of them. || Whether a deterministic poller that only hands email text to an LLM afterwards counts as a tool "driven by" an AI model or "service employing an AI model". || Whether IMAP access counts as a "GWS Access Point" ("connector"?) under the Addendum. || Whether the Gmail MCP server is fully available to consumer (non-Workspace) accounts. The docs imply it is, via Personal mode.

## IMAP access to Gmail (2026): app passwords, XOAUTH2, end of less secure apps [email-protocol]
- summary: Since March 14, 2025, Gmail IMAP no longer accepts the normal account password. The only options are OAuth2 (SASL XOAUTH2) or an app password, and app passwords require 2-Step Verification. XOAUTH2 needs the full https://mail.google.com/ scope, which is broader than gmail.readonly.
- access_and_auth: imap.gmail.com:993 over TLS. Authenticate either with an app password (LOGIN) or with SASL XOAUTH2 and an OAuth access token for https://mail.google.com/.
- rate_limits: None documented on the pages checked.
- restrictions_and_tos: XOAUTH2 uses the Restricted full-mail scope and falls under the User Data Policy. An app password gives full mailbox access with a static secret that does not expire.
- india_relevance: Works the same for Indian Gmail accounts.
- candidate_application_submission: Not applicable.
- data_notes: Returns raw RFC 822 messages, so all headers needed for sender classification are available. IDLE gives near-real-time updates, and Gmail labels appear as IMAP folders.
- recommendation: Use only as a fallback. An app password plus IMAP is the lowest-friction option (no GCP project), but it is all-or-nothing access, so keep it in the OS keychain, open only a dedicated label/folder read-only (EXAMINE), and never log it. Prefer the Gmail API with gmail.readonly in Personal mode.
- docs: https://knowledge.workspace.google.com/admin/sync/transition-from-less-secure-apps-to-oauth | https://support.google.com/accounts/answer/185833 | https://developers.google.com/workspace/gmail/imap/xoauth2-protocol
- UNVERIFIED: Gmail IMAP bandwidth and connection limits for 2026 (not checked). || Whether Google plans to restrict app passwords further after 2026.

## Microsoft Graph mail read for personal Outlook.com accounts [email-api]
- summary: Graph supports delegated reads of a personal Microsoft account mailbox. Mail.Read includes bodies, while Mail.ReadBasic excludes them. Registering an app requires an Azure account with an Entra tenant, and Outlook.com IMAP and POP have not accepted basic authentication since Sept 16, 2024.
- access_and_auth: OAuth 2.0 auth code + PKCE through the Microsoft identity platform (the /consumers or /common authority) with delegated Mail.Read and offline_access.
- rate_limits: 10,000 requests per 10 minutes per app per mailbox, and 4 concurrent requests.
- restrictions_and_tos: Standard Microsoft APIs Terms of Use apply (not reviewed in detail here).
- india_relevance: Secondary option, relevant only if the user's job mail goes to Outlook.com or Hotmail.
- candidate_application_submission: Not applicable.
- data_notes: The message resource includes from/sender, subject, body (HTML or text), receivedDateTime and internetMessageHeaders (with $select). Delta queries support incremental sync.
- recommendation: Use with caveats if the user has an Outlook.com mailbox. Use delegated Mail.Read plus delta polling, not webhooks. Not needed if Gmail is the primary mailbox.
- docs: https://learn.microsoft.com/en-us/graph/api/user-list-messages?view=graph-rest-1.0 | https://learn.microsoft.com/en-us/graph/permissions-reference | https://learn.microsoft.com/en-us/graph/api/message-delta?view=graph-rest-1.0 | https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app | https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens | https://learn.microsoft.com/en-us/graph/throttling-limits
- UNVERIFIED: Whether a free Azure account without a paid subscription is enough to register an app for personal-account-only use in 2026. || Change-notification (webhook) requirements for personal accounts. A public HTTPS endpoint is likely needed, which is awkward for a local-first app.

## Dedicated mailbox with API token: Fastmail JMAP [email-api]
- summary: Fastmail exposes JMAP with bearer API tokens, which Fastmail itself suggests for "building an app for just yourself". Tokens can be read-only. A dedicated job-hunting mailbox keeps the agent away from personal mail and sits outside Google's OAuth and AI-agent rules.
- access_and_auth: Bearer API token (read-only scope) against https://api.fastmail.com/jmap/session, then Email/query and Email/get. IMAP with an app password is also available.
- rate_limits: None documented on the pages read.
- restrictions_and_tos: Personal-use API tokens are explicitly supported. Standard Fastmail ToS (not reviewed in detail).
- india_relevance: Paid service, priced in USD. The user can subscribe job alerts and give ATS applications this address directly.
- candidate_application_submission: Not applicable.
- data_notes: JMAP Email/get can return headers, bodyValues and blobs for raw MIME. Push via EventSource exists in the JMAP spec, but I did not verify Fastmail's specifics.
- recommendation: Use if the user is willing to pay for a paid (non-Basic) plan. Best option for isolation and ToS simplicity: point job-alert subscriptions and ATS applications straight at this address so no forwarding is needed.
- docs: https://www.fastmail.com/dev/ | https://www.fastmail.help/hc/en-us/articles/5254602856719
- UNVERIFIED: Fastmail JMAP rate limits (none documented on the pages read). || Current Fastmail plan prices and whether IMAP app passwords work on Basic.

## Gmail filters + automatic forwarding to a dedicated address [email-routing]
- summary: Gmail can forward all new mail, or only filter-matched mail, to a verified forwarding address. That lets job alerts and ATS mail be routed from the personal Gmail into a dedicated mailbox the agent reads.
- access_and_auth: Set up manually in Gmail settings by the user. The verification link must be clicked by the human.
- rate_limits: None documented on the page read.
- restrictions_and_tos: None specific to this use.
- india_relevance: Useful because Naukri and LinkedIn alerts usually already go to the user's existing Gmail.
- candidate_application_submission: Not applicable.
- data_notes: Filters can match from:(greenhouse.io OR greenhouse-mail.io OR hire.lever.co OR ashbyhq.com OR myworkday.com OR smartrecruiters.com), alert senders and subject keywords. Spam is never forwarded.
- recommendation: Use. It is a cheap way to give the agent a narrow, job-only mailbox. Pair it with Fastmail JMAP or a second account, and keep the Gmail copy as the source of truth.
- docs: https://support.google.com/mail/answer/10957
- UNVERIFIED: Limits on the number of forwarding filters, and whether forwarded mail keeps DKIM headers intact for sender classification. It normally does, but I did not verify that today. || Whether forwarding keeps the agent outside the AI Tools Addendum. Inference: Gmail's own forwarding is not a GWS API call, but this is not legal advice.

## LinkedIn Job Alert emails [job-alert-email]
- summary: LinkedIn sends job alerts by email daily or weekly, with up to 20 alerts per member. Parsing alert emails you have received is not the same as accessing LinkedIn. Fetching the linked LinkedIn pages programmatically would fall under the User Agreement's ban on bots, crawlers and scrapers.
- access_and_auth: No API. The only channel is email the user has received.
- rate_limits: Not applicable.
- restrictions_and_tos: Automated access, scraping and deep-linking without consent are prohibited (§8.2). This matches the project's no-LinkedIn-scraping constraint.
- india_relevance: High. LinkedIn alerts are a major channel for Indian software roles and for remote and international roles.
- candidate_application_submission: Not applicable. Applying on LinkedIn (Easy Apply) must stay manual.
- data_notes: Alerts are snippets (title, company, location, link), not full job descriptions, so full descriptions must come from the employer's public ATS board if one can be found.
- recommendation: Use with caveats. Parse the alert email for title, company, location and job ID by string-parsing the URL without fetching it. Never resolve the tracking link or fetch LinkedIn pages automatically. Show the link for the human to click, and try to match the job to the employer's public Greenhouse, Lever or Ashby board.
- docs: https://www.linkedin.com/help/linkedin/answer/a511279 | https://www.linkedin.com/legal/user-agreement
- UNVERIFIED: Exact alert email layout. From memory: title, company, location, sometimes salary or "Easy Apply" badges, and a link of the form https://www.linkedin.com/comm/jobs/view/<jobId>/?trackingId=...&refId=...&midToken=... Thes… || Sender address. From memory it is jobalerts-noreply@linkedin.com, unconfirmed. A search snippet of LinkedIn's phishing help page lists linkedin@e.linkedin.com and linkedin@el.linkedin.com as legitimate, but I did not fet…

## Indeed job alert emails [job-alert-email]
- summary: Indeed's ToS (Last Updated September 29, 2026) explicitly bans automated systems, naming "AI or Agentic AI", from accessing or data-mining the Site. Email parsing is acceptable, but following alert links automatically is not.
- access_and_auth: No public job-seeker API. Email is the only channel.
- rate_limits: Not applicable.
- restrictions_and_tos: "AI or Agentic AI" access to the Site is prohibited without written permission. Clicking a link opens Indeed, so automated link-following is in scope of that ban.
- india_relevance: Moderate. Indeed India (in.indeed.com) is widely used.
- candidate_application_submission: Indeed Apply submissions must stay manual. Do not automate them.
- data_notes: Snippet-level fields. Many Indeed postings redirect to employer ATS pages.
- recommendation: Use with caveats. Parse emails only, extract the job key from URL text without fetching, and leave clicking to the human.
- docs: https://www.indeed.com/legal
- UNVERIFIED: Alert email format and link redirect pattern. From memory these are indeed.com/rc/clk or cts.indeed.com tracking URLs carrying a jk=<jobkey> parameter. Unconfirmed; needs sample emails. || Alert sender address (e.g. alert@indeed.com, from memory).

## India platforms' alert emails: Naukri, Instahyre, Cutshort [job-alert-email]
- summary: Naukri and Instahyre have no public job-seeker API, and their terms pages could not be fetched (JS-rendered, 403 or Cloudflare challenge). Cutshort's terms (Sept 7, 2026) restrict automated access and offer API/MCP access only to eligible customers. Email parsing is the only practical channel for all three.
- access_and_auth: No public candidate APIs found. Email only.
- rate_limits: Not applicable.
- restrictions_and_tos: Assume automated access is prohibited. Cutshort explicitly reserves programmatic access to approved customers.
- india_relevance: Very high. Naukri is India's largest job board, and Instahyre and Cutshort are common for Indian tech roles.
- candidate_application_submission: Not applicable. Applying on these platforms must stay manual.
- data_notes: Expect snippet-level fields: title, company, experience band, CTC range, location, and a link. CTC and experience bands are India-specific fields worth normalizing.
- recommendation: Use with caveats: parse alert emails only and never automate visits to these sites. The user should review the Naukri and Instahyre terms manually in a browser.
- docs: https://www.naukri.com/termsconditions | https://www.instahyre.com/terms/ | https://cutshort.io/terms
- UNVERIFIED: Naukri ToS wording. A search-engine snippet (secondary) shows "Use automated means to crawl and/or scrape content from Naukri.com" among prohibited conduct. || Instahyre ToS wording on automated access. || Alert email fields and link formats for Naukri, Instahyre and Cutshort (need user's sample emails).

## Glassdoor and Wellfound alert emails [job-alert-email]
- summary: Glassdoor's terms page returns 403 to automated fetches, so its wording is unverified. Wellfound's General Terms ban scraping, and ban automated access beyond human-equivalent load.
- access_and_auth: Email only.
- rate_limits: Not applicable.
- restrictions_and_tos: Both prohibit scraping. Treat link-following as out of bounds.
- india_relevance: Moderate. Wellfound is relevant for startup and remote roles; Glassdoor India is lower priority.
- candidate_application_submission: Not applicable.
- data_notes: Snippet-level fields.
- recommendation: Use with caveats: email parsing only.
- docs: https://www.glassdoor.com/about/terms | https://wellfound.com/terms
- UNVERIFIED: Glassdoor ToS wording. Secondary sources (ConductAtlas, via search) quote: "collect, scrape, crawl, or otherwise gather information from the Services using automated means without our prior written consent." || Alert email formats for Glassdoor and Wellfound.

## Greenhouse candidate emails (confirmation, rejection, interview) [ats-email]
- summary: Greenhouse documents its no-reply senders: greenhouse.io and regional greenhouse-mail.io and anz.greenhouse.io addresses. Recruiter-sent mail shows the company's own domain, sent through Greenhouse's mail provider using a gh-mail subdomain. Default candidate rejection and interview-confirmation templates exist, so outcome tracking from email is feasible but depends on how each employer configured Greenhouse.
- access_and_auth: Not applicable (inbound email).
- rate_limits: Not applicable.
- restrictions_and_tos: None for reading your own received mail.
- india_relevance: High for international and remote roles. Many US/EU startups that hire from India use Greenhouse.
- candidate_application_submission: Not applicable here. Submission happens through the browser-automation flow with human approval.
- data_notes: Sender patterns. Verified: no-reply@greenhouse.io, no-reply@{us,eu}.greenhouse-mail.io, no-reply@anz.greenhouse.io. Inferred: company-domain From with a gh-mail.<domain> envelope or DKIM.
- recommendation: Use with caveats. Treat confirmation and rejection emails as corroborating signals matched to the agent's own submission log by company, title and time. Do not treat them as guaranteed, because templates and auto-replies are employer-configurable.
- docs: https://support.greenhouse.io/hc/en-us/articles/17675865619099 | https://support.greenhouse.io/hc/en-us/articles/360020268211 | https://support.greenhouse.io/hc/en-us/articles/201111684-Email-domain-verification
- UNVERIFIED: That an "application received" email is always sent. Search snippets mention a "Default Candidate Auto Reply" template, and hosted confirmation pages say "Your application has been received", but I did not read the offic… || Exact header patterns (e.g. Return-Path or DKIM d= on gh-mail.<company>.com). This is inferred from the gh-mail docs.

## Lever candidate emails [ats-email]
- summary: Lever's help center (now JS-rendered) is reported by search snippets to send automated emails from no-reply@hire.lever.co or mail@hire.lever.co. Job-site confirmation emails are an optional toggle that each employer sets.
- access_and_auth: Not applicable.
- rate_limits: Not applicable.
- restrictions_and_tos: None for reading your own mail.
- india_relevance: High for international startups.
- candidate_application_submission: Not applicable.
- data_notes: Sender patterns (unverified, search-snippet level): no-reply@hire.lever.co and mail@hire.lever.co. Recruiter mail may come from the company domain.
- recommendation: Use with caveats. Add hire.lever.co to sender rules but also classify by content, since confirmations are optional.
- docs: https://help.lever.co/hc/en-us/articles/20087321222173 | https://help.lever.co/hc/en-us/articles/20087307202333
- UNVERIFIED: Sender addresses, from search-engine snippets of Lever's official help (secondary): "the email can be sent from either no-reply@hire.lever.co or mail@hire.lever.co". || Confirmation email is enabled per job site (snippet: "move the toggle to the 'on' position"), with limited placeholders: name, company, posting title. || "Lever Mail" sends from the recruiter's own mailbox. Inferred from snippets.

## Ashby candidate emails [ats-email]
- summary: Ashby's docs say application confirmation emails always use the default no-reply sender, which is no-reply@ashbyhq.com unless the employer configured its own domain (Enterprise plan only). Auto-reject emails also use the no-reply sender, which makes Ashby the most predictable ATS for email-based outcome tracking.
- access_and_auth: Not applicable.
- rate_limits: Not applicable.
- restrictions_and_tos: None for reading your own mail.
- india_relevance: High for remote-first startups.
- candidate_application_submission: Not applicable.
- data_notes: Verified sender: no-reply@ashbyhq.com (default). Custom domains are possible on Enterprise.
- recommendation: Use. It is a strong confirmation signal when present.
- docs: https://docs.ashbyhq.com/email-domain-setup
- UNVERIFIED: Whether every Ashby employer turns on application confirmation emails. The docs say they are sent "once configured". || From address used for recruiter-sent interview invites. Likely the recruiter's own address; inferred.

## Workday candidate emails [ats-email]
- summary: Workday sends job-specific candidate notifications that candidates cannot unsubscribe from. The sender is configured per tenant; one university's guide shows the default From as <tenant>@myworkday.com.
- access_and_auth: Not applicable.
- rate_limits: Not applicable.
- restrictions_and_tos: None for reading your own mail.
- india_relevance: High. Large MNCs and Indian enterprises hiring in India often use Workday.
- candidate_application_submission: Not applicable. Note that Workday applications need a per-tenant candidate account, which the user must create manually.
- data_notes: Inferred sender pattern: *@myworkday.com, with the company name as display name. Many large Indian and MNC employers use Workday.
- recommendation: Use with caveats. Match on myworkday.com plus content and the company display name.
- docs: https://doc.workday.com/admin-guide/en-us/human-capital-management/recruiting/candidates/notifications-for-candidates/wwg1583498320976.html | https://hr.wisc.edu/hr-guides/for-hr-professionals/candidate-message-templates/
- UNVERIFIED: That <tenant>@myworkday.com is the general default for all tenants. Inferred from one customer. || Whether employers commonly send rejection emails through Workday and from which address.

## SmartRecruiters candidate emails [ats-email]
- summary: Search snippets of SAP's SmartRecruiters training course (secondary) say candidate emails come from the default @smartrecruiters.com domain unless the employer authenticates its own domain. The source page returned 404 when fetched.
- access_and_auth: Not applicable.
- rate_limits: Not applicable.
- restrictions_and_tos: None for reading your own mail.
- india_relevance: Moderate (used by several MNCs hiring in India).
- candidate_application_submission: Not applicable.
- data_notes: Inferred sender: *@smartrecruiters.com, or the company domain once authenticated.
- recommendation: Use with caveats. Sender pattern is unverified.
- docs: https://learning.sap.com/courses/smartrecruiters-for-sap-successfactors-academy/configuring-email-domains
- UNVERIFIED: Snippet (secondary): "Authenticating your email domain in SmartRecruiters allows you to send emails to candidates from your own company's domain instead of the default @smartrecruiters.com domain." || Snippet (secondary): SmartRecruiters "will automatically send an Auto-Reply" after an application.

## Node.js libraries: googleapis / @googleapis/gmail, imapflow, mailparser (vs postal-mime) [library]
- summary: All are actively published as of November 2026. mailparser has declared maintenance mode and recommends PostalMime for new projects. imapflow supports OAuth2 through an `accessToken` auth option.
- access_and_auth: Not applicable.
- rate_limits: Not applicable.
- restrictions_and_tos: googleapis is Apache-2.0. imapflow and mailparser are MIT; postal-mime is MIT-0.
- india_relevance: Not applicable.
- candidate_application_submission: Not applicable.
- data_notes: Use @googleapis/gmail (smaller) instead of the full googleapis bundle. Node 22+ is required for the Google packages.
- recommendation: Use @googleapis/gmail + google-auth-library, imapflow for IMAP or app-password fallback, and postal-mime for new MIME parsing. mailparser is acceptable but frozen.
- docs: https://registry.npmjs.org/googleapis | https://registry.npmjs.org/@googleapis/gmail | https://github.com/postalsys/imapflow | https://github.com/nodemailer/mailparser | https://github.com/postalsys/postal-mime
- UNVERIFIED: Open issue and bug backlogs (not reviewed).

## Python libraries: google-api-python-client, imaplib, aioimaplib, IMAPClient [library]
- summary: google-api-python-client is still released regularly but is officially "in maintenance mode". It still works for Gmail. Standard-library imaplib gained IDLE in Python 3.14. aioimaplib is GPL-3.0-only, which matters for licensing.
- access_and_auth: Not applicable.
- rate_limits: Not applicable.
- restrictions_and_tos: aioimaplib's GPL-3.0 is fine for private personal use but is copyleft if the tool is ever distributed. IMAPClient is BSD.
- india_relevance: Not applicable.
- candidate_application_submission: Not applicable.
- data_notes: The standard-library email package (email.parser / email.policy.default) handles MIME parsing.
- recommendation: Use google-api-python-client + google-auth-oauthlib for the Gmail API. For IMAP, prefer IMAPClient (BSD) or imaplib on 3.14+ over aioimaplib unless asyncio is required and GPL is acceptable.
- docs: https://github.com/googleapis/google-api-python-client | https://pypi.org/project/google-api-python-client/ | https://docs.python.org/3/library/imaplib.html | https://pypi.org/project/aioimaplib/ | https://pypi.org/project/IMAPClient/
- UNVERIFIED: Whether Google offers a newer generated (non-discovery) Gmail client for Python. The README points to Cloud Client Libraries, which do not cover Gmail as far as I know.

## CROSS-CUTTING
- Biggest new constraint: Google's Workspace AI Tools Addendum (last modified Nov 24, 2026; MCP requirement enforced Feb 1, 2027) requires AI-agent-driven access to Gmail to go through Google MCP servers or gwscli. It also bans using mail data for training or evaluation datasets and bans retaining it after access is revoked. Design mailbox ingestion as a swappable adapter (Gmail MCP / Gmail REST / IMAP / JMAP) and do not build on raw Gmail REST access without accounting for this.
- Google's new OAuth "Personal" user type fits a single-user app well. It needs no verification or CASA, shows no unverified screen and has no 7-day refresh-token expiry, whereas External + Testing tokens expire every 7 days. Internal is unavailable to consumer @gmail.com accounts because it requires a Google Cloud Organization.
- Email parsing works within platform terms as a discovery channel for platforms with no candidate API (LinkedIn, Naukri, Instahyre, Indeed): you are reading mail you received, not accessing the platform. Programmatically resolving tracking links or fetching job pages would be automated access, which LinkedIn §8.2, Indeed ("AI or Agentic AI"), Wellfound and Cutshort prohibit. Extract job IDs by string-parsing URLs, show links for a human to click, and get full descriptions from public ATS boards where possible.
- A dedicated job-hunting mailbox, used directly for alert subscriptions and ATS applications or fed by Gmail filter forwarding, limits what the agent can see. It also makes sender rules simple and can keep processing outside Google's agent rules if it is not hosted at Google (e.g. a Fastmail read-only JMAP token on a non-Basic plan).
- ATS confirmation and outcome emails are employer-configurable and not guaranteed. Lever confirmations are an optional toggle, Greenhouse auto-replies are templates, and the sender can be a vendor domain or the employer's own domain via the vendor's mail servers. Treat them as corroborating signals reconciled against the agent's own submission log (company + title + timestamp), and have a human confirm status changes such as rejections.
- Sender rules: verified are greenhouse.io, us/eu.greenhouse-mail.io, anz.greenhouse.io and ashbyhq.com. Lever (hire.lever.co) and SmartRecruiters (smartrecruiters.com) rest on search snippets only; Workday (*@myworkday.com) is inferred from one customer. Also classify by headers (DKIM d=, Return-Path, gh-mail.<domain>) and content, because many recruiter emails come from company domains.
- Least privilege: gmail.readonly via the REST API is narrower than IMAP, which needs the full https://mail.google.com/ scope for XOAUTH2. An app password also grants full mail access with a static secret. gmail.metadata cannot read bodies or use `q` search, so it cannot do this job.
- Library notes: mailparser is in maintenance mode (use postal-mime for new code). google-api-python-client is in maintenance mode but still released and fine for Gmail. Google's Node packages now require Node 22+. aioimaplib is GPL-3.0-only.
## OPEN QUESTIONS
- Does the Workspace AI Tools Addendum apply to (a) consumer @gmail.com accounts, (b) a deterministic poller whose output is later classified by an LLM, and (c) IMAP access? Ask Google or get a legal reading before choosing Gmail REST over Gmail MCP for after Feb 1, 2027.
- Is the Gmail MCP server fully usable with a consumer @gmail.com account in Personal mode, and does it expose raw headers (DKIM, Return-Path) needed for ATS sender classification?
- Actual sender addresses, fields and tracking-link formats of LinkedIn, Indeed, Naukri, Instahyre, Cutshort, Glassdoor and Wellfound alert emails. These need anonymized sample emails from the user's own mailbox, which I did not access.
- Glassdoor, Naukri and Instahyre terms pages could not be fetched (403, JS-rendered or Cloudflare challenge; no bypass attempted). The user should read them manually in a browser.
- Lever and SmartRecruiters sender addresses rest only on search-engine snippets of official pages. They need confirming from real received emails.
- How the Google APIs ToS clause on "building databases... or otherwise creating permanent copies of Google User data" applies to storing derived job records (title/company/link) locally.
- Whether a free Azure account without a paid subscription is enough to register a personal-account-only Graph app; the quickstart lists an active subscription as a prerequisite.
- Cloud Pub/Sub cost and free tier for Gmail watch, and Fastmail plan pricing and JMAP rate limits (not checked).