import { BoardOwnershipConflictError, normalizeCompanyName } from "@jobhunter/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestSchema, type TestSchema } from "../../test-support/database";
import { createRegistryRepository, type RegistryRepository } from "./registry.repository";

describe("registry repository", () => {
  let schema: TestSchema;
  let repo: RegistryRepository;

  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
    repo = createRegistryRepository(schema.db);
  });
  afterAll(async () => {
    await schema.drop();
  });

  const company = (name: string, extra: Partial<Parameters<RegistryRepository["upsertCompany"]>[0]> = {}) =>
    repo.upsertCompany({ name, normalizedName: normalizeCompanyName(name), ...extra });

  it("treats differently written names of one company as the same company", async () => {
    const a = await company("Stripe, Inc.", { segment: "mnc_india" });
    const b = await company("stripe");
    expect(b.id).toBe(a.id);
    expect(b.name).toBe("Stripe, Inc."); // the original display name is kept
  });

  it("never erases fields on re-upsert when they aren't provided", async () => {
    await company("Razorpay", { careersUrl: "https://razorpay.com/jobs/", segment: "indian", priority: "high" });
    const again = await company("Razorpay");
    expect(again).toMatchObject({ careers_url: "https://razorpay.com/jobs/", segment: "indian", priority: "high" });

    const updated = await company("Razorpay", { careersUrl: "https://razorpay.com/careers/" });
    expect(updated.careers_url).toBe("https://razorpay.com/careers/");
    expect(updated.segment).toBe("indian");
  });

  it("upserts boards idempotently", async () => {
    const c = await company("Meesho");
    const input = {
      companyId: c.id,
      provider: "lever",
      boardKey: "meesho",
      region: "global" as const,
      detectedFrom: "seed",
    };
    const first = await repo.upsertBoard(input);
    const second = await repo.upsertBoard(input);
    expect(second.id).toBe(first.id);
  });

  it("refuses to attach a board that belongs to another company", async () => {
    const cred = await company("CRED");
    const other = await company("Some Other Co");
    const board = { provider: "lever", boardKey: "cred", region: "global" as const, detectedFrom: "seed" };
    await repo.upsertBoard({ ...board, companyId: cred.id });
    await expect(repo.upsertBoard({ ...board, companyId: other.id })).rejects.toBeInstanceOf(
      BoardOwnershipConflictError,
    );
  });

  it("keeps the same board key in different regions apart", async () => {
    const c = await company("Groww");
    const base = { companyId: c.id, provider: "greenhouse", boardKey: "groww", detectedFrom: "seed" };
    const global = await repo.upsertBoard({ ...base, region: "global" });
    const eu = await repo.upsertBoard({ ...base, region: "eu" });
    expect(eu.id).not.toBe(global.id);
  });

  it("lists companies with their boards, and records verification", async () => {
    const c = await company("Zeta");
    const board = await repo.upsertBoard({
      companyId: c.id,
      provider: "lever",
      boardKey: "zeta",
      region: "global",
      detectedFrom: "https://www.zeta.tech/careers",
    });
    const at = new Date("2026-11-29T10:00:00Z");
    await repo.markBoardVerified(board.id, at);

    const zeta = (await repo.listCompaniesWithBoards()).find((x) => x.id === c.id);
    expect(zeta?.boards).toHaveLength(1);
    expect(zeta?.boards[0]).toMatchObject({ provider: "lever", board_key: "zeta", health: "ok", verified_at: at });
  });

  it("deletes a company's boards with it", async () => {
    const c = await company("Temporary Co Ltd");
    await repo.upsertBoard({
      companyId: c.id,
      provider: "ashby",
      boardKey: "tempco",
      region: "global",
      detectedFrom: "x",
    });
    await schema.db.deleteFrom("company").where("id", "=", c.id).execute();
    const left = await schema.db.selectFrom("ats_board").select("id").where("board_key", "=", "tempco").execute();
    expect(left).toEqual([]);
  });
});
