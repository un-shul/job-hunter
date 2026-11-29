import { useSyncExternalStore } from "react";

/** Hash routing: four pages don't justify a router dependency. "#/job/42" -> { page: "job", id: 42 }. */
export type Route = { page: "jobs" } | { page: "job"; id: number } | { page: "companies" } | { page: "sources" };

export function parseRoute(hash: string): Route {
  const [, page, id] = hash.replace(/^#/, "").split("/");
  if (page === "job" && id && /^\d+$/.test(id)) return { page: "job", id: Number(id) };
  if (page === "companies") return { page: "companies" };
  if (page === "sources") return { page: "sources" };
  return { page: "jobs" };
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, () => window.location.hash));
}

export const href = {
  jobs: "#/",
  job: (id: number) => `#/job/${id}`,
  companies: "#/companies",
  sources: "#/sources",
};
