"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { countryLabel, countryNames } from "@/lib/countries";
import { useI18n } from "@/lib/i18n/client";
import { saveApplication } from "@/lib/actions/applications";
import type { ApplicationDetails, CompanyLocation, CompanyWithLocations, Season } from "@/lib/types";
import { AddressPicker, type ResolvedPlace } from "@/components/address-picker";

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// No `application` passed → create mode. Passed → edit mode.
export function ApplicationForm({
  application,
  companies,
  seasons,
  defaultSeasonId,
}: {
  application?: ApplicationDetails;
  companies: CompanyWithLocations[];
  seasons: Season[];
  defaultSeasonId?: string;
}) {
  const a = application;
  const isEdit = !!a;
  const { locale, t } = useI18n();

  // The deadline must fall inside the selected season (the database enforces this too)
  const [seasonId, setSeasonId] = useState(a?.season_id ?? defaultSeasonId ?? seasons[0]?.id ?? "");
  const season = seasons.find((s) => s.id === seasonId);

  // --- Company: typing an existing name picks that company and fills its fields ------
  const [companyName, setCompanyName] = useState(a?.company.name ?? "");
  const [matchedId, setMatchedId] = useState<string | null>(a?.company_id ?? null);
  const matched = companies.find((c) => c.id === matchedId) ?? null;

  const [website, setWebsite] = useState(a?.company.website_url ?? "");
  const [instagram, setInstagram] = useState(a?.company.instagram ?? "");
  const [locationId, setLocationId] = useState(a?.location_id ?? "");

  // Controlled (not defaultChecked) so the boxes always show what was fetched: an
  // uncontrolled checkbox keeps its old tick state when the page is shown again with
  // fresh data. If the fetched values change, they replace what is shown.
  const savedApplied = a?.applied ?? false;
  const savedAnnounced = a?.company.announced ?? false;
  const [applied, setApplied] = useState(savedApplied);
  const [announced, setAnnounced] = useState(savedAnnounced);
  const [seen, setSeen] = useState({ applied: savedApplied, announced: savedAnnounced });
  if (seen.applied !== savedApplied || seen.announced !== savedAnnounced) {
    setSeen({ applied: savedApplied, announced: savedAnnounced });
    setApplied(savedApplied);
    setAnnounced(savedAnnounced);
  }

  const onCompanyChange = (name: string) => {
    setCompanyName(name);
    if (isEdit) return; // editing renames this company; it never switches to another one
    const match = companies.find((c) => sameName(c.name, name)) ?? null;
    if ((match?.id ?? null) === matchedId) return;
    setMatchedId(match?.id ?? null);
    if (match) {
      setWebsite(match.website_url ?? "");
      setInstagram(match.instagram ?? "");
      setAnnounced(match.announced);
      setLocationId(match.company_locations[0]?.id ?? "");
    } else {
      setLocationId(""); // a new company gets a new location
    }
  };

  const locations = matched?.company_locations ?? [];
  const location = locations.find((l) => l.id === locationId);

  return (
    <form action={saveApplication} className="flex flex-col gap-2 max-w-md">
      {a && <input type="hidden" name="id" value={a.id} />}

      <label htmlFor="season_id" className="text-sm">{t.form.season}</label>
      <select id="season_id" name="season_id" value={seasonId} onChange={(e) => setSeasonId(e.target.value)} required className="border rounded p-2">
        {seasons.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title} ({s.start_date} – {s.end_date})
          </option>
        ))}
      </select>

      {/* --- Company (kept between seasons) --- */}
      <h2 className="font-semibold text-lg mt-2">{t.form.companySection}</h2>
      <p className="text-xs">{isEdit ? t.form.companyRenameHint : t.form.companyHint}</p>

      <input
        name="company"
        value={companyName}
        onChange={(e) => onCompanyChange(e.target.value)}
        placeholder={t.form.company}
        list={isEdit ? undefined : "company-options"}
        autoComplete="off"
        required
        className="border rounded p-2"
      />
      {!isEdit && (
        <datalist id="company-options">
          {companies.map((c) => (
            <option key={c.id} value={c.name} />
          ))}
        </datalist>
      )}

      <input name="website_url" type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder={t.form.website} className="border rounded p-2" />
      <input name="instagram" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder={t.form.instagram} className="border rounded p-2" />
      <label className="flex gap-2 items-center">
        <input name="announced" type="checkbox" checked={announced} onChange={(e) => setAnnounced(e.target.checked)} /> {t.form.announced}
      </label>

      {/* --- Location: only a choice when the company already has one --- */}
      {locations.length > 0 && (
        <>
          <label htmlFor="location_id" className="text-sm">{t.form.location}</label>
          <select id="location_id" name="location_id" value={locationId} onChange={(e) => setLocationId(e.target.value)} className="border rounded p-2">
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {locationName(l, locale, t.form.unnamedLocation)}
              </option>
            ))}
            <option value="">{t.form.newLocation}</option>
          </select>
        </>
      )}

      {/* Remounted when the company or location changes, so its fields reset */}
      <LocationFields key={`${matchedId ?? "new"}-${locationId || "new"}`} location={location} />

      {/* --- This season's application --- */}
      <h2 className="font-semibold text-lg mt-2">{t.form.applicationSection}</h2>

      <input name="audition_url" type="url" defaultValue={a?.audition_url ?? ""} placeholder={t.form.auditionLink} className="border rounded p-2" />

      {/* Only announced companies have a deadline. Unticking hides the field, and saving then clears the deadline. */}
      {announced && (
        <>
          <label htmlFor="application_deadline" className="text-sm">{t.form.deadline}</label>
          <input
            id="application_deadline"
            name="application_deadline"
            type="date"
            defaultValue={a?.application_deadline ?? ""}
            min={season?.start_date}
            max={season?.end_date}
            className="border rounded p-2"
          />
        </>
      )}

      <textarea name="notes" defaultValue={a?.notes ?? ""} placeholder={t.form.notes} className="border rounded p-2" />

      <label className="flex gap-2 items-center">
        <input name="applied" type="checkbox" checked={applied} onChange={(e) => setApplied(e.target.checked)} /> {t.form.applied}
      </label>
      {applied && (
        <>
          <label htmlFor="applied_at" className="text-sm">{t.form.appliedAt}</label>
          <input id="applied_at" name="applied_at" type="date" defaultValue={a?.applied_at ?? ""} className="border rounded p-2" />
        </>
      )}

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

