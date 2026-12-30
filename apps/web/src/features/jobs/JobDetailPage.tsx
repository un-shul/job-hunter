import { JobDetailSchema } from "@jobhunter/core";
import { useQuery } from "@tanstack/react-query";
import { getJson } from "../../api/client";
import { ROLE_LABELS, timeAgo } from "../../format";
import { href } from "../../router";
import { FitBadge, LevelBadge } from "./FitBadge";
import { MarkButtons } from "./MarkButtons";

export function JobDetailPage({ id }: { id: number }) {
  const job = useQuery({
    queryKey: ["job", id],
    queryFn: ({ signal }) => getJson(`/api/jobs/${id}`, JobDetailSchema, signal),
  });

  if (job.isPending) return <p className="muted">Loading…</p>;
  if (job.isError) return <p className="status-bad">Couldn't load this job: {job.error.message}</p>;

  const j = job.data;
  const attribution = j.listings.find((l) => l.attribution)?.attribution;
  const pay = j.compensation;

  return (
    <article className="detail">
      <a className="back" href={href.jobs}>
        ← Back to jobs
      </a>
      <h1>{j.title}</h1>
      <p className="detail-meta">
        <strong>{j.companyName}</strong> · {j.locationLabel} <FitBadge fit={j.locationFit} />
        {j.status === "closed" && <span className="badge closed">Closed</span>}
      </p>

      <dl className="facts">
        <dt>Level</dt>
        <dd>
          <LevelBadge level={j.levelFit} reason={j.levelReason} /> <span className="muted">{j.levelReason}</span>
        </dd>
        <dt>Role</dt>
        <dd>{ROLE_LABELS[j.roleFamily]}</dd>
        <dt>Match</dt>
        <dd>
          {j.match.score}/100
          <span className="muted"> · {j.match.parts.map((p) => `+${p.points} ${p.label}`).join(" · ")}</span>
        </dd>
        <dt>First seen</dt>
        <dd>{timeAgo(j.firstSeenAt)}</dd>
        {j.postedAt && (
          <>
            <dt>Posted (per the source)</dt>
            <dd>
              {timeAgo(j.postedAt)}
              {j.archived && <span className="muted"> · archived: posted over 30 days ago, removed at 60 days</span>}
            </dd>
          </>
        )}
        {j.employmentType && (
          <>
            <dt>Type</dt>
            <dd>{j.employmentType.replace("_", " ")}</dd>
          </>
        )}
        {pay && (
          <>
            <dt>Pay</dt>
            <dd>
              {pay.currency} {pay.min ? `${pay.min.toLocaleString()}–` : "up to "}
              {pay.max?.toLocaleString()} / {pay.period}
            </dd>
          </>
        )}
      </dl>

      <p>
        {/* Some sources' terms require applying through their link (applyUrl already is that link). */}
        <a className="apply" href={j.applyUrl} target="_blank" rel="noopener noreferrer">
          Open the application page ↗
        </a>{" "}
        <MarkButtons job={j} />
        {attribution && (
          <span className="muted small">
            {" "}
            Listing via{" "}
            <a href={attribution.href} target="_blank" rel="noopener noreferrer">
              {attribution.label}
            </a>
          </span>
        )}
      </p>

      {j.descriptionHtml ? (
        // Sanitized on the server with an allow-list (ADR 0007) and constrained by a strict CSP.
        <div className="description" dangerouslySetInnerHTML={{ __html: j.descriptionHtml }} />
      ) : (
        <p className="muted">No description from this source. Open the application page for details.</p>
      )}

      <section className="provenance">
        <h2>Where this job came from</h2>
        <ul>
          {j.listings.map((l) => (
            <li key={`${l.label}-${l.firstSeenAt}`}>
              {l.label} · first seen {timeAgo(l.firstSeenAt)} · last seen {timeAgo(l.lastSeenAt)}
              {l.removedAt && <> · no longer listed ({timeAgo(l.removedAt)})</>}
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
