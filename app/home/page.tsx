import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteAllApplications } from "@/lib/actions/applications";
import { ConfirmButton } from "@/components/confirm-button";
import { ApplicationsMap } from "@/components/applications-map";
import { SeasonSelect } from "@/components/season-select";
import { pickDefaultSeason, todayISO } from "@/lib/seasons";
import type { Application, Audition, Season } from "@/lib/types";

type SearchParams = Promise<{ season?: string; view?: string }>;

type BoardApplication = Pick<
  Application,
  "id" | "company" | "applied" | "announced" | "accepted" | "application_deadline"
>;

type BoardAudition = Pick<Audition, "id" | "date" | "application_id"> & {
  applications: Pick<Application, "company" | "application_deadline" | "season_id">;
};

// --- Cards: title + application deadline and/or audition date --------------------------

function Card({
  applicationId,
  title,
  deadline,
  auditionDate,
}: {
  applicationId: string;
  title: string;
  deadline?: string | null;
  auditionDate?: string | null;
}) {
  return (
    <li className="border rounded p-2">
      <Link href={`/home/${applicationId}/edit`} className="text-sm font-medium underline">
        {title}
      </Link>
      {deadline && <div className="text-xs">Deadline: {deadline}</div>}
      {auditionDate && <div className="text-xs">Audition: {auditionDate}</div>}
    </li>
  );
}

function ApplicationColumn({ title, items }: { title: string; items: BoardApplication[] }) {
  return (
    <section className="border rounded p-3 flex flex-col gap-2">
      <h3 className="font-semibold">
        {title} ({items.length})
      </h3>
      {items.length === 0 ? (
        <p className="text-sm">None</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((a) => (
            <Card key={a.id} applicationId={a.id} title={a.company} deadline={a.application_deadline} />
          ))}
        </ul>
      )}
    </section>
  );
}

function AuditionColumn({ title, items }: { title: string; items: BoardAudition[] }) {
  return (
    <section className="border rounded p-3 flex flex-col gap-2">
      <h3 className="font-semibold">
        {title} ({items.length})
      </h3>
      {items.length === 0 ? (
        <p className="text-sm">None</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((au) => (
            <Card
              key={au.id}
              applicationId={au.application_id}
              title={au.applications.company}
              deadline={au.applications.application_deadline}
              auditionDate={au.date}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

// --- The board for one season ---------------------------------------------------------

async function SeasonBoard({ season }: { season: Season }) {
  const supabase = await createClient();

  const [{ data: applications }, { data: auditions }] = await Promise.all([
    supabase
      .from("applications")
      .select("id, company, applied, announced, accepted, application_deadline")
      .eq("season_id", season.id)
      .order("application_deadline", { ascending: true, nullsFirst: false })
      .order("company")
      .overrideTypes<BoardApplication[], { merge: false }>(),
    supabase
      .from("auditions")
      .select("id, date, application_id, applications!inner(company, application_deadline, season_id)")
      .eq("applications.season_id", season.id)
      .order("date", { ascending: true })
      .overrideTypes<BoardAudition[], { merge: false }>(),
  ]);

  const today = todayISO();
  const apps = applications ?? [];
  const auds = auditions ?? [];

  // Every application lands in exactly one bucket. Accepted ones show up via their auditions.
  const notAnnounced: BoardApplication[] = [];
  const announced: BoardApplication[] = [];
  const applied: BoardApplication[] = [];
  const missed: BoardApplication[] = [];
  const denied: BoardApplication[] = [];

  for (const a of apps) {
    if (a.accepted === false) denied.push(a);
    else if (a.accepted === true) continue;
    else if (a.applied) applied.push(a);
    else if (a.application_deadline && a.application_deadline < today) missed.push(a);
    else if (a.announced) announced.push(a);
    else notAnnounced.push(a);
  }

  const upcomingAuditions = auds.filter((au) => au.date >= today);
  const pastAuditions = auds.filter((au) => au.date < today).reverse(); // most recent first

  return (
    <>
      <AuditionColumn title="Upcoming auditions" items={upcomingAuditions} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ApplicationColumn title="Upcoming – not announced" items={notAnnounced} />
        <ApplicationColumn title="Upcoming – announced" items={announced} />
        <ApplicationColumn title="Applied" items={applied} />
      </div>

      <details className="border rounded p-3">
        <summary className="font-semibold cursor-pointer">Past activity</summary>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
          <ApplicationColumn title="Missed applications" items={missed} />
          <ApplicationColumn title="Denied applications" items={denied} />
          <AuditionColumn title="Past auditions" items={pastAuditions} />
        </div>
      </details>

      {apps.length > 0 && (
        <form action={deleteAllApplications}>
          <input type="hidden" name="season_id" value={season.id} />
          <ConfirmButton
            message={`Delete ALL applications in "${season.title}"? This cannot be undone.`}
            className="border border-red-600 text-red-600 rounded px-3 py-1 text-sm"
          >
            Delete all applications in this season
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
        You have no seasons yet.{" "}
        <Link href="/home/seasons/new" className="underline">
          Create your first season
        </Link>
      </p>
    );
  }

  const season = seasons.find((s) => s.id === params.season) ?? pickDefaultSeason(seasons, todayISO())!;
  const view = params.view === "map" ? "map" : "list";

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <SeasonSelect seasons={seasons} currentId={season.id} view={view} />
        <Link href={`/home/seasons/${season.id}/edit`} className="underline">
          Edit season
        </Link>
        <Link href="/home/seasons/new" className="underline">
          New season
        </Link>
        <Link href={`/home/new?season=${season.id}`} className="border rounded px-3 py-1 text-sm">
          + New application
        </Link>
      </div>

      <div className="text-sm">
        {view === "list" ? <span>List</span> : <Link href={`/home?season=${season.id}&view=list`} className="underline">List</Link>}
        {" | "}
        {view === "map" ? <span>Map</span> : <Link href={`/home?season=${season.id}&view=map`} className="underline">Map</Link>}
      </div>

      {view === "map" ? (
        <ApplicationsMap key={season.id} seasonId={season.id} />
      ) : (
        <SeasonBoard season={season} />
      )}
    </>
  );
}

export default function HomePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <h1 className="font-bold text-2xl">Home</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <HomeView searchParams={searchParams} />
      </Suspense>
    </>
  );
}
