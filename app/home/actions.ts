"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function addApplication(formData: FormData) {
  const supabase = await createClient();

  // Turns empty inputs into null instead of ""
  const text = (name: string) => {
    const value = formData.get(name)?.toString().trim();
    return value ? value : null;
  };

  const { error } = await supabase.from("applications").insert({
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
  });

  if (error) throw new Error(error.message);

  revalidatePath("/home"); // re-renders /home so the new row shows up
}