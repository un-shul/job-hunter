import type { JobSummary } from "@jobhunter/core";
import { FIT_LABELS } from "../../format";

export function FitBadge({ fit }: { fit: JobSummary["locationFit"] }) {
  return <span className={`badge fit-${fit}`}>{FIT_LABELS[fit]}</span>;
}
