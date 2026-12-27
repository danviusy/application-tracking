"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { toStoredCountry } from "@/lib/countries";
import { IMPORT_MAX_ROWS, type ImportPayload } from "@/lib/spreadsheet";
import { escapeLike } from "@/lib/like";

const DUPLICATE_MESSAGE = "This company already has an application in this season";

// Create or update an application. The company (found by name, or created) and the
// location are saved in the same database transaction (save_application in SQL).
export async function saveApplication(formData: FormData) {
  const text = (name: string) => {
    const value = formData.get(name)?.toString().trim();
    return value ? value : null;
  };
  const number = (name: string) => {
    const value = text(name);
    if (value === null) return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };

  const seasonId = text("season_id");
  if (!seasonId) throw new Error("Season is required");
  if (!text("company")) throw new Error("Company is required");

  // lat/lng must be saved together (the database enforces this too)
  let lat = number("lat");
  let lng = number("lng");
  if (lat === null || lng === null) lat = lng = null;

  const id = text("id");
  const applied = formData.get("applied") === "on";

  const payload = {
    id,
    season_id: seasonId,
    company: text("company"),
    website_url: text("website_url"),
    instagram: text("instagram"),
    announced: formData.get("announced") === "on",
    location_id: text("location_id"),
    location: {
      label: text("location_label"),
      country: toStoredCountry(text("country")),
      city: text("city"),
      address: text("address"),
      place_id: text("place_id"),
      lat,
      lng,
    },
    audition_url: text("audition_url"),
    application_deadline: text("application_deadline"),
    applied,
    applied_at: applied ? text("applied_at") : null, // empty = today (set by the database)
    notes: text("notes"),
  };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_application", { p: payload });
  if (error) throw new Error(error.code === "23505" ? DUPLICATE_MESSAGE : error.message);

  // "Project" is saved separately (save_application doesn't know it). Company names are
  // unique per user ignoring case, so an escaped ILIKE without wildcards hits exactly that one.
  const { error: projectError } = await supabase
    .from("companies")
    .update({ project: formData.get("project") === "on" })
    .ilike("name", escapeLike(payload.company!));
  if (projectError) throw new Error(projectError.message);

  revalidatePath("/home");
  if (id) revalidatePath(`/home/${id}/edit`); // so the edit page shows the saved values next time
  redirect(`/home?season=${seasonId}`);
}

export async function deleteApplication(formData: FormData) {
  const id = formData.get("id")?.toString();
  const seasonId = formData.get("season_id")?.toString();
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase.from("applications").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  redirect(seasonId ? `/home?season=${seasonId}` : "/home");
}

// Deletes every application in one season (companies and their locations are kept)
export async function deleteAllApplications(formData: FormData) {
  const seasonId = formData.get("season_id")?.toString();
  if (!seasonId) return;

  const supabase = await createClient();
  const { error } = await supabase.from("applications").delete().eq("season_id", seasonId);
  if (error) throw new Error(error.message);

  revalidatePath("/home");
}

// --- Answer from the company (stored in processed_applications) ------------------------

// Saves accepted = true and creates an audition row, in one database transaction
export async function acceptToAudition(formData: FormData) {
  const id = formData.get("id")?.toString();
  const date = formData.get("audition_date")?.toString();
  if (!id || !date) throw new Error("Audition date is required");

  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_to_audition", {
    p_application_id: id,
    p_date: date,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  revalidatePath(`/home/${id}/edit`);
}

export async function denyApplication(formData: FormData) {
  const id = formData.get("id")?.toString();
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("processed_applications")
    .upsert(
      { application_id: id, accepted: false, processed_at: new Date().toISOString() },
      { onConflict: "application_id" },
    );
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  revalidatePath(`/home/${id}/edit`);
}

// Undo a wrong answer: back to "no answer yet"
export async function resetAnswer(formData: FormData) {
  const id = formData.get("id")?.toString();
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase.from("processed_applications").delete().eq("application_id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  revalidatePath(`/home/${id}/edit`);
}

export async function deleteAudition(formData: FormData) {
  const id = formData.get("id")?.toString();
  const applicationId = formData.get("application_id")?.toString();
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase.from("auditions").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  if (applicationId) revalidatePath(`/home/${applicationId}/edit`);
}

// --- Import from spreadsheet ----------------------------------------------------------

// Rows are parsed in the browser (lib/spreadsheet.ts); everything is re-validated here
// because a server action can be called with any data.
export async function importApplications(
  seasonId: string,
  rows: ImportPayload[],
): Promise<{ imported: number; skipped: string[] }> {
  if (typeof seasonId !== "string" || !seasonId) throw new Error("Season is required");
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("Nothing to import");
  if (rows.length > IMPORT_MAX_ROWS) throw new Error(`At most ${IMPORT_MAX_ROWS} rows per import`);

  const str = (v: unknown, max = 2000) =>
    typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
  const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const num = (v: unknown, limit: number) =>
    typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= limit ? v : null;
  const link = (v: unknown) => {
    const s = str(v);
    if (!s) return null;
    try {
      const u = new URL(s);
      return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
    } catch {
      return null;
    }
  };

  const records = rows.map((r) => {
    const company = str(r?.company, 300);
    if (!company) throw new Error("Every row needs a company");
    let lat = num(r.lat, 90);
    let lng = num(r.lng, 180);
    if (lat === null || lng === null) lat = lng = null;

    return {
      company,
      country: toStoredCountry(str(r.country, 200)),
      city: str(r.city, 200),
      website_url: link(r.website_url),
      audition_url: link(r.audition_url),
      instagram: str(r.instagram, 200),
      application_deadline: date(r.application_deadline),
      notes: str(r.notes, 10000),
      applied: r.applied === true,
      announced: r.announced === true,
      lat,
      lng,
    };
  });

  const supabase = await createClient();
  // One call = one transaction: if any row is rejected (e.g. deadline outside the
  // season), nothing is imported
  const { data, error } = await supabase.rpc("import_applications", {
    p_season_id: seasonId,
    p_rows: records,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  const result = data as { imported: number; skipped: string[] };
  return { imported: result.imported, skipped: result.skipped ?? [] };
}
