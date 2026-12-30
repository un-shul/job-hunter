import type { EmploymentType } from "./job";
import { classifyLevel, type LevelFit } from "./level";
import { classifyRole, type RoleFamily } from "./roles";

/**
 * Bump this whenever the level or role rules change. On start-up the app re-tags every stored job whose
 * tags were made by an older version, from its stored title and description. Nothing is re-fetched.
 */
export const JOB_TAG_RULES_VERSION = 3; // 2: finer role families (ADR 0010). 3: AI-training gigs

export interface JobTags {
  levelFit: LevelFit;
  levelReason: string;
  roleFamily: RoleFamily;
}

export function tagJob(job: {
  title: string;
  companyName: string;
  descriptionText: string | null;
  employmentType: EmploymentType | null;
}): JobTags {
  const level = classifyLevel(job);
  return { levelFit: level.fit, levelReason: level.reason, roleFamily: classifyRole(job.title, job.companyName) };
}
