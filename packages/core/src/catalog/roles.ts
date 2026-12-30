/**
 * What kind of role a title describes (ADR 0010).
 *
 * Targets (decided 2026-11-30): general software engineering, backend, frontend, full stack, and
 * data/ML/AI engineering. Engineer-titled jobs that can't be placed ("unclear") are shown too, because
 * unknown never hides a job (ADR 0004). Every other family is one click away, with a count.
 *
 * How a title is read:
 * 1. Find the segment that names the role: the first one with a role noun (Engineer, Developer, SDE,
 *    Designer, Analyst…). In "Staff, Software Engineer (L4)" it's the second; in "Executive Assistant -
 *    Developer Platform" it's the assistant.
 * 2. Classify that segment. Specific families are checked before general software engineering, so
 *    "Security Software Engineer" is security and "Golang Software Engineer" is backend.
 * 3. For a general software engineer, the rest of the title (the team) can say what they build:
 *    "Software Engineer - Backend" is backend. A team name never makes them a security, DevOps or
 *    systems engineer: "Software Engineer - IAM" is still a software engineer.
 */
export const ROLE_FAMILIES = [
  "general",
  "backend",
  "frontend",
  "fullstack",
  "data_ml",
  "unclear",
  "mobile",
  "devops",
  "qa",
  "systems",
  "security",
  "solutions",
  "ai_gig",
  "other",
] as const;
export type RoleFamily = (typeof ROLE_FAMILIES)[number];

export const TARGET_ROLE_FAMILIES = [
  "general",
  "backend",
  "frontend",
  "fullstack",
  "data_ml",
  "unclear",
] as const satisfies readonly RoleFamily[];

/** Splits "Software Engineer II — Backend (Kirana Club)", "SDE- Pune", "Staff, Engineer". Not "Full-Stack". */
const SEPARATORS = /\s+[-–—|]\s+|[,()|]|:\s|\s[-–—](?=\S)|(?<=\S)[-–—]\s/;

/** Only these make a role an engineering one. "Data Analyst" and "Talent Scientist" aren't, whatever they mention. */
const ENGINEERING_NOUN =
  /\b(engineers?|engineering|developers?|programmers?|builders?|sde\d*|swe\d*|sdet\d*|sre|devops|(data|research|applied|ml|machine learning|ai) scientists?|technical staff|mts|architects?)\b/i;
const OTHER_ROLE_NOUN =
  /\b(designers?|analysts?|managers?|recruiters?|executives?|specialists?|representatives?|consultants?|directors?|assistants?|accountants?|counsel|coordinators?|writers?|administrators?|officers?|strategists?|investigators?|president|researchers?|clerks?|generalists?|controllers?|auditors?|trainers?|partners?|advocates?|evangelists?|associates?|interns?)\b/i;

/** Listings that aren't software jobs: AI-training gig work and talent pools. */
const NOT_A_JOB = /\b(ai trainer|talent (community|pool|network))\b/i;

/**
 * AI-training gig work: paid tasks writing code to train AI models, posted as engineering jobs by
 * data-labelling platforms. Not SDE roles. Found in the real list on 2026-12-30, where they were 28% of it.
 */
const AI_GIG_PLATFORMS = new Set([
  "mercor",
  "micro1",
  "alignerr",
  "g2i",
  "sme careers",
  "invisible technologies",
  "outlier",
  "dataannotation",
]);
const AI_GIG_TITLE =
  /\b(ai task creation|codebase specialist|coding sessions?|ai coding expert|project creation)\b|\bup ?to \$\d+\s*\/\s*h(ou)?r\b/i;

export function isAiTrainingGig(title: string, companyName: string): boolean {
  const company = companyName
    .toLowerCase()
    .replace(/[.,]|\b(inc|llc|ltd)\b/g, "")
    .trim();
  return AI_GIG_PLATFORMS.has(company) || AI_GIG_TITLE.test(title);
}

