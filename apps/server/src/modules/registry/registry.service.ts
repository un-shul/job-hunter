import {
  AtsProviderSchema,
  blindSpotReason,
  BlockedError,
  BoardOwnershipConflictError,
  boardProbeUrl,
  detectFromHtml,
  detectFromUrl,
  HttpError,
  HttpStatusError,
  isPollable,
  normalizeCompanyName,
  parseBoardProbe,
  type AddCompanyRequest,
  type AddCompanyResponse,
  type BoardRegistration,
  type CompanySummary,
  type DetectedBoard,
  type HttpPort,
  type PollableProvider,
  type SeedCompany,
  type SeedImportResult,
} from "@jobhunter/core";
import { ZodError } from "zod";
import type { BoardRow, CompanyRow, RegistryRepository } from "./registry.repository";

export interface RegistryServiceDeps {
  repository: RegistryRepository;
  http: HttpPort;
  now: () => Date;
}

/**
 * Companies and their boards. A board enters the registry only after the provider's live public API
 * confirms it exists. Detection proposes; verification decides.
 */
export function createRegistryService({ repository, http, now }: RegistryServiceDeps) {
  async function detect(careersUrl: URL): Promise<{ candidates: DetectedBoard[]; pageError: string | null }> {
    const direct = detectFromUrl(careersUrl);
    if (direct) {
      const { provider, boardKey, region } = direct;
      return { candidates: [{ provider, boardKey, region, evidence: careersUrl.href }], pageError: null };
    }
    try {
      const page = await http.get(careersUrl.href, { accept: "text/html,application/xhtml+xml" });
      return { candidates: detectFromHtml(new URL(page.url), page.body), pageError: null };
    } catch (err) {
      if (err instanceof HttpError) return { candidates: [], pageError: describePageError(err) };
      throw err;
    }
  }

  async function register(company: CompanyRow, candidate: DetectedBoard): Promise<BoardRegistration> {
    const result = (
      outcome: BoardRegistration["outcome"],
      extra: Partial<BoardRegistration> = {},
    ): BoardRegistration => ({
      provider: candidate.provider,
      boardKey: candidate.boardKey,
      region: candidate.region,
      evidence: candidate.evidence,
      jobCount: null,
      message: null,
      outcome,
      ...extra,
    });
    const save = (region: BoardRow["region"] = candidate.region) =>
      repository.upsertBoard({
        companyId: company.id,
        provider: candidate.provider,
        boardKey: candidate.boardKey,
        region,
        detectedFrom: candidate.evidence,
      });

    const existing = await repository.findBoard(candidate.provider, candidate.boardKey, candidate.region);
    if (existing && existing.company_id !== company.id) {
      const conflict = new BoardOwnershipConflictError(
        candidate.provider,
        candidate.boardKey,
        existing.company_id,
        company.id,
      );
      return result("owned_by_other_company", { message: conflict.message });
    }

    if (!isPollable(candidate.provider)) {
      await save();
      return result("not_pollable", { message: blindSpotReason(candidate.provider) });
    }

    // Lever runs separate global and EU instances. A board that 404s globally may live on the EU one.
    const regions: BoardRow["region"][] =
      candidate.provider === "lever" && candidate.region === "global" ? ["global", "eu"] : [candidate.region];
    try {
      for (const region of regions) {
        const target = { provider: candidate.provider, boardKey: candidate.boardKey, region };
        try {
          const probe = await http.get(boardProbeUrl(target));
          const { jobCount } = parseBoardProbe(candidate.provider, probe.body);
          const board = await save(region);
          await repository.markBoardVerified(board.id, now());
          return result("verified", { region, jobCount });
        } catch (err) {
          if (err instanceof HttpStatusError && err.status === 404) continue; // not in this region
          throw err;
        }
      }
      return result("not_found", {
        message: "The provider's public API has no board with this key, so it was not saved",
      });
    } catch (err) {
      if (err instanceof BlockedError) {
        const board = await save();
        await repository.setBoardHealth(board.id, "blocked", now());
        return result("blocked", { message: err.message });
      }
      if (err instanceof HttpError || err instanceof ZodError || err instanceof SyntaxError) {
        await save(); // kept unverified (health "unknown"), so it can be retried later
        const message = err instanceof HttpError ? err.message : "Unexpected response from the provider's API";
        return result("unreachable", { message });
      }
      throw err; // a programming error: let it surface
    }
  }

  return {
    async addCompany(input: AddCompanyRequest): Promise<AddCompanyResponse> {
      const careersUrl = new URL(input.careersUrl);
      const company = await repository.upsertCompany({
        name: input.name,
        normalizedName: normalizeCompanyName(input.name),
        careersUrl: careersUrl.href,
        ...(input.segment && { segment: input.segment }),
        ...(input.priority && { priority: input.priority }),
      });

      const { candidates, pageError } = await detect(careersUrl);
      const boards: BoardRegistration[] = [];
      for (const candidate of candidates) {
        boards.push(await register(company, candidate)); // sequential: one host at a time, politely
      }

      const summary = (await this.listCompanies()).find((c) => c.id === company.id);
      if (!summary) throw new Error(`Company ${company.id} vanished while being added`);
      // Seen live: Atlan, Swiggy and Stripe load their job links with JavaScript, which we deliberately don't run.
      const hint =
        candidates.length === 0 && pageError === null
          ? "No ATS board was found in this page's HTML. Many careers pages load jobs with JavaScript, which we don't run. Paste a link to one of the company's job postings, or its ATS board, instead."
          : null;
      return { company: summary, boards, pageError, hint };
    },

    /**
     * Import the seed list, one company at a time, through addCompany: every board is verified live,
     * and a failure on one company never stops the rest.
     */
    async importSeed(companies: SeedCompany[]): Promise<SeedImportResult[]> {
      const results: SeedImportResult[] = [];
      for (const c of companies) {
        try {
          const added = await this.addCompany({
            name: c.name,
            careersUrl: c.boardUrl,
            segment: c.segment,
            ...(c.priority && { priority: c.priority }),
          });
          results.push({
            name: c.name,
            boards: added.boards.map((b) => ({
              provider: b.provider,
              boardKey: b.boardKey,
              outcome: b.outcome,
              jobCount: b.jobCount,
            })),
            note: added.pageError ?? added.hint ?? added.boards.find((b) => b.message)?.message ?? null,
          });
        } catch (err) {
          results.push({
            name: c.name,
            boards: [],
            note: `Failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
      }
      return results;
    },

    async listCompanies(): Promise<CompanySummary[]> {
      const rows = await repository.listCompaniesWithBoards();
      return rows.map((c) => ({
        id: c.id,
        name: c.name,
        careersUrl: c.careers_url,
        segment: c.segment,
        priority: c.priority,
        boards: c.boards.map((b) => {
          const provider = AtsProviderSchema.parse(b.provider);
          return {
            provider,
            boardKey: b.board_key,
            region: b.region,
            health: b.health,
            verifiedAt: b.verified_at?.toISOString() ?? null,
            pollable: isPollable(provider),
          };
        }),
      }));
    },

    /** Verified boards we can poll. The catalog turns each one into a poll target. */
    async listPollableBoards(): Promise<PollableBoardInfo[]> {
      const rows = await repository.listHealthyBoardsWithCompany();
      return rows.flatMap((b) => {
        const provider = AtsProviderSchema.parse(b.provider);
        if (!isPollable(provider)) return [];
        return [
          {
            boardId: b.id,
            companyId: b.company_id,
            companyName: b.company_name,
            priority: b.company_priority,
            provider,
            boardKey: b.board_key,
            region: b.region,
          },
        ];
      });
    },

    /** A registry company with this name, by the conservative registry key (legal suffixes only). */
    async findCompanyByName(name: string): Promise<{ companyId: number; companyName: string } | null> {
      const row = await repository.findCompanyByNormalizedName(normalizeCompanyName(name));
      return row ? { companyId: row.id, companyName: row.name } : null;
    },

    /** What ingestion needs to know about a board's company. */
    async boardContext(boardId: number): Promise<{ companyId: number; companyName: string } | null> {
      const board = await repository.getBoardWithCompany(boardId);
      return board ? { companyId: board.company_id, companyName: board.company_name } : null;
    },

    /** Polling learned something about a board: it answered (ok), it's gone (404) or it blocks us. */
    async recordBoardHealth(boardId: number, health: "ok" | "gone" | "blocked"): Promise<void> {
      await repository.setBoardHealth(boardId, health, now());
    },
  };
}

export type RegistryService = ReturnType<typeof createRegistryService>;

export interface PollableBoardInfo {
  boardId: number;
  companyId: number;
  companyName: string;
  priority: "normal" | "high";
  provider: PollableProvider;
  boardKey: string;
  region: "global" | "eu";
}

function describePageError(err: HttpError): string {
  if (err instanceof BlockedError) {
    const why =
      err.reason === "robots"
        ? "disallows automated access in robots.txt"
        : err.reason === "challenge"
          ? "is behind a bot challenge"
          : `refused the request${err.status ? ` (HTTP ${err.status})` : ""}`;
    return `The careers page ${why}. Paste the ATS board URL or a single job URL instead.`;
  }
  if (err instanceof HttpStatusError) return `The careers page returned HTTP ${err.status}.`;
  return `The careers page couldn't be fetched right now: ${err.message}`;
}
