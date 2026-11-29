import { describe, expect, it } from "vitest";
import { normalizeCompanyName } from "./company-name";

describe("normalizeCompanyName", () => {
  it.each([
    ["Stripe, Inc.", "stripe"],
    ["  Meesho  ", "meesho"],
    ["PhonePe Private Ltd", "phonepe"],
    ["Zoho Corporation Pvt. Ltd.", "zoho"],
    ["InMobi Pte. Ltd.", "inmobi"],
    ["Razorpay Software Private Limited", "razorpay software"], // descriptors are kept on purpose
    ["The Walt Disney Company", "walt disney"],
    ["AT&T", "at and t"],
    ["Société Générale", "societe generale"],
    ["Ather Energy", "ather energy"],
    ["Coinbase", "coinbase"], // "co" is removed only as a whole trailing word
    ["Co", "co"], // never remove the last remaining word
    ["The", "the"],
    ["CRED (Dreamplug Technologies)", "cred dreamplug technologies"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeCompanyName(input)).toBe(expected);
  });

  it("is idempotent", () => {
    for (const name of ["Stripe, Inc.", "Zoho Corporation Pvt. Ltd.", "AT&T"]) {
      const once = normalizeCompanyName(name);
      expect(normalizeCompanyName(once)).toBe(once);
    }
  });
});
