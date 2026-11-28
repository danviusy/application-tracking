import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/logout-button";
import { addApplication } from "./actions";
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

        <pre className="text-xs overflow-auto">
          {JSON.stringify(applications, null, 2)}
        </pre>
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
