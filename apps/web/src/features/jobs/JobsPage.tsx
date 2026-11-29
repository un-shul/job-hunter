import {
  DEFAULT_FITS,
  JobListResponseSchema,
  VisitResponseSchema,
  type JobListResponse,
  type JobSummary,
} from "@jobhunter/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getJson, postJson } from "../../api/client";
import { FIT_LABELS, timeAgo } from "../../format";
import { href } from "../../router";
import { FitBadge } from "./FitBadge";

type Fit = JobSummary["locationFit"];
const ALL_FITS: Fit[] = ["india", "remote_india", "unknown", "mismatch"];
const PAGE = 50;

export function JobsPage() {
  // Opening the page starts a visit. "New" means first seen since the previous visit.
  const visit = useQuery({
    queryKey: ["visit"],
    queryFn: () => postJson("/api/visits", {}, VisitResponseSchema),
    staleTime: Infinity,
  });

  const [view, setView] = useState<"new" | "all">("new");
  const [fits, setFits] = useState<Set<Fit>>(new Set(DEFAULT_FITS));
  const [engineeringOnly, setEngineeringOnly] = useState(true);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const since = visit.data?.since ?? null;
  // With no previous visit, everything is new, so the "new" view would just repeat "all".
  const effectiveView = view === "new" && since ? "new" : "all";
  const params = new URLSearchParams({
    view: effectiveView,
    fit: [...fits].join(",") || "india",
    engineeringOnly: String(engineeringOnly),
    limit: String(limit),
  });
  if (effectiveView === "new" && since) params.set("since", since);
  if (q) params.set("q", q);

  const jobs = useQuery({
    queryKey: ["jobs", params.toString()],
    queryFn: ({ signal }) => getJson(`/api/jobs?${params.toString()}`, JobListResponseSchema, signal),
    enabled: visit.isSuccess,
    placeholderData: keepPreviousData,
  });

  const toggleFit = (fit: Fit) =>
    setFits((prev) => {
      const next = new Set(prev);
      if (next.has(fit)) next.delete(fit);
      else next.add(fit);
      return next.size ? next : prev; // keep at least one
    });

  return (
    <section>
      <div className="toolbar">
        <div className="segmented" role="tablist">
          <button className={view === "new" ? "on" : ""} onClick={() => setView("new")}>
            New since last visit
          </button>
          <button className={view === "all" ? "on" : ""} onClick={() => setView("all")}>
            All open jobs
          </button>
        </div>
        <input
          className="search"
          type="search"
          placeholder="Search title, company, description (e.g. backend go)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Filters
        data={jobs.data}
        fits={fits}
        toggleFit={toggleFit}
        engineeringOnly={engineeringOnly}
        setEngineeringOnly={setEngineeringOnly}
      />

      {view === "new" && visit.isSuccess && !since && (
        <p className="note">
          This is your first visit, so every open job is new. Next time this tab shows only what arrived since.
        </p>
      )}
      {view === "new" && since && <p className="muted small">Showing jobs first seen since {timeAgo(since)}.</p>}

      {(visit.isError || jobs.isError) && (
        <p className="status-bad">Couldn't load jobs: {(visit.error ?? jobs.error)?.message}</p>
      )}
      {jobs.isPending && visit.isSuccess && <p className="muted">Loading…</p>}

      {jobs.data && jobs.data.jobs.length === 0 && (
        <p className="empty">
          {effectiveView === "new" ? "Nothing new since your last visit." : "No jobs match these filters."}
        </p>
      )}

      <ul className="job-list">
        {jobs.data?.jobs.map((job) => (
          <JobRow key={job.id} job={job} />
        ))}
      </ul>

      {jobs.data && jobs.data.jobs.length < jobs.data.total && (
        <button className="more" onClick={() => setLimit((l) => Math.min(l + PAGE, 100))} disabled={limit >= 100}>
          {limit >= 100 ? `Showing the first 100 of ${jobs.data.total}. Narrow the search to see more.` : "Show more"}
        </button>
      )}
    </section>
  );
}

function Filters(props: {
  data: JobListResponse | undefined;
  fits: Set<Fit>;
  toggleFit: (fit: Fit) => void;
  engineeringOnly: boolean;
  setEngineeringOnly: (v: boolean) => void;
}) {
  const { data, fits, toggleFit, engineeringOnly, setEngineeringOnly } = props;
  return (
    <div className="filters">
      {ALL_FITS.map((fit) => (
        <label key={fit} className={`chip ${fits.has(fit) ? "on" : ""}`}>
          <input type="checkbox" checked={fits.has(fit)} onChange={() => toggleFit(fit)} />
          {FIT_LABELS[fit]}
          {data && <span className="count">{data.fitCounts[fit]}</span>}
        </label>
      ))}
      <label className={`chip ${engineeringOnly ? "on" : ""}`}>
        <input type="checkbox" checked={engineeringOnly} onChange={(e) => setEngineeringOnly(e.target.checked)} />
        Engineering roles only
      </label>
      {data && (
        <span className="muted small">
          {data.total} jobs
          {engineeringOnly &&
            data.totalAllRoles > data.total &&
            ` (${data.totalAllRoles - data.total} other roles hidden)`}
        </span>
      )}
    </div>
  );
}

function JobRow({ job }: { job: JobSummary }) {
  const via = job.sources.find((s) => s.attribution)?.attribution;
  return (
    <li className="job">
      <a className="job-main" href={href.job(job.id)}>
        <span className="job-title">{job.title}</span>
        <span className="job-meta">
          <strong>{job.companyName}</strong> · {job.locationLabel}
        </span>
      </a>
      <div className="job-side">
        <FitBadge fit={job.locationFit} />
        <span className="muted small" title={`First seen ${new Date(job.firstSeenAt).toLocaleString()}`}>
          {timeAgo(job.firstSeenAt)}
          {via && <> · via {via.label}</>}
        </span>
      </div>
    </li>
  );
}
