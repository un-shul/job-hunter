/**
 * A deliberately broad "engineering role" title test for the Phase 1 toggle. Phase 2 replaces it with
 * proper role families. Broad on purpose: a false positive costs a glance, a false negative costs a job.
 */
const TERMS = [
  "engineer",
  "engineering",
  "developer",
  "programmer",
  "sde",
  "swe",
  "software",
  "technical staff",
  "<b>mts<b>",
  "architect",
  "devops",
  "<b>sre<b>",
  "site reliability",
  "full[ -]?stack",
  "backend",
  "back-end",
  "frontend",
  "front-end",
  "mobile",
  "android",
  "<b>ios<b>",
  "data scientist",
  "machine learning",
  "<b>ml<b>",
  "<b>qa<b>",
  "sdet",
  "test automation",
  "coding",
];

/** JavaScript regex source (word boundary \b). */
export const ENGINEERING_TITLE_PATTERN = `(${TERMS.join("|")})`.replaceAll("<b>", "\\b");
/** Postgres regex source: in Postgres, \b means backspace and \y is the word boundary. */
export const ENGINEERING_TITLE_PATTERN_PG = `(${TERMS.join("|")})`.replaceAll("<b>", "\\y");

const regex = new RegExp(ENGINEERING_TITLE_PATTERN, "i");

export function isEngineeringTitle(title: string): boolean {
  return regex.test(title);
}
