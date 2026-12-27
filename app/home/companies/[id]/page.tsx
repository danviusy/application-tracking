import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getI18n } from "@/lib/i18n/server";
import { LoadingText, PageTitle } from "@/components/i18n-text";
import { ConfirmButton } from "@/components/confirm-button";
import { LocationFields, locationName } from "@/components/application-form";
import { deleteCompany, deleteLocation, saveLocation, updateCompany } from "@/lib/actions/companies";
import { one, type CompanyWithLocations } from "@/lib/types";

type Params = Promise<{ id: string }>;
// ?location=<id> edits that location, ?location=new adds one
type SearchParams = Promise<{ location?: string }>;

type CompanyApplication = {
  id: string;
  application_deadline: string | null;
  applied: boolean;
  season: { title: string; start_date: string } | { title: string; start_date: string }[] | null;
};

async function CompanyContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const { location: locationParam } = await searchParams;
  const { locale, t } = await getI18n();
  const supabase = await createClient();

  const { data: company } = await supabase
    .from("companies")
    .select("*, company_locations!company_locations_company_fkey(*)")
    .eq("id", id)
    .maybeSingle<CompanyWithLocations>();

  // Not found, invalid id, or someone else's company (RLS hides it) → 404
  if (!company) notFound();

  const { data: applications } = await supabase
    .from("applications")
    .select("id, application_deadline, applied, season:seasons(title, start_date)")
    .eq("company_id", id)
    .overrideTypes<CompanyApplication[], { merge: false }>();

  const apps = (applications ?? [])
    .map((a) => ({ ...a, season: one(a.season) }))
    .sort((x, y) => (y.season?.start_date ?? "").localeCompare(x.season?.start_date ?? ""));

  const locations = [...company.company_locations].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const editing =
    locationParam === "new" ? "new" : locations.find((l) => l.id === locationParam) ?? null;

  return (
    <>
      <Link href="/home/companies" className="text-sm underline">
        ← {t.companies.back}
      </Link>

      {/* --- Company --- */}
      <form action={updateCompany} className="flex flex-col gap-2 max-w-md">
        <input type="hidden" name="id" value={company.id} />

        <label htmlFor="name" className="text-sm">{t.companies.name}</label>
        <input id="name" name="name" defaultValue={company.name} required className="border p-2" />

        <input name="website_url" type="url" defaultValue={company.website_url ?? ""} placeholder={t.form.website} className="border p-2" />
        <input name="instagram" defaultValue={company.instagram ?? ""} placeholder={t.form.instagram} className="border p-2" />
        <textarea name="notes" defaultValue={company.notes ?? ""} placeholder={t.companies.notes} className="border p-2" />

        <label className="flex gap-2 items-center">
          <input name="announced" type="checkbox" defaultChecked={company.announced} /> {t.companies.announced}
        </label>
        <label className="flex gap-2 items-center">
          <input name="project" type="checkbox" defaultChecked={company.project} /> {t.form.project}
        </label>

        <div className="flex gap-3 items-center">
          <button type="submit" className="bg-foreground text-background p-2 px-4">
            {t.companies.save}
          </button>
          <Link href="/home/companies" className="text-sm underline">
            {t.common.cancel}
          </Link>
        </div>
      </form>

      {/* --- Locations --- */}
      <section className="border p-3 flex flex-col gap-2">
        <h2 className="font-semibold text-lg">{t.companies.locationsTitle}</h2>

        {locations.length === 0 ? (
          <p className="text-sm">{t.companies.noLocations}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {locations.map((l) => {
              const name = locationName(l, locale, t.form.unnamedLocation);
              return (
                <li key={l.id} className="border p-2 flex justify-between items-center gap-3 text-sm">
                  <span>
                    {name}
                    {l.address && <span className="block text-xs">{l.address}</span>}
                  </span>
                  <span className="flex gap-3 items-center">
                    <Link href={`/home/companies/${company.id}?location=${l.id}`} className="underline">
                      {t.companies.editLocation}
                    </Link>
                    <form action={deleteLocation}>
                      <input type="hidden" name="location_id" value={l.id} />
                      <input type="hidden" name="company_id" value={company.id} />
                      <ConfirmButton message={t.companies.confirmDeleteLocation(name)} className="text-red-600">
                        {t.companies.deleteLocation}
                      </ConfirmButton>
                    </form>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {!editing && (
          <Link href={`/home/companies/${company.id}?location=new`} className="border px-3 py-1 text-sm self-start">
            {t.companies.addLocation}
          </Link>
        )}

        {/* One location form at a time, so the page only has one map */}
        {editing && (
          <form action={saveLocation} className="flex flex-col gap-2 max-w-md border-t pt-3">
            <h3 className="font-semibold">
              {editing === "new" ? t.companies.newLocationTitle : t.companies.editLocationTitle}
            </h3>
            <input type="hidden" name="company_id" value={company.id} />
            {editing !== "new" && <input type="hidden" name="location_id" value={editing.id} />}

            <LocationFields
              key={editing === "new" ? "new" : editing.id}
              location={editing === "new" ? undefined : editing}
            />

            <div className="flex gap-3 items-center">
              <button type="submit" className="bg-foreground text-background p-2 px-4">
                {t.companies.saveLocation}
              </button>
              <Link href={`/home/companies/${company.id}`} className="text-sm underline">
                {t.common.cancel}
              </Link>
            </div>
          </form>
        )}
      </section>

      {/* --- Applications, newest season first --- */}
      <section className="border p-3 flex flex-col gap-2">
        <h2 className="font-semibold text-lg">{t.companies.applicationsTitle}</h2>
        {apps.length === 0 ? (
          <p className="text-sm">{t.companies.noApplications}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {apps.map((a) => (
              <li key={a.id}>
                <Link href={`/home/${a.id}/edit`} className="underline">
                  {a.season?.title}
                </Link>
                {a.application_deadline && ` – ${t.home.deadline}: ${a.application_deadline}`}
                {a.applied && ` – ${t.form.applied}`}
              </li>
            ))}
          </ul>
        )}
      </section>

      <form action={deleteCompany}>
        <input type="hidden" name="id" value={company.id} />
        <ConfirmButton
          message={t.companies.confirmDelete(company.name, apps.length)}
          className="border border-red-600 text-red-600 px-3 py-1 text-sm"
        >
          {t.companies.delete}
        </ConfirmButton>
      </form>
    </>
  );
}

export default function CompanyPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <>
      <PageTitle page="editCompany" />
      <Suspense fallback={<LoadingText />}>
        <CompanyContent params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
