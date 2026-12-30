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
  TARGET_ROLE_FAMILIES,
  VisitResponseSchema,
  type JobListQuery,
  type JobSummary,
} from "@jobhunter/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getJson, postJson } from "../../api/client";
import { AGE_LABELS, FIT_LABELS, LEVEL_LABELS, ROLE_LABELS, SHORT_LABELS, timeAgo } from "../../format";
import { href } from "../../router";
import { LevelBadge } from "./FitBadge";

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
  const reset = () => setChosen(new Set(initial));
  const isDefault = chosen.size === initial.length && initial.every((v) => chosen.has(v));
  return { chosen, toggle, reset, isDefault };
}

export function JobsPage() {
  // Opening the page records a visit. Jobs first seen since the previous visit get a "New" badge: nothing is hidden.
  const visit = useQuery({
    queryKey: ["visit"],
    queryFn: () => postJson("/api/visits", {}, VisitResponseSchema),
    staleTime: Infinity,
  });

  const fits = useChoices<JobSummary["locationFit"]>(DEFAULT_FITS);
  const levels = useChoices<JobSummary["levelFit"]>(DEFAULT_LEVELS);
  const roles = useChoices<JobSummary["roleFamily"]>(DEFAULT_ROLES);
  const ages = useChoices<(typeof AGES)[number]>(DEFAULT_AGES);
  const [sort, setSort] = useState<JobListQuery["sort"]>("match");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  useCloseFilterMenusOnOutsideClick();

  const params = new URLSearchParams({
    fit: [...fits.chosen].join(","),
    level: [...levels.chosen].join(","),
    role: [...roles.chosen].join(","),
    age: [...ages.chosen].join(","),
    sort,
    limit: String(limit),
  });
  if (q) params.set("q", q);

  const jobs = useQuery({
    queryKey: ["jobs", params.toString()],
    queryFn: ({ signal }) => getJson(`/api/jobs?${params.toString()}`, JobListResponseSchema, signal),
    enabled: visit.isSuccess,
    placeholderData: keepPreviousData,
  });
  const since = visit.data?.since ?? null;
  const filtersChanged = !(fits.isDefault && levels.isDefault && roles.isDefault && ages.isDefault);
  const resetFilters = () => [fits, levels, roles, ages].forEach((f) => f.reset());

  return (
    <section>
      <div className="toolbar">
        <input
          className="search"
          type="search"
          placeholder="Search title, company or description (e.g. backend go)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="sort">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as JobListQuery["sort"])}>
            <option value="match">Best match</option>
            <option value="posted">Newest posted</option>
            <option value="seen">Newest to us</option>
          </select>
        </label>
      </div>

      <div className="filterbar">
        <FilterMenu
          label="Location"
          values={LocationFitSchema.options}
          labels={FIT_LABELS}
          state={fits}
          counts={jobs.data?.fitCounts}
        />
        <FilterMenu
          label="Level"
          values={LEVEL_FITS}
          labels={LEVEL_LABELS}
          state={levels}
          counts={jobs.data?.levelCounts}
        />
        <FilterMenu
          label="Role"
          values={ROLE_FAMILIES}
          labels={ROLE_LABELS}
          state={roles}
          counts={jobs.data?.roleCounts}
          dividerAfter={TARGET_ROLE_FAMILIES.length}
        />
        <FilterMenu label="Posted" values={AGES} labels={AGE_LABELS} state={ages} counts={jobs.data?.ageCounts} />
        {filtersChanged && (
          <button className="link" onClick={resetFilters}>
            Reset filters
          </button>
        )}
      </div>

      <p className="result-line muted small">
        {jobs.data ? `${jobs.data.total} jobs` : " "}
        {jobs.data && sort === "match" && " · best match first (hover a score to see why)"}
      </p>

      {(visit.isError || jobs.isError) && (
        <p className="status-bad">Couldn't load jobs: {(visit.error ?? jobs.error)?.message}</p>
      )}
      {jobs.isPending && visit.isSuccess && <p className="muted">Loading…</p>}
      {jobs.data && jobs.data.jobs.length === 0 && <p className="empty">No jobs match these filters.</p>}

      <ul className="job-list">
        {jobs.data?.jobs.map((job) => (
          <JobRow key={job.id} job={job} isNew={since !== null && job.firstSeenAt > since} />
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
 * One filter as a compact dropdown: the button says what's chosen, the menu lists every value with its count.
 * Counts apply every other filter, so an unticked value still says what it hides (ADR 0004).
 */
function FilterMenu<K extends string>(props: {
  label: string;
  values: readonly K[];
  labels: Record<K, string>;
  state: { chosen: Set<K>; toggle: (value: K) => void };
  counts: Record<K, number> | undefined;
  /** Draw a divider before the value at this index (e.g. after your target roles). */
  dividerAfter?: number;
}) {
  const { label, values, labels, state, counts, dividerAfter } = props;
  const chosen = values.filter((v) => state.chosen.has(v));
  const summary =
    chosen.length === values.length
      ? "Any"
      : chosen.length <= 3
        ? chosen.map((v) => SHORT_LABELS[v] ?? labels[v]).join(", ")
        : `${chosen.length} of ${values.length}`;
  return (
    <details className="filter" data-filter-menu>
      <summary>
        <span className="filter-name">{label}</span>
        <span className="filter-value">{summary}</span>
      </summary>
      <div className="menu" role="group" aria-label={label}>
        {values.map((value, i) => (
          <label key={value} className={`menu-item${dividerAfter === i ? " divider" : ""}`}>
            <input type="checkbox" checked={state.chosen.has(value)} onChange={() => state.toggle(value)} />
            <span>{labels[value]}</span>
            {counts && <span className="count">{counts[value]}</span>}
          </label>
        ))}
      </div>
    </details>
  );
}

/** Native <details> menus don't close on an outside click; this closes any open filter menu that wasn't clicked. */
function useCloseFilterMenusOnOutsideClick() {
  useEffect(() => {
    const close = (e: MouseEvent) => {
      document.querySelectorAll<HTMLDetailsElement>("details[data-filter-menu][open]").forEach((menu) => {
        if (!menu.contains(e.target as Node)) menu.open = false;
      });
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
}

function JobRow({ job, isNew }: { job: JobSummary; isNew: boolean }) {
  const via = job.sources.find((s) => s.attribution)?.attribution;
  const when = job.postedAt ? `posted ${timeAgo(job.postedAt)}` : `seen ${timeAgo(job.firstSeenAt)}`;
  const why = job.match.parts.map((p) => `+${p.points} ${p.label}`).join("\n");
  return (
    <li className="job">
      <a className="job-main" href={href.job(job.id)}>
        <span className="job-title">
          {job.title}
          {isNew && <span className="badge new">New</span>}
          {job.archived && <span className="badge archived">Archived</span>}
        </span>
        <span className="job-meta">
          <strong>{job.companyName}</strong> · {job.locationLabel} · <span title={dates(job)}>{when}</span>
          {via && <> · via {via.label}</>}
        </span>
      </a>
      <div className="job-side">
        <span className="score" title={`Match ${job.match.score}/100\n${why}`}>
          {job.match.score}
        </span>
        <span className="job-tags">
          <LevelBadge level={job.levelFit} reason={job.levelReason} />
          <span className="muted small">{ROLE_LABELS[job.roleFamily]}</span>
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
