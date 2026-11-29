import { SourcesResponseSchema } from "@jobhunter/core";
import { useQuery } from "@tanstack/react-query";
import { getJson } from "../../api/client";
import { timeAgo, timeUntil } from "../../format";
import { HealthPanel } from "../system/HealthPanel";

export function SourcesPage() {
  const data = useQuery({
    queryKey: ["sources"],
    queryFn: ({ signal }) => getJson("/api/sources", SourcesResponseSchema, signal),
    refetchInterval: 30_000,
  });

  return (
    <section>
      <h2>Sources</h2>
      <p className="muted small">
        Every board and feed we poll, when it last answered, and what went wrong if it didn't. A source that hasn't
        succeeded for 24 hours is marked stale.
      </p>
      {data.isError && <p className="status-bad">{data.error.message}</p>}
      <table className="table">
        <thead>
          <tr>
            <th>Source</th>
            <th>Health</th>
            <th>Last success</th>
            <th>Next check</th>
            <th>Open jobs</th>
          </tr>
        </thead>
        <tbody>
          {data.data?.sources.map((s) => (
            <tr key={s.id}>
              <td>
                {s.label}
                {s.lastError && <div className="status-bad small">{s.lastError}</div>}
              </td>
              <td>
                <span className={`badge health-${s.health}`}>{s.health}</span>
                {s.stale && <span className="badge health-failing">stale</span>}
              </td>
              <td className="muted">{s.lastOkAt ? timeAgo(s.lastOkAt) : "never"}</td>
              <td className="muted">{timeUntil(s.nextRunAt)}</td>
              <td>{s.openJobs}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Known blind spots</h2>
      <p className="muted small">
        Companies we know about but can't poll. Their jobs reach you only through feeds, or later through alert emails
        (Phase 5). Shown here so the gap is visible, not hidden.
      </p>
      <ul className="blind-spots">
        {data.data?.blindSpots.map((b) => (
          <li key={`${b.companyId}-${b.provider ?? "none"}`}>
            <strong>{b.companyName}</strong>
            {b.provider && <span className="muted"> ({b.provider})</span>} —{" "}
            <span className="muted small">{b.reason}</span>
          </li>
        ))}
        {data.data?.blindSpots.length === 0 && <li className="muted">None.</li>}
      </ul>

      <HealthPanel />
    </section>
  );
}
