import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getI18n } from "@/lib/i18n/server";
import { LoadingText, PageTitle } from "@/components/i18n-text";
import { Pagination } from "@/components/pagination";
import { UrlSelect } from "@/components/url-select";
import { countryLabel } from "@/lib/countries";
import { readPage } from "@/lib/pagination";
import { todayISO } from "@/lib/seasons";
import { one, type Season } from "@/lib/types";
import type { Dictionary, Locale } from "@/lib/i18n/dictionaries";

// /home/applications/not-applied   applied = false (upcoming and missed)
// /home/applications/applied       applied = true, no answer yet
// /home/applications/processed     has an answer (accepted or denied)
const STATUSES = ["not-applied", "applied", "processed"] as const;
type Status = (typeof STATUSES)[number];

type Params = Promise<{ status: string }>;
type SearchParams = Promise<{ page?: string; season?: string; answer?: string }>;
type Filters = { season?: string; answer?: string };

type Embedded<T> = T | T[] | null;

// One row of the table, whichever list it comes from
type ListRow = {
  id: string;
  company: string;
  announced: boolean;
  season: string;
  city: string | null;
  country: string | null;
  deadline: string | null;
  appliedAt: string | null;
  accepted: boolean | null;
  processedAt: string | null;
};

type ApplicationRaw = {
  id: string;
  application_deadline: string | null;
  applied_at: string | null;
  company: Embedded<{ name: string; announced: boolean }>;
  season: Embedded<{ title: string }>;
  location: Embedded<{ city: string | null; country: string | null }>;
};

type ProcessedRaw = {
  accepted: boolean;
  processed_at: string;
  applications: ApplicationRaw;
};

const APPLICATION_FIELDS =
  "id, application_deadline, applied_at, " +
  "company:companies!applications_company_fkey(name, announced), " +
  "season:seasons(title), " +
  "location:company_locations!applications_location_fkey(city, country)";

function toRow(a: ApplicationRaw, answer?: { accepted: boolean; processed_at: string }): ListRow {
  const location = one(a.location);
  return {
    id: a.id,
    company: one(a.company)?.name ?? "",
    announced: one(a.company)?.announced ?? false,
    season: one(a.season)?.title ?? "",
    city: location?.city ?? null,
    country: location?.country ?? null,
    deadline: a.application_deadline,
    appliedAt: a.applied_at,
    accepted: answer?.accepted ?? null,
    processedAt: answer?.processed_at ?? null,
  };
}

