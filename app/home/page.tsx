import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteApplication, deleteAllApplications } from "@/lib/actions/applications";
import { ConfirmButton } from "@/components/confirm-button";
import type { Application } from "@/lib/types";

// Reads cookies + database, so it must render inside <Suspense> (cacheComponents is on).
async function ApplicationList() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  // Proxy already guards this route; this is a second line of defence.
  if (error || !data?.claims) {
    redirect("/login");
  }

  const { data: applications } = await supabase
    .from("applications")
    .select("*")
    .order("application_deadline", { ascending: true })
    .overrideTypes<Application[], { merge: false }>();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold text-lg">My applications</h2>

        {applications && applications.length > 0 && (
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

      {applications?.length === 0 && <p className="text-sm">No applications yet.</p>}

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
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <div className="flex justify-between items-center">
        <h1 className="font-bold text-2xl">Home</h1>
        <Link href="/home/new" className="bg-foreground text-background rounded p-2 px-4 text-sm">
          + New application
        </Link>
      </div>

      <Suspense fallback={<p>Loading…</p>}>
        <ApplicationList />
      </Suspense>
    </>
  );
}
