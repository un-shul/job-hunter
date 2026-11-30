import {
  AGES,
  DEFAULT_AGES,
  DEFAULT_FITS,
  DEFAULT_LEVELS,
  DEFAULT_ROLES,
  JobListResponseSchema,
  LEVEL_FITS,
  LocationFitSchema,
  ROLE_FAMILIES,
  type JobListQuery,
  VisitResponseSchema,
  type JobSummary,
} from "@jobhunter/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getJson, postJson } from "../../api/client";
import { AGE_LABELS, FIT_LABELS, LEVEL_LABELS, ROLE_LABELS, timeAgo } from "../../format";
import { href } from "../../router";
import { FitBadge, LevelBadge, RoleBadge } from "./FitBadge";

const PAGE = 50;

/** A set of chosen filter values that can never become empty: unticking the last one is ignored. */
function useChoices<K extends string>(initial: readonly K[]) {
  const [chosen, setChosen] = useState<Set<K>>(() => new Set(initial));
  const toggle = (value: K) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next.size ? next : prev;
    });
  return [chosen, toggle] as const;
}

export function JobsPage() {
  // Opening the page starts a visit. "New" means first seen since the previous visit.
  const visit = useQuery({
    queryKey: ["visit"],
    queryFn: () => postJson("/api/visits", {}, VisitResponseSchema),
    staleTime: Infinity,
  });

  const [view, setView] = useState<"new" | "all">("new");
  const [fits, toggleFit] = useChoices<JobSummary["locationFit"]>(DEFAULT_FITS);
  const [levels, toggleLevel] = useChoices<JobSummary["levelFit"]>(DEFAULT_LEVELS);
  const [roles, toggleRole] = useChoices<JobSummary["roleFamily"]>(DEFAULT_ROLES);
  const [ages, toggleAge] = useChoices<(typeof AGES)[number]>(DEFAULT_AGES);
  const [sort, setSort] = useState<JobListQuery["sort"]>("posted");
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
    fit: [...fits].join(","),
    level: [...levels].join(","),
    role: [...roles].join(","),
    age: [...ages].join(","),
    // "Best match" needs a search. Without one, it's newest posted.
    sort: sort === "match" && !q ? "posted" : sort,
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
        <label className="sort">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as JobListQuery["sort"])}>
            <option value="posted">Newest posted</option>
            <option value="seen">Newest to us</option>
            <option value="match" disabled={!q}>
              Best match (when searching)
            </option>
          </select>
        </label>
      </div>

      <div className="filters">
        <ChipGroup
          label="Location"
          values={LocationFitSchema.options}
          labels={FIT_LABELS}
          chosen={fits}
          toggle={toggleFit}
          counts={jobs.data?.fitCounts}
        />
        <ChipGroup
          label="Level"
          values={LEVEL_FITS}
          labels={LEVEL_LABELS}
          chosen={levels}
          toggle={toggleLevel}
          counts={jobs.data?.levelCounts}
        />
        <ChipGroup
          label="Role"
          values={ROLE_FAMILIES}
          labels={ROLE_LABELS}
          chosen={roles}
          toggle={toggleRole}
          counts={jobs.data?.roleCounts}
        />
        <ChipGroup
          label="Age"
          values={AGES}
          labels={AGE_LABELS}
          chosen={ages}
          toggle={toggleAge}
          counts={jobs.data?.ageCounts}
        />
        {jobs.data && <span className="muted small">{jobs.data.total} jobs match</span>}
      </div>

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

/**
 * One filter as a row of chips. Each count is how many jobs that value would add or keep, with the other
 * filters applied, so an unticked chip still says what it hides (ADR 0004).
 */
function ChipGroup<K extends string>(props: {
  label: string;
  values: readonly K[];
  labels: Record<K, string>;
  chosen: Set<K>;
  toggle: (value: K) => void;
  counts: Record<K, number> | undefined;
}) {
  const { label, values, labels, chosen, toggle, counts } = props;
  return (
    <div className="filter-group" role="group" aria-label={label}>
      <span className="filter-label">{label}</span>
      {values.map((value) => (
        <label key={value} className={`chip ${chosen.has(value) ? "on" : ""}`}>
          <input type="checkbox" checked={chosen.has(value)} onChange={() => toggle(value)} />
          {labels[value]}
          {counts && <span className="count">{counts[value]}</span>}
        </label>
      ))}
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
          <strong>{job.companyName}</strong> · {job.locationLabel} · <span className="reason">{job.levelReason}</span>
        </span>
      </a>
      <div className="job-side">
        <span>
          <LevelBadge level={job.levelFit} reason={job.levelReason} />
          <RoleBadge role={job.roleFamily} />
          <FitBadge fit={job.locationFit} />
        </span>
        <span className="muted small" title={dates(job)}>
          {job.archived && <span className="badge archived">Archived</span>}{" "}
          {job.postedAt ? `posted ${timeAgo(job.postedAt)}` : `first seen ${timeAgo(job.firstSeenAt)}`}
          {via && <> · via {via.label}</>}
        </span>
      </div>
    </li>
  );
}

/** Both dates, for the tooltip: the source's posting date can be months before we first saw the job. */
function dates(job: JobSummary): string {
  const posted = job.postedAt ? `Posted ${new Date(job.postedAt).toLocaleString()}` : "No posting date from the source";
  return `${posted}\nFirst seen by us ${new Date(job.firstSeenAt).toLocaleString()}`;
}
