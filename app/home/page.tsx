import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteAllApplications } from "@/lib/actions/applications";
import { ConfirmButton } from "@/components/confirm-button";
import { ApplicationsMap } from "@/components/applications-map";
import { SeasonSelect } from "@/components/season-select";
import { pickDefaultSeason, todayISO } from "@/lib/seasons";
import { one, type Application, type Audition, type Season } from "@/lib/types";
import { getI18n } from "@/lib/i18n/server";
import { LoadingText, PageTitle } from "@/components/i18n-text";
import type { Dictionary } from "@/lib/i18n/dictionaries";

type SearchParams = Promise<{ season?: string; view?: string }>;

// Flattened for the board: company name + announced come from the company,
// accepted from processed_applications (null = no answer yet)
type BoardApplication = Pick<Application, "id" | "applied" | "application_deadline"> & {
  company: string;
  announced: boolean;
  accepted: boolean | null;
};

type BoardAudition = Pick<Audition, "id" | "date" | "application_id"> & {
  company: string;
  application_deadline: string | null;
};

type ApplicationRow = Pick<Application, "id" | "applied" | "application_deadline"> & {
  company: { name: string; announced: boolean } | null;
  processed: { accepted: boolean } | { accepted: boolean }[] | null;
};

type AuditionRow = Pick<Audition, "id" | "date" | "application_id"> & {
  applications: Pick<Application, "application_deadline" | "season_id"> & {
    company: { name: string } | null;
  };
};

// --- Cards: title + application deadline and/or audition date --------------------------

function Card({
  t,
  applicationId,
  title,
  deadline,
  auditionDate,
}: {
  t: Dictionary;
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
      {deadline && <div className="text-xs">{t.home.deadline}: {deadline}</div>}
      {auditionDate && <div className="text-xs">{t.home.audition}: {auditionDate}</div>}
    </li>
  );
}

function ApplicationColumn({ t, title, items }: { t: Dictionary; title: string; items: BoardApplication[] }) {
  return (
    <section className="border rounded p-3 flex flex-col gap-2">
      <h3 className="font-semibold">
        {title} ({items.length})
      </h3>
      {items.length === 0 ? (
        <p className="text-sm">{t.common.none}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((a) => (
            <Card t={t} key={a.id} applicationId={a.id} title={a.company} deadline={a.application_deadline} />
          ))}
        </ul>
      )}
    </section>
  );
}

function AuditionColumn({ t, title, items }: { t: Dictionary; title: string; items: BoardAudition[] }) {
  return (
    <section className="border rounded p-3 flex flex-col gap-2">
      <h3 className="font-semibold">
        {title} ({items.length})
      </h3>
      {items.length === 0 ? (
        <p className="text-sm">{t.common.none}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((au) => (
            <Card
              t={t}
              key={au.id}
              applicationId={au.application_id}
              title={au.company}
              deadline={au.application_deadline}
              auditionDate={au.date}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

// --- The board for one season ---------------------------------------------------------

async function SeasonBoard({ season, t }: { season: Season; t: Dictionary }) {
  const supabase = await createClient();

  const [{ data: applications }, { data: auditions }] = await Promise.all([
    supabase
      .from("applications")
      .select(
        "id, applied, application_deadline, company:companies!applications_company_fkey(name, announced), processed:processed_applications(accepted)",
      )
      .eq("season_id", season.id)
      .overrideTypes<ApplicationRow[], { merge: false }>(),
    supabase
      .from("auditions")
      .select(
        "id, date, application_id, applications!inner(application_deadline, season_id, company:companies!applications_company_fkey(name))",
      )
      .eq("applications.season_id", season.id)
      .order("date", { ascending: true })
      .overrideTypes<AuditionRow[], { merge: false }>(),
  ]);

  const today = todayISO();

  // Sorted by deadline (empty last), then company name
  const apps: BoardApplication[] = (applications ?? [])
    .map((a) => ({
      id: a.id,
      applied: a.applied,
      application_deadline: a.application_deadline,
      company: a.company?.name ?? "",
      announced: a.company?.announced ?? false,
      accepted: one(a.processed)?.accepted ?? null,
    }))
    .sort(
      (x, y) =>
        (x.application_deadline ?? "9999").localeCompare(y.application_deadline ?? "9999") ||
        x.company.localeCompare(y.company),
    );

  const auds: BoardAudition[] = (auditions ?? []).map((au) => ({
    id: au.id,
    date: au.date,
    application_id: au.application_id,
    company: au.applications.company?.name ?? "",
    application_deadline: au.applications.application_deadline,
  }));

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
      <AuditionColumn t={t} title={t.home.upcomingAuditions} items={upcomingAuditions} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ApplicationColumn t={t} title={t.home.notAnnounced} items={notAnnounced} />
        <ApplicationColumn t={t} title={t.home.announced} items={announced} />
        <ApplicationColumn t={t} title={t.home.applied} items={applied} />
      </div>

      <details className="border rounded p-3">
        <summary className="font-semibold cursor-pointer">{t.home.pastActivity}</summary>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
          <ApplicationColumn t={t} title={t.home.missed} items={missed} />
          <ApplicationColumn t={t} title={t.home.denied} items={denied} />
          <AuditionColumn t={t} title={t.home.pastAuditions} items={pastAuditions} />
        </div>
      </details>

      {apps.length > 0 && (
        <form action={deleteAllApplications}>
          <input type="hidden" name="season_id" value={season.id} />
          <ConfirmButton
            message={t.home.confirmDeleteAll(season.title)}
            className="border border-red-600 text-red-600 rounded px-3 py-1 text-sm"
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

  const season = seasons.find((s) => s.id === params.season) ?? pickDefaultSeason(seasons, todayISO())!;
  const view = params.view === "map" ? "map" : "list";

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <SeasonSelect seasons={seasons} currentId={season.id} view={view} />
        <Link href={`/home/seasons/${season.id}/edit`} className="underline">
          {t.home.editSeason}
        </Link>
        <Link href="/home/seasons/new" className="underline">
          {t.home.newSeason}
        </Link>
        <Link href={`/home/new?season=${season.id}`} className="border rounded px-3 py-1 text-sm">
          {t.home.newApplication}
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
        <SeasonBoard season={season} t={t} />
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
