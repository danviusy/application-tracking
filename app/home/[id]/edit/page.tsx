import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ApplicationForm } from "@/components/application-form";
import { ConfirmButton } from "@/components/confirm-button";
import {
  acceptToAudition,
  deleteApplication,
  deleteAudition,
  denyApplication,
  resetAnswer,
} from "@/lib/actions/applications";
import { loadCompanies } from "@/lib/companies";
import { one, type ApplicationDetails, type Audition, type Season } from "@/lib/types";
import { getI18n } from "@/lib/i18n/server";
import { LoadingText, PageTitle } from "@/components/i18n-text";

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { locale, t } = await getI18n();
  const supabase = await createClient();

  const { data: row } = await supabase
    .from("applications")
    .select(
      "*, company:companies!applications_company_fkey(*), processed:processed_applications(accepted, processed_at)",
    )
    .eq("id", id)
    .maybeSingle();

  // Not found, invalid id, or someone else's row (RLS hides it) → 404
  if (!row) notFound();
  const application = { ...row, processed: one(row.processed) } as ApplicationDetails;

  const [{ data: seasons }, { data: auditions }, companies] = await Promise.all([
    supabase
      .from("seasons")
      .select("*")
      .order("start_date", { ascending: false })
      .overrideTypes<Season[], { merge: false }>(),
    supabase
      .from("auditions")
      .select("*")
      .eq("application_id", id)
      .order("date")
      .overrideTypes<Audition[], { merge: false }>(),
    loadCompanies(supabase),
  ]);

  const processed = application.processed;
  const accepted = processed?.accepted ?? null;
  const status =
    accepted === true ? t.edit.statusAccepted : accepted === false ? t.edit.statusDenied : t.edit.statusNone;
  const dateFormat = locale === "no" ? "nb-NO" : "en-GB";

  return (
    <>
      <ApplicationForm application={application} companies={companies} seasons={seasons ?? []} />

      <section className="border rounded p-3 flex flex-col gap-2">
        <h2 className="font-semibold text-lg">{t.edit.answer}</h2>
        <p className="text-sm">{t.edit.status}: {status}</p>

        {/* Accepted to audition: saves accepted = true and adds an audition (can be used again for another round) */}
        <form action={acceptToAudition} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={application.id} />
          <label htmlFor="audition_date" className="text-sm">{t.edit.auditionDate}</label>
          <input id="audition_date" name="audition_date" type="date" required className="border rounded p-1" />
          <button type="submit" className="border rounded px-3 py-1 text-sm">
            {accepted === true ? t.edit.addAnotherAudition : t.edit.acceptedToAudition}
          </button>
        </form>

        {accepted !== false && (
          <form action={denyApplication}>
            <input type="hidden" name="id" value={application.id} />
            <button type="submit" className="border rounded px-3 py-1 text-sm">{t.edit.denied}</button>
          </form>
        )}

        {accepted !== null && (
          <form action={resetAnswer}>
            <input type="hidden" name="id" value={application.id} />
            <button type="submit" className="border rounded px-3 py-1 text-sm">{t.edit.resetAnswer}</button>
          </form>
        )}
      </section>

      <section className="border rounded p-3 flex flex-col gap-2">
        <h2 className="font-semibold text-lg">{t.edit.auditions}</h2>
        {auditions && auditions.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {auditions.map((au) => (
              <li key={au.id} className="border rounded p-2 flex justify-between items-center text-sm">
                {au.date}
                <form action={deleteAudition}>
                  <input type="hidden" name="id" value={au.id} />
                  <input type="hidden" name="application_id" value={application.id} />
                  <ConfirmButton message={t.edit.confirmDeleteAudition(au.date)} className="text-sm text-red-600">
                    {t.common.delete}
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">{t.common.none}</p>
        )}
      </section>

      <section className="border rounded p-3 flex flex-col gap-2">
        <h2 className="font-semibold text-lg">{t.edit.history}</h2>
        {application.applied_at || processed ? (
          <ul className="flex flex-col gap-1 text-sm">
            {application.applied_at && (
              <li>
                {application.applied_at} – {t.edit.appliedOn}
              </li>
            )}
            {processed && (
              <li>
                {new Date(processed.processed_at).toLocaleString(dateFormat)} – {status}
              </li>
            )}
          </ul>
        ) : (
          <p className="text-sm">{t.edit.noHistory}</p>
        )}
      </section>

      <form action={deleteApplication}>
        <input type="hidden" name="id" value={application.id} />
        <input type="hidden" name="season_id" value={application.season_id} />
        <ConfirmButton
          message={t.edit.confirmDeleteApplication(application.company.name)}
          className="border border-red-600 text-red-600 rounded px-3 py-1 text-sm"
        >
          {t.edit.deleteApplication}
        </ConfirmButton>
      </form>
    </>
  );
}

export default function EditApplicationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <>
      <PageTitle page="editApplication" />
      <Suspense fallback={<LoadingText />}>
        <EditContent params={params} />
      </Suspense>
    </>
  );
}
