import Link from "next/link";
import { createSeason, updateSeason } from "@/lib/actions/seasons";
import type { Season } from "@/lib/types";

// No `season` passed → create mode. Passed → edit mode.
export function SeasonForm({ season }: { season?: Season }) {
  return (
    <form action={season ? updateSeason : createSeason}>
      {season && <input type="hidden" name="id" value={season.id} />}

      <label htmlFor="title">Title</label>
      <input id="title" name="title" defaultValue={season?.title ?? ""} required />

      <label htmlFor="start_date">Start date</label>
      <input id="start_date" name="start_date" type="date" defaultValue={season?.start_date ?? ""} required />

      <label htmlFor="end_date">End date</label>
      <input id="end_date" name="end_date" type="date" defaultValue={season?.end_date ?? ""} required />

      <button type="submit">{season ? "Save season" : "Create season"}</button>
      <Link href={season ? `/home?season=${season.id}` : "/home"}>Cancel</Link>
    </form>
  );
}
