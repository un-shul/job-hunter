import { CompaniesPage } from "./features/companies/CompaniesPage";
import { JobDetailPage } from "./features/jobs/JobDetailPage";
import { JobsPage } from "./features/jobs/JobsPage";
import { SourcesPage } from "./features/sources/SourcesPage";
import { href, useRoute } from "./router";

export function App() {
  const route = useRoute();
  const nav = [
    { label: "Jobs", href: href.jobs, active: route.page === "jobs" || route.page === "job" },
    { label: "Companies", href: href.companies, active: route.page === "companies" },
    { label: "Sources", href: href.sources, active: route.page === "sources" },
  ];

  return (
    <div className="page">
      <header className="top">
        <a className="brand" href={href.jobs}>
          Job Hunter
        </a>
        <nav>
          {nav.map((n) => (
            <a key={n.label} href={n.href} className={n.active ? "active" : undefined}>
              {n.label}
            </a>
          ))}
        </nav>
      </header>
      <main>
        {route.page === "jobs" && <JobsPage />}
        {route.page === "job" && <JobDetailPage id={route.id} />}
        {route.page === "companies" && <CompaniesPage />}
        {route.page === "sources" && <SourcesPage />}
      </main>
    </div>
  );
}
