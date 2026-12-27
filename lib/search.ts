import type { SupabaseClient } from "@supabase/supabase-js";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { todayISO } from "@/lib/seasons";
import { statusLabel } from "@/lib/status";
import { one } from "@/lib/types";
import { escapeLike } from "@/lib/like";
import { boxTitle, isBox, type BoxKey, type SortDir } from "@/lib/board";

// Companies (any status) with all their applications; the latest season's one is shown
const SEARCH_SELECT =
  "id, name, announced, project, " +
  "applications!applications_company_fkey(id, application_deadline, applied, " +
  "season:seasons(title, start_date), processed:processed_applications(accepted))";

type One<T> = T | T[] | null;

type SearchRowRaw = {
  id: string;
  name: string;
  announced: boolean;
  project: boolean;
  applications: {
    id: string;
    application_deadline: string | null;
    applied: boolean;
    season: One<{ title: string; start_date: string }>;
    processed: One<{ accepted: boolean }>;
  }[];
};

export type SearchResult = {
  companyId: string;
  name: string;
  href: string; // latest application, or the company page if it has none
  seasonTitle: string | null;
  status: string | null; // null when the company has no application
  project: boolean;
};

// Filters for the "All companies" dropdown.
// Company-level: all / project / no application. Board boxes (one season, own sort): see lib/board.
export const COMPANY_FILTERS = ["all", "project", "no-application"] as const;
export type CompanyFilter = (typeof COMPANY_FILTERS)[number];
export type AllCompaniesFilter = CompanyFilter | BoxKey;

export const isCompanyFilter = (value: string): value is CompanyFilter =>
  (COMPANY_FILTERS as readonly string[]).includes(value);

export const readFilter = (value: string | undefined): AllCompaniesFilter =>
  value && (isCompanyFilter(value) || isBox(value)) ? value : "all";

export function filterLabel(filter: AllCompaniesFilter, t: Dictionary): string {
  if (isBox(filter)) return boxTitle(filter, t);
  return {
    all: t.search.filters.all,
    project: t.search.filters.project,
    "no-application": t.search.filters.noApplication,
  }[filter];
}

// Companies whose name contains `query` (case-insensitive; empty = all), A–Z, rows from..to
export async function searchCompanies(
  supabase: SupabaseClient,
  query: string,
  t: Dictionary,
  from: number,
  to: number,
  filter: CompanyFilter = "all",
): Promise<{ results: SearchResult[]; total: number }> {
  const q = query.trim();

  let request = supabase.from("companies").select(SEARCH_SELECT, { count: "exact" });
  if (q) request = request.ilike("name", `%${escapeLike(q)}%`); // empty search = every company
  switch (filter) {
    case "project":
      request = request.eq("project", true);
      break;
    case "no-application": // anti-join: keeps companies whose embedded applications list is empty
      request = request.is("applications", null);
      break;
  }
  const { data, count, error } = await request
    .order("name")
    .order("id")
    .range(from, to)
    .overrideTypes<SearchRowRaw[], { merge: false }>();
  if (error) throw new Error(error.message);

  const today = todayISO();
  const results = (data ?? []).map((c): SearchResult => {
    // Latest season first
    const latest = [...c.applications].sort((a, b) =>
      (one(b.season)?.start_date ?? "").localeCompare(one(a.season)?.start_date ?? ""),
    )[0];
    if (!latest) {
      return {
        companyId: c.id,
        name: c.name,
        href: `/home/companies/${c.id}`,
        seasonTitle: null,
        status: null,
        project: c.project,
      };
    }
    const accepted = one(latest.processed)?.accepted ?? null;
    return {
      companyId: c.id,
      name: c.name,
      href: `/home/${latest.id}/edit`,
      seasonTitle: one(latest.season)?.title ?? null,
      project: c.project,
      status: statusLabel(
        { accepted, applied: latest.applied, application_deadline: latest.application_deadline, announced: c.announced },
        today,
        t,
      ),
    };
  });

  return { results, total: count ?? 0 };
}

// /home/all-companies?q=&filter=&season=&dir=&page= (each left out when it is the default)
export function allCompaniesHref({
  q = "",
  filter = "all",
  season,
  dir = "desc",
  page = 1,
}: {
  q?: string;
  filter?: AllCompaniesFilter;
  season?: string; // board-box filters only
  dir?: SortDir; // board-box filters only
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (filter !== "all") params.set("filter", filter);
  if (isBox(filter) && season) params.set("season", season);
  if (isBox(filter) && dir === "asc") params.set("dir", "asc");
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return `/home/all-companies${qs ? `?${qs}` : ""}`;
}
