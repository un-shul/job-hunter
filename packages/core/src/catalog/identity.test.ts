import { describe, expect, it } from "vitest";
import { canonicalizeUrl, normalizeTitle, stableStringify } from "./identity";

describe("canonicalizeUrl", () => {
  it.each([
    ["https://Jobs.Lever.co/cred/abc/?lever-source=LinkedIn&utm_source=x#apply", "https://jobs.lever.co/cred/abc"],
    [
      "https://stripe.com/jobs/listing/se/123?gh_jid=123&gh_src=abc",
      "https://stripe.com/jobs/listing/se/123?gh_jid=123",
    ],
    ["https://example.com/jobs?b=2&a=1", "https://example.com/jobs?a=1&b=2"],
    ["https://example.com/", "https://example.com/"],
  ])("%s -> %s", (input, expected) => {
    expect(canonicalizeUrl(input)).toBe(expected);
  });

  it("rejects non-web URLs and garbage", () => {
    expect(canonicalizeUrl("mailto:hr@example.com")).toBeNull();
    expect(canonicalizeUrl("not a url")).toBeNull();
  });
});

describe("normalizeTitle", () => {
  it.each([
    ["Software Engineer I (Backend)", "software engineer i backend"],
    ["SDE-1, Platform", "sde 1 platform"],
    ["C++ / C# Developer", "c++ c# developer"],
    [".NET Engineer – Node.js", ".net engineer node.js"],
    ["Sr. Software Engineer.", "sr software engineer"],
    ["Ingénieur Logiciel", "ingenieur logiciel"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });
});

describe("stableStringify", () => {
  it("is independent of key order, at every depth", () => {
    expect(stableStringify({ b: 1, a: { d: [{ y: 1, x: 2 }], c: 3 } })).toBe(
      stableStringify({ a: { c: 3, d: [{ x: 2, y: 1 }] }, b: 1 }),
    );
  });
  it("keeps array order, which is meaningful", () => {
    expect(stableStringify([2, 1])).not.toBe(stableStringify([1, 2]));
  });
  it("serialises dates as ISO strings", () => {
    expect(stableStringify({ at: new Date("2026-11-29T00:00:00Z") })).toBe('{"at":"2026-11-29T00:00:00.000Z"}');
  });
});
