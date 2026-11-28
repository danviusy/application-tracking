import Link from "next/link";
import { createSeason, updateSeason } from "@/lib/actions/seasons";
import type { Season } from "@/lib/types";
import { getI18n } from "@/lib/i18n/server";

// No `season` passed → create mode. Passed → edit mode.
export async function SeasonForm({ season }: { season?: Season }) {
  const { t } = await getI18n();
  return (
    <form action={season ? updateSeason : createSeason} className="flex flex-col gap-2 max-w-md">
      {season && <input type="hidden" name="id" value={season.id} />}

      <label htmlFor="title" className="text-sm">{t.season.title}</label>
      <input id="title" name="title" defaultValue={season?.title ?? ""} required className="border rounded p-2" />

      <label htmlFor="start_date" className="text-sm">{t.season.startDate}</label>
      <input id="start_date" name="start_date" type="date" defaultValue={season?.start_date ?? ""} required className="border rounded p-2" />

      <label htmlFor="end_date" className="text-sm">{t.season.endDate}</label>
      <input id="end_date" name="end_date" type="date" defaultValue={season?.end_date ?? ""} required className="border rounded p-2" />

      <div className="flex gap-3 items-center">
        <button type="submit" className="bg-foreground text-background rounded p-2 px-4">
          {season ? t.season.save : t.season.create}
        </button>
        <Link href={season ? `/home?season=${season.id}` : "/home"} className="text-sm underline">
          {t.common.cancel}
        </Link>
      </div>
    </form>
  );
}
