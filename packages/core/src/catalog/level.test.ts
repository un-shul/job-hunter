import { describe, expect, it } from "vitest";
import { classifyLevel, experienceYears, type LevelFit } from "./level";

const level = (title: string, descriptionText: string | null = null) =>
  classifyLevel({ title, descriptionText, employmentType: null }).fit;

/** Real titles from the 63 seeded boards and Himalayas, 2026-11-29. */
describe("classifyLevel from the title", () => {
  it.each<[string, LevelFit]>([
    // Fits SDE-1
    ["Software Engineer I - Backend  (Kirana Club)", "fits"],
    ["SDE I", "fits"],
    ["SDE-1", "fits"],
    ["Associate SDE", "fits"],
    ["Associate SDE- Pune", "fits"],
    ["Junior Full-Stack Developer (AI & API Integration)", "fits"],
    ["Technical Support Engineer I/II", "fits"], // a range: its lowest level counts
    ["Graduate Engineer Trainee", "fits"],
    ["Software Engineer, New Grad 2026", "fits"],
    // Stretch: SDE-2, shown and labelled
    ["Software Engineer II — Backend (Kirana Club)", "stretch"],
    ["SDE II - AI", "stretch"],
    ["SDE2 - API Platform", "stretch"],
    ["Data Engineer (SDE 2)", "stretch"],
    ["Site Reliability Engineer- II", "stretch"],
    ["Applications Engineer 2", "stretch"],
    ["Software Development Engineer in Test II", "stretch"],
    ["Software Development Test Engineer - II", "stretch"],
    ["Mid-Level Backend Engineer", "stretch"],
    // Senior+: senior words beat level numbers
    ["Senior Software Engineer I", "senior"],
    ["Staff Engineer I", "senior"],
    ["Staff Engineer 1 – Salesforce AI", "senior"],
    ["Sr. Software Engineer", "senior"],
    ["Lead Salesforce Developer", "senior"],
    ["Principal Engineer", "senior"],
    ["Architect, Software Engineering - Frontend", "senior"],
    ["Engineering Manager II", "senior"],
    ["Manager II, Software Engineering", "senior"],
    ["Head of Engineering", "senior"],
    ["Software Engineer III", "senior"],
    ["SDE 3", "senior"],
    ["SDE-III", "senior"],
    ["Senior Member of Technical Staff", "senior"],
    ["Associate Principal Engineer", "senior"],
    // Internships
    ["Software Engineer Intern (2027) - Austin, TX", "intern"],
    ["Backend Engineering Intern", "intern"],
    ["Associate Software Development Engineer (SDE) Intern", "intern"],
    ["Software Engineer (CPD) - Winter Intern", "intern"],
    // Not stated
    ["Software Engineer", "unstated"],
    ["Software Engineer, Backend", "unstated"],
    ["Member of Technical Staff", "unstated"], // OpenAI's generic title: "staff" here isn't a level
    ["Frontend Engineer - iOS", "unstated"], // "- i" starts a word, not a level
    ["Software Engineer - Identity", "unstated"],
    ["Software Engineer, Video", "unstated"],
    ["Software Engineer Intern (2027)", "intern"],
    ["Internal Tools Engineer", "unstated"], // "Internal" is not "intern"
  ])("%j -> %s", (title, expected) => {
    expect(level(title)).toBe(expected);
  });

  it("explains itself with the words it matched", () => {
    expect(classifyLevel({ title: "Sr. Software Engineer", descriptionText: null, employmentType: null })).toEqual({
      fit: "senior",
      reason: 'Title says "Sr"',
    });
    expect(classifyLevel({ title: "SDE-1", descriptionText: null, employmentType: null }).reason).toBe(
      'Title says "SDE-1"',
    );
  });

  it("treats a structured internship as an internship", () => {
    expect(classifyLevel({ title: "Software Engineer", descriptionText: null, employmentType: "internship" })).toEqual({
      fit: "intern",
      reason: "Listed as an internship",
    });
  });
});

