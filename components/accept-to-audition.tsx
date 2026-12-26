"use client";

import { useState } from "react";
import { acceptToAudition } from "@/lib/actions/applications";
import { useI18n } from "@/lib/i18n/client";

// "Accepted to audition" checkbox: ticking it shows the audition date picker.
// Saving sets accepted = true and adds an audition (can be used again for another round).
// Unticking only hides the picker; use "Reset answer" to undo an acceptance.
export function AcceptToAudition({ applicationId, accepted }: { applicationId: string; accepted: boolean }) {
  const { t } = useI18n();
  const [checked, setChecked] = useState(accepted);

  return (
    <form action={acceptToAudition} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={applicationId} />
      <label className="flex gap-2 items-center text-sm">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        {t.edit.acceptedToAudition}
      </label>

      {checked && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="audition_date" className="text-sm">{t.edit.auditionDate}</label>
          <input id="audition_date" name="audition_date" type="date" required className="border rounded p-1" />
          <button type="submit" className="border rounded px-3 py-1 text-sm">
            {accepted ? t.edit.addAnotherAudition : t.edit.saveAudition}
          </button>
        </div>
      )}
    </form>
  );
}
