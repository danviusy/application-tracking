"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function addApplication(formData: FormData) {
  const supabase = await createClient();
  const fields = readFields(formData);

  const { error } = await supabase.from("applications").insert(fields);
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  redirect(`/home?season=${fields.season_id}`);
}

export async function updateApplication(formData: FormData) {
  const id = formData.get("id")?.toString();
  if (!id) return;

  const supabase = await createClient();
  const fields = readFields(formData);

  const { error } = await supabase.from("applications").update(fields).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  redirect(`/home?season=${fields.season_id}`);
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

// Deletes every application in one season
export async function deleteAllApplications(formData: FormData) {
  const seasonId = formData.get("season_id")?.toString();
  if (!seasonId) return;

  const supabase = await createClient();
  const { error } = await supabase.from("applications").delete().eq("season_id", seasonId);
  if (error) throw new Error(error.message);

  revalidatePath("/home");
}

// --- Answer from the company (history rows are written by a database trigger) -----------

// Sets accepted = true and creates an audition row, in one database transaction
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
  await setAccepted(formData, false);
}

// Undo a wrong answer: back to "no answer yet"
export async function resetAnswer(formData: FormData) {
  await setAccepted(formData, null);
}

async function setAccepted(formData: FormData, accepted: boolean | null) {
  const id = formData.get("id")?.toString();
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase.from("applications").update({ accepted }).eq("id", id);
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

// Reads the form fields into a row object (shared by add + update)
function readFields(formData: FormData) {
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

  const season_id = text("season_id");
  if (!season_id) throw new Error("Season is required");

  // lat/lng must be saved together (the database enforces this too)
  let lat = number("lat");
  let lng = number("lng");
  if (lat === null || lng === null) {
    lat = null;
    lng = null;
  }

  return {
    season_id,
    company: text("company"),
    country: text("country"),
    city: text("city"),
    address: text("address"),
    place_id: text("place_id"),
    lat,
    lng,
    website_url: text("website_url"),
    audition_url: text("audition_url"),
    instagram: text("instagram"),
    application_deadline: text("application_deadline"),
    notes: text("notes"),
    applied: formData.get("applied") === "on",
    announced: formData.get("announced") === "on",
  };
}
