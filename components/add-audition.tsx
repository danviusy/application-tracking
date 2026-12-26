"use client";

import { useState } from "react";
import { acceptToAudition } from "@/lib/actions/applications";
import { useI18n } from "@/lib/i18n/client";

// Header of the Auditions box: title + "Add another audition" button in the upper right.
// The button opens a date picker under the header (press again to close it).
export function AddAudition({ applicationId, title }: { applicationId: string; title: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  const save = async (formData: FormData) => {
    await acceptToAudition(formData); // adds the audition (the application is already accepted)
    setOpen(false);
  };

  return (
    <>
      <div className="flex justify-between items-center gap-2">
        <h2 className="font-semibold text-lg">{title}</h2>
        <button
          type="button"
          aria-pressed={open}
          onClick={() => setOpen((o) => !o)}
          className={`border px-3 py-1 text-sm ${open ? "bg-foreground text-background" : ""}`}
        >
          {t.edit.addAnotherAudition}
        </button>
      </div>

      {open && (
        <form action={save} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={applicationId} />
          <label htmlFor="new_audition_date" className="text-sm">{t.edit.auditionDate}</label>
          <input id="new_audition_date" name="audition_date" type="date" required className="border p-1" />
          <button type="submit" className="border px-3 py-1 text-sm">
            {t.edit.saveAudition}
          </button>
        </form>
      )}
    </>
  );
}
