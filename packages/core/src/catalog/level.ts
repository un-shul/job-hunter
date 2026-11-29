import type { EmploymentType } from "./job";

/**
 * How a job's level compares with the target: SDE-1, roughly 0–3 years of experience.
 *
 * The title decides first, then the years of experience the description asks for. Thresholds agreed on
 * 2026-11-29:
 * - 0–2 years fits; 3–4 years is a stretch and stays visible; 5+ years counts as senior.
 * - II / SDE-2 titles are a stretch, shown and labelled.
 * - Senior roles and internships are hidden by default, one click away.
 *
 * Recall first (ADR 0004): where signals disagree, the reading that keeps the job visible wins. The one
 * exception is an explicit senior title, which beats a low number of years ("Senior Engineer, 2+ years of Go").
 */
export const LEVEL_FITS = ["fits", "stretch", "unstated", "senior", "intern"] as const;
export type LevelFit = (typeof LEVEL_FITS)[number];

export interface LevelAssessment {
  fit: LevelFit;
  /** Why, in words the UI shows as is: 'Title says "SDE II"', 'Asks for "5+ years"'. */
  reason: string;
}

export const FITS_MAX_YEARS = 2;
export const STRETCH_MAX_YEARS = 4;

// "staff" alone is a level, but OpenAI and others use "Member of Technical Staff" as a generic title.
const SENIOR_WORDS =
  /\b(senior|sr|snr|(?<!technical\s)staff|principal|lead|leader|distinguished|fellow|architect|head|director|manager|mgr|vp|vice president|chief|cto)\b/i;
const INTERN_WORDS = /\b(intern|interns|internship|internships|co-?op|apprentice|apprenticeship)\b/i;
const ENTRY_WORDS =
  /\b(junior|jr|associate|graduate|grads?|new[- ]grads?|entry[- ]level|freshers?|early[- ]career|campus|trainee)\b/i;
const STRETCH_WORDS = /\b(mid[- ]?level|mid[- ]senior|intermediate)\b/i;

/** A level written after the role: "Engineer II", "SDE-1", "SDE2", "Engineer in Test II", "MTS 3". */
const ROLE_WORD = String.raw`(?:engineer in test|engineer|developer|programmer|sdet|sde|swe|scientist|analyst|technical staff|mts)`;
const TITLE_LEVEL = new RegExp(String.raw`\b${ROLE_WORD}\s*[-–—]?\s*(iv|vi|v|i{1,3}|[1-6])\b`, "gi");
const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };

/** "3+ years", "2–12+ years", "0 to 2 yrs", "5 plus years", "1.5 years". */
const YEARS =
  /\b(\d{1,2})(?:\.\d+)?\s*(?:\+|\s*plus)?\s*(?:(?:-|–|—|to)\s*\d{1,2}(?:\.\d+)?\s*\+?\s*)?(?:years?|yrs?)\b/gi;
/** "0-6 months": less than a year. */
const MONTHS = /\b(\d{1,2})\s*(?:(?:-|–|—|to)\s*\d{1,2}\s*)?months?\b/gi;
const EXPERIENCE = /\bexp(?:erience[ds]?)?\b/i;
/** Requirements often skip the word "experience": "3–6 years in frontend engineering", "5+ years building…". */
const REQUIREMENT_AFTER =
  /^\s*['’]?\s*(of|in|as|building|working|developing|designing|writing|shipping|leading|hands-on|professional|industry|relevant|commercial)\b/i;
const REQUIREMENT_BEFORE = /\b(at least|minimum(\s+of)?|min\.?)\s*$/i;
/**
 * A duration, not a requirement: "up to 15 years of security maintenance" (Canonical's boilerplate),
 * "over the past 3 years", "for more than 90 years". Skipping these errs toward showing a job.
 */
const NOT_A_REQUIREMENT_BEFORE = /\b(up to|over|over the|past|last|next|for|than|since|within|every|after)\s*$/i;
/** Larger numbers describe the company ("50+ years of combined experience"), never a requirement. */
const MAX_PLAUSIBLE_YEARS = 25;

export function classifyLevel(job: {
  title: string;
  descriptionText: string | null;
  employmentType: EmploymentType | null;
}): LevelAssessment {
  const { title } = job;
  const says = (fit: LevelFit, words: string): LevelAssessment => ({ fit, reason: `Title says "${words}"` });

  const senior = SENIOR_WORDS.exec(title);
  if (senior) return says("senior", senior[0]);

  const intern = INTERN_WORDS.exec(title);
  if (intern) return says("intern", intern[0]);
  if (job.employmentType === "internship") return { fit: "intern", reason: "Listed as an internship" };

  // A range like "I/II" lists more than one level; the lowest counts.
  const levels = [...title.matchAll(TITLE_LEVEL)].map((m) => ({ text: m[0], n: levelNumber(m[1] ?? "") }));
  const lowest = levels.sort((a, b) => a.n - b.n)[0];
  if (lowest) return says(lowest.n === 1 ? "fits" : lowest.n === 2 ? "stretch" : "senior", lowest.text);

  const entry = ENTRY_WORDS.exec(title);
  if (entry) return says("fits", entry[0]);
  const mid = STRETCH_WORDS.exec(title);
  if (mid) return says("stretch", mid[0]);

  const asked = job.descriptionText ? experienceYears(job.descriptionText) : null;
  if (asked) {
    const fit = asked.years <= FITS_MAX_YEARS ? "fits" : asked.years <= STRETCH_MAX_YEARS ? "stretch" : "senior";
    return { fit, reason: `Asks for "${asked.text}"` };
  }
  return { fit: "unstated", reason: "No level in the title or description" };
}

/**
 * The lowest years of experience a description asks for, with the words it came from. A number counts
 * only when it reads as a requirement: "experience" (or "exp") close by, a phrase like "years in" or
 * "years building" right after it, or "at least" right before it. The lowest wins, so a job reads as
 * senior only when every requirement is 5+ years.
 */
export function experienceYears(text: string): { years: number; text: string } | null {
  const mentions = [
    ...[...text.matchAll(YEARS)].map((match) => ({ match, years: Number(match[1]) })),
    ...[...text.matchAll(MONTHS)].map((match) => ({ match, years: 0 })),
  ];
  let best: { years: number; text: string } | null = null;
  for (const { match, years } of mentions) {
    const start = match.index;
    const end = start + match[0].length;
    const before = text.slice(Math.max(0, start - 30), start);
    const after = text.slice(end, end + 60);
    const isRequirement =
      EXPERIENCE.test(`${before} ${after}`) || REQUIREMENT_AFTER.test(after) || REQUIREMENT_BEFORE.test(before);
    if (years > MAX_PLAUSIBLE_YEARS || !isRequirement || NOT_A_REQUIREMENT_BEFORE.test(before)) continue;
    // Sources wrap lines anywhere, including inside "2\nyears". The reason is shown on one line.
    if (best === null || years < best.years) best = { years, text: match[0].replace(/\s+/g, " ").trim() };
  }
  return best;
}

function levelNumber(token: string): number {
  return ROMAN[token.toLowerCase()] ?? Number(token);
}