/** Checked in order against the role segment. The first match wins. */
const FAMILY_RULES: [RoleFamily, RegExp][] = [
  ["other", /\b(designers?|ux|usability|user research(ers?)?)\b/i],
  [
    "other",
    // Other engineering disciplines, unless the title says software ("Software Maintenance Engineer")
    /^(?!.*\bsoftware\b).*\b(mechanical|electrical|electronics?|civil|chemical|manufacturing|hardware|process|industrial|structural|mechatronics|rf|analog|optical|materials|biomedical|hvac|facilities|maintenance)\s+(design\s+|systems?\s+)?engineers?\b|\b(database administrator|dba)\b/i,
  ],
  [
    "security",
    /\b(security|devsecops|secops|appsec|iam|vulnerability|vulnerabilities|cryptography|threat|red team|incident response|detection|forensics?|csirt|sirt|dlp|siem)\b/i,
  ],
  [
    "solutions",
    /\b(sales|pre-?sales|support|solutions?|field|implementation|escalation|onboarding|professional services|technical services|partner|deployment)\s+(engineers?|engineering|architects?|consultants?|specialists?)\b|\bcustomer\s+(engineers?|engineering|success|experience|reliability|support)\b|\b(developer|dev)\s+(advocate|advocacy|relations|evangelist)\b|\b(devrel|evangelist|technical account manager|solutions? sales|forward deployed)\b/i,
  ],
  [
    "qa",
    /\b(qa|quality assurance|quality engineer(ing)?|sdet\d*|test(ing)? engineers?|engineers? in test|test automation|automation (qa|test(ing)?)|testing)\b/i,
  ],
  ["devops", /\bdata cent(er|re)\b/i],
  [
    "data_ml",
    /\b(data|machine learning|ml|mlops|ai|llm|genai|deep learning|nlp|computer vision|analytics|research engineers?|research scientists?|applied scientists?|scientists?|etl)\b/i,
  ],
  ["mobile", /\b(android|ios|mobile|flutter|react native|swift|swiftui)\b/i],
  [
    "systems",
    /\b(linux|kernel|embedded|firmware|bios|uefi|compilers?|llvm|gcc|ubuntu|silicon|drivers?|hpc|snapd|rtos|bsp|systems? software|performance engineers?|networking)\b/i,
  ],
  [
    "devops",
    /\b(devops|sre|site reliability|reliability engineers?|platform engineers?|platform engineering|infrastructure engineers?|infra engineers?|cloud engineers?|cloud operations|operations engineers?|network operations?|production engineers?|release engineers?|build engineers?|network engineers?|systems administrator|sysadmin|finops|gitops|rack)\b/i,
  ],
  // Tools only count when the title doesn't say software: "Python and Kubernetes Software Engineer" builds software
  ["devops", /^(?!.*\bsoftware\b).*\b(kubernetes|k8s|containers?|containeri[sz]ation|virtuali[sz]ation)\b/i],
  ["fullstack", /\bfull[- ]?stack\b/i],
  [
    "frontend",
    /\b(front[- ]?end|ui (engineers?|developers?)|web (developers?|engineers?|engineering)|react|angular|vue|javascript|typescript|webflow|next\.?js)\b/i,
  ],
  [
    "backend",
    /\b(back[- ]?end|java|golang|go|python|node(\.?js)?|ruby|rails|php|scala|rust|elixir|erlang|microservices?|distributed systems|api engineers?|sdk engineers?|database engineers?|server[- ]side)\b|c\+\+|c#|\.net\b/i,
  ],
  [
    "general",
    /\bsoftware\b.*\b(engineers?|engineering|developers?|development)\b|\b(sde\d*|swe\d*|programmers?|technical staff|mts|engineering managers?)\b/i,
  ],
];

/**
 * What a general software engineer's team says they build. Only target families and the clearly
 * customer-facing ones: a team name like "Infrastructure" or "Security Platform" doesn't change the job.
 */
const TEAM_RULES: [RoleFamily, RegExp][] = [
  ...(["fullstack", "backend", "frontend"] as const).map((family): [RoleFamily, RegExp] => [family, ruleFor(family)]),
  // Narrower than the role rule: a team called "Data Security" or "Data Plane" isn't data engineering.
  [
    "data_ml",
    /\b(data (engineering|platform|infrastructure|infra|pipelines?|science|intelligence|analytics)|machine learning|ml|ai|llm|genai|deep learning|analytics)\b/i,
  ],
  ...(["mobile", "qa"] as const).map((family): [RoleFamily, RegExp] => [family, ruleFor(family)]),
  ["solutions", /\b(support|solutions? engineering|customer|professional services|sales)\b/i],
];

/** Words that say the level, not the kind of role: stripped before checking for a bare "Engineer". */
const LEVEL_WORDS =
  /^(senior|sr|snr|staff|principal|lead|junior|jr|associate|graduate|distinguished|intermediate|mid|level|i{1,3}|iv|v|vi|[lpe]\d+|ic\d+|\d+)$/;
/** "Engineer", "Staff Engineer", "Founding Engineer", "Systems Engineer" (Cloudflare's software title). */
const BARE_ENGINEER = /^(founding |systems? )?(engineer|developer)s?$/;

export function classifyRole(title: string, companyName = ""): RoleFamily {
  if (isAiTrainingGig(title, companyName)) return "ai_gig";
  if (NOT_A_JOB.test(title)) return "other";

  const segments = title
    .split(SEPARATORS)
    .map((s) => s.trim())
    .filter(Boolean);
  const at = segments.findIndex((s) => ENGINEERING_NOUN.test(s) || OTHER_ROLE_NOUN.test(s));
  const role = at >= 0 ? (segments[at] ?? title) : title;
  const team = at >= 0 ? segments.filter((_, i) => i !== at).join(" ") : "";

  // An analyst, manager, recruiter… or a title with no role noun at all: not an engineering job.
  if (!ENGINEERING_NOUN.test(role)) return "other";

  const family = familyOf(role);
  if (family === "general") return TEAM_RULES.find(([, rule]) => rule.test(team))?.[0] ?? "general";
  // "Content Engineer, Developer Relations": the role segment doesn't say, the rest of the title may.
  return family ?? familyOf(title) ?? "unclear";
}

function familyOf(segment: string): RoleFamily | null {
  const found = FAMILY_RULES.find(([, rule]) => rule.test(segment));
  if (found) return found[0];
  const words = segment
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !LEVEL_WORDS.test(w));
  return BARE_ENGINEER.test(words.join(" ")) ? "general" : null;
}

function ruleFor(family: RoleFamily): RegExp {
  const found = FAMILY_RULES.find(([f]) => f === family);
  if (!found) throw new Error(`No rule for role family ${family}`);
  return found[1];
}
