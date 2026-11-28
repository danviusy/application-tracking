import type { Season } from "@/lib/types";

// Today's date as YYYY-MM-DD (UTC), comparable with Postgres `date` strings.
export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

// Which season /home opens on when none is picked:
//  1. a season that contains today (if several overlap, the one that started last)
//  2. otherwise the season that starts most recently
export function pickDefaultSeason(seasons: Season[], today: string): Season | null {
  if (seasons.length === 0) return null;
  const byStartDesc = [...seasons].sort((a, b) => b.start_date.localeCompare(a.start_date));
  return (
    byStartDesc.find((s) => s.start_date <= today && today <= s.end_date) ?? byStartDesc[0]
  );
}
