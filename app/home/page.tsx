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
    <li>
      <Link href={`/home/${applicationId}/edit`}>{title}</Link>
      {deadline && <div>Deadline: {deadline}</div>}
      {auditionDate && <div>Audition: {auditionDate}</div>}
    </li>
  );
}

function ApplicationColumn({ title, items }: { title: string; items: BoardApplication[] }) {
  return (
    <section>
      <h3>
        {title} ({items.length})
      </h3>
      {items.length === 0 ? (
        <p>None</p>
      ) : (
        <ul>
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
    <section>
      <h3>
        {title} ({items.length})
      </h3>
      {items.length === 0 ? (
        <p>None</p>
      ) : (
        <ul>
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

      <div>
        <ApplicationColumn title="Upcoming – not announced" items={notAnnounced} />
        <ApplicationColumn title="Upcoming – announced" items={announced} />
        <ApplicationColumn title="Applied" items={applied} />
      </div>

      <details>
        <summary>Past activity</summary>
        <div>
          <ApplicationColumn title="Missed applications" items={missed} />
          <ApplicationColumn title="Denied applications" items={denied} />
          <AuditionColumn title="Past auditions" items={pastAuditions} />
        </div>
      </details>

      {apps.length > 0 && (
        <form action={deleteAllApplications}>
          <input type="hidden" name="season_id" value={season.id} />
          <ConfirmButton message={`Delete ALL applications in "${season.title}"? This cannot be undone.`}>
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
      <p>
        You have no seasons yet. <Link href="/home/seasons/new">Create your first season</Link>
      </p>
    );
  }

  const season = seasons.find((s) => s.id === params.season) ?? pickDefaultSeason(seasons, todayISO())!;
  const view = params.view === "map" ? "map" : "list";

  return (
    <>
      <div>
        <SeasonSelect seasons={seasons} currentId={season.id} view={view} />
        <Link href={`/home/seasons/${season.id}/edit`}>Edit season</Link>
        <Link href="/home/seasons/new">New season</Link>
        <Link href={`/home/new?season=${season.id}`}>+ New application</Link>
      </div>

      <div>
        {view === "list" ? <span>List</span> : <Link href={`/home?season=${season.id}&view=list`}>List</Link>}
        {" | "}
        {view === "map" ? <span>Map</span> : <Link href={`/home?season=${season.id}&view=map`}>Map</Link>}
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
