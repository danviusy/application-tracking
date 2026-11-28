import { COUNTRY_LIST, type Country } from "@/lib/countries-data";
import type { Locale } from "@/lib/i18n/dictionaries";

export { COUNTRY_LIST, type Country };

type LatLng = { lat: number; lng: number };

// Extra spellings (English + Norwegian) that should match a country.
// UK nations map to the United Kingdom but keep their own centre point.
const ALIASES: Record<string, { code: string; position?: LatLng }> = {
  england: { code: "GB", position: { lat: 52.3555, lng: -1.1743 } },
  scotland: { code: "GB", position: { lat: 56.4907, lng: -4.2026 } },
  skottland: { code: "GB", position: { lat: 56.4907, lng: -4.2026 } },
  wales: { code: "GB", position: { lat: 52.1307, lng: -3.7837 } },
  "northern ireland": { code: "GB", position: { lat: 54.7877, lng: -6.4923 } },
  "nord-irland": { code: "GB", position: { lat: 54.7877, lng: -6.4923 } },
  uk: { code: "GB" },
  "great britain": { code: "GB" },
  britain: { code: "GB" },
  "det forente kongeriket": { code: "GB" },
  usa: { code: "US" },
  us: { code: "US" },
  amerika: { code: "US" },
  "united states of america": { code: "US" },
  holland: { code: "NL" },
  "the netherlands": { code: "NL" },
  tsjekkia: { code: "CZ" },
  "czech republic": { code: "CZ" },
};

const normalize = (s: string) => s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

const BY_CODE = new Map(COUNTRY_LIST.map((c) => [c.code, c]));

const INDEX = new Map<string, Country>();
for (const c of COUNTRY_LIST) {
  INDEX.set(normalize(c.en), c);
  INDEX.set(normalize(c.no), c);
}

export type CountryMatch = { country: Country; position: LatLng | null };

// Matches English names, Norwegian names, ISO codes ("NO", "GB") and aliases ("England", "USA")
export function matchCountry(input?: string | null): CountryMatch | null {
  if (!input) return null;
  const key = normalize(input);
  if (!key) return null;

  const alias = ALIASES[key];
  if (alias) {
    const country = BY_CODE.get(alias.code);
    if (country) return { country, position: alias.position ?? centre(country) };
  }

  const country = INDEX.get(key) ?? (key.length === 2 ? BY_CODE.get(key.toUpperCase()) : undefined);
  return country ? { country, position: centre(country) } : null;
}

export function findCountry(input?: string | null): Country | null {
  return matchCountry(input)?.country ?? null;
}

// What we save in the database: the English name when recognised, otherwise the text as typed
export function toStoredCountry(input?: string | null): string | null {
  const trimmed = input?.trim();
  if (!trimmed) return null;
  return findCountry(trimmed)?.en ?? trimmed;
}

// A stored (English) country name shown in the current language
export function countryLabel(stored: string | null | undefined, locale: Locale): string {
  if (!stored) return "";
  return findCountry(stored)?.[locale] ?? stored;
}

// Names for the input suggestions, in the current language
export function countryNames(locale: Locale): string[] {
  return COUNTRY_LIST.map((c) => c[locale]).sort((a, b) => a.localeCompare(b, locale === "no" ? "nb" : "en"));
}

function centre(c: Country): LatLng | null {
  return c.lat !== null && c.lng !== null ? { lat: c.lat, lng: c.lng } : null;
}
