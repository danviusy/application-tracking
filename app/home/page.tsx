import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteAllApplications } from "@/lib/actions/applications";
import { ConfirmButton } from "@/components/confirm-button";
import { ApplicationsMap } from "@/components/applications-map";
import { SeasonSelect } from "@/components/season-select";
import { pickDefaultSeason, todayISO } from "@/lib/seasons";
import type { Season } from "@/lib/types";
import { BoardBox } from "@/components/board-box";
import { allCompaniesHref } from "@/lib/search";
import {
  BOARD_PREVIEW,
  BOXES,
  PAST_BOXES,
  boxSortLabel,
  boxTitle,
  dirParam,
  loadBox,
  readDir,
  type BoxKey,
  type SortDir,
} from "@/lib/board";
import { getI18n } from "@/lib/i18n/server";
import { LoadingText, PageTitle } from "@/components/i18n-text";
import type { Dictionary } from "@/lib/i18n/dictionaries";

type RawParams = Record<string, string | string[] | undefined>;
type SearchParams = Promise<RawParams>;

const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// /home URL with the current params, changed by `overrides` (undefined removes a param)
function homeHref(params: RawParams, overrides: Record<string, string | undefined>) {
  const url = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    const value = str(v);
    if (value !== undefined) url.set(k, value);
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) url.delete(k);
    else url.set(k, v);
  }
  const query = url.toString();
  return `/home${query ? `?${query}` : ""}`;
}

// --- The board for one season ---------------------------------------------------------

async function SeasonBoard({ season, t, params }: { season: Season; t: Dictionary; params: RawParams }) {
  const supabase = await createClient();
  const dirs = Object.fromEntries(BOXES.map((b) => [b, readDir(str(params[dirParam(b)]))])) as Record<
    BoxKey,
    SortDir
  >;

  // 7 small queries in parallel (5 rows + a count each) + the season's total for "Delete all"
  const [results, { count: seasonTotal }] = await Promise.all([
    Promise.all(BOXES.map((b) => loadBox(supabase, b, season.id, dirs[b], 0, BOARD_PREVIEW - 1))),
    supabase.from("applications").select("id", { count: "exact", head: true }).eq("season_id", season.id),
  ]);
  const data = Object.fromEntries(BOXES.map((b, i) => [b, results[i]])) as Record<
    BoxKey,
    Awaited<ReturnType<typeof loadBox>>
  >;

  const box = (b: BoxKey, action?: React.ReactNode) => {
    const nextDir = dirs[b] === "desc" ? "asc" : undefined; // desc is the default, so leave it out
    return (
      <BoardBox
        key={b}
        t={t}
        title={boxTitle(b, t)}
        sortLabel={boxSortLabel(b, t)}
        items={data[b].items}
        total={data[b].total}
        dir={dirs[b]}
        alwaysShowDeadline={b === "announced"}
        fixedHeight={b !== "upcoming-auditions"} // upcoming auditions grows with its cards
        toggleHref={homeHref(params, { [dirParam(b)]: nextDir })}
        seeMoreHref={
          data[b].total > BOARD_PREVIEW
            ? allCompaniesHref({ filter: b, season: season.id, dir: dirs[b] })
            : undefined
        }
        action={action}
      />
    );
  };

  // Keep "Past activity" open after sorting one of its boxes
  const pastOpen = PAST_BOXES.some((b) => str(params[dirParam(b)]) !== undefined);

  return (
    <>
      {box("upcoming-auditions")}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {box(
          "not-announced",
          <Link href={`/home/new?season=${season.id}`} className="px-3 py-1 text-sm">
            {t.home.newApplication}
          </Link>,
        )}
        {box("announced")}
        {box("applied")}
      </div>

      <details className="border p-3 bg-white" open={pastOpen}>
        <summary className="font-semibold cursor-pointer">{t.home.pastActivity}</summary>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
          {box("missed")}
          {box("denied")}
          {box("past-auditions")}
        </div>
      </details>

      {(seasonTotal ?? 0) > 0 && (
        <form action={deleteAllApplications}>
          <input type="hidden" name="season_id" value={season.id} />
          <ConfirmButton
            message={t.home.confirmDeleteAll(season.title)}
    
            className="default-border danger-button px-3 py-1 text-sm"
          >
            {t.home.deleteAllInSeason}
          </ConfirmButton>
        </form>
      )}
    </>
  );
}

// --- Page -----------------------------------------------------------------------------

// Reads cookies + searchParams (request-time data), so it renders inside <Suspense>.
async function HomeView({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { t } = await getI18n();
  const supabase = await createClient();
  const { data: claims, error } = await supabase.auth.getClaims();

  // Proxy already guards this route; this is a second line of defence.
  if (error || !claims?.claims) {
    redirect("/login");
  }

  const { data: seasons } = await supabase
    .from("seasons")
    .select("*")
    .order("start_date", { ascending: false })
    .overrideTypes<Season[], { merge: false }>();

  if (!seasons || seasons.length === 0) {
    return (
      <p className="text-sm">
        {t.home.noSeasons}{" "}
        <Link href="/home/seasons/new" className="underline">
          {t.home.createFirstSeason}
        </Link>
      </p>
    );
  }

  const season = seasons.find((s) => s.id === str(params.season)) ?? pickDefaultSeason(seasons, todayISO())!;
  const view = str(params.view) === "map" ? "map" : "list";

  return (
    <>
      <div className="flex  flex-wrap items-center gap-3 text-sm">
        <SeasonSelect seasons={seasons} currentId={season.id} view={view} />
        <Link href={`/home/seasons/${season.id}/edit`} className="underline">
          {t.home.editSeason}
        </Link>
        <Link href="/home/seasons/new" className="underline">
          {t.home.newSeason}
        </Link>
      </div>

      <div className="text-sm">
        {view === "list" ? <span>{t.home.list}</span> : <Link href={`/home?season=${season.id}&view=list`} className="underline">{t.home.list}</Link>}
        {" | "}
        {view === "map" ? <span>{t.home.map}</span> : <Link href={`/home?season=${season.id}&view=map`} className="underline">{t.home.map}</Link>}
      </div>

      {view === "map" ? (
        <ApplicationsMap key={season.id} seasonId={season.id} />
      ) : (
        <SeasonBoard season={season} t={t} params={params} />
      )}
    </>
  );
}

export default function HomePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageTitle page="home" />
      <Suspense fallback={<LoadingText />}>
        <HomeView searchParams={searchParams} />
      </Suspense>
    </>
  );
}
