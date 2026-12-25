import type { SupabaseClient } from "@supabase/supabase-js";
import type { CompanyWithLocations } from "@/lib/types";

// All the user's companies with their locations, for the application form.
// The `!company_locations_company_fkey` hint names the foreign key to follow.
export async function loadCompanies(supabase: SupabaseClient): Promise<CompanyWithLocations[]> {
  const { data, error } = await supabase
    .from("companies")
    .select("*, company_locations!company_locations_company_fkey(*)")
    .order("name")
    .overrideTypes<CompanyWithLocations[], { merge: false }>();
  if (error) throw new Error(error.message);
  return data ?? [];
}
