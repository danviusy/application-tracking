export type Application = {
  id: string;
  user_id: string;
  company: string;
  country: string | null;
  city: string | null;
  website_url: string | null;
  audition_url: string | null;
  instagram: string | null;
  application_deadline: string | null; // YYYY-MM-DD
  audition_date: string | null; // YYYY-MM-DD
  notes: string | null;
  applied: boolean;
  announced: boolean;
  created_at: string;
  updated_at: string;
};

export type NewApplication = Omit<
  Application,
  "id" | "user_id" | "created_at" | "updated_at"
>;