/** Real requirement lines from job descriptions on the seeded boards. */
describe("classifyLevel from the years of experience asked for", () => {
  it.each<[string, LevelFit]>([
    ["To be successful in this role you will: Have 0 to 2 years of relevant experience", "fits"],
    ["• 2–12+ years of industry software engineering experience (does not include internships)", "fits"],
    ["• 3-4 years of experience building or operating large systems", "stretch"],
    ["• 3+ years of Android development experience using Kotlin.", "stretch"],
    ["• 4+ years of experience in QA Automation", "stretch"],
    ["• 7+ years of experience in delivering, extending, and maintaining large-scale systems", "senior"],
    ["• At least 5 years of experience building large-scale systems", "senior"],
    ["Experience: 2-4 years", "fits"], // "experience" before the number
    ["Minimum 3 yrs exp in Java", "stretch"],
    ["0-6 months of experience with React", "fits"],
    ["1.5 years of experience", "fits"],
    // Requirements that don't say "experience" (Sarvam, Cloudflare, Canonical), found by auditing all jobs
    ["What We're Looking For\n• 3–6 years in frontend engineering with shipped products", "stretch"],
    ["• 5+ years building infrastructure or platform software", "senior"],
    ["• 1-3 years in security engineering, automation/DevOps", "fits"],
    ["• 3 to 6 yrs as an FDE, Solutions or Customer Engineer", "stretch"],
    ["or Cloud Operations engineer (at least 8 years)", "senior"],
    ["• 4+ years in QA automation, plus hands-on manual testing", "stretch"],
    // Several numbers: the lowest wins, so a job is hidden only when every mention is 5+ (recall first)
    ["5+ years of experience in backend development. 2+ years of experience with Kafka.", "fits"],
    ["8+ years of experience. 6+ years of experience leading teams.", "senior"],
    // Not about the candidate's experience
    ["We were founded 10 years ago and serve 300 customers.", "unstated"],
    ["Our team has 50+ years of combined experience.", "unstated"], // over 25 is never a requirement
    ["Join our 2027 cohort.", "unstated"],
    ["• Vesting: 4 years total, with a 1-year cliff", "unstated"],
    ["Newsweek has earned audience trust for more than 90 years.", "unstated"],
    // Canonical's boilerplate, on hundreds of its jobs: a product promise, not a requirement
    ["deployed in diverse configurations – with up to 15 years of security and maintenance commitments", "unstated"],
    ["We have grown 10x over the past 3 years of building", "unstated"],
    // ...but the requirement in the same description still counts
    ["up to 15 years of security maintenance. You have 2+ years of experience with C.", "fits"],
  ])("%j -> %s", (description, expected) => {
    expect(level("Software Engineer", description)).toBe(expected);
  });

  it("lets the title win over the description", () => {
    expect(level("Senior Software Engineer", "2+ years of experience with Go")).toBe("senior");
    expect(level("Software Engineer II", "0-2 years of experience")).toBe("stretch");
    expect(level("SDE I", "5+ years of experience")).toBe("fits");
  });

  it("quotes the requirement on one line, even when the source wraps it", () => {
    expect(
      classifyLevel({
        title: "Cloud Security Engineer",
        descriptionText: "• 2\nyears of experience",
        employmentType: null,
      }).reason,
    ).toBe('Asks for "2 years"');
  });

  it("quotes the requirement it used", () => {
    expect(
      classifyLevel({
        title: "Software Engineer",
        descriptionText: "Have 0 to 2 years of experience",
        employmentType: null,
      }).reason,
    ).toBe('Asks for "0 to 2 years"');
  });

  it("says so when nothing states a level", () => {
    expect(
      classifyLevel({ title: "Software Engineer", descriptionText: "Build things.", employmentType: null }),
    ).toEqual({
      fit: "unstated",
      reason: "No level in the title or description",
    });
  });
});

describe("experienceYears", () => {
  it("returns the lowest requirement and the text it came from", () => {
    expect(experienceYears("3-5 years of experience; 1+ years of experience with Rust")).toEqual({
      years: 1,
      text: "1+ years",
    });
    expect(experienceYears("no numbers here")).toBeNull();
  });
});
