"use client";

import Link from "next/link";
import { useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import { addApplication, updateApplication } from "@/lib/actions/applications";
import type { Application } from "@/lib/types";
import { AddressPicker, type ResolvedPlace } from "@/components/address-picker";

// No `application` passed → create mode. Passed → edit mode.
export function ApplicationForm({ application }: { application?: Application }) {
  const a = application;
  const isEdit = !!a;

  // Controlled so the address picker can react to the country and fill empty city/country
  const [country, setCountry] = useState(a?.country ?? "");
  const [city, setCity] = useState(a?.city ?? "");

  const onResolved = (place: ResolvedPlace) => {
    if (!country && place.country) setCountry(place.country);
    if (!city && place.city) setCity(place.city);
  };

  return (
    <form
      action={isEdit ? updateApplication : addApplication}
      className="flex flex-col gap-2 max-w-md"
    >
      {a && <input type="hidden" name="id" value={a.id} />}

      <input name="company" defaultValue={a?.company ?? ""} placeholder="Company" required className="border rounded p-2" />

      <input
        name="country"
        value={country}
        onChange={(e) => setCountry(e.target.value)}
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

      <input name="city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="border rounded p-2" />

      <AddressPicker
        country={country}
        initialAddress={a?.address}
        initialPlaceId={a?.place_id}
        initialPosition={a?.lat != null && a?.lng != null ? { lat: a.lat, lng: a.lng } : null}
        onResolved={onResolved}
      />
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
