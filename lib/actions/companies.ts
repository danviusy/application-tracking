"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { toStoredCountry } from "@/lib/countries";

function text(formData: FormData, name: string) {
  const value = formData.get(name)?.toString().trim();
  return value ? value : null;
}

function number(formData: FormData, name: string) {
  const value = text(formData, name);
  if (value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// Rename / edit a company. The name is unique per user (ignoring case).
export async function updateCompany(formData: FormData) {
  const id = text(formData, "id");
  const name = text(formData, "name");
  if (!id || !name) throw new Error("Name is required");

  const supabase = await createClient();
  const { error } = await supabase
    .from("companies")
    .update({
      name,
      website_url: text(formData, "website_url"),
      instagram: text(formData, "instagram"),
      notes: text(formData, "notes"),
      announced: formData.get("announced") === "on",
      project: formData.get("project") === "on",
    })
    .eq("id", id);
  if (error) {
    throw new Error(error.code === "23505" ? `Another company is already called "${name}"` : error.message);
  }

  revalidatePath("/home", "layout"); // the name shows on many pages
  redirect("/home/companies");
}

// Also deletes the company's applications (all seasons), answers and auditions
export async function deleteCompany(formData: FormData) {
  const id = text(formData, "id");
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase.from("companies").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/home", "layout");
  redirect("/home/companies");
}

// Create (no id) or update a location of a company
export async function saveLocation(formData: FormData) {
  const companyId = text(formData, "company_id");
  if (!companyId) throw new Error("Company is required");
  const id = text(formData, "location_id");

  // lat/lng must be saved together (the database enforces this too)
  let lat = number(formData, "lat");
  let lng = number(formData, "lng");
  if (lat === null || lng === null) lat = lng = null;

  const fields = {
    label: text(formData, "location_label"),
    country: toStoredCountry(text(formData, "country")),
    city: text(formData, "city"),
    address: text(formData, "address"),
    place_id: text(formData, "place_id"),
    lat,
    lng,
  };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("company_locations").update(fields).eq("id", id).eq("company_id", companyId)
    : await supabase.from("company_locations").insert({ ...fields, company_id: companyId });
  if (error) throw new Error(error.message);

  revalidatePath("/home", "layout");
  redirect(`/home/companies/${companyId}`);
}

// Applications/auditions using the location keep their data; their location becomes empty
export async function deleteLocation(formData: FormData) {
  const id = text(formData, "location_id");
  const companyId = text(formData, "company_id");
  if (!id || !companyId) return;

  const supabase = await createClient();
  const { error } = await supabase.from("company_locations").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/home", "layout");
  redirect(`/home/companies/${companyId}`);
}
