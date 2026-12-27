import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getI18n } from "@/lib/i18n/server";
import { LoadingText, PageTitle } from "@/components/i18n-text";
import { Pagination } from "@/components/pagination";
import { CompanySearchInput } from "@/components/company-search-input";
import { UrlSelect } from "@/components/url-select";
import { BoardBox } from "@/components/board-box";
import { readPage } from "@/lib/pagination";
import { BOXES, boxSortLabel, isBox, loadBox, readDir, type BoxKey, type SortDir } from "@/lib/board";
import { pickDefaultSeason, todayISO } from "@/lib/seasons";
import {
  COMPANY_FILTERS,
  allCompaniesHref,
  filterLabel,
  readFilter,
  searchCompanies,
  type AllCompaniesFilter,
  type CompanyFilter,
} from "@/lib/search";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Season } from "@/lib/types";

// Every company, A–Z, 25 per page — or one board box (one season, own sort) when the filter
// is a box. The board's "See more" links here with the box filter chosen.
//   /home/all-companies?q=<name>&filter=<all|project|no-application|box>&season=<id>&dir=asc&page=<n>
type SearchParams = Promise<{ q?: string; filter?: string; season?: string; dir?: string; page?: string }>;

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const filter = readFilter(sp.filter);
  const dir = readDir(sp.dir);
  const { page, from, to } = readPage(sp.page);
  const { t } = await getI18n();
  const supabase = await createClient();

  // Board-box filters need a season: the one in the URL, else the same default as the board
  let season: Season | null = null;
  if (isBox(filter)) {
    const { data: seasons } = await supabase
      .from("seasons")
      .select("*")
      .order("start_date", { ascending: false })
      .overrideTypes<Season[], { merge: false }>();
    season = seasons?.find((s) => s.id === sp.season) ?? pickDefaultSeason(seasons ?? [], todayISO());
  }

  const options = [...COMPANY_FILTERS, ...BOXES].map((f: AllCompaniesFilter) => ({
    value: f,
    label: filterLabel(f, t),
    href: allCompaniesHref({ q: query, filter: f, season: season?.id ?? sp.season }),
  }));

  return (
    <>
      <Link href={season ? `/home?season=${season.id}` : "/home"} className="text-sm underline">
        ← {t.home.backToBoard}
      </Link>

      {/* Search + filter on one row; changing either goes back to page 1 */}
      <div className="flex flex-wrap items-center gap-2">
        <CompanySearchInput initialQuery={query} />
        <UrlSelect label={t.search.filter} value={filter} options={options} />
      </div>

      {isBox(filter) ? (
        season ? (
          <BoxResults t={t} box={filter} season={season} query={query} dir={dir} page={page} from={from} to={to} />
        ) : (
          <p className="text-sm">{t.home.noSeasons}</p>
        )
      ) : (
        <CompanyResults t={t} filter={filter} query={query} page={page} from={from} to={to} />
      )}
    </>
  );
}

// One board box for one season, with its sort arrow (same as the board)
async function BoxResults({
  t,
  box,
  season,
  query,
  dir,
  page,
  from,
  to,
}: {
  t: Dictionary;
  box: BoxKey;
  season: Season;
  query: string;
  dir: SortDir;
  page: number;
  from: number;
  to: number;
}) {
  const supabase = await createClient();
  const { items, total } = await loadBox(supabase, box, season.id, dir, from, to, query);
  const href = (d: SortDir, p = 1) => allCompaniesHref({ q: query, filter: box, season: season.id, dir: d, page: p });

  return (
    <BoardBox
      t={t}
      title={`${filterLabel(box, t)}: ${season.title}`}
      sortLabel={boxSortLabel(box, t)}
      items={items}
      total={total}
      dir={dir}
      alwaysShowDeadline={box === "announced"}
      toggleHref={href(dir === "desc" ? "asc" : "desc")} // back to page 1
    >
      <Pagination t={t} page={page} total={total} href={(p) => href(dir, p)} />
    </BoardBox>
  );
}

// Companies (all seasons), A–Z, with the latest application's status
async function CompanyResults({
  t,
  filter,
  query,
  page,
  from,
  to,
}: {
  t: Dictionary;
  filter: CompanyFilter;
  query: string;
  page: number;
  from: number;
  to: number;
}) {
  const supabase = await createClient();
  const { results, total } = await searchCompanies(supabase, query, t, from, to, filter);

  return (
    // Same box and cards as the board
    <section className="default-border bg-emerald-100 p-3 flex flex-col gap-2">
      <h3 className="font-semibold">
        {filter === "all" ? t.search.title : filterLabel(filter, t)} ({total})
      </h3>

      {results.length === 0 ? (
        <p className="text-sm">{query ? t.search.noResults : t.common.none}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {results.map((r) => (
            <li key={r.companyId}>
              {/* The whole card is the link: latest application, or the company page if it has none */}
              <Link href={r.href} className="block bg-white default-border green-border p-2">
                <div className="text-sm font-medium">{r.name}</div>
                <div className="text-xs">
                  {r.status ? `${r.status}${r.seasonTitle ? ` · ${r.seasonTitle}` : ""}` : t.search.noApplication}
                  {r.project && ` · ${t.search.filters.project}`}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Pagination t={t} page={page} total={total} href={(p) => allCompaniesHref({ q: query, filter, page: p })} />
    </section>
  );
}

export default function AllCompaniesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageTitle page="allCompanies" />
      <Suspense fallback={<LoadingText />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </>
  );
}
