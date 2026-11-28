import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteApplication, deleteAllApplications } from "@/lib/actions/applications";
import { ConfirmButton } from "@/components/confirm-button";
import { ApplicationsMap } from "@/components/applications-map";
import type { Application } from "@/lib/types";

const PAGE_SIZE = 20;

type SearchParams = Promise<{ view?: string; page?: string }>;

type ListRow = Pick<Application, "id" | "company" | "city" | "country" | "address" | "application_deadline">;

// Reads cookies + database, so it must render inside <Suspense> (cacheComponents is on).
async function ApplicationList({ page }: { page: number }) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  // Proxy already guards this route; this is a second line of defence.
  if (error || !data?.claims) {
    redirect("/login");
  }

  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  // Only the columns the list shows; `count: "exact"` returns the total for pagination.
  const { data: applications, count } = await supabase
    .from("applications")
    .select("id, company, city, country, address, application_deadline", { count: "exact" })
    .order("application_deadline", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("id") // tie-breaker so pages never overlap or skip rows
    .range(from, to)
    .overrideTypes<ListRow[], { merge: false }>();

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold text-lg">My applications</h2>

        {total > 0 && (
          <form action={deleteAllApplications}>
            <ConfirmButton
              message="Delete ALL your applications? This cannot be undone."
              className="text-sm text-red-600 border border-red-600 rounded px-3 py-1"
            >
              Delete all
            </ConfirmButton>
          </form>
        )}
      </div>

      {total === 0 && <p className="text-sm">No applications yet.</p>}
      {total > 0 && applications?.length === 0 && (
        <p>
          This page is empty. <Link href="/home?view=list&page=1">Go to page 1</Link>
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {applications?.map((app) => (
          <li key={app.id} className="border rounded p-3 flex justify-between items-center">
            <span>
              {app.company}
              {app.city && `, ${app.city}`}
              {app.country && `, ${app.country}`}
            </span>

            <div className="flex gap-3 items-center">
              <Link href={`/home/${app.id}/edit`} className="text-sm underline">
                Edit
              </Link>
              <form action={deleteApplication}>
                <input type="hidden" name="id" value={app.id} />
                <ConfirmButton message={`Delete ${app.company}?`} className="text-sm text-red-600">
                  Delete
                </ConfirmButton>
              </form>
            </div>
          </li>
        ))}
      </ul>

      {total > PAGE_SIZE && (
        <nav aria-label="Pagination">
          {page > 1 ? <Link href={`/home?view=list&page=${page - 1}`}>Previous</Link> : <span>Previous</span>}
          <span>
            Page {page} of {totalPages} ({total} applications)
          </span>
          {page < totalPages ? <Link href={`/home?view=list&page=${page + 1}`}>Next</Link> : <span>Next</span>}
        </nav>
      )}
    </div>
  );
}

// Reads searchParams (request-time data), so it also renders inside <Suspense>.
async function HomeView({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const view = params.view === "map" ? "map" : "list";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  return (
    <>
      <div>
        {view === "list" ? <span>List</span> : <Link href="/home?view=list">List</Link>}
        {" | "}
        {view === "map" ? <span>Map</span> : <Link href="/home?view=map">Map</Link>}
      </div>

      {view === "map" ? <ApplicationsMap /> : <ApplicationList page={page} />}
    </>
  );
}

export default function HomePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <div className="flex justify-between items-center">
        <h1 className="font-bold text-2xl">Home</h1>
        <Link href="/home/new" className="bg-foreground text-background rounded p-2 px-4 text-sm">
          + New application
        </Link>
      </div>

      <Suspense fallback={<p>Loading…</p>}>
        <HomeView searchParams={searchParams} />
      </Suspense>
    </>
  );
}
