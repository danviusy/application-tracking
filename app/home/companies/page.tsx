import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getI18n } from "@/lib/i18n/server";
import { LoadingText, PageTitle } from "@/components/i18n-text";
import { Pagination } from "@/components/pagination";
import { readPage } from "@/lib/pagination";

type SearchParams = Promise<{ page?: string }>;

type CompanyRow = {
  id: string;
  name: string;
  announced: boolean;
  company_locations: { count: number }[];
  applications: { count: number }[];
};

async function CompanyList({ searchParams }: { searchParams: SearchParams }) {
  const { page, from, to } = readPage((await searchParams).page);
  const { t } = await getI18n();
  const supabase = await createClient();

  // `(count)` returns just the number of related rows
  const { data: companies, count } = await supabase
    .from("companies")
    .select(
      "id, name, announced, company_locations!company_locations_company_fkey(count), applications!applications_company_fkey(count)",
      { count: "exact" }, // total number of companies, for the pagination
    )
    .order("name")
    .order("id") // tie-breaker so pages never overlap
    .range(from, to)
    .overrideTypes<CompanyRow[], { merge: false }>();

  const total = count ?? 0;
  if (total === 0) {
    return <p className="text-sm">{t.companies.none}</p>;
  }

  return (
    <div className="flex flex-col gap-3 overflow-x-auto">
      <table className="text-sm border w-full">
        <thead>
          <tr>
            <th className="border p-2 text-left">{t.companies.name}</th>
            <th className="border p-2 text-left">{t.companies.announced}</th>
            <th className="border p-2 text-left">{t.companies.locations}</th>
            <th className="border p-2 text-left">{t.companies.applications}</th>
          </tr>
        </thead>
        <tbody>
          {(companies ?? []).map((c) => (
            <tr key={c.id}>
              <td className="border p-2">
                <Link href={`/home/companies/${c.id}`} className="underline">
                  {c.name}
                </Link>
              </td>
              <td className="border p-2">{c.announced ? "✓" : ""}</td>
              <td className="border p-2">{c.company_locations[0]?.count ?? 0}</td>
              <td className="border p-2">{c.applications[0]?.count ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pagination t={t} page={page} total={total} href={(p) => `/home/companies?page=${p}`} />
    </div>
  );
}

export default function CompaniesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageTitle page="companies" />
      <Suspense fallback={<LoadingText />}>
        <CompanyList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
