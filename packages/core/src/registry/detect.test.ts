import { describe, expect, it } from "vitest";
import { detectFromHtml, detectFromUrl, type BoardRef } from "./detect";

const board = (provider: BoardRef["provider"], boardKey: string, extra: Partial<BoardRef> = {}): BoardRef => ({
  provider,
  boardKey,
  region: "global",
  jobId: null,
  ...extra,
});

describe("detectFromUrl", () => {
  it.each<[string, BoardRef]>([
    // Greenhouse (URL shapes confirmed live in the research)
    ["https://job-boards.greenhouse.io/gitlab/jobs/8940982002", board("greenhouse", "gitlab", { jobId: "8940982002" })],
    [
      "https://boards.greenhouse.io/razorpaysoftwareprivatelimited",
      board("greenhouse", "razorpaysoftwareprivatelimited"),
    ],
    ["https://job-boards.eu.greenhouse.io/groww/jobs/123", board("greenhouse", "groww", { jobId: "123" })],
    ["https://boards.greenhouse.io/embed/job_board/js?for=gitlab", board("greenhouse", "gitlab")],
    [
      "https://job-boards.greenhouse.io/embed/job_app?for=stripe&token=7456",
      board("greenhouse", "stripe", { jobId: "7456" }),
    ],
    [
      "https://boards-api.greenhouse.io/v1/boards/stripe/jobs/8358823",
      board("greenhouse", "stripe", { jobId: "8358823" }),
    ],
    ["https://boards.greenhouse.io/Databricks?gh_jid=42", board("greenhouse", "databricks", { jobId: "42" })],
    // Lever, global and EU
    ["https://jobs.lever.co/cred", board("lever", "cred")],
    [
      "https://jobs.lever.co/meesho/6ed76ce8-4156-4b60-b120-403538bd66cd/apply",
      board("lever", "meesho", { jobId: "6ed76ce8-4156-4b60-b120-403538bd66cd" }),
    ],
    ["https://jobs.eu.lever.co/acme", board("lever", "acme", { region: "eu" })],
    ["https://api.eu.lever.co/v0/postings/acme?mode=json", board("lever", "acme", { region: "eu" })],
    // Ashby
    ["https://jobs.ashbyhq.com/atlan", board("ashby", "atlan")],
    [
      "https://jobs.ashbyhq.com/openai/240d459b-696d-43eb-8497-fab3e56ecd9b/application",
      board("ashby", "openai", { jobId: "240d459b-696d-43eb-8497-fab3e56ecd9b" }),
    ],
    ["https://jobs.ashbyhq.com/atlan/embed?version=2", board("ashby", "atlan")],
    ["https://api.ashbyhq.com/posting-api/job-board/atlan?includeCompensation=true", board("ashby", "atlan")],
    // SmartRecruiters (recognised, but not pollable: ADR 0005)
    [
      "https://jobs.smartrecruiters.com/PHONEPELIMITED/744000164171864",
      board("smartrecruiters", "PHONEPELIMITED", { jobId: "744000164171864" }),
    ],
    ["https://careers.smartrecruiters.com/SWIGGY", board("smartrecruiters", "SWIGGY")],
    ["https://api.smartrecruiters.com/v1/companies/BoschGroup/postings", board("smartrecruiters", "BoschGroup")],
    // Workday: tenant.shard/site, with or without a locale segment
    [
      "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite",
      board("workday", "nvidia.wd5/NVIDIAExternalCareerSite"),
    ],
    [
      "https://postman.wd108.myworkdayjobs.com/en-US/careers/job/Bangalore/SE_R1",
      board("workday", "postman.wd108/careers"),
    ],
    // Others seen at India employers
    ["https://flipkart.turbohire.co/careerpage/4d757ba0-3d57-448a-b82c-238ed87ac90f", board("turbohire", "flipkart")],
    ["https://apply.workable.com/huggingface/j/81B46579FE", board("workable", "huggingface", { jobId: "81B46579FE" })],
    ["https://intuit.avature.net/externalCareers/JobApplication", board("avature", "intuit")],
    ["https://careers-americas-atlassian.icims.com/jobs/1", board("icims", "careers-americas-atlassian")],
    ["https://ats.rippling.com/rippling/jobs", board("rippling", "rippling")],
    ["https://acme.recruitee.com/o/backend-engineer", board("recruitee", "acme")],
    ["https://acme.jobs.personio.de/xml", board("personio", "acme")],
  ])("%s", (url, expected) => {
    expect(detectFromUrl(new URL(url))).toEqual(expected);
  });

  it.each([
    "https://www.greenhouse.com/careers", // the vendor's own site
    "https://www.lever.co/",
    "https://jobs.lever.co/", // no board
    "https://boards.greenhouse.io/embed/job_board/js", // embed without ?for=
    "https://www.recruitee.com/", // platform subdomain
    "https://razorpay.com/jobs/",
    "https://www.linkedin.com/jobs/view/123",
    "ftp://jobs.lever.co/cred",
    // A Workable job short-link names no account. Seen live on Innovaccer's careers page, read as a board called "j".
    "https://apply.workable.com/j/81B46579FE",
  ])("finds nothing in %s", (url) => {
    expect(detectFromUrl(new URL(url))).toBeNull();
  });
});

