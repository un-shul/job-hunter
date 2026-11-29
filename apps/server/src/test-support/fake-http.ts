import { HttpStatusError, type HttpPort, type HttpResponse } from "@jobhunter/core";

/** What a route returns: a body (200), a page served from a different final URL, or an error to throw. */
export type FakeRoute = string | { finalUrl: string; body: string } | Error;

/**
 * An in-memory HttpPort for service tests. HttpPort is the real seam between services and the network,
 * so faking it here is legitimate. Unknown URLs answer 404, the way the ATS APIs do.
 */
export function createFakeHttp(routes: Record<string, FakeRoute>): HttpPort & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    get(url) {
      calls.push(url);
      const route = routes[url];
      if (route === undefined) return Promise.reject(new HttpStatusError("HTTP 404", url, 404));
      if (route instanceof Error) return Promise.reject(route);
      const response: HttpResponse =
        typeof route === "string"
          ? { status: 200, url, headers: {}, body: route }
          : { status: 200, url: route.finalUrl, headers: {}, body: route.body };
      return Promise.resolve(response);
    },
  };
}
