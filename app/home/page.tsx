import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/logout-button";
import { addApplication, deleteApplication, deleteAllApplications, updateApplication } from "./actions";
import { ConfirmButton } from "@/components/confirm-button";
import { COUNTRIES } from "@/lib/countries";


// Reads cookies + database, so it must render inside <Suspense> (cacheComponents is on).
async function HomeContent() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  // Proxy already guards this route; this is a second line of defence.
  if (error || !data?.claims) {
    redirect("/login");
  }

  const { data: applications } = await supabase
    .from("applications")
    .select("*")
    .order("application_deadline", { ascending: true });

  return (
    <>
      <nav className="w-full flex justify-center border-b border-b-foreground/10 h-16">
        <div className="w-full max-w-5xl flex justify-between items-center p-3 px-5 text-sm">
          <span className="font-semibold">Application tracking</span>
          <div className="flex items-center gap-4">
            {data.claims.email}
            <LogoutButton />
          </div>
        </div>
      </nav>

      <div className="w-full max-w-5xl p-5 flex flex-col gap-6">
        <h1 className="font-bold text-2xl">Home</h1>

        <form action={addApplication} className="flex flex-col gap-2 max-w-md">
          <input name="company" placeholder="Company" required className="border rounded p-2" />
          <input
            name="country"
            placeholder="Country"
            list="country-options"
            autoComplete="off"
            className="border rounded p-2"
          />
          <datalist id="country-options">
            {COUNTRIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <input name="city" placeholder="City" className="border rounded p-2" />
          <input name="website_url" type="url" placeholder="Website" className="border rounded p-2" />
          <input name="audition_url" type="url" placeholder="Audition link" className="border rounded p-2" />
          <input name="instagram" placeholder="Instagram" className="border rounded p-2" />

          <label className="text-sm">Application deadline</label>
          <input name="application_deadline" type="date" className="border rounded p-2" />

          <label className="text-sm">Audition date</label>
          <input name="audition_date" type="date" className="border rounded p-2" />

          <textarea name="notes" placeholder="Notes" className="border rounded p-2" />

          <label className="flex gap-2 items-center">
            <input name="applied" type="checkbox" /> Applied
          </label>
          <label className="flex gap-2 items-center">
            <input name="announced" type="checkbox" /> Announced
          </label>

          <button type="submit" className="bg-foreground text-background rounded p-2">
            Add
          </button>
        </form>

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
              <li key={app.id} className="border rounded p-3 flex flex-col gap-3">
                {/* Top line: name + delete */}
                <div className="flex justify-between items-center">
                  <span>
                    {app.company}
                    {app.city && `, ${app.city}`}
                    {app.country && `, ${app.country}`}
                  </span>

                  <form action={deleteApplication}>
                    <input type="hidden" name="id" value={app.id} />
                    <ConfirmButton message={`Delete ${app.company}?`} className="text-sm text-red-600">
                      Delete
                    </ConfirmButton>
                  </form>
                </div>

                {/* Edit form, hidden until "Edit" is clicked */}
                <details>
                  <summary className="text-sm cursor-pointer select-none">Edit</summary>

                  <form action={updateApplication} className="flex flex-col gap-2 max-w-md mt-2">
                    <input type="hidden" name="id" value={app.id} />

                    <input name="company" defaultValue={app.company} required className="border rounded p-2" />
                    <input name="country" defaultValue={app.country ?? ""} list="country-options" autoComplete="off" className="border rounded p-2" />
                    <input name="city" defaultValue={app.city ?? ""} placeholder="City" className="border rounded p-2" />
                    <input name="website_url" type="url" defaultValue={app.website_url ?? ""} placeholder="Website" className="border rounded p-2" />
                    <input name="audition_url" type="url" defaultValue={app.audition_url ?? ""} placeholder="Audition link" className="border rounded p-2" />
                    <input name="instagram" defaultValue={app.instagram ?? ""} placeholder="Instagram" className="border rounded p-2" />

                    <label className="text-sm">Application deadline</label>
                    <input name="application_deadline" type="date" defaultValue={app.application_deadline ?? ""} className="border rounded p-2" />

                    <label className="text-sm">Audition date</label>
                    <input name="audition_date" type="date" defaultValue={app.audition_date ?? ""} className="border rounded p-2" />

                    <textarea name="notes" defaultValue={app.notes ?? ""} placeholder="Notes" className="border rounded p-2" />

                    <label className="flex gap-2 items-center">
                      <input name="applied" type="checkbox" defaultChecked={app.applied} /> Applied
                    </label>
                    <label className="flex gap-2 items-center">
                      <input name="announced" type="checkbox" defaultChecked={app.announced} /> Announced
                    </label>

                    <button type="submit" className="bg-foreground text-background rounded p-2">
                      Save
                    </button>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col items-center">
      <Suspense fallback={<p className="p-5">Loading…</p>}>
        <HomeContent />
      </Suspense>
    </main>
  );
}
