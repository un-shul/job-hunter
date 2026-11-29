import { describe, expect, it } from "vitest";
import {
  classifyLocationFit,
  countryCodeOf,
  describeLocations,
  parseLocationText,
  withStructuredHints,
  type LocationFit,
} from "./location";

const fit = (text: string) => classifyLocationFit(parseLocationText(text));

/** Real location strings from Greenhouse boards (Razorpay, Stripe, Databricks, GitLab), 2026-11-29. */
describe("classifyLocationFit on real location strings", () => {
  it.each<[string, LocationFit]>([
    // In India
    ["Bengaluru", "india"],
    ["Bangalore, India", "india"],
    ["Bengaluru, India", "india"],
    ["IN-Bengaluru", "india"],
    ["Bengaluru; Mumbai", "india"],
    ["Delhi, India", "india"],
    ["Gurgaon", "india"],
    ["Pune, Maharashtra, India", "india"],
    ["Hybrid - Bengaluru", "india"],
    ["India", "india"],
    ["San Francisco; Bengaluru", "india"], // any Indian option is enough
    // Remote and open to India
    ["Remote, India", "remote_india"],
    ["Remote - India", "remote_india"],
    ["Remote, APAC", "remote_india"],
    ["Asia Pacific (Remote)", "remote_india"],
    ["Anywhere", "remote_india"],
    ["Remote (Worldwide)", "remote_india"],
    // Unknown: kept, never filtered (ADR 0004)
    ["Remote", "unknown"],
    ["Remote/Hybrid", "unknown"],
    ["N/A", "unknown"],
    ["LOCATION", "unknown"],
    ["", "unknown"],
    ["Manipal", "unknown"], // an Indian town not in the dictionary must not be filtered
    ["San Francisco; Manipal", "unknown"], // one unrecognised option makes it uncertain
    // Certain mismatches: the only kind that can be filtered
    ["Malaysia", "mismatch"],
    ["Singapore", "mismatch"],
    ["San Francisco, CA", "mismatch"],
    ["Mountain View, California; San Francisco, California", "mismatch"],
    ["Chicago, IL or San Francisco, CA", "mismatch"],
    ["Dublin, London OR Paris", "mismatch"],
    ["CHI, SF,NYC, SEA", "mismatch"],
    ["New York Privy HQ", "mismatch"],
    ["Washington DC metro area", "mismatch"],
    ["US / Canada", "mismatch"],
    ["US-Remote", "mismatch"],
    ["Remote in the US", "mismatch"],
    ["Remote, Canada; Remote, United States", "mismatch"],
    ["Remote, Singapore", "mismatch"],
    ["Remote, EMEA", "mismatch"],
    ["Sweden (Remote)", "mismatch"],
    ["Poland - Remote OR Romania - Remote", "mismatch"],
    ["Toronto, Vancouver, Canada-Remote", "mismatch"],
    ["SF, NYC, remote", "mismatch"], // remote listed with US offices only
    // Regressions found by auditing all 1,927 real jobs (each was wrongly "unknown")
    ["Atlanta, Georgia", "mismatch"],
    ["McLean, Virginia; Washington, D.C.", "mismatch"],
    ["Northeast - United States", "mismatch"],
    ["US-SF, US-Seattle, US-West-Remote", "mismatch"],
    ["Remote US", "mismatch"],
    ["US Hybrid", "mismatch"],
    ["Queensland, Australia", "mismatch"],
    ["Baden-Württemberg, Germany", "mismatch"],
    ["US: SF, NYC, Seattle and Remote", "mismatch"],
    // Deliberately still unknown: "Remote" is offered as a separate, unscoped option
    ["San Francisco, CA or New York, NY or Remote", "unknown"],
    ["New York City, Toronto, Chicago, EMEA, or Remote", "unknown"],
  ])("%j -> %s", (text, expected) => {
    expect(fit(text)).toBe(expected);
  });
});

