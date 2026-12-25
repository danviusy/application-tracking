import { one, type Application, type Company, type CompanyLocation } from "@/lib/types";

// Select string for an application with its company, location, answer and audition dates.
// The `!..._fkey` hints name which foreign key to follow.
export const APPLICATION_ROW_SELECT =
  "id, application_deadline, applied, applied_at, audition_url, notes, " +
  "company:companies!applications_company_fkey(name, website_url, instagram, announced), " +
  "location:company_locations!applications_location_fkey(label, country, city, address), " +
  "processed:processed_applications(accepted), " +
  "auditions(date)";

export type ApplicationRowRaw = Pick<
  Application,
  "id" | "application_deadline" | "applied" | "applied_at" | "audition_url" | "notes"
> & {
  company: Pick<Company, "name" | "website_url" | "instagram" | "announced"> | null;
  location: Pick<CompanyLocation, "label" | "country" | "city" | "address"> | null;
  processed: { accepted: boolean } | { accepted: boolean }[] | null;
  auditions: { date: string }[];
};

// One flat object per application, as the map preview and the export use it
export type ApplicationRow = Pick<
  Application,
  "id" | "application_deadline" | "applied" | "applied_at" | "audition_url" | "notes"
> & {
  company: string;
  website_url: string | null;
  instagram: string | null;
  announced: boolean;
  country: string | null;
  city: string | null;
  address: string | null;
  accepted: boolean | null; // null = no answer yet
  auditions: string[]; // dates, sorted
};

export function flattenApplication(r: ApplicationRowRaw): ApplicationRow {
  return {
    id: r.id,
    application_deadline: r.application_deadline,
    applied: r.applied,
    applied_at: r.applied_at,
    audition_url: r.audition_url,
    notes: r.notes,
    company: r.company?.name ?? "",
    website_url: r.company?.website_url ?? null,
    instagram: r.company?.instagram ?? null,
    announced: r.company?.announced ?? false,
    country: r.location?.country ?? null,
    city: r.location?.city ?? null,
    address: r.location?.address ?? null,
    accepted: one(r.processed)?.accepted ?? null,
    auditions: (r.auditions ?? []).map((a) => a.date).sort(),
  };
}
