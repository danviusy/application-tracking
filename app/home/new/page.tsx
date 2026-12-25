import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ApplicationForm } from "@/components/application-form";
import { pickDefaultSeason, todayISO } from "@/lib/seasons";
import type { Season } from "@/lib/types";
import { loadCompanies } from "@/lib/companies";
import { getI18n } from "@/lib/i18n/server";
import { LoadingText, PageTitle } from "@/components/i18n-text";
import { ImportApplications } from "@/components/import-applications";

type SearchParams = Promise<{ season?: string }>;

async function NewContent({ searchParams }: { searchParams: SearchParams }) {
  const { season: seasonParam } = await searchParams;
  const { t } = await getI18n();
  const supabase = await createClient();

  const [{ data: seasons }, companies] = await Promise.all([
    supabase
      .from("seasons")
      .select("*")
      .order("start_date", { ascending: false })
      .overrideTypes<Season[], { merge: false }>(),
    loadCompanies(supabase),
  ]);

  if (!seasons || seasons.length === 0) {
    return (
      <p className="text-sm">
        {t.newApplication.needSeason}{" "}
        <Link href="/home/seasons/new" className="underline">
          {t.newApplication.createSeasonFirst}
        </Link>
      </p>
    );
  }

  const defaultSeason =
    seasons.find((s) => s.id === seasonParam) ?? pickDefaultSeason(seasons, todayISO())!;

  return (
    <>
      <ApplicationForm seasons={seasons} companies={companies} defaultSeasonId={defaultSeason.id} />
      <ImportApplications seasons={seasons} defaultSeasonId={defaultSeason.id} />
    </>
  );
}

export default function NewApplicationPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageTitle page="newApplication" />
      <Suspense fallback={<LoadingText />}>
        <NewContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
