import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ApplicationForm } from "@/components/application-form";
import { pickDefaultSeason, todayISO } from "@/lib/seasons";
import type { Season } from "@/lib/types";

type SearchParams = Promise<{ season?: string }>;

async function NewContent({ searchParams }: { searchParams: SearchParams }) {
  const { season: seasonParam } = await searchParams;
  const supabase = await createClient();

  const { data: seasons } = await supabase
    .from("seasons")
    .select("*")
    .order("start_date", { ascending: false })
    .overrideTypes<Season[], { merge: false }>();

  if (!seasons || seasons.length === 0) {
    return (
      <p>
        Every application belongs to a season. <Link href="/home/seasons/new">Create a season first</Link>
      </p>
    );
  }

  const defaultSeason =
    seasons.find((s) => s.id === seasonParam) ?? pickDefaultSeason(seasons, todayISO())!;

  return <ApplicationForm seasons={seasons} defaultSeasonId={defaultSeason.id} />;
}

export default function NewApplicationPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <h1 className="font-bold text-2xl">New application</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <NewContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
