import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SeasonForm } from "@/components/season-form";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteSeason } from "@/lib/actions/seasons";
import type { Season } from "@/lib/types";

async function EditSeasonContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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

      <form action={deleteSeason}>
        <input type="hidden" name="id" value={season.id} />
        <ConfirmButton
          className="border border-red-600 text-red-600 rounded px-3 py-1 text-sm"
          message={`Delete "${season.title}"? This also deletes ALL its applications, auditions and history. This cannot be undone.`}
        >
          Delete season
        </ConfirmButton>
      </form>
    </>
  );
}

export default function EditSeasonPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <h1 className="font-bold text-2xl">Edit season</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <EditSeasonContent params={params} />
      </Suspense>
    </>
  );
}
