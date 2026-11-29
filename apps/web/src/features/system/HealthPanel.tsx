import { HealthReportSchema, type HealthReport } from "@jobhunter/core";
import { useQuery } from "@tanstack/react-query";
import { getJson } from "../../api/client";

export function HealthPanel() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => getJson("/api/health", HealthReportSchema, signal),
    refetchInterval: 10_000,
  });

  if (health.isPending) return <section className="card">Checking system health…</section>;

  if (health.isError) {
    return (
      <section className="card">
        <h2>System health</h2>
        <p className="status status-bad">API unreachable</p>
        <p className="muted">{health.error.message}. Is the server running (`npm run dev`)?</p>
      </section>
    );
  }

  const report = health.data;
  return (
    <section className="card">
      <h2>
        System health{" "}
        <span className={`status ${report.status === "ok" ? "status-ok" : "status-bad"}`}>{report.status}</span>
      </h2>
      <dl className="checks">
        <Check
          label="Database"
          ok={report.database.ok}
          detail={report.database.ok ? `${report.database.latencyMs} ms` : report.database.error}
        />
        <Check label="Job queue" ok={report.queue.ok} detail={report.queue.ok ? "reachable" : report.queue.error} />
        <Check label="Workers" ok={report.worker.ok} detail={describeHeartbeat(report)} />
      </dl>
      <p className="muted small">Checked {new Date(report.checkedAt).toLocaleTimeString()}</p>
    </section>
  );
}

function Check({ label, ok, detail }: { label: string; ok: boolean; detail: string | null }) {
  return (
    <div className="check">
      <dt>
        <span aria-hidden="true" className={ok ? "dot dot-ok" : "dot dot-bad"} /> {label}
      </dt>
      <dd>{detail ?? "—"}</dd>
    </div>
  );
}

function describeHeartbeat(report: HealthReport): string {
  const last = report.worker.lastHeartbeatAt;
  if (!last) return "no heartbeat yet";
  const seconds = Math.max(0, Math.round((Date.parse(report.checkedAt) - Date.parse(last)) / 1000));
  const age = seconds < 120 ? `${seconds}s` : `${Math.round(seconds / 60)} min`;
  return report.worker.ok ? `last heartbeat ${age} ago` : `stale: last heartbeat ${age} ago`;
}
