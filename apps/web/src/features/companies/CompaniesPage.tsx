import {
  AddCompanyResponseSchema,
  CompanyListSchema,
  type AddCompanyResponse,
  type CompanySummary,
} from "@jobhunter/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { getJson, postJson } from "../../api/client";

const OUTCOME_TEXT: Record<AddCompanyResponse["boards"][number]["outcome"], string> = {
  verified: "verified with the live API",
  not_found: "not found by the provider (not saved)",
  blocked: "blocks automated access (saved as blocked)",
  unreachable: "temporarily unreachable (saved, will retry)",
  not_pollable: "recognised, but not pollable (blind spot)",
  owned_by_other_company: "already belongs to another company",
};

export function CompaniesPage() {
  const companies = useQuery({
    queryKey: ["companies"],
    queryFn: ({ signal }) => getJson("/api/companies", CompanyListSchema, signal),
  });

  return (
    <section>
      <AddCompanyForm />
      <h2>Tracked companies {companies.data && <span className="muted">({companies.data.companies.length})</span>}</h2>
      {companies.isError && <p className="status-bad">{companies.error.message}</p>}
      <table className="table">
        <thead>
          <tr>
            <th>Company</th>
            <th>Segment</th>
            <th>Boards</th>
          </tr>
        </thead>
        <tbody>
          {companies.data?.companies.map((c) => (
            <CompanyRow key={c.id} company={c} />
          ))}
        </tbody>
      </table>
    </section>
  );
}

function CompanyRow({ company }: { company: CompanySummary }) {
  const segment = { indian: "Indian", mnc_india: "MNC India", remote_first: "Remote-first" } as const;
  return (
    <tr>
      <td>{company.name}</td>
      <td className="muted">{company.segment ? segment[company.segment] : "—"}</td>
      <td>
        {company.boards.length === 0 && <span className="muted">No board (blind spot)</span>}
        {company.boards.map((b) => (
          <span key={`${b.provider}:${b.boardKey}`} className={`badge health-${b.pollable ? b.health : "blind"}`}>
            {b.provider}:{b.boardKey}
            {!b.pollable ? " · not pollable" : b.health !== "ok" ? ` · ${b.health}` : ""}
          </span>
        ))}
      </td>
    </tr>
  );
}

function AddCompanyForm() {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [careersUrl, setCareersUrl] = useState("");
  const add = useMutation({
    mutationFn: () => postJson("/api/companies", { name, careersUrl }, AddCompanyResponseSchema),
    onSuccess: () => client.invalidateQueries({ queryKey: ["companies"] }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate();
  };

  return (
    <form className="card add-company" onSubmit={submit}>
      <h2>Add a company</h2>
      <p className="muted small">
        Paste its careers page, ATS board (e.g. jobs.lever.co/cred) or any job link. The board is detected and verified
        against the provider's live API before it's saved.
      </p>
      <div className="row">
        <input placeholder="Company name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input
          placeholder="https://…"
          type="url"
          value={careersUrl}
          onChange={(e) => setCareersUrl(e.target.value)}
          required
        />
        <button type="submit" disabled={add.isPending}>
          {add.isPending ? "Checking…" : "Add"}
        </button>
      </div>
      {add.isError && <p className="status-bad">{add.error.message}</p>}
      {add.data && (
        <div className="result">
          {add.data.boards.map((b) => (
            <p key={`${b.provider}:${b.boardKey}`}>
              <strong>
                {b.provider}:{b.boardKey}
              </strong>{" "}
              — {OUTCOME_TEXT[b.outcome]}
              {b.jobCount !== null && ` (${b.jobCount} jobs)`}
              {b.message && <span className="muted small"> {b.message}</span>}
            </p>
          ))}
          {(add.data.pageError ?? add.data.hint) && <p className="note">{add.data.pageError ?? add.data.hint}</p>}
        </div>
      )}
    </form>
  );
}
