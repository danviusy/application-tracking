"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import type { Season } from "@/lib/types";

// "Copy companies from another season" + which season. `seasons` is sorted latest period
// first, so the default is the most recent season by its dates (not by when it was created).
export function CopyFromSeason({ seasons }: { seasons: Season[] }) {
  const { t } = useI18n();
  const [copy, setCopy] = useState(false);

  return (
    <div className="flex flex-col gap-2 border rounded p-3">
      <label className="flex gap-2 items-center">
        <input name="copy_companies" type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} />
        {t.season.copyCompanies}
      </label>

      {copy && (
        <>
          <label htmlFor="copy_from" className="text-sm">{t.season.copyFrom}</label>
          <select id="copy_from" name="copy_from" defaultValue={seasons[0].id} className="border rounded p-2">
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.start_date} – {s.end_date})
              </option>
            ))}
          </select>
          <p className="text-xs">{t.season.copyHelp}</p>
        </>
      )}
    </div>
  );
}
