"use client";

import Link from "next/link";
import { useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import { addApplication, updateApplication } from "@/lib/actions/applications";
import type { Application, Season } from "@/lib/types";
import { AddressPicker, type ResolvedPlace } from "@/components/address-picker";

// No `application` passed → create mode. Passed → edit mode.
export function ApplicationForm({
  application,
  seasons,
  defaultSeasonId,
}: {
  application?: Application;
  seasons: Season[];
  defaultSeasonId?: string;
}) {
  const a = application;
  const isEdit = !!a;

  // The deadline must fall inside the selected season (the database enforces this too)
  const [seasonId, setSeasonId] = useState(a?.season_id ?? defaultSeasonId ?? seasons[0]?.id ?? "");
  const season = seasons.find((s) => s.id === seasonId);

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

      <label htmlFor="season_id" className="text-sm">Season</label>
      <select id="season_id" name="season_id" value={seasonId} onChange={(e) => setSeasonId(e.target.value)} required className="border rounded p-2">
        {seasons.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title} ({s.start_date} – {s.end_date})
          </option>
        ))}
      </select>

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
      <input
        name="application_deadline"
        type="date"
        defaultValue={a?.application_deadline ?? ""}
        min={season?.start_date}
        max={season?.end_date}
        className="border rounded p-2"
      />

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
        <Link href={seasonId ? `/home?season=${seasonId}` : "/home"} className="text-sm underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}
