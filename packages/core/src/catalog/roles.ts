/**
 * What kind of role a title describes. Deliberately broad for software, because a false positive costs a
 * glance and a false negative costs a job:
 * - software: building software (backend, frontend, mobile, data, ML, SRE, QA, engineering managers).
 * - adjacent: engineer-titled but customer-facing: support, sales, solutions, developer relations.
 * - other: everything else, including hardware and other engineering disciplines.
 * Only `software` is shown by default. The others are counts in the UI, one click away.
 */
export const ROLE_FAMILIES = ["software", "adjacent", "other"] as const;
export type RoleFamily = (typeof ROLE_FAMILIES)[number];

const SOFTWARE_TERMS = [
  "engineer",
  "engineering",
  "developer",
  "programmer",
  "sde",
  "swe",
  "software",
  "technical staff",
  "mts",
  "architect",
  "devops",
  "sre",
  "site reliability",
  "full[ -]?stack",
  "backend",
  "back-end",
  "frontend",
  "front-end",
  "mobile",
  "android",
  "ios",
  "data scientist",
  "machine learning",
  "ml",
  "qa",
  "sdet",
  "test automation",
  "coding",
];
// "SDE2", "SWE3": a level number can follow the term with no space.
const SOFTWARE = new RegExp(String.raw`\b(${SOFTWARE_TERMS.join("|")})(s|\d+)?\b`, "i");
/** A title that says it outright is software, whatever else it says ("Software Engineer - Solutions Engineering"). */
const SAYS_SOFTWARE = /\b(software (development )?(engineers?|developers?)|sde\d*|swe\d*|sdet\d*)\b/i;
/** Listings that aren't software jobs: AI-training gig work and talent pools. */
const NOT_A_SOFTWARE_JOB = /\b(ai trainer|talent (community|pool|network))\b/i;

const ADJACENT = new RegExp(
  [
    String.raw`\b(sales|pre-?sales|support|solutions?|customer|escalation|field|implementation|onboarding|success|partner|professional services)\s+(engineers?|engineering|architects?|consultants?|specialists?)\b`,
    String.raw`\b(developer|dev)\s+(advocate|advocacy|relations|evangelist)\b`,
    String.raw`\b(devrel|evangelist|technical account manager|solutions? sales)\b`,
  ].join("|"),
  "i",
);

const OTHER_ENGINEERING =
  /\b(mechanical|electrical|electronics?|civil|chemical|manufacturing|hardware|process|industrial|structural|mechatronics|rf|analog|optical|materials|biomedical|hvac|facilities|maintenance)\s+(design\s+|systems?\s+)?engineers?\b/i;

/** Database administration isn't software development, though DBAs often have engineer-like titles. */
const DATABASE_ADMIN = /\b(database administrator|dba)\b/i;

export function classifyRole(title: string): RoleFamily {
  if (NOT_A_SOFTWARE_JOB.test(title)) return "other";
  if (SAYS_SOFTWARE.test(title)) return "software";
  if (ADJACENT.test(title)) return "adjacent"; // "Software Support Engineer" is support
  if (/\bsoftware\b/i.test(title)) return "software"; // "Software Maintenance Engineer" isn't facilities
  if (OTHER_ENGINEERING.test(title) || DATABASE_ADMIN.test(title)) return "other";
  return SOFTWARE.test(title) ? "software" : "other";
}
