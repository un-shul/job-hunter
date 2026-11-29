import { describe, expect, it } from "vitest";
import { isEngineeringTitle } from "./roles";

/** Real titles from the boards polled so far (Razorpay, Meesho, Zeta, Paytm, Atlan, Himalayas). */
describe("isEngineeringTitle", () => {
  it.each([
    "Software Engineer I - Backend  (Kirana Club)",
    "Frontend Engineer",
    "Site Reliability Engineer- II",
    "DevSecOps Engineer II",
    "Member of Technical Staff",
    "SDE-1",
    "Senior Software Engineer (India)",
    "Java Coding Specialist - Freelance AI Trainer Project",
  ])("keeps %j", (title) => {
    expect(isEngineeringTitle(title)).toBe(true);
  });

  it.each([
    "Analyst, Banking Alliances",
    "Cluster Manager, Enterprise Sales - Bank & Direct",
    "Communication Designer",
    "Associate Director - Legal",
  ])("treats %j as non-engineering", (title) => {
    expect(isEngineeringTitle(title)).toBe(false);
  });

  it("documents a known miss: acceptable for a visible toggle, and Phase 2 role families fix it", () => {
    expect(isEngineeringTitle("Lead Database Administrator")).toBe(false);
  });
});
