"use client";

import { useState } from "react";
import { acceptToAudition, denyApplication } from "@/lib/actions/applications";
import { useI18n } from "@/lib/i18n/client";

// "Accepted to audition" and "Denied" side by side. Using one hides the other:
// - "Accepted to audition" opens the audition date picker (press again to close it) and hides "Denied".
//   Saving marks the application accepted and adds the audition. Later rounds: the Auditions box.
// - "Denied" saves the answer right away; after that only "Reset answer" (on the page) is offered.
// `accepted`: the saved answer (null = no answer yet).
export function AnswerButtons({ applicationId, accepted }: { applicationId: string; accepted: boolean | null }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false); // date picker shown

  const saveAudition = async (formData: FormData) => {
    await acceptToAudition(formData);
    setOpen(false);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2 items-center">
        {/* Only before an answer; more auditions are added in the Auditions box */}
        {accepted === null && (
          <button
            type="button"
            aria-pressed={open}
            onClick={() => setOpen((o) => !o)}
            className={`default-border success-button border px-3 py-1 text-sm ${open ? "bg-foreground text-background" : ""}`}
          >
            {t.edit.acceptedToAudition}
          </button>
        )}

        {/* Hidden once accepted, or while the date picker is open */}
        {accepted === null && !open && (
          <form action={denyApplication}>
            <input type="hidden" name="id" value={applicationId} />
            <button type="submit" className="default-border danger-button px-3 py-1 text-sm">
              {t.edit.denied}
            </button>
          </form>
        )}
      </div>

      {open && (
        <form action={saveAudition} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={applicationId} />
          <label htmlFor="audition_date" className="text-sm">{t.edit.auditionDate}</label>
          <input id="audition_date" name="audition_date" type="date" required className="border p-1" />
          <button type="submit" className="border px-3 py-1 text-sm">
            {t.edit.saveAudition}
          </button>
        </form>
      )}
    </div>
  );
}
