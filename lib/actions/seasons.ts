"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function readSeason(formData: FormData) {
  const title = formData.get("title")?.toString().trim() ?? "";
  const start_date = formData.get("start_date")?.toString() ?? "";
  const end_date = formData.get("end_date")?.toString() ?? "";
  if (!title || !start_date || !end_date) throw new Error("Title, start date and end date are required");
  if (end_date < start_date) throw new Error("End date must be on or after start date");
  return { title, start_date, end_date };
}

// Optionally copies the companies of an earlier season (see create_season in SQL)
export async function createSeason(formData: FormData) {
  const { title, start_date, end_date } = readSeason(formData);
  const copyFrom =
    formData.get("copy_companies") === "on" ? formData.get("copy_from")?.toString() || null : null;

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_season", {
    p_title: title,
    p_start_date: start_date,
    p_end_date: end_date,
    p_copy_from: copyFrom,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/home", "layout");
  redirect(`/home?season=${id}`);
}

export async function updateSeason(formData: FormData) {
  const id = formData.get("id")?.toString();
  if (!id) return;

  const supabase = await createClient();
  // The database refuses this if existing deadlines would fall outside the new dates
  const { error } = await supabase.from("seasons").update(readSeason(formData)).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  redirect(`/home?season=${id}`);
}

// Also deletes the season's applications, auditions and history (on delete cascade)
export async function deleteSeason(formData: FormData) {
  const id = formData.get("id")?.toString();
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase.from("seasons").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  redirect("/home");
}
