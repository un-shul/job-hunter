import { MarkResponseSchema, type JobMark } from "@jobhunter/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postJson } from "../../api/client";

/** Sets or clears your mark on a job, then refreshes the lists and the job's page. */
export function useMarkJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, mark }: { id: number; mark: JobMark | null }) =>
      postJson(`/api/jobs/${id}/mark`, { mark }, MarkResponseSchema),
    onSuccess: (_result, { id }) => {
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
      void queryClient.invalidateQueries({ queryKey: ["job", id] });
    },
  });
}

/** "Applied" and "Hide" for a job you haven't marked; for a marked one, what it is and how to undo it. */
export function MarkButtons(props: {
  job: { id: number; mark: JobMark | null };
  /** Told after a change, so the list can offer Undo. */
  onMarked?: (mark: JobMark | null) => void;
}) {
  const { job, onMarked } = props;
  const markJob = useMarkJob();
  const set = (mark: JobMark | null) => markJob.mutate({ id: job.id, mark }, { onSuccess: () => onMarked?.(mark) });

  if (job.mark === "applied") {
    return (
      <span className="job-actions">
        <span className="badge applied">Applied ✓</span>
        <button className="btn-small" onClick={() => set(null)} disabled={markJob.isPending}>
          Undo
        </button>
      </span>
    );
  }
  if (job.mark === "hidden") {
    return (
      <span className="job-actions">
        <button className="btn-small" onClick={() => set(null)} disabled={markJob.isPending}>
          Unhide
        </button>
      </span>
    );
  }
  return (
    <span className="job-actions">
      <button className="btn-small" onClick={() => set("applied")} disabled={markJob.isPending} title="Mark as applied">
        Applied
      </button>
      <button className="btn-small" onClick={() => set("hidden")} disabled={markJob.isPending} title="Hide this job">
        Hide
      </button>
    </span>
  );
}
