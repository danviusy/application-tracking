"use client";

import { useRouter } from "next/navigation";
import type { Season } from "@/lib/types";

// Switches /home to another season (keeps the current list/map view)
export function SeasonSelect({
  seasons,
  currentId,
  view,
}: {
  seasons: Season[];
  currentId: string;
  view: "list" | "map";
}) {
  const router = useRouter();

  return (
    <select
      aria-label="Season"
      className="border rounded p-1"
      value={currentId}
      onChange={(e) => router.push(`/home?season=${e.target.value}&view=${view}`)}
    >
      {seasons.map((s) => (
        <option key={s.id} value={s.id}>
          {s.title} ({s.start_date} – {s.end_date})
        </option>
      ))}
    </select>
  );
}
