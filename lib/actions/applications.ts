"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function addApplication(formData: FormData) {
  const supabase = await createClient();

  const { error } = await supabase.from("applications").insert(readFields(formData));
  if (error) throw new Error(error.message);

  revalidatePath("/home");
  redirect("/home");
}

export async function deleteApplication(formData: FormData) {
  const supabase = await createClient();
  const id = formData.get("id")?.toString();
  if (!id) return;

  const { error } = await supabase.from("applications").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/home");
}

export async function deleteAllApplications() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return;

  const { error } = await supabase
    .from("applications")
    .delete()
    .eq("user_id", data.claims.sub);

  if (error) throw new Error(error.message);

  revalidatePath("/home");
}

export async function updateApplication(formData: FormData) {
  const supabase = await createClient();
  const id = formData.get("id")?.toString();
  if (!id) return;

  const { error } = await supabase
    .from("applications")
    .update(readFields(formData))
    .eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/home");
  redirect("/home");
}

// Reads the form fields into a row object (shared by add + update)
function readFields(formData: FormData) {
  const text = (name: string) => {
    const value = formData.get(name)?.toString().trim();
    return value ? value : null;
  };

  return {
    company: text("company"),
    country: text("country"),
    city: text("city"),
    website_url: text("website_url"),
    audition_url: text("audition_url"),
    instagram: text("instagram"),
    application_deadline: text("application_deadline"),
    audition_date: text("audition_date"),
    notes: text("notes"),
    applied: formData.get("applied") === "on",
    announced: formData.get("announced") === "on",
  };
}
