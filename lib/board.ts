// The boxes on the season board. Each box is ONE database query that filters, sorts and
// limits on the server, so the board loads only the rows it shows (5 per box) plus a count.
// "See more" (/home/all-companies?filter=<box>) uses the same queries with pagination.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { todayISO } from "@/lib/seasons";
import { containsPattern } from "@/lib/like";

export const BOXES = [
  "upcoming-auditions",
  "not-announced",
  "announced",
  "applied",
  "missed",
  "denied",
  "past-auditions",
] as const;
export type BoxKey = (typeof BOXES)[number];
export type SortDir = "asc" | "desc";

export const BOARD_PREVIEW = 10; // rows per box on the board
export const PAST_BOXES: BoxKey[] = ["missed", "denied", "past-auditions"];

export type BoardItem = {
  key: string;
  applicationId: string;
  company: string;
  deadline: string | null;
  auditionDate?: string;
  appliedAt?: string | null;
  processedAt?: string;
};

export function isBox(value: unknown): value is BoxKey {
  return BOXES.includes(value as BoxKey);
}

export function readDir(value: unknown): SortDir {
  return value === "asc" ? "asc" : "desc"; // default: descending
}

// URL parameter holding one box's sort direction on the board, e.g. ?o_applied=asc
export const dirParam = (box: BoxKey) => `o_${box}`;

export function boxTitle(box: BoxKey, t: Dictionary): string {
  return {
    "upcoming-auditions": t.home.upcomingAuditions,
    "not-announced": t.home.notAnnounced,
    announced: t.home.announced,
    applied: t.home.applied,
    missed: t.home.missed,
    denied: t.home.denied,
    "past-auditions": t.home.pastAuditions,
  }[box];
}

// What each box sorts by (shown as a hint next to the arrow)
export function boxSortLabel(box: BoxKey, t: Dictionary): string {
  switch (box) {
    case "upcoming-auditions":
    case "past-auditions":
      return t.home.sortAuditionDate;
    case "announced":
    case "missed":
      return t.home.sortDeadline;
    case "applied":
      return t.home.sortAppliedAt;
    case "denied":
      return t.home.sortAnsweredAt;
    case "not-announced":
      return t.home.sortUpdated;
  }
}

type One<T> = T | T[] | null;
const first = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

type ApplicationRaw = {
  id: string;
  application_deadline: string | null;
  applied_at: string | null;
  companies: One<{ name: string }>;
};

type AuditionRaw = {
  id: string;
  date: string;
  application_id: string;
  applications: { application_deadline: string | null; companies: One<{ name: string }> };
};

type DeniedRaw = {
  id: string;
  processed_at: string;
  applications: { id: string; application_deadline: string | null; companies: One<{ name: string }> };
};

// Loads rows [from, to] of one box, plus the box's total count.
// `search`: only companies whose name contains this text (case-insensitive).
export async function loadBox(
  supabase: SupabaseClient,
  box: BoxKey,
  seasonId: string,
  dir: SortDir,
  from: number,
  to: number,
  search = "",
): Promise<{ items: BoardItem[]; total: number }> {
  const ascending = dir === "asc";
  const today = todayISO();
  const pattern = search.trim() ? containsPattern(search) : null;

  // --- Auditions (sorted by audition date) ---
  if (box === "upcoming-auditions" || box === "past-auditions") {
    let base = supabase
      .from("auditions")
      .select(
        "id, date, application_id, applications!inner(application_deadline, season_id, companies!applications_company_fkey!inner(name))",
        { count: "exact" },
      )
      .eq("applications.season_id", seasonId);
    if (pattern) base = base.ilike("applications.companies.name", pattern);
    const { data, count, error } = await (box === "upcoming-auditions"
      ? base.gte("date", today)
      : base.lt("date", today))
      .order("date", { ascending })
      .order("id")
      .range(from, to)
      .overrideTypes<AuditionRaw[], { merge: false }>();
    if (error) throw new Error(error.message);
    return {
      total: count ?? 0,
      items: (data ?? []).map((a) => ({
        key: a.id,
        applicationId: a.application_id,
        company: first(a.applications.companies)?.name ?? "",
        deadline: a.applications.application_deadline,
        auditionDate: a.date,
      })),
    };
  }

  // --- Denied (sorted by when the answer came) ---
  if (box === "denied") {
    let deniedQuery = supabase
      .from("processed_applications")
      .select(
        "id, processed_at, applications!inner(id, application_deadline, season_id, companies!applications_company_fkey!inner(name))",
        { count: "exact" },
      )
      .eq("accepted", false)
      .eq("applications.season_id", seasonId);
    if (pattern) deniedQuery = deniedQuery.ilike("applications.companies.name", pattern);
    const { data, count, error } = await deniedQuery
      .order("processed_at", { ascending })
      .order("id")
      .range(from, to)
      .overrideTypes<DeniedRaw[], { merge: false }>();
    if (error) throw new Error(error.message);
    return {
      total: count ?? 0,
      items: (data ?? []).map((p) => ({
        key: p.id,
        applicationId: p.applications.id,
        company: first(p.applications.companies)?.name ?? "",
        deadline: p.applications.application_deadline,
        processedAt: p.processed_at,
      })),
    };
  }

  // --- Applications without an answer ---
  // `processed_applications(id)` + `is null` keeps only rows WITHOUT an answer
  let query = supabase
    .from("applications")
    .select(
      "id, application_deadline, applied_at, companies!applications_company_fkey!inner(name, announced), processed_applications(id)",
      { count: "exact" },
    )
    .eq("season_id", seasonId)
    .is("processed_applications", null);
  if (pattern) query = query.ilike("companies.name", pattern);

  const notPassed = `application_deadline.is.null,application_deadline.gte.${today}`;
  switch (box) {
    case "not-announced": // recently added/updated first (updated_at = created_at on insert)
      query = query
        .eq("applied", false)
        .eq("companies.announced", false)
        .or(notPassed)
        .order("updated_at", { ascending });
      break;
    case "announced":
      query = query
        .eq("applied", false)
        .eq("companies.announced", true)
        .or(notPassed)
        .order("application_deadline", { ascending, nullsFirst: false })
        .order("updated_at", { ascending });
      break;
    case "applied":
      query = query
        .eq("applied", true)
        .order("applied_at", { ascending, nullsFirst: false })
        .order("updated_at", { ascending });
      break;
    case "missed":
      query = query
        .eq("applied", false)
        .lt("application_deadline", today)
        .order("application_deadline", { ascending })
        .order("updated_at", { ascending });
      break;
  }

  const { data, count, error } = await query
    .order("id") // tie-breaker so pages never overlap
    .range(from, to)
    .overrideTypes<ApplicationRaw[], { merge: false }>();
  if (error) throw new Error(error.message);
  return {
    total: count ?? 0,
    items: (data ?? []).map((a) => ({
      key: a.id,
      applicationId: a.id,
      company: first(a.companies)?.name ?? "",
      deadline: a.application_deadline,
      appliedAt: box === "applied" ? a.applied_at : undefined,
    })),
  };
}
