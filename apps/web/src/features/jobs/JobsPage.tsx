import {
  AGES,
  DEFAULT_AGES,
  DEFAULT_FITS,
  DEFAULT_STATUSES,
  DEFAULT_TARGET,
  JobListResponseSchema,
  JobStatusSchema,
  LEVEL_FITS,
  LEVEL_TARGETS,
  LocationFitSchema,
  ROLE_FAMILIES,
  ROLE_TARGETS,
  targetFilters,
  VisitResponseSchema,
  type JobListQuery,
  type JobSummary,
  type JobMark,
  type LevelTarget,
  type MatchTarget,
  type RoleTarget,
} from "@jobhunter/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getJson, postJson } from "../../api/client";
import { AGE_LABELS, FIT_LABELS, LEVEL_LABELS, ROLE_LABELS, SHORT_LABELS, STATUS_LABELS, timeAgo } from "../../format";
import { href } from "../../router";
import { LevelBadge } from "./FitBadge";
import { Freshness } from "./Freshness";
import { MarkButtons, useMarkJob } from "./MarkButtons";

const PAGE = 50;

/** What you're looking for, remembered in this browser. Anything unreadable falls back to the default. */
const TARGET_KEY = "jobhunter.lookingFor";
const LEVEL_KEYS = Object.keys(LEVEL_TARGETS) as LevelTarget[];
const ROLE_KEYS = Object.keys(ROLE_TARGETS) as RoleTarget[];
const LEVEL_TARGET_LABELS = Object.fromEntries(LEVEL_KEYS.map((k) => [k, LEVEL_TARGETS[k].label])) as Record<
  LevelTarget,
  string
>;
const ROLE_TARGET_LABELS = Object.fromEntries(ROLE_KEYS.map((k) => [k, ROLE_TARGETS[k].label])) as Record<
  RoleTarget,
  string
>;

function loadTarget(): MatchTarget {
  try {
    const saved = JSON.parse(localStorage.getItem(TARGET_KEY) ?? "null") as {
      levels?: unknown;
      roles?: unknown;
      level?: unknown; // the single-choice shape saved before multi-select
      role?: unknown;
    } | null;
    const pick = <K extends string>(keys: readonly K[], list: unknown, single: unknown): K[] =>
      (Array.isArray(list) ? list : [single]).filter((v): v is K => keys.includes(v as K));
    const levels = pick(LEVEL_KEYS, saved?.levels, saved?.level);
    const roles = pick(ROLE_KEYS, saved?.roles, saved?.role);
    if (levels.length && roles.length) return { levels, roles };
  } catch {
    // storage blocked or corrupt: use the default
  }
  return DEFAULT_TARGET;
}

const sameTarget = (a: MatchTarget, b: MatchTarget) =>
  a.levels.length === b.levels.length &&
  a.levels.every((l) => b.levels.includes(l)) &&
  a.roles.length === b.roles.length &&
  a.roles.every((r) => b.roles.includes(r));

/** Adapts a list in the target to the menu's chosen-set and toggle. The last choice can't be unticked. */
function choiceOf<K extends string>(values: readonly K[], change: (next: K[]) => void) {
  return {
    chosen: new Set(values),
    toggle: (value: K) => {
      const next = values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
      if (next.length) change(next);
    },
  };
}
function saveTarget(target: MatchTarget): void {
  try {
    localStorage.setItem(TARGET_KEY, JSON.stringify(target));
  } catch {
    // storage blocked: the choice lasts for this page only
  }
}

/**
 * A set of chosen filter values that can never become empty: unticking the last one is ignored.
 * `defaults` can change (they follow what you're looking for); "reset" returns to the current ones.
 */
function useChoices<K extends string>(defaults: readonly K[]) {
  const [chosen, setChosen] = useState<Set<K>>(() => new Set(defaults));
  const toggle = (value: K) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next.size ? next : prev;
    });
  const set = (values: readonly K[]) => setChosen(new Set(values));
  const reset = () => set(defaults);
  const isDefault = chosen.size === defaults.length && defaults.every((v) => chosen.has(v));
  return { chosen, toggle, set, reset, isDefault };
}

