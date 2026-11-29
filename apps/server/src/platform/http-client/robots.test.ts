import { describe, expect, it } from "vitest";
import { parseRobots } from "./robots";

const TOKEN = "JobHunterPersonal";

describe("parseRobots", () => {
  it("allows everything when the file is empty or has no matching group", () => {
    expect(parseRobots("", TOKEN).isAllowed("/anything")).toBe(true);
    expect(parseRobots("User-agent: Googlebot\nDisallow: /", TOKEN).isAllowed("/anything")).toBe(true);
  });

  it("applies the * group when no group names our token", () => {
    const robots = parseRobots("User-agent: *\nDisallow: /private", TOKEN);
    expect(robots.isAllowed("/private/x")).toBe(false);
    expect(robots.isAllowed("/public")).toBe(true);
  });

  it("prefers a group naming our token over *, case-insensitively", () => {
    const robots = parseRobots("User-agent: *\nDisallow: /\n\nUser-agent: jobhunterpersonal\nAllow: /", TOKEN);
    expect(robots.isAllowed("/jobs")).toBe(true);
  });

  it("blocks us when only another bot is allowed (the SmartRecruiters API host's pattern)", () => {
    const robots = parseRobots("User-agent: LinkedInBot\nAllow: /v1/companies/\n\nUser-agent: *\nDisallow: /", TOKEN);
    expect(robots.isAllowed("/v1/companies/SWIGGY/postings")).toBe(false);
  });

  it("uses the longest matching pattern, with Allow winning ties", () => {
    const robots = parseRobots(
      ["User-agent: *", "Disallow: /jobs", "Allow: /jobs/public", "Disallow: /same", "Allow: /same"].join("\n"),
      TOKEN,
    );
    expect(robots.isAllowed("/jobs/secret")).toBe(false);
    expect(robots.isAllowed("/jobs/public/1")).toBe(true);
    expect(robots.isAllowed("/same")).toBe(true);
  });

  it("supports * wildcards and $ end anchors", () => {
    const robots = parseRobots("User-agent: *\nDisallow: /*.pdf$\nDisallow: /search*q=", TOKEN);
    expect(robots.isAllowed("/files/cv.pdf")).toBe(false);
    expect(robots.isAllowed("/files/cv.pdf?download=1")).toBe(true);
    expect(robots.isAllowed("/search?q=engineer")).toBe(false);
    expect(robots.isAllowed("/search")).toBe(true);
  });

  it("treats an empty Disallow as allowing everything", () => {
    expect(parseRobots("User-agent: *\nDisallow:", TOKEN).isAllowed("/x")).toBe(true);
  });

  it("always allows /robots.txt itself", () => {
    expect(parseRobots("User-agent: *\nDisallow: /", TOKEN).isAllowed("/robots.txt")).toBe(true);
  });

  it("merges consecutive User-agent lines into one group", () => {
    const robots = parseRobots("User-agent: GPTBot\nUser-agent: *\nDisallow: /embed/", TOKEN);
    expect(robots.isAllowed("/embed/job_board")).toBe(false);
  });

  it("is not confused by Sitemap and Content-Signal records or comments (Lever's robots.txt shape)", () => {
    const robots = parseRobots(
      [
        "# comment",
        "User-agent: *",
        "Content-Signal: search=yes,ai-train=no",
        "Crawl-delay: 1",
        "Disallow: /internal # trailing comment",
        "Sitemap: https://example.com/sitemap.xml",
        "",
        "User-agent: ClaudeBot",
        "Disallow: /",
      ].join("\n"),
      TOKEN,
    );
    expect(robots.crawlDelaySeconds).toBe(1);
    expect(robots.isAllowed("/internal/x")).toBe(false);
    expect(robots.isAllowed("/v0/postings/x")).toBe(true);
  });

  it("matches the product token of versioned agent lines", () => {
    expect(parseRobots("User-agent: JobHunterPersonal/0.1\nDisallow: /", TOKEN).isAllowed("/x")).toBe(false);
  });

  it("ignores an invalid Crawl-delay", () => {
    expect(parseRobots("User-agent: *\nCrawl-delay: soon", TOKEN).crawlDelaySeconds).toBeNull();
  });
});
