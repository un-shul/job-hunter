/** A board belongs to exactly one company. Reassigning it silently would mix two companies' jobs. */
export class BoardOwnershipConflictError extends Error {
  constructor(
    readonly provider: string,
    readonly boardKey: string,
    readonly ownerCompanyId: number,
    readonly requestedCompanyId: number,
  ) {
    super(
      `Board ${provider}:${boardKey} already belongs to company ${ownerCompanyId}; refusing to attach it to ${requestedCompanyId}`,
    );
    this.name = "BoardOwnershipConflictError";
  }
}