describe("detectFromHtml", () => {
  const page = new URL("https://www.example.com/careers");

  it("finds a Greenhouse embed script", () => {
    const html = `<div id="grnhse_app"></div><script src="https://boards.greenhouse.io/embed/job_board/js?for=gitlab"></script>`;
    expect(detectFromHtml(page, html)).toEqual([
      {
        provider: "greenhouse",
        boardKey: "gitlab",
        region: "global",
        evidence: "https://boards.greenhouse.io/embed/job_board/js?for=gitlab",
      },
    ]);
  });

  it("finds protocol-relative iframes and HTML-escaped query strings", () => {
    const html = `<iframe src="//job-boards.greenhouse.io/embed/job_app?for=stripe&amp;token=1"></iframe>`;
    expect(detectFromHtml(page, html)[0]).toMatchObject({ provider: "greenhouse", boardKey: "stripe" });
  });

  it("finds JSON-escaped URLs inside a script (as on PhonePe's careers page)", () => {
    const html = `<script>window.__DATA__={"applyUrl":"https:\\/\\/jobs.smartrecruiters.com\\/PHONEPELIMITED\\/123"}</script>`;
    expect(detectFromHtml(page, html)[0]).toMatchObject({ provider: "smartrecruiters", boardKey: "PHONEPELIMITED" });
  });

  it("ranks the most-linked board first and deduplicates per board", () => {
    const html = [
      `<a href="https://jobs.lever.co/cred/6ed76ce8-4156-4b60-b120-403538bd66cd">Job 1</a>`,
      `<a href="https://jobs.lever.co/cred/7ed76ce8-4156-4b60-b120-403538bd66cd">Job 2</a>`,
      `<a href="https://jobs.ashbyhq.com/someone-else">Partner</a>`,
    ].join("");
    const found = detectFromHtml(page, html);
    expect(found.map((b) => `${b.provider}:${b.boardKey}`)).toEqual(["lever:cred", "ashby:someone-else"]);
  });

  it("recognises the page itself when it's already a board", () => {
    expect(detectFromHtml(new URL("https://jobs.lever.co/zeta"), "<html></html>")).toEqual([
      { provider: "lever", boardKey: "zeta", region: "global", evidence: "https://jobs.lever.co/zeta" },
    ]);
  });

  it("recognises Eightfold on a company's own domain by its markers", () => {
    const html = `<script src="/static/pcsx/main.js"></script><meta name="eightfold-app">`;
    expect(detectFromHtml(new URL("https://apply.careers.microsoft.com/careers"), html)).toEqual([
      {
        provider: "eightfold",
        boardKey: "apply.careers.microsoft.com",
        region: "global",
        evidence: "Eightfold markers on the careers page",
      },
    ]);
  });

  it("returns nothing for a page with no ATS", () => {
    expect(detectFromHtml(page, `<a href="https://twitter.com/x">Follow us</a> mailto:hr@eternal.com`)).toEqual([]);
  });
});
