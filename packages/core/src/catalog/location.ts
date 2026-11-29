import type { NormalizedLocation, RemoteEligibility, WorkplaceType } from "./job";
import {
  ANYWHERE_WORDS,
  CANADIAN_PROVINCES,
  COUNTRIES,
  FOREIGN_CITIES,
  HYBRID_WORDS,
  INDIA_NAMES,
  INDIAN_CITIES,
  INDIAN_STATES,
  NOISE_WORDS,
  REGIONS,
  REMOTE_WORDS,
  US_STATES,
} from "./places";

/**
 * Location text -> structured locations, plus the one decision Phase 1 needs:
 * does this job fit "located in India, or remote and open to India"?
 *
 * Recall first (ADR 0004): a job is a "mismatch" only when *every* location is recognised and none is
 * India-compatible. Anything unrecognised makes the answer "unknown", and unknown is never filtered out.
 */

export type LocationFit = "india" | "remote_india" | "unknown" | "mismatch";

export interface ParsedLocations {
  locations: NormalizedLocation[];
  workplaceType: WorkplaceType | null;
  remoteEligibility: RemoteEligibility | null;
}

const INDIA_INCLUSIVE_REGIONS = new Set(
  Object.values(REGIONS)
    .filter((r) => r.includesIndia)
    .map((r) => r.code),
);
const NON_INDIA_REGIONS = new Set(
  Object.values(REGIONS)
    .filter((r) => !r.includesIndia)
    .map((r) => r.code),
);

/** Country prefixes seen in real data: "IN-Bengaluru", "US-Remote", "MX- Mexico City". */
const PREFIX_COUNTRIES: Record<string, string> = {
  IN: "india",
  US: "united states",
  CA: "canada",
  MX: "mexico",
  UK: "united kingdom",
  GB: "united kingdom",
  DE: "germany",
  SG: "singapore",
  AU: "australia",
  IE: "ireland",
};

type Place =
  | { kind: "india"; city: string | null; state: string | null }
  | { kind: "foreign"; countryCode: string; city: string | null };

interface TokenInfo {
  remote: boolean;
  anywhere: boolean;
  hybrid: boolean;
  region: { code: string; includesIndia: boolean } | null;
  place: Place | null;
  /** True when the token looked like a place we don't recognise. */
  unrecognised: boolean;
}

/** Top-level alternatives: "A; B", "A | B", "A or B", "A / B". */
function splitParts(text: string): string[] {
  return text
    .split(/;|\||\n|\s+or\s+|\//i)
    .map((p) => p.trim())
    .filter(Boolean);
}

function splitTokens(part: string): string[] {
  const prefixed = part.replace(
    /^(IN|US|CA|MX|UK|GB|DE|SG|AU|IE)\s*-\s*/,
    (_m, code: string) => `${PREFIX_COUNTRIES[code]},`,
  );
  return prefixed
    .replace(/\(([^)]*)\)/g, ",$1,") // "Sweden (Remote)"
    .replace(/\bremote in (the )?/gi, "remote,") // "Remote in the US"
    .replace(/\s+[-–—]\s*|\s*[-–—]\s+/g, ",") // "Remote - India", "MX- Mexico City"
    .replace(/\bremote-/gi, "remote,")
    .replace(/-remote\b/gi, ",remote") // "Canada-Remote", "US-West-Remote"
    .replace(/-hq\b/gi, "") // "SF-HQ"
    .split(/,|&|:|\s+and\s+/i) // ":" as in "US: SF, NYC"
    .map((t) => t.trim())
    .filter(Boolean);
}

