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
import type { Application, ApplicationEvent, Audition, Season } from "@/lib/types";

const EVENT_LABELS: Record<ApplicationEvent["type"], string> = {
  applied: "Applied",
  unapplied: "Marked as not applied",
  accepted: "Accepted to audition",
  denied: "Denied",
  answer_reset: "Answer reset",
  audition_added: "Audition added",
};

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: application } = await supabase
    .from("applications")
    .select("*")
    .eq("id", id)
    .maybeSingle<Application>();

  // Not found, invalid id, or someone else's row (RLS hides it) → 404
  if (!application) notFound();

  const [{ data: seasons }, { data: auditions }, { data: events }] = await Promise.all([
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
    supabase
      .from("application_events")
      .select("*")
      .eq("application_id", id)
      .order("created_at", { ascending: false })
      .overrideTypes<ApplicationEvent[], { merge: false }>(),
  ]);

  const status =
    application.accepted === true
      ? "Accepted to audition"
      : application.accepted === false
        ? "Denied"
        : "No answer yet";

  return (
    <>
      <ApplicationForm application={application} seasons={seasons ?? []} />

      <section className="border rounded p-3 flex flex-col gap-2">
        <h2 className="font-semibold text-lg">Answer</h2>
        <p className="text-sm">Status: {status}</p>

        {/* Accepted to audition: sets accepted = true and adds an audition (can be used again for another round) */}
        <form action={acceptToAudition} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={application.id} />
          <label htmlFor="audition_date" className="text-sm">Audition date</label>
          <input id="audition_date" name="audition_date" type="date" required className="border rounded p-1" />
          <button type="submit" className="border rounded px-3 py-1 text-sm">
            {application.accepted === true ? "Add another audition" : "Accepted to audition"}
          </button>
        </form>

        {application.accepted !== false && (
          <form action={denyApplication}>
            <input type="hidden" name="id" value={application.id} />
            <button type="submit" className="border rounded px-3 py-1 text-sm">Denied</button>
          </form>
        )}

        {application.accepted !== null && (
          <form action={resetAnswer}>
            <input type="hidden" name="id" value={application.id} />
            <button type="submit" className="border rounded px-3 py-1 text-sm">Reset answer</button>
          </form>
        )}
      </section>

      <section className="border rounded p-3 flex flex-col gap-2">
        <h2 className="font-semibold text-lg">Auditions</h2>
        {auditions && auditions.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {auditions.map((au) => (
              <li key={au.id} className="border rounded p-2 flex justify-between items-center text-sm">
                {au.date}
                <form action={deleteAudition}>
                  <input type="hidden" name="id" value={au.id} />
                  <input type="hidden" name="application_id" value={application.id} />
                  <ConfirmButton message={`Delete the audition on ${au.date}?`} className="text-sm text-red-600">
                    Delete
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">None</p>
        )}
      </section>

      <section className="border rounded p-3 flex flex-col gap-2">
        <h2 className="font-semibold text-lg">History</h2>
        {events && events.length > 0 ? (
          <ul className="flex flex-col gap-1 text-sm">
            {events.map((ev) => (
              <li key={ev.id}>
                {new Date(ev.created_at).toLocaleString()} – {EVENT_LABELS[ev.type]}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">No history yet</p>
        )}
      </section>

      <form action={deleteApplication}>
        <input type="hidden" name="id" value={application.id} />
        <input type="hidden" name="season_id" value={application.season_id} />
        <ConfirmButton
          message={`Delete ${application.company}? This also deletes its auditions and history.`}
          className="border border-red-600 text-red-600 rounded px-3 py-1 text-sm"
        >
          Delete application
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
      <h1 className="font-bold text-2xl">Edit application</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <EditContent params={params} />
      </Suspense>
    </>
  );
}
