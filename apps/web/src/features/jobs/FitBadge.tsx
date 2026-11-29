import type { JobSummary } from "@jobhunter/core";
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

/** Only non-software roles get a badge: software is the default and needs no label. */
export function RoleBadge({ role }: { role: JobSummary["roleFamily"] }) {
  return role === "software" ? null : <span className="badge role-other">{ROLE_LABELS[role]}</span>;
}
