"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { countryLabel, countryNames } from "@/lib/countries";
import { useI18n } from "@/lib/i18n/client";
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
  const { locale, t } = useI18n();
  const countryOptions = useMemo(() => countryNames(locale), [locale]);

  // The deadline must fall inside the selected season (the database enforces this too)
  const [seasonId, setSeasonId] = useState(a?.season_id ?? defaultSeasonId ?? seasons[0]?.id ?? "");
  const season = seasons.find((s) => s.id === seasonId);

  // Controlled so the address picker can react to the country and fill empty city/country
  // Shown in the current language; the server saves the English name
  const [country, setCountry] = useState(countryLabel(a?.country, locale));
  const [city, setCity] = useState(a?.city ?? "");

  const onResolved = (place: ResolvedPlace) => {
    if (!country && place.country) setCountry(place.country);
    if (!city && place.city) setCity(place.city);
  };

  // Controlled (not defaultChecked) so the boxes always show what was fetched: an
  // uncontrolled checkbox keeps its old tick state when the page is shown again with
  // fresh data. If the fetched values change, they replace what is shown.
  const savedApplied = a?.applied ?? false;
  const savedAnnounced = a?.announced ?? false;
  const [applied, setApplied] = useState(savedApplied);
  const [announced, setAnnounced] = useState(savedAnnounced);
  const [seen, setSeen] = useState({ applied: savedApplied, announced: savedAnnounced });
  if (seen.applied !== savedApplied || seen.announced !== savedAnnounced) {
    setSeen({ applied: savedApplied, announced: savedAnnounced });
    setApplied(savedApplied);
    setAnnounced(savedAnnounced);
  }

  return (
    <form
      action={isEdit ? updateApplication : addApplication}
      className="flex flex-col gap-2 max-w-md"
    >
      {a && <input type="hidden" name="id" value={a.id} />}

      <label htmlFor="season_id" className="text-sm">{t.form.season}</label>
      <select id="season_id" name="season_id" value={seasonId} onChange={(e) => setSeasonId(e.target.value)} required className="border rounded p-2">
        {seasons.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title} ({s.start_date} – {s.end_date})
          </option>
        ))}
      </select>

      <input name="company" defaultValue={a?.company ?? ""} placeholder={t.form.company} required className="border rounded p-2" />

      <input
        name="country"
        value={country}
        onChange={(e) => setCountry(e.target.value)}
        placeholder={t.form.country}
        list="country-options"
        autoComplete="off"
        className="border rounded p-2"
      />
      <datalist id="country-options">
        {countryOptions.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <input name="city" value={city} onChange={(e) => setCity(e.target.value)} placeholder={t.form.city} className="border rounded p-2" />

      <AddressPicker
        country={country}
        initialAddress={a?.address}
        initialPlaceId={a?.place_id}
        initialPosition={a?.lat != null && a?.lng != null ? { lat: a.lat, lng: a.lng } : null}
        onResolved={onResolved}
      />
      <input name="website_url" type="url" defaultValue={a?.website_url ?? ""} placeholder={t.form.website} className="border rounded p-2" />
      <input name="audition_url" type="url" defaultValue={a?.audition_url ?? ""} placeholder={t.form.auditionLink} className="border rounded p-2" />
      <input name="instagram" defaultValue={a?.instagram ?? ""} placeholder={t.form.instagram} className="border rounded p-2" />

      <label className="text-sm">{t.form.deadline}</label>
      <input
        name="application_deadline"
        type="date"
        defaultValue={a?.application_deadline ?? ""}
        min={season?.start_date}
        max={season?.end_date}
        className="border rounded p-2"
      />

      <textarea name="notes" defaultValue={a?.notes ?? ""} placeholder={t.form.notes} className="border rounded p-2" />

      <label className="flex gap-2 items-center">
        <input name="applied" type="checkbox" checked={applied} onChange={(e) => setApplied(e.target.checked)} /> {t.form.applied}
      </label>
      <label className="flex gap-2 items-center">
        <input name="announced" type="checkbox" checked={announced} onChange={(e) => setAnnounced(e.target.checked)} /> {t.form.announced}
      </label>

      <div className="flex gap-3 items-center">
        <button type="submit" className="bg-foreground text-background rounded p-2 px-4">
          {isEdit ? t.form.saveChanges : t.form.addApplication}
        </button>
        <Link href={seasonId ? `/home?season=${seasonId}` : "/home"} className="text-sm underline">
          {t.common.cancel}
        </Link>
      </div>
    </form>
  );
}
