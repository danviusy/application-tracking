"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { countryLabel, countryNames } from "@/lib/countries";
import { useI18n } from "@/lib/i18n/client";
import { saveApplication } from "@/lib/actions/applications";
import { todayISO } from "@/lib/seasons";
import { APPLICATION_FORM_ID } from "@/lib/forms";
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
  // Company is a project: not copied into new seasons
  const [project, setProject] = useState(a?.company.project ?? false);
  const [locationId, setLocationId] = useState(a?.location_id ?? "");

  // Controlled (not defaultChecked) so the boxes always show what was fetched: an
  // uncontrolled checkbox keeps its old tick state when the page is shown again with
  // fresh data. If the fetched values change, they replace what is shown.
  const savedApplied = a?.applied ?? false;
  const savedAnnounced = a?.company.announced ?? false;
  const [applied, setApplied] = useState(savedApplied);
  const [announced, setAnnounced] = useState(savedAnnounced);
  // The date fields are controlled too, and keep their value while their box is unticked:
  // unticking and ticking again (before saving) brings back the date that was there.
  const savedDeadline = a?.application_deadline ?? "";
  const savedAppliedAt = a?.applied_at ?? "";
  const [deadline, setDeadline] = useState(savedDeadline);
  const [appliedAt, setAppliedAt] = useState(savedAppliedAt);

  const saved = { applied: savedApplied, announced: savedAnnounced, deadline: savedDeadline, appliedAt: savedAppliedAt };
  const [seen, setSeen] = useState(saved);
  if (
    seen.applied !== saved.applied ||
    seen.announced !== saved.announced ||
    seen.deadline !== saved.deadline ||
    seen.appliedAt !== saved.appliedAt
  ) {
    setSeen(saved);
    setApplied(saved.applied);
    setAnnounced(saved.announced);
    setDeadline(saved.deadline);
    setAppliedAt(saved.appliedAt);
  }

  // Ticking a box with an empty date fills in today's date
  const onAnnouncedChange = (checked: boolean) => {
    setAnnounced(checked);
    if (!checked || deadline) return;
    const today = todayISO();
    // The deadline must be inside the season, so only use today if it is
    if (!season || (today >= season.start_date && today <= season.end_date)) setDeadline(today);
  };
  const onAppliedChange = (checked: boolean) => {
    setApplied(checked);
    if (!checked) return;
    if (!appliedAt) setAppliedAt(todayISO());
    // You can only apply to an announced company. Ticks it without filling in a deadline.
    setAnnounced(true);
  };

  const onCompanyChange = (name: string) => {
    setCompanyName(name);
    if (isEdit) return; // editing renames this company; it never switches to another one
    const match = companies.find((c) => sameName(c.name, name)) ?? null;
    if ((match?.id ?? null) === matchedId) return;
    setMatchedId(match?.id ?? null);
    if (match) {
      setWebsite(match.website_url ?? "");
      setInstagram(match.instagram ?? "");
      setProject(match.project);
      setAnnounced(match.announced);
      setLocationId(match.company_locations[0]?.id ?? "");
    } else {
      setLocationId(""); // a new company gets a new location
    }
  };

  // The column-2 element the address picker's map is drawn into
  const [mapSlot, setMapSlot] = useState<HTMLDivElement | null>(null);

  const locations = matched?.company_locations ?? [];
  const location = locations.find((l) => l.id === locationId);

  return (
    <form id={APPLICATION_FORM_ID} action={saveApplication} className="flex flex-col gap-4 max-w-5xl">
      {a && <input type="hidden" name="id" value={a.id} />}

      <div className="flex flex-col gap-2 max-w-md">
        <select id="season_id" name="season_id" value={seasonId} onChange={(e) => setSeasonId(e.target.value)} required className="border p-2">
          {seasons.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} ({s.start_date} – {s.end_date})
            </option>
          ))}
        </select>
      </div>

      {/* Two columns on wider screens, one column on phones */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* --- Column 1: company, location fields, this season's application --- */}
        <div className="flex flex-col gap-2">
          <input
            name="company"
            value={companyName}
            onChange={(e) => onCompanyChange(e.target.value)}
            placeholder={t.form.company}
            list={isEdit ? undefined : "company-options"}
            autoComplete="off"
            required
            className="border p-2"
          />
          {!isEdit && (
            <datalist id="company-options">
              {companies.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
          )}

          <input name="website_url" type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder={t.form.website} className="border p-2" />
          <input name="instagram" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder={t.form.instagram} className="border p-2" />
          <input name="audition_url" type="url" defaultValue={a?.audition_url ?? ""} placeholder={t.form.auditionLink} className="border p-2" />

          {/* Only a choice when the company already has a location */}
          {locations.length > 0 && (
            <>
              <select id="location_id" name="location_id" aria-label={t.form.location} value={locationId} onChange={(e) => setLocationId(e.target.value)} className="border p-2">
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {locationName(l, locale, t.form.unnamedLocation)}
                  </option>
                ))}
                <option value="">{t.form.newLocation}</option>
              </select>
            </>
          )}

          {/* Address, city + country. Remounted when the company or location changes, so its fields
              reset. Its map is drawn into column 2 (mapSlot), so it stays next to these fields. */}
          <LocationFields
            key={`${matchedId ?? "new"}-${locationId || "new"}`}
            location={location}
            mapContainer={mapSlot}
          />

          <textarea name="notes" defaultValue={a?.notes ?? ""} placeholder={t.form.notes} className="border p-2" />

          {/* Two side-by-side columns: each checkbox with its date field below it when ticked */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <label className="flex gap-2 items-center">
                <input name="announced" type="checkbox" checked={announced} onChange={(e) => onAnnouncedChange(e.target.checked)} /> {t.form.announced}
              </label>
              {/* Only announced companies have a deadline. Unticking hides the field, and saving then clears the deadline. */}
              {announced && (
                <>
                  <label htmlFor="application_deadline" className="text-sm">{t.form.deadline}</label>
                  <input
                    id="application_deadline"
                    name="application_deadline"
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    min={season?.start_date}
                    max={season?.end_date}
                    className="border p-2"
                  />
                </>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <label className="flex gap-2 items-center">
                <input name="applied" type="checkbox" checked={applied} onChange={(e) => onAppliedChange(e.target.checked)} /> {t.form.applied}
              </label>
              {applied && (
                <>
                  <label htmlFor="applied_at" className="text-sm">{t.form.appliedAt}</label>
                  <input id="applied_at" name="applied_at" type="date" value={appliedAt} onChange={(e) => setAppliedAt(e.target.value)} className="border p-2" />
                </>
              )}
            </div>
          </div>

          <label className="flex gap-2 items-center">
            <input name="project" type="checkbox" checked={project} onChange={(e) => setProject(e.target.checked)} /> {t.form.project}
          </label>

        </div>

        {/* --- Column 2: map --- */}
        <div className="flex flex-col gap-2">
          {/* LocationFields draws the map in here (see mapSlot) */}
          <div ref={setMapSlot} className="flex flex-col gap-2" />
        </div>
      </div>

      {/* Edit page: the save/cancel buttons are further down the page (below Auditions) */}
      {!isEdit && (
        <div className="flex gap-3 items-center">
          <button type="submit" className="bg-emerald-600 default-border text-background p-2 px-4">
            {t.form.addApplication}
          </button>
          <Link href={seasonId ? `/home?season=${seasonId}` : "/home"} className="text-sm underline">
            {t.common.cancel}
          </Link>
        </div>
      )}
    </form>
  );
}

// Address (with map), city and country of one location (a new one when `location` is undefined).
// `mapContainer`: draw the map into that element instead of above the address field.
export function LocationFields({
  location,
  mapContainer,
}: {
  location?: CompanyLocation;
  mapContainer?: HTMLElement | null;
}) {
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
      {/* Map (here, or in mapContainer), then the address field */}
      <AddressPicker
        country={country}
        initialAddress={location?.address}
        initialPlaceId={location?.place_id}
        initialPosition={location?.lat != null && location?.lng != null ? { lat: location.lat, lng: location.lng } : null}
        onResolved={onResolved}
        mapContainer={mapContainer}
      />

      {/* City and country on one line; min-w-0 lets the inputs shrink to share it */}
      <div className="flex gap-2">
        <input name="city" value={city} onChange={(e) => setCity(e.target.value)} placeholder={t.form.city} className="border p-2 flex-1 min-w-0" />
        <input
          name="country"
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          placeholder={t.form.country}
          list="country-options"
          autoComplete="off"
          className="border p-2 flex-1 min-w-0"
        />
      </div>
      <datalist id="country-options">
        {countryOptions.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </>
  );
}

export function locationName(l: CompanyLocation, locale: "en" | "no", fallback: string): string {
  if (l.label) return l.label;
  const place = [l.city, countryLabel(l.country, locale)].filter(Boolean).join(", ");
  return place || l.address || fallback;
}
