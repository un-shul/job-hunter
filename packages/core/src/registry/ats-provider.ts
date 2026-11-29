import { z } from "zod";

/** Applicant tracking systems and careers platforms we recognise, including ones we can't poll (blind spots). */
export const AtsProviderSchema = z.enum([
  "greenhouse",
  "lever",
  "ashby",
  "smartrecruiters",
  "workday",
  "workable",
  "recruitee",
  "personio",
  "teamtailor",
  "zoho_recruit",
  "turbohire",
  "eightfold",
  "icims",
  "avature",
  "rippling",
]);
export type AtsProvider = z.infer<typeof AtsProviderSchema>;
