import { FreshnessSchema, RefreshResponseSchema } from "@jobhunter/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { getJson, postJson } from "../../api/client";
import { timeAgo } from "../../format";
import { href } from "../../router";

/**
 * "Last checked 12m ago · Check now". While sources are being checked it polls every few seconds, and
 * refreshes the job list when the check ends.
 */
export function Freshness() {
  const queryClient = useQueryClient();
  const fresh = useQuery({
    queryKey: ["freshness"],
    queryFn: ({ signal }) => getJson("/api/freshness", FreshnessSchema, signal),
    refetchInterval: (query) => ((query.state.data?.checking ?? 0) > 0 ? 3000 : 30_000),
  });
  const refresh = useMutation({
    mutationFn: () => postJson("/api/refresh", {}, RefreshResponseSchema),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["freshness"] }),
  });

  const checking = (fresh.data?.checking ?? 0) > 0;
  const wasChecking = useRef(false);
  useEffect(() => {
    if (wasChecking.current && !checking) void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    wasChecking.current = checking;
  }, [checking, queryClient]);

  const last = fresh.data?.lastCheckedAt;
  return (
    <span className="freshness">
      {checking ? "Checking job boards…" : last ? `Last checked ${timeAgo(last)}` : "Not checked yet"}
      {!!fresh.data?.failing && (
        <>
          {" · "}
          <a href={href.sources}>{fresh.data.failing} failing</a>
        </>
      )}
      <button className="btn-small" onClick={() => refresh.mutate()} disabled={checking || refresh.isPending}>
        Check now
      </button>
      {refresh.data?.queued === 0 && !checking && <span> · everything was checked minutes ago</span>}
    </span>
  );
}
