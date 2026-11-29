import { BoardOwnershipConflictError } from "@jobhunter/core";
import type { Selectable } from "kysely";
import type { Db } from "../../platform/db/database";
import type { AtsBoardTable, BoardHealth, CompanyTable } from "../../platform/db/schema";

export type CompanyRow = Selectable<CompanyTable>;
export type BoardRow = Selectable<AtsBoardTable>;

export interface CompanyInput {
  name: string;
  normalizedName: string;
  careersUrl?: string;
  domains?: string[];
  segment?: CompanyRow["segment"];
  priority?: CompanyRow["priority"];
}

export interface BoardInput {
  companyId: number;
  provider: string;
  boardKey: string;
  region: BoardRow["region"];
  detectedFrom: string;
}

export function createRegistryRepository(db: Db) {
  return {
    /**
     * Insert, or update the existing company with the same normalized name.
     * Only fields that are provided are updated, so re-seeding never erases something set earlier.
     */
    async upsertCompany(input: CompanyInput): Promise<CompanyRow> {
      const provided = {
        ...(input.careersUrl !== undefined && { careers_url: input.careersUrl }),
        ...(input.domains !== undefined && { domains: input.domains }),
        ...(input.segment !== undefined && { segment: input.segment }),
        ...(input.priority !== undefined && { priority: input.priority }),
      };
      return db
        .insertInto("company")
        .values({ name: input.name, normalized_name: input.normalizedName, ...provided })
        .onConflict((oc) => oc.column("normalized_name").doUpdateSet({ ...provided, updated_at: new Date() }))
        .returningAll()
        .executeTakeFirstOrThrow();
    },

    async findCompanyByNormalizedName(normalizedName: string): Promise<CompanyRow | undefined> {
      return db.selectFrom("company").selectAll().where("normalized_name", "=", normalizedName).executeTakeFirst();
    },

    async getCompany(id: number): Promise<CompanyRow | undefined> {
      return db.selectFrom("company").selectAll().where("id", "=", id).executeTakeFirst();
    },

    async listCompaniesWithBoards(): Promise<Array<CompanyRow & { boards: BoardRow[] }>> {
      const [companies, boards] = await Promise.all([
        db.selectFrom("company").selectAll().orderBy("name").execute(),
        db.selectFrom("ats_board").selectAll().orderBy("id").execute(),
      ]);
      return companies.map((c) => ({ ...c, boards: boards.filter((b) => b.company_id === c.id) }));
    },

    async findBoard(provider: string, boardKey: string, region: BoardRow["region"]): Promise<BoardRow | undefined> {
      return db
        .selectFrom("ats_board")
        .selectAll()
        .where("provider", "=", provider)
        .where("board_key", "=", boardKey)
        .where("region", "=", region)
        .executeTakeFirst();
    },

    /** Idempotent. Throws BoardOwnershipConflictError if the board is already registered to another company. */
    async upsertBoard(input: BoardInput): Promise<BoardRow> {
      const inserted = await db
        .insertInto("ats_board")
        .values({
          company_id: input.companyId,
          provider: input.provider,
          board_key: input.boardKey,
          region: input.region,
          detected_from: input.detectedFrom,
        })
        .onConflict((oc) => oc.columns(["provider", "board_key", "region"]).doNothing())
        .returningAll()
        .executeTakeFirst();
      if (inserted) return inserted;

      const existing = await db
        .selectFrom("ats_board")
        .selectAll()
        .where("provider", "=", input.provider)
        .where("board_key", "=", input.boardKey)
        .where("region", "=", input.region)
        .executeTakeFirstOrThrow();
      if (existing.company_id !== input.companyId) {
        throw new BoardOwnershipConflictError(input.provider, input.boardKey, existing.company_id, input.companyId);
      }
      return existing;
    },

    /** Boards currently verified (health "ok"), for companies that aren't excluded. */
    async listHealthyBoardsWithCompany() {
      return db
        .selectFrom("ats_board as b")
        .innerJoin("company as c", "c.id", "b.company_id")
        .selectAll("b")
        .select(["c.name as company_name", "c.priority as company_priority"])
        .where("b.health", "=", "ok")
        .where("c.excluded", "=", false)
        .orderBy("b.id")
        .execute();
    },

    async getBoardWithCompany(boardId: number) {
      return db
        .selectFrom("ats_board as b")
        .innerJoin("company as c", "c.id", "b.company_id")
        .selectAll("b")
        .select(["c.name as company_name"])
        .where("b.id", "=", boardId)
        .executeTakeFirst();
    },

    async markBoardVerified(boardId: number, at: Date): Promise<void> {
      await db
        .updateTable("ats_board")
        .set({ verified_at: at, health: "ok", updated_at: at })
        .where("id", "=", boardId)
        .execute();
    },

    async setBoardHealth(boardId: number, health: BoardHealth, at: Date): Promise<void> {
      await db.updateTable("ats_board").set({ health, updated_at: at }).where("id", "=", boardId).execute();
    },
  };
}

export type RegistryRepository = ReturnType<typeof createRegistryRepository>;
