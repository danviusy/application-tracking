import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ApplicationForm } from "@/components/application-form";
import { pickDefaultSeason, todayISO } from "@/lib/seasons";
import type { Season } from "@/lib/types";
import { getI18n } from "@/lib/i18n/server";
import { ImportApplications } from "@/components/import-applications";

type SearchParams = Promise<{ season?: string }>;

async function NewContent({ searchParams }: { searchParams: SearchParams }) {
  const { season: seasonParam } = await searchParams;
  const { t } = await getI18n();
  const supabase = await createClient();

  const { data: seasons } = await supabase
    .from("seasons")
    .select("*")
    .order("start_date", { ascending: false })
    .overrideTypes<Season[], { merge: false }>();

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
      <ApplicationForm seasons={seasons} defaultSeasonId={defaultSeason.id} />
      <ImportApplications seasons={seasons} defaultSeasonId={defaultSeason.id} />
    </>
  );
}

export default async function NewApplicationPage({ searchParams }: { searchParams: SearchParams }) {
  const { t } = await getI18n();
  return (
    <>
      <h1 className="font-bold text-2xl">{t.newApplication.title}</h1>
      <Suspense fallback={<p>{t.common.loading}</p>}>
        <NewContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
