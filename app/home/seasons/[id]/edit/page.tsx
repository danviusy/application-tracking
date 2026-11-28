import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SeasonForm } from "@/components/season-form";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteSeason } from "@/lib/actions/seasons";
import type { Season } from "@/lib/types";
import { getI18n } from "@/lib/i18n/server";
import { ExportSeason } from "@/components/export-season";

async function EditSeasonContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t } = await getI18n();
  const supabase = await createClient();

  const { data: season } = await supabase
    .from("seasons")
    .select("*")
    .eq("id", id)
    .maybeSingle<Season>();

  if (!season) notFound();

  return (
    <>
      <SeasonForm season={season} />

      <ExportSeason season={season} />

      <form action={deleteSeason}>
        <input type="hidden" name="id" value={season.id} />
        <ConfirmButton
          className="border border-red-600 text-red-600 rounded px-3 py-1 text-sm"
          message={t.season.confirmDelete(season.title)}
        >
          {t.season.delete}
        </ConfirmButton>
      </form>
    </>
  );
}

export default async function EditSeasonPage({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await getI18n();
  return (
    <>
      <h1 className="font-bold text-2xl">{t.season.editTitle}</h1>
      <Suspense fallback={<p>{t.common.loading}</p>}>
        <EditSeasonContent params={params} />
      </Suspense>
    </>
  );
}
