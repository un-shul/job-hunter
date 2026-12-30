import { describe, expect, it } from "vitest";
import { classifyRole, isAiTrainingGig, TARGET_ROLE_FAMILIES, type RoleFamily } from "./roles";

/** Real titles from the 63 seeded boards and Himalayas, 2026-11-29/30. */
describe("classifyRole", () => {
  it.each<[string, RoleFamily]>([
    // General software engineering
    ["Software Engineer", "general"],
    ["Software Engineer, Payments", "general"],
    ["Software Engineer, Sustaining Engineering", "general"],
    ["SDE I", "general"],
    ["SDE-1", "general"],
    ["SDE 2 Infra", "general"],
    ["Associate SDE- Pune", "general"],
    ["Member of Technical Staff", "general"],
    ["Staff, Software Engineer (L4)", "general"], // the role comes after the first separator
    ["2027 - Software Engineer Intern, Dublin - 6 Month Internship", "general"],
    ["Systems PhD - Software Engineer", "general"],
    ["Systems Engineer, DNS", "general"], // Cloudflare's (and TCS's) title for software engineers
    ["Graduate Software Engineer, Open Source and Linux, Canonical Ubuntu", "general"],
    ["Founding Engineer", "general"],
    ["Staff Engineer", "general"],
    ["Engineering Manager", "general"],
    ["Software Developer | Cellexia Labs", "general"],
    ["Software Maintenance Engineer", "general"], // "maintenance engineer" is facilities, unless it's software
    // A team name doesn't make a software engineer a security, DevOps or systems engineer...
    ["Software Engineer - IAM", "general"],
    ["Software Engineer, Security Platform", "general"],
    ["Software Engineer (Infrastructure)", "general"],
    ["Software Engineer - Ubuntu Server Certification", "general"],
    // ...but it does say what kind of software they build
    ["Software Engineer I - Backend  (Kirana Club)", "backend"],
    ["SDE II - AI", "data_ml"],
    ["Software Engineer - Data Infrastructure - Kafka", "data_ml"],
    ["Systems Engineer (Data Intelligence & Analytics Team)", "data_ml"],
    ["Systems Engineer - Data Security", "general"], // "Data" in a team name isn't data engineering
    ["Systems Engineer - Network Data Plane Software", "general"],
    ["Software Engineer, Mobile SDK", "mobile"],
    ["Systems Engineer - iOS", "mobile"],
    ["Software Engineer - Solutions Engineering", "solutions"],
    ["Software Engineer - L3 Support", "solutions"],
    ["Founding Engineer (Native Mobile & Full Stack)", "fullstack"], // a target family wins a tie
    ["Member Technical Staff - Applied AI Engineer (US Timing)", "data_ml"],
    // Backend
    ["Backend Developer", "backend"],
    ["Intermediate Backend Engineer , Security Factory", "backend"], // security is the team, not the role
    ["Java Developer", "backend"],
    ["Golang Engineer", "backend"],
    ["Python Software Engineer, Commercial Systems", "backend"],
    ["C, Golang Software Engineer working on dqlite, a Raft extension for SQLite", "backend"],
    ["Go (Golang) Software Engineer, Developer Tooling and Containers", "backend"],
    ["Distributed Systems Engineer", "backend"],
    ["Microservices Engineer", "backend"],
    ["Staff / Sr. Staff, Backend Engineer - Backend Systems Engineer", "backend"],
    ["Software Engineer - Cross-platform C++ - Multipass", "backend"],
    // A tool a software engineer uses doesn't make them DevOps
    ["Python and Kubernetes Software Engineer - Data, Workflows, AI/ML & Analytics", "backend"],
    // Frontend and full stack
    ["Frontend Engineer (React / Next.js)", "frontend"],
    ["Web Developer", "frontend"],
    ["Web Engineer - JS, TS, Flutter", "frontend"],
    ["Full Stack Engineer", "fullstack"],
    ["Fullstack Engineer", "fullstack"],
    ["Full-Stack Engineer (Node.js + React/Next.js)", "fullstack"],
    ["Junior Full-Stack Developer (AI & API Integration)", "fullstack"],
    // Data, ML and AI
    ["Machine Learning Engineer", "data_ml"],
    ["Principal, Machine Learning Engineer (L5)", "data_ml"],
    ["Data Engineer II", "data_ml"],
    ["Data Engineer (SDE 2)", "data_ml"],
    ["AI Engineer", "data_ml"],
    ["AI Platform Engineer", "data_ml"],
    ["ML Ops Engineer, Chanakya", "data_ml"],
    ["Deep Learning Research Engineer", "data_ml"],
    ["Data Scientist - Evaluations, Chanakya", "data_ml"],
    ["Customer Data engineer", "data_ml"],
    ["fraud analytics engineer", "data_ml"],
    ["AI Native Builder - Frontend", "data_ml"],
    // Mobile
    ["Android Developer (Contract)", "mobile"],
    ["Flutter Developer", "mobile"],
    ["Mobile Engineer - React Native (100% Remote)", "mobile"],
    // DevOps, SRE, platform and infrastructure
    ["Site Reliability Engineer", "devops"],
    ["DevOps Engineer II", "devops"],
    ["Platform Engineer - AI Infrastructure", "devops"],
    ["Infrastructure Engineer", "devops"],
    ["Database Reliability Engineer", "devops"],
    ["Network Operations Engineer", "devops"],
    ["Release Engineer", "devops"],
    ["Production Engineer (SRE/Dev - Python)", "devops"],
    ["Data Center Operations Engineer", "devops"],
    ["Containerization & Virtualisation Engineer", "devops"],
    // QA and SDET
    ["Software Development Engineer in Test II", "qa"],
    ["Software Development Test Engineer - II", "qa"],
    ["Automation QA Engineer (QVAC) (100% remote)", "qa"],
    ["Quality Assurance Engineer", "qa"],
    ["Ubuntu Linux Kernel Test Engineer", "qa"],
    // Systems, Linux, embedded
    ["Linux Kernel Engineer", "systems"],
    ["Junior Ubuntu Software Engineer", "systems"],
    ["Ubuntu Core Software Engineer", "systems"],
    ["Embedded & Desktop Linux Systems Engineer - Optimisation", "systems"],
    ["System Software Engineer - GCC/LLVM compiler, tooling, and ecosystem", "systems"],
    ["Performance Engineer, Kernel and Memory", "systems"],
    ["Linux Platform Integration - Ubuntu Systems Senior Engineer", "systems"],
    ["Open Source Networking Software Engineer - ToR Switch / SmartNIC / DPU", "systems"],
    // Security
    ["Security Engineer 2", "security"],
    ["Product Security Engineer", "security"],
    ["Cloud Security Engineer", "security"],
    ["Security Software Engineer", "security"],
    ["Vulnerability Defense Software Engineer, Cloudforce One", "security"],
    ["AI Security Research & Red Team Engineer", "security"],
    ["DevSecOps Engineer II", "security"],
    ["Incident Response Engineer, SIRT", "security"],
    ["Response Engineer (Application & Network Security)", "security"],
    // Support, sales and solutions
    ["Solutions Engineer", "solutions"],
    ["Sales Engineer - Seattle", "solutions"],
    ["Technical Support Engineer", "solutions"],
    ["Forward Deployed Engineer", "solutions"],
    ["Customer Success Engineer - II", "solutions"],
    ["Presales Customer Engineer", "solutions"],
    ["Customer Reliability Engineer", "solutions"],
    ["Postgres Deployment Engineer", "solutions"],
    ["Developer Relations Engineer", "solutions"],
    ["Technical Services Engineer (Weekend working)", "solutions"],
    ["Content Engineer, Developer Relations", "solutions"], // the role doesn't say, the rest of the title does
    // Everything else
    ["UX Designer - Developer experience", "other"],
    ["Usability Engineer - User Science", "other"],
    ["Executive Assistant - Developer Platform", "other"], // the role is the assistant, not the platform
    ["Hardware Systems Engineer, AI Hardware", "other"],
    ["Mechanical Design Engineer", "other"],
    ["Account Executive", "other"],
    ["Lead Database Administrator", "other"],
    ["Java Coding Specialist - Freelance AI Trainer Project", "other"],
    ["Join Our Engineering Talent Community", "other"],
    ["Technical Writer", "other"],
    // Not engineers, though they mention data or AI (found by auditing the real list, 2026-11-30)
    ["Data Analyst", "other"],
    ["AI Data Analyst", "other"],
    ["Talent Scientist", "other"],
    ["AI Tool Admin", "other"],
    ["Product Management - AI Payments", "other"],
    ["Product Analytics - UPI Product | Experience : 3-5 yrs", "other"],
    ["Strategy and Analytics Business Partner", "other"],
    // Engineer-titled but impossible to place: kept visible by default (ADR 0004: unknown never hides)
    ["Multigres Engineer", "unclear"],
    ["Business System Engineer", "unclear"],
    ["Applications Engineer 2", "unclear"],
  ])("%j -> %s", (title, expected) => {
    expect(classifyRole(title)).toBe(expected);
  });

  // Real listings from Himalayas, 2026-12-30: AI-training gig work on data-labelling platforms, not jobs.
  it.each<[string, string]>([
    ["Software Engineer, Aerospace (AI Task Creation)", "G2i Inc."],
    ["AI Developer - Fully Remote | Up to $140/hr", "Mercor"],
    ["Backend Developer - Fully Remote | Upto $85/hr", "Mercor"],
    ["Frontend Engineer", "micro1"],
    ["TypeScript Engineer", "SME Careers"],
    ["Software Engineer - Project Creation", "Alignerr"],
    ["C Engineer - Codebase Specialist", "Some New Platform"], // by title, whoever posts it
  ])("%j at %j is an AI-training gig", (title, company) => {
    expect(isAiTrainingGig(title, company)).toBe(true);
  });

  it.each<[string, string]>([
    ["Software Development Engineer 2", "Sarvam AI"],
    ["Applied AI Engineer - AI Finance Agent", "Bjak"],
    ["Frontend Engineer", "Rezifi"],
  ])("%j at %j is a real job", (title, company) => {
    expect(isAiTrainingGig(title, company)).toBe(false);
  });

  it("targets general, backend, frontend, full-stack and data/ML/AI roles, plus unplaceable engineering titles", () => {
    expect(TARGET_ROLE_FAMILIES).toEqual(["general", "backend", "frontend", "fullstack", "data_ml", "unclear"]);
  });
});
