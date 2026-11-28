import Link from "next/link";
import { COUNTRIES } from "@/lib/countries";
import { addApplication, updateApplication } from "@/lib/actions/applications";
import type { Application } from "@/lib/types";

// No `application` passed → create mode. Passed → edit mode.
export function ApplicationForm({ application }: { application?: Application }) {
  const a = application;
  const isEdit = !!a;

  return (
    <form
      action={isEdit ? updateApplication : addApplication}
      className="flex flex-col gap-2 max-w-md"
    >
      {a && <input type="hidden" name="id" value={a.id} />}

      <input name="company" defaultValue={a?.company ?? ""} placeholder="Company" required className="border rounded p-2" />

      <input
        name="country"
        defaultValue={a?.country ?? ""}
        placeholder="Country"
        list="country-options"
        autoComplete="off"
        className="border rounded p-2"
      />
      <datalist id="country-options">
        {COUNTRIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <input name="city" defaultValue={a?.city ?? ""} placeholder="City" className="border rounded p-2" />
      <input name="website_url" type="url" defaultValue={a?.website_url ?? ""} placeholder="Website" className="border rounded p-2" />
      <input name="audition_url" type="url" defaultValue={a?.audition_url ?? ""} placeholder="Audition link" className="border rounded p-2" />
      <input name="instagram" defaultValue={a?.instagram ?? ""} placeholder="Instagram" className="border rounded p-2" />

      <label className="text-sm">Application deadline</label>
      <input name="application_deadline" type="date" defaultValue={a?.application_deadline ?? ""} className="border rounded p-2" />

      <label className="text-sm">Audition date</label>
      <input name="audition_date" type="date" defaultValue={a?.audition_date ?? ""} className="border rounded p-2" />

      <textarea name="notes" defaultValue={a?.notes ?? ""} placeholder="Notes" className="border rounded p-2" />

      <label className="flex gap-2 items-center">
        <input name="applied" type="checkbox" defaultChecked={a?.applied ?? false} /> Applied
      </label>
      <label className="flex gap-2 items-center">
        <input name="announced" type="checkbox" defaultChecked={a?.announced ?? false} /> Announced
      </label>

      <div className="flex gap-3 items-center">
        <button type="submit" className="bg-foreground text-background rounded p-2 px-4">
          {isEdit ? "Save changes" : "Add application"}
        </button>
        <Link href="/home" className="text-sm underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}
