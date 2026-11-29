/** Anything with a zod-style `parse`. Keeps the web app independent of zod itself. */
export interface Parser<T> {
  parse(input: unknown): T;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** GET a JSON endpoint and validate the response against a shared contract from @jobhunter/core. */
export async function getJson<T>(path: string, contract: Parser<T>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { headers: { Accept: "application/json" }, ...(signal ? { signal } : {}) });
  if (!response.ok) {
    throw new ApiError(response.status, await errorMessage(response));
  }
  return contract.parse(await response.json());
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === "string") return body.error;
  } catch {
    // The body wasn't JSON; fall through to the status text.
  }
  return `${response.status} ${response.statusText}`;
}
