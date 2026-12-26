import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getI18n } from "@/lib/i18n/server";
import { LoadingText } from "@/components/i18n-text";
import { BoardBox } from "@/components/board-box";
import { Pagination } from "@/components/pagination";
import { readPage } from "@/lib/pagination";
import { boxSortLabel, boxTitle, isBox, loadBox, readDir, type BoxKey, type SortDir } from "@/lib/board";
import type { Season } from "@/lib/types";

// "See more" for one board box: /home/board/<box>?season=<id>&dir=asc&page=2
type Params = Promise<{ box: string }>;
type SearchParams = Promise<{ season?: string; dir?: string; page?: string }>;

function boxHref(box: BoxKey, seasonId: string, dir: SortDir, page = 1) {
  const params = new URLSearchParams({ season: seasonId });
  if (dir === "asc") params.set("dir", "asc");
  if (page > 1) params.set("page", String(page));
  return `/home/board/${box}?${params}`;
}

async function BoxContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { box } = await params;
  if (!isBox(box)) notFound();
  const sp = await searchParams;
  if (!sp.season) notFound();

  const dir = readDir(sp.dir);
  const { page, from, to } = readPage(sp.page);
  const { t } = await getI18n();
  const supabase = await createClient();

  const [{ data: season }, { items, total }] = await Promise.all([
    supabase.from("seasons").select("*").eq("id", sp.season).maybeSingle<Season>(),
    loadBox(supabase, box, sp.season, dir, from, to),
  ]);
  if (!season) notFound();

  // Sorting from the board keeps that box's direction when going back
  const backDir = dir === "asc" ? `&o_${box}=asc` : "";

  return (
    <>
      <h1 className="font-bold text-2xl">
        {boxTitle(box, t)} – {season.title}
      </h1>
      <Link href={`/home?season=${season.id}${backDir}`} className="text-sm underline">
        ← {t.home.backToBoard}
      </Link>

      <BoardBox
        t={t}
        title={boxTitle(box, t)}
        sortLabel={boxSortLabel(box, t)}
        items={items}
        total={total}
        dir={dir}
        alwaysShowDeadline={box === "announced"}
        toggleHref={boxHref(box, season.id, dir === "desc" ? "asc" : "desc")} // back to page 1
      >
        <Pagination t={t} page={page} total={total} href={(p) => boxHref(box, season.id, dir, p)} />
      </BoardBox>
    </>
  );
}

export default function BoardBoxPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<LoadingText />}>
      <BoxContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