describe("withStructuredHints", () => {
  const hinted = (text: string, countryCode: string | null, workplaceType: "remote" | "onsite" | "hybrid" | null) =>
    classifyLocationFit(withStructuredHints(parseLocationText(text), { countryCode, workplaceType }));

  it.each<[string, string | null, "remote" | "onsite" | "hybrid" | null, LocationFit]>([
    ["Jodhpur", "IN", "onsite", "india"], // a town not in the dictionary, placed by the source's country
    ["tamil nadu", "IN", "onsite", "india"],
    ["", "IN", null, "india"], // no text at all: the structured country is the location
    ["East Coast", "US", "remote", "mismatch"], // remote within the source's country
    ["India", "IN", "remote", "remote_india"],
    ["Remote", null, "remote", "unknown"], // no country anywhere: still unknown
    ["Remote, India", "US", "remote", "remote_india"], // the text's explicit scope wins over the hint
    ["Bengaluru", "XX1", null, "india"], // an invalid hint is ignored
  ])("%j with country %s and %s -> %s", (text, country, wpt, expected) => {
    expect(hinted(text, country, wpt)).toBe(expected);
  });

  it("maps country names from postal addresses", () => {
    expect(countryCodeOf("India")).toBe("IN");
    expect(countryCodeOf("United States")).toBe("US");
    expect(countryCodeOf("Atlantis")).toBeNull();
    expect(countryCodeOf(null)).toBeNull();
  });
});

describe("parseLocationText", () => {
  it("merges a city with its country and state", () => {
    expect(parseLocationText("Pune, Maharashtra, India").locations).toEqual([
      { raw: "Pune, Maharashtra, India", city: "Pune", region: "maharashtra", countryCode: "IN" },
    ]);
  });

  it("canonicalises Indian city aliases", () => {
    const cities = parseLocationText("Bangalore; Gurgaon; Bombay").locations.map((l) => l.city);
    expect(cities).toEqual(["Bengaluru", "Gurugram", "Mumbai"]);
  });

  it("does not mistake Indiana or Indianapolis for India", () => {
    expect(fit("Indianapolis, Indiana")).not.toBe("india");
  });

  it("records the remote scope", () => {
    expect(parseLocationText("Remote, India").remoteEligibility).toEqual({ kind: "countries", countries: ["IN"] });
    expect(parseLocationText("Remote, APAC").remoteEligibility).toEqual({ kind: "regions", regions: ["APAC"] });
    expect(parseLocationText("Anywhere").remoteEligibility).toEqual({ kind: "anywhere" });
    expect(parseLocationText("Remote").remoteEligibility).toBeNull();
  });

  it("detects hybrid and remote work", () => {
    expect(parseLocationText("Hybrid - Bengaluru").workplaceType).toBe("hybrid");
    expect(parseLocationText("Remote, India").workplaceType).toBe("remote");
    expect(parseLocationText("Bengaluru").workplaceType).toBeNull(); // on-site isn't stated, so it's unknown
  });

  it("keeps unrecognised places visible instead of dropping them", () => {
    expect(parseLocationText("Manipal").locations).toEqual([
      { raw: "Manipal", city: null, region: null, countryCode: null },
    ]);
  });
});

describe("describeLocations", () => {
  it.each([
    ["Bengaluru; Mumbai", "Bengaluru, Mumbai"],
    ["Remote, India", "Remote (India)"],
    ["Hybrid - Pune", "Hybrid · Pune"],
    ["Anywhere", "Remote (anywhere)"],
    ["Remote, APAC", "Remote (APAC)"],
    ["Remote", "Remote"],
    ["", "Location not stated"],
    ["Bengaluru; Mumbai; Pune; Hyderabad; Chennai", "Bengaluru, Mumbai, Pune, +2 more"],
  ])("%j -> %j", (text, expected) => {
    const p = parseLocationText(text);
    expect(describeLocations(p.locations, p.workplaceType, p.remoteEligibility)).toBe(expected);
  });

  it("says whether a timezone restriction includes IST", () => {
    expect(describeLocations([], "remote", { kind: "timezones", offsets: [1, 5.5, 8] })).toBe(
      "Remote (IST-compatible hours)",
    );
    expect(describeLocations([], "remote", { kind: "timezones", offsets: [-8, -5] })).toBe("Remote (other timezones)");
  });
});
