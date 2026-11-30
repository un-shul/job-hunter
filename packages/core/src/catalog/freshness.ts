/**
 * Job age, counted from when the job was posted (ADR 0011, agreed 2026-11-30):
 * - Posted within 30 days: current, shown by default.
 * - 30–60 days: archived. Hidden by default, one click away, with a count.
 * - Over 60 days: deleted, and not stored again while the source keeps listing it.
 *
 * Repositories mirror `postedOn` in SQL as `least(coalesce(posted_at, first_seen_at), first_seen_at)`.
 */
export const ARCHIVE_AFTER_DAYS = 30;
export const DELETE_AFTER_DAYS = 60;

export const AGES = ["current", "archived"] as const;
export type Age = (typeof AGES)[number];

const DAY_MS = 86_400_000;

export function ageCutoffs(now: Date): { archiveBefore: Date; deleteBefore: Date } {
  return {
    archiveBefore: new Date(now.getTime() - ARCHIVE_AFTER_DAYS * DAY_MS),
    deleteBefore: new Date(now.getTime() - DELETE_AFTER_DAYS * DAY_MS),
  };
}

/**
 * The date a job's age counts from: the source's posting date, or when we first saw it if the source gives
 * none. A posting date later than our first sighting can't be right, so it's capped there.
 */
export function postedOn(postedAt: Date | null, firstSeenAt: Date): Date {
  return postedAt && postedAt < firstSeenAt ? postedAt : firstSeenAt;
}

export function isArchived(postedAt: Date | null, firstSeenAt: Date, now: Date): boolean {
  return postedOn(postedAt, firstSeenAt) < ageCutoffs(now).archiveBefore;
}

/**
 * Checked at ingest. Skipping these is what keeps a deleted job deleted: the source may list it for months.
 * A job without a posting date is stored, and ages from when we first see it.
 */
export function isTooOldToStore(postedAt: Date | null, now: Date): boolean {
  return postedAt !== null && postedAt < ageCutoffs(now).deleteBefore;
}