function listHref(status: Status, filters: Filters, page = 1) {
  const params = new URLSearchParams();
  if (filters.season) params.set("season", filters.season);
  if (filters.answer) params.set("answer", filters.answer);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/home/applications/${status}${query ? `?${query}` : ""}`;
}

async function loadRows(status: Status, filters: Filters, from: number, to: number) {
  const supabase = await createClient();

  if (status === "processed") {
    let query = supabase
      .from("processed_applications")
      .select(`accepted, processed_at, applications!inner(${APPLICATION_FIELDS})`, { count: "exact" });
    if (filters.season) query = query.eq("applications.season_id", filters.season);
    if (filters.answer === "accepted") query = query.eq("accepted", true);
    if (filters.answer === "denied") query = query.eq("accepted", false);

    const { data, count, error } = await query
      .order("processed_at", { ascending: false })
      .order("id")
      .range(from, to)
      .overrideTypes<ProcessedRaw[], { merge: false }>();
    if (error) throw new Error(error.message);
    return { rows: (data ?? []).map((p) => toRow(p.applications, p)), total: count ?? 0 };
  }

  let query =
    status === "applied"
      ? // `processed_applications(id)` + `is null` = applications WITHOUT an answer
        supabase
          .from("applications")
          .select(`${APPLICATION_FIELDS}, processed_applications(id)`, { count: "exact" })
          .eq("applied", true)
          .is("processed_applications", null)
      : supabase.from("applications").select(APPLICATION_FIELDS, { count: "exact" }).eq("applied", false);
  if (filters.season) query = query.eq("season_id", filters.season);

  const ordered =
    status === "applied"
      ? query.order("applied_at", { ascending: false, nullsFirst: false })
      : query.order("application_deadline", { ascending: true, nullsFirst: false });

  const { data, count, error } = await ordered
    .order("id") // tie-breaker so pages never overlap
    .range(from, to)
    .overrideTypes<ApplicationRaw[], { merge: false }>();
  if (error) throw new Error(error.message);
  return { rows: (data ?? []).map((a) => toRow(a)), total: count ?? 0 };
}

function statusText(row: ListRow, t: Dictionary, today: string) {
  if (row.deadline && row.deadline < today) return t.lists.missed;
  return row.announced ? t.lists.announced : t.lists.notAnnounced;
}

function place(row: ListRow, locale: Locale) {
  return [row.city, countryLabel(row.country, locale)].filter(Boolean).join(", ");
}

async function ListContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { status: statusParam } = await params;
  if (!STATUSES.includes(statusParam as Status)) notFound();
  const status = statusParam as Status;

  const sp = await searchParams;
  const filters: Filters = {
    season: sp.season || undefined,
    answer: status === "processed" && (sp.answer === "accepted" || sp.answer === "denied") ? sp.answer : undefined,
  };
  const { page, from, to } = readPage(sp.page);
  const { locale, t } = await getI18n();
  const supabase = await createClient();

  const [{ data: seasons }, { rows, total }] = await Promise.all([
    supabase
      .from("seasons")
      .select("*")
      .order("start_date", { ascending: false })
      .overrideTypes<Season[], { merge: false }>(),
    loadRows(status, filters, from, to),
  ]);

  const today = todayISO();
  const tabs: { status: Status; label: string }[] = [
    { status: "not-applied", label: t.lists.notApplied },
    { status: "applied", label: t.lists.applied },
    { status: "processed", label: t.lists.processed },
  ];

  return (
    <>
      {/* Tabs (keep the season filter when switching) */}
      <nav className="flex flex-wrap gap-4 text-sm">
        {tabs.map((tab) =>
          tab.status === status ? (
            <span key={tab.status} className="font-semibold">
              {tab.label}
            </span>
          ) : (
            <Link key={tab.status} href={listHref(tab.status, { season: filters.season })} className="underline">
              {tab.label}
            </Link>
          ),
        )}
      </nav>

      {/* Filters (changing one goes back to page 1) */}
      <div className="flex flex-wrap gap-3 text-sm">
        <UrlSelect
          label={t.lists.season}
          value={filters.season ?? ""}
          options={[
            { value: "", label: t.lists.allSeasons, href: listHref(status, { ...filters, season: undefined }) },
            ...(seasons ?? []).map((s) => ({
              value: s.id,
              label: s.title,
              href: listHref(status, { ...filters, season: s.id }),
            })),
          ]}
        />
        {status === "processed" && (
          <UrlSelect
            label={t.lists.answer}
            value={filters.answer ?? ""}
            options={[
              { value: "", label: t.lists.allAnswers, href: listHref(status, { ...filters, answer: undefined }) },
              { value: "accepted", label: t.lists.accepted, href: listHref(status, { ...filters, answer: "accepted" }) },
              { value: "denied", label: t.lists.denied, href: listHref(status, { ...filters, answer: "denied" }) },
            ]}
          />
        )}
      </div>

      {total === 0 ? (
        <p className="text-sm">{t.lists.none}</p>
      ) : (
        <div className="flex flex-col gap-3 overflow-x-auto">
          <table className="text-sm border w-full">
            <thead>
              <tr>
                <th className="border p-2 text-left">{t.lists.company}</th>
                <th className="border p-2 text-left">{t.lists.season}</th>
                <th className="border p-2 text-left">{t.lists.location}</th>
                <th className="border p-2 text-left">{t.lists.deadline}</th>
                {status === "not-applied" && <th className="border p-2 text-left">{t.lists.status}</th>}
                {status !== "not-applied" && <th className="border p-2 text-left">{t.lists.appliedOn}</th>}
                {status === "processed" && (
                  <>
                    <th className="border p-2 text-left">{t.lists.answer}</th>
                    <th className="border p-2 text-left">{t.lists.answeredOn}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="border p-2">
                    <Link href={`/home/${row.id}/edit`} className="underline">
                      {row.company}
                    </Link>
                  </td>
                  <td className="border p-2">{row.season}</td>
                  <td className="border p-2">{place(row, locale)}</td>
                  <td className="border p-2">{row.deadline}</td>
                  {status === "not-applied" && <td className="border p-2">{statusText(row, t, today)}</td>}
                  {status !== "not-applied" && <td className="border p-2">{row.appliedAt}</td>}
                  {status === "processed" && (
                    <>
                      <td className="border p-2">{row.accepted ? t.lists.accepted : t.lists.denied}</td>
                      <td className="border p-2">{row.processedAt?.slice(0, 10)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination t={t} page={page} total={total} href={(p) => listHref(status, filters, p)} />
        </div>
      )}
    </>
  );
}

export default function ApplicationListPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <>
      <PageTitle page="applications" />
      <Suspense fallback={<LoadingText />}>
        <ListContent params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