function wordIn(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}])${escaped}($|[^\\p{L}])`, "u").test(haystack);
}

/** The longest dictionary key contained in `text` as whole words. */
function longestContained(text: string, keys: Iterable<string>, minLength = 3): string | null {
  let best: string | null = null;
  for (const key of keys) {
    if (key.length >= minLength && (!best || key.length > best.length) && wordIn(text, key)) best = key;
  }
  return best;
}

function lookupPlace(t: string): Place | null {
  if (INDIA_NAMES.has(t)) return { kind: "india", city: null, state: null };
  if (t in INDIAN_CITIES) return { kind: "india", city: INDIAN_CITIES[t]!, state: null };
  if (INDIAN_STATES.has(t)) return { kind: "india", city: null, state: t };
  if (t in FOREIGN_CITIES) return { kind: "foreign", countryCode: FOREIGN_CITIES[t]!, city: t };
  if (t in COUNTRIES) return { kind: "foreign", countryCode: COUNTRIES[t]!, city: null };
  if (US_STATES.has(t)) return { kind: "foreign", countryCode: "US", city: null };
  if (CANADIAN_PROVINCES.has(t)) return { kind: "foreign", countryCode: "CA", city: null };
  return null;
}

function classifyToken(raw: string): TokenInfo {
  const t = raw
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.,]+$/, "")
    .trim();
  const info: TokenInfo = {
    remote: false,
    anywhere: false,
    hybrid: false,
    region: null,
    place: null,
    unrecognised: false,
  };
  if (!t || NOISE_WORDS.has(t)) return info;

  info.remote = [...REMOTE_WORDS].some((w) => wordIn(t, w));
  info.anywhere = [...ANYWHERE_WORDS].some((w) => wordIn(t, w));
  info.hybrid = [...HYBRID_WORDS].some((w) => wordIn(t, w));

  // Exact matches first, also with remote/hybrid words removed ("Remote US" -> "us"), then the longest known
  // name inside the token ("New York Privy HQ" -> "new york").
  const rest = t
    .replace(/\b(fully remote|remote|hybrid|wfh|anywhere|worldwide)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  info.place = lookupPlace(t) ?? (rest ? lookupPlace(rest) : null);
  if (!info.place) {
    const indian = longestContained(t, [...Object.keys(INDIAN_CITIES), ...INDIA_NAMES, ...INDIAN_STATES]);
    const foreign = longestContained(t, [
      ...Object.keys(FOREIGN_CITIES),
      ...Object.keys(COUNTRIES),
      ...US_STATES,
      ...CANADIAN_PROVINCES,
    ]);
    const name = indian ?? foreign;
    if (name) info.place = lookupPlace(name);
  }
  const regionKey = t in REGIONS ? t : longestContained(t, Object.keys(REGIONS));
  if (regionKey) info.region = REGIONS[regionKey]!;

  const remaining = t
    .replace(/\b(remote|hybrid|wfh|anywhere|worldwide|global|globally|office|hq|based)\b/g, "")
    .replace(/[^\p{L}]+/gu, "");
  info.unrecognised = !info.place && !info.region && remaining.length > 0;
  return info;
}

export function parseLocationText(text: string): ParsedLocations {
  const locations: NormalizedLocation[] = [];
  const seen = new Set<string>();
  const push = (loc: NormalizedLocation) => {
    const key = `${loc.city ?? ""}|${loc.region ?? ""}|${loc.countryCode ?? ""}|${loc.countryCode ? "" : loc.raw}`;
    if (!seen.has(key)) {
      seen.add(key);
      locations.push(loc);
    }
  };

  let remote = false;
  let hybrid = false;
  let anywhere = false;
  const remoteCountries = new Set<string>();
  const remoteRegions = new Set<string>();

  for (const part of splitParts(text)) {
    const tokens = splitTokens(part).map((raw) => ({ raw, info: classifyToken(raw) }));
    const partRemote = tokens.some((t) => t.info.remote || t.info.anywhere);
    remote ||= partRemote;
    hybrid ||= tokens.some((t) => t.info.hybrid);
    anywhere ||= tokens.some((t) => t.info.anywhere);

    const cities = tokens.filter((t) => t.info.place?.city);
    const indianState = tokens.find((t) => t.info.place?.kind === "india" && t.info.place.state)?.info.place;
    // In "Queensland, Australia" the unknown token is a subdivision of a recognised country, not another option.
    // Unknown options in *other* parts ("San Francisco; Manipal") still make the job uncertain.
    const partHasPlace = tokens.some((t) => t.info.place);

    for (const { raw, info } of tokens) {
      if (info.region && partRemote) remoteRegions.add(info.region.code);
      if (info.unrecognised && !partHasPlace) push({ raw, city: null, region: null, countryCode: null });
      const place = info.place;
      if (!place) continue;
      const countryCode = place.kind === "india" ? "IN" : place.countryCode;
      if (partRemote) remoteCountries.add(countryCode);
      // A bare country or state next to a city in the same part describes that city ("Bengaluru, India").
      const describesACity = !place.city && cities.some((c) => countryOf(c.info.place) === countryCode);
      if (describesACity) continue;
      push({
        raw: part,
        city: place.city ? titleCase(place.city) : null,
        region:
          place.kind === "india" ? (place.state ?? (indianState?.kind === "india" ? indianState.state : null)) : null,
        countryCode,
      });
    }
  }

  let remoteEligibility: RemoteEligibility | null = null;
  if (remote) {
    const regions = [...remoteRegions];
    if (anywhere) remoteEligibility = { kind: "anywhere" };
    else if (regions.some((r) => INDIA_INCLUSIVE_REGIONS.has(r))) remoteEligibility = { kind: "regions", regions };
    else if (remoteCountries.size > 0)
      remoteEligibility = { kind: "countries", countries: [...remoteCountries].sort() };
    else if (regions.length > 0) remoteEligibility = { kind: "regions", regions };
  }

  return {
    locations,
    workplaceType: remote ? "remote" : hybrid ? "hybrid" : null,
    remoteEligibility,
  };
}

export function classifyLocationFit(job: ParsedLocations): LocationFit {
  const india = job.locations.filter((l) => l.countryCode === "IN");
  if (india.length > 0) {
    return job.workplaceType === "remote" && india.every((l) => l.city === null) ? "remote_india" : "india";
  }

  // A mismatch must be certain: every location recognised, none in India.
  const allRecognised = job.locations.every((l) => l.countryCode !== null);
  const e = job.remoteEligibility;

  if (job.workplaceType === "remote" || e) {
    if (!e) return "unknown"; // "Remote" with no scope
    switch (e.kind) {
      case "anywhere":
        return "remote_india";
      case "countries":
        return e.countries.includes("IN") ? "remote_india" : allRecognised ? "mismatch" : "unknown";
      case "regions":
        if (e.regions.some((r) => INDIA_INCLUSIVE_REGIONS.has(r))) return "remote_india";
        return allRecognised && e.regions.every((r) => NON_INDIA_REGIONS.has(r)) ? "mismatch" : "unknown";
      case "timezones":
        return timezoneFit(e.offsets);
    }
  }

  return job.locations.length > 0 && allRecognised ? "mismatch" : "unknown";
}

const IST_OFFSET = 5.5;

/**
 * Remote with a list of allowed UTC offsets: IST allowed means open to India. Within 2 hours of IST
 * (Gulf to South-East Asia) is close enough to be uncertain, so it's kept. Anything else is a clear mismatch.
 */
export function timezoneFit(offsets: number[]): LocationFit {
  if (offsets.includes(IST_OFFSET)) return "remote_india";
  return offsets.some((o) => Math.abs(o - IST_OFFSET) <= 2) ? "unknown" : "mismatch";
}

/** ISO code for a country name ("India", "United States"), or null if we don't know it. */
export function countryCodeOf(name: string | null | undefined): string | null {
  if (!name) return null;
  const key = name.trim().toLowerCase();
  if (INDIA_NAMES.has(key)) return "IN";
  return COUNTRIES[key] ?? null;
}

/**
 * Combine text parsing with a source's structured fields (Lever's `country` and `workplaceType`,
 * Ashby's `isRemote` and postal address). Structured data fills gaps. It never overrides what the text says.
 * - A structured workplace type is explicit, so it wins.
 * - A structured country places any location the text couldn't (a small Indian town on an Indian posting is
 *   still in India). If the text placed nothing, it becomes the location.
 * - Structured remote plus a structured country, with no scope in the text, means remote within that country.
 */
export function withStructuredHints(
  parsed: ParsedLocations,
  hints: { countryCode: string | null; workplaceType: WorkplaceType | null },
): ParsedLocations {
  const country = hints.countryCode && /^[A-Z]{2}$/.test(hints.countryCode) ? hints.countryCode : null;
  let locations = parsed.locations;
  if (country) {
    locations = locations.map((l) => (l.countryCode === null ? { ...l, countryCode: country } : l));
    if (!locations.some((l) => l.countryCode !== null)) {
      locations = [...locations, { raw: country, city: null, region: null, countryCode: country }];
    }
  }
  const workplaceType = hints.workplaceType ?? parsed.workplaceType;
  const remoteEligibility =
    parsed.remoteEligibility ??
    (workplaceType === "remote" && country ? { kind: "countries" as const, countries: [country] } : null);
  return { locations, workplaceType, remoteEligibility };
}

function countryOf(place: Place | null): string | null {
  if (!place) return null;
  return place.kind === "india" ? "IN" : place.countryCode;
}

function titleCase(s: string): string {
  // Canonical Indian city names are already cased. Foreign keys are lower case.
  return s === s.toLowerCase() ? s.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : s;
}

const REGION_NAMES = new Intl.DisplayNames(["en"], { type: "region" });

/** A short, human label for lists: "Bengaluru, Mumbai", "Remote (India)", "Hybrid · Pune", "Remote (anywhere)". */
export function describeLocations(
  locations: NormalizedLocation[],
  workplaceType: WorkplaceType | null,
  eligibility: RemoteEligibility | null,
): string {
  const names = [
    ...new Set(
      locations.map((l) => l.city ?? (l.countryCode ? (REGION_NAMES.of(l.countryCode) ?? l.countryCode) : l.raw)),
    ),
  ].filter(Boolean);
  const shown = names.length > 3 ? [...names.slice(0, 3), `+${names.length - 3} more`] : names;

  if (workplaceType === "remote") {
    if (shown.length) return `Remote (${shown.join(", ")})`;
    if (eligibility?.kind === "anywhere") return "Remote (anywhere)";
    if (eligibility?.kind === "regions") return `Remote (${eligibility.regions.join(", ")})`;
    if (eligibility?.kind === "timezones") {
      return eligibility.offsets.includes(IST_OFFSET) ? "Remote (IST-compatible hours)" : "Remote (other timezones)";
    }
    return "Remote";
  }
  const prefix = workplaceType === "hybrid" ? "Hybrid · " : "";
  return shown.length ? prefix + shown.join(", ") : "Location not stated";
}