// Name, country, city and address of one location (a new one when `location` is undefined)
export function LocationFields({ location }: { location?: CompanyLocation }) {
  const { locale, t } = useI18n();
  const countryOptions = useMemo(() => countryNames(locale), [locale]);

  // Controlled so the address picker can react to the country and fill in city/country.
  // Shown in the current language; the server saves the English name.
  const [country, setCountry] = useState(countryLabel(location?.country, locale));
  const [city, setCity] = useState(location?.city ?? "");

  // A picked address (suggestion or map click) always sets country and city, replacing what
  // was there. Only values Google actually returned are used, so a missing one is left alone.
  const onResolved = (place: ResolvedPlace) => {
    if (place.country) setCountry(place.country);
    if (place.city) setCity(place.city);
  };

  return (
    <>
      <input name="location_label" defaultValue={location?.label ?? ""} placeholder={t.form.locationLabel} className="border rounded p-2" />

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
        initialAddress={location?.address}
        initialPlaceId={location?.place_id}
        initialPosition={location?.lat != null && location?.lng != null ? { lat: location.lat, lng: location.lng } : null}
        onResolved={onResolved}
      />
    </>
  );
}

export function locationName(l: CompanyLocation, locale: "en" | "no", fallback: string): string {
  if (l.label) return l.label;
  const place = [l.city, countryLabel(l.country, locale)].filter(Boolean).join(", ");
  return place || l.address || fallback;
}