export function JobsPage() {
  // Opening the page records a visit. Jobs first seen since the previous visit get a "New" badge: nothing is hidden.
  const visit = useQuery({
    queryKey: ["visit"],
    queryFn: () => postJson("/api/visits", {}, VisitResponseSchema),
    staleTime: Infinity,
  });

  const [target, setTarget] = useState<MatchTarget>(loadTarget);
  const forTarget = targetFilters(target);
  const fits = useChoices<JobSummary["locationFit"]>(DEFAULT_FITS);
  const levels = useChoices<JobSummary["levelFit"]>(forTarget.levels);
  const roles = useChoices<JobSummary["roleFamily"]>(forTarget.roles);
  const lookFor = (next: MatchTarget) => {
    setTarget(next);
    saveTarget(next);
    const filters = targetFilters(next);
    levels.set(filters.levels);
    roles.set(filters.roles);
  };
  const ages = useChoices<(typeof AGES)[number]>(DEFAULT_AGES);
  const statuses = useChoices<(typeof JobStatusSchema.options)[number]>(DEFAULT_STATUSES);
  // The last job you marked, so it can be undone after it leaves the list.
  const [lastMarked, setLastMarked] = useState<{ id: number; title: string; mark: JobMark } | null>(null);
  const markJob = useMarkJob();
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
    status: [...statuses.chosen].join(","),
    sort,
    levelTargets: target.levels.join(","),
    roleTargets: target.roles.join(","),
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
  const filtersChanged = !(
    fits.isDefault &&
    levels.isDefault &&
    roles.isDefault &&
    ages.isDefault &&
    statuses.isDefault
  );
  const resetFilters = () => [fits, levels, roles, ages, statuses].forEach((f) => f.reset());

  return (
    <section>
      <div className="looking-for">
        <span className="looking-label">Looking for</span>
        <FilterMenu
          label="Level"
          values={LEVEL_KEYS}
          labels={LEVEL_TARGET_LABELS}
          state={choiceOf(target.levels, (levels) => lookFor({ ...target, levels }))}
          counts={undefined}
        />
        <FilterMenu
          label="Role"
          values={ROLE_KEYS}
          labels={ROLE_TARGET_LABELS}
          state={choiceOf(target.roles, (roles) => lookFor({ ...target, roles }))}
          counts={undefined}
        />
        {!sameTarget(target, DEFAULT_TARGET) && (
          <button className="link" onClick={() => lookFor(DEFAULT_TARGET)}>
            Back to SDE-1, any software role
          </button>
        )}
      </div>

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
          values={[...forTarget.roles, ...ROLE_FAMILIES.filter((f) => !forTarget.roles.includes(f))]}
          labels={ROLE_LABELS}
          state={roles}
          counts={jobs.data?.roleCounts}
          dividerAfter={forTarget.roles.length}
        />
        <FilterMenu label="Posted" values={AGES} labels={AGE_LABELS} state={ages} counts={jobs.data?.ageCounts} />
        <FilterMenu
          label="Status"
          values={JobStatusSchema.options}
          labels={STATUS_LABELS}
          state={statuses}
          counts={jobs.data?.statusCounts}
        />
        {filtersChanged && (
          <button className="link" onClick={resetFilters}>
            Reset filters
          </button>
        )}
      </div>

      <div className="result-line muted small">
        <span>
          {jobs.data ? `${jobs.data.total} jobs` : " "}
          {jobs.data &&
            sort === "match" &&
            ` · best match for ${target.levels.map((l) => LEVEL_TARGETS[l].label).join(" or ")}, ${target.roles
              .map((r) => ROLE_TARGETS[r].label.toLowerCase())
              .join(" or ")} (hover a score to see why)`}
        </span>
        <Freshness />
      </div>

      {lastMarked && (
        <p className="notice">
          {lastMarked.mark === "applied" ? "Marked as applied" : "Hidden"}: {lastMarked.title}.{" "}
          <button
            className="link"
            onClick={() => {
              markJob.mutate({ id: lastMarked.id, mark: null });
              setLastMarked(null);
            }}
          >
            Undo
          </button>
          <span className="muted"> · find it under Status</span>
        </p>
      )}

      {(visit.isError || jobs.isError) && (
        <p className="status-bad">Couldn't load jobs: {(visit.error ?? jobs.error)?.message}</p>
      )}
      {jobs.isPending && visit.isSuccess && <p className="muted">Loading…</p>}
      {jobs.data && jobs.data.jobs.length === 0 && <p className="empty">No jobs match these filters.</p>}

      <ul className="job-list">
        {jobs.data?.jobs.map((job) => (
          <JobRow
            key={job.id}
            job={job}
            isNew={since !== null && job.firstSeenAt > since}
            onMarked={(mark) => setLastMarked(mark ? { id: job.id, title: job.title, mark } : null)}
          />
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

function JobRow(props: { job: JobSummary; isNew: boolean; onMarked: (mark: JobMark | null) => void }) {
  const { job, isNew, onMarked } = props;
  const via = job.sources.find((s) => s.attribution)?.attribution;
  const when = job.postedAt ? `posted ${timeAgo(job.postedAt)}` : `seen ${timeAgo(job.firstSeenAt)}`;
  const why = job.match.parts.map((p) => `${p.label} +${p.points}`).join(", ");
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
        <span className="score" tabIndex={0} aria-label={`Match ${job.match.score} out of 100: ${why}`}>
          {job.match.score}
          <span className="score-card" role="tooltip">
            <strong>Match {job.match.score}/100</strong>
            {job.match.parts.map((part) => (
              <span key={part.label} className="score-part">
                <span>{part.label}</span>
                <span>+{part.points}</span>
              </span>
            ))}
          </span>
        </span>
        <span className="job-tags">
          <LevelBadge level={job.levelFit} reason={job.levelReason} />
          <span className="muted small">{ROLE_LABELS[job.roleFamily]}</span>
        </span>
        <MarkButtons job={job} onMarked={onMarked} />
      </div>
    </li>
  );
}

/** Both dates, for the tooltip: the source's posting date can be months before we first saw the job. */
function dates(job: JobSummary): string {
  const posted = job.postedAt ? `Posted ${new Date(job.postedAt).toLocaleString()}` : "No posting date from the source";
  return `${posted}\nFirst seen by us ${new Date(job.firstSeenAt).toLocaleString()}`;
}
