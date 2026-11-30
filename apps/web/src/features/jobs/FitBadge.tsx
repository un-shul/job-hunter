import { TARGET_ROLE_FAMILIES, type JobSummary } from "@jobhunter/core";
import { FIT_LABELS, LEVEL_LABELS, ROLE_LABELS } from "../../format";

export function FitBadge({ fit }: { fit: JobSummary["locationFit"] }) {
  return <span className={`badge fit-${fit}`}>{FIT_LABELS[fit]}</span>;
}

/** The level, with the reason it was chosen as a tooltip (the reason is also shown in the job's meta line). */
export function LevelBadge({ level, reason }: { level: JobSummary["levelFit"]; reason: string }) {
  return (
    <span className={`badge level-${level}`} title={reason}>
      {LEVEL_LABELS[level]}
    </span>
  );
}

/** Target roles get a neutral badge, the rest a muted one, so a non-target job stands out when shown. */
export function RoleBadge({ role }: { role: JobSummary["roleFamily"] }) {
  const target = (TARGET_ROLE_FAMILIES as readonly string[]).includes(role);
  return <span className={`badge ${target ? "role-target" : "role-other"}`}>{ROLE_LABELS[role]}</span>;
}
