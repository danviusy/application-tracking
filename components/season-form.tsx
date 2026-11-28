import Link from "next/link";
import { createSeason, updateSeason } from "@/lib/actions/seasons";
import type { Season } from "@/lib/types";

// No `season` passed → create mode. Passed → edit mode.
export function SeasonForm({ season }: { season?: Season }) {
  return (
    <form action={season ? updateSeason : createSeason} className="flex flex-col gap-2 max-w-md">
      {season && <input type="hidden" name="id" value={season.id} />}

      <label htmlFor="title" className="text-sm">Title</label>
      <input id="title" name="title" defaultValue={season?.title ?? ""} required className="border rounded p-2" />

      <label htmlFor="start_date" className="text-sm">Start date</label>
      <input id="start_date" name="start_date" type="date" defaultValue={season?.start_date ?? ""} required className="border rounded p-2" />

      <label htmlFor="end_date" className="text-sm">End date</label>
      <input id="end_date" name="end_date" type="date" defaultValue={season?.end_date ?? ""} required className="border rounded p-2" />

      <div className="flex gap-3 items-center">
        <button type="submit" className="bg-foreground text-background rounded p-2 px-4">
          {season ? "Save season" : "Create season"}
        </button>
        <Link href={season ? `/home?season=${season.id}` : "/home"} className="text-sm underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}
