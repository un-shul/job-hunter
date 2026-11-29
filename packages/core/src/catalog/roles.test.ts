import { describe, expect, it } from "vitest";
import { classifyRole, type RoleFamily } from "./roles";

/** Real titles from the seeded boards and Himalayas, 2026-11-29. */
describe("classifyRole", () => {
  it.each<[string, RoleFamily]>([
    // Software engineering
    ["Software Engineer I - Backend  (Kirana Club)", "software"],
    ["Frontend Engineer", "software"],
    ["Site Reliability Engineer- II", "software"],
    ["DevSecOps Engineer II", "software"],
    ["Member of Technical Staff", "software"],
    ["SDE-1", "software"],
    ["Senior Software Engineer (India)", "software"],
    ["Customer Data engineer", "software"], // a data engineer, not a customer-facing role
    ["Forward Deployed Engineer", "software"],
    ["Engineering Manager", "software"],
    ["Software Development Engineer in Test II", "software"],
    ["Machine Learning Engineer II - Backend", "software"],
    // Found by auditing all 9,787 stored jobs
    ["SDE2 - API Platform", "software"],
    ["Software Maintenance Engineer", "software"],
    ["Software Engineer - Solutions Engineering", "software"], // says "Software Engineer": software wins
    // Engineer-titled, but support, sales or solutions
    ["Presales Customer Engineer", "adjacent"],
    ["Sales Engineer - Seattle", "adjacent"],
    ["Technical Support Engineer", "adjacent"],
    ["Technical Product Support Engineer - Mobile Apps & Cybersecurity (India)", "adjacent"],
    ["Escalation Engineer - Cloud", "adjacent"],
    ["Customer Success Engineer - II", "adjacent"],
    ["Personalized Support Engineer 2", "adjacent"],
    ["Solutions Architect", "adjacent"],
    ["Content Engineer, Developer Relations", "adjacent"],
    ["Field Engineer", "adjacent"],
    ["Software Support Engineer", "adjacent"],
    ["Embedded Devices Software Solution Sales - All Roles", "adjacent"],
    // Everything else
    ["Hardware Engineer", "other"],
    ["Hardware Systems Engineer, AI Hardware", "other"],
    ["Java Coding Specialist - Freelance AI Trainer Project", "other"], // gig work training AI models, not a job building software
    ["Coding Specialist (Fluent in Hindi) - AI Trainer", "other"],
    ["Join Our Engineering Talent Community", "other"], // a talent pool, not a job
    ["Mechanical Design Engineer", "other"],
    ["Analyst, Banking Alliances", "other"],
    ["Cluster Manager, Enterprise Sales - Bank & Direct", "other"],
    ["Communication Designer", "other"],
    ["Associate Director - Legal", "other"],
    ["Lead Database Administrator", "other"], // database administration isn't software development
  ])("%j -> %s", (title, expected) => {
    expect(classifyRole(title)).toBe(expected);
  });
});
