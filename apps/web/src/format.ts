/** "just now", "5m ago", "3h ago", "2d ago", or a date for anything older than two weeks. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const seconds = Math.round((now - Date.parse(iso)) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days <= 14) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** "in 3h", "in 20m", or "now" for times already due. */
export function timeUntil(iso: string, now: number = Date.now()): string {
  const minutes = Math.round((Date.parse(iso) - now) / 60_000);
  if (minutes <= 0) return "now";
  if (minutes < 60) return `in ${minutes}m`;
  return `in ${Math.round(minutes / 60)}h`;
}

export const FIT_LABELS = {
  india: "In India",
  remote_india: "Remote, open to India",
  unknown: "Location unclear",
  mismatch: "Not India-compatible",
} as const;

export const LEVEL_LABELS = {
  fits: "SDE-1 level",
  stretch: "SDE-2 level",
  unstated: "Level not stated",
  senior: "Senior+",
  intern: "Internships",
} as const;

export const ROLE_LABELS = {
  general: "Software engineer (general)",
  backend: "Backend",
  frontend: "Frontend",
  fullstack: "Full stack",
  data_ml: "Data / ML / AI",
  unclear: "Engineer, type unclear",
  mobile: "Mobile",
  devops: "DevOps / SRE / platform",
  qa: "QA / SDET",
  systems: "Systems / Linux / embedded",
  security: "Security",
  solutions: "Support, sales & solutions",
  ai_gig: "AI-training gigs",
  other: "Other roles",
} as const;

export const AGE_LABELS = {
  current: "Posted within 30 days",
  archived: "Archived (30–60 days)",
} as const;

/** Short names for filter summaries ("India, Remote-India, Unclear"). Roles summarize by count instead. */
export const SHORT_LABELS: Record<string, string> = {
  india: "India",
  remote_india: "Remote-India",
  unknown: "Unclear",
  mismatch: "Elsewhere",
  fits: "SDE-1",
  stretch: "SDE-2",
  unstated: "Not stated",
  senior: "Senior+",
  intern: "Intern",
  current: "Last 30 days",
  none: "To review",
  applied: "Applied",
  hidden: "Hidden",
  sde1: "SDE-1",
  sde2: "SDE-2",
  archived: "30–60 days",
};

export const STATUS_LABELS = {
  none: "To review",
  applied: "Applied",
  hidden: "Hidden",
} as const;
