// Spreadsheet import/export helpers (pure functions, used in the browser).
//
// Column order (same for import and export; the first row is a header row):
//   0 Company  1 Country  2 City  3 Website  4 Audition link  5 Instagram
//   6 Deadline 7 Audition 8 Notes 9 Applied  10 Announced
// Export adds two extra columns after these (Answer, Address); import ignores extra columns.

import { matchCountry } from "@/lib/countries";

export const IMPORT_MAX_ROWS = 1000;

export type ImportIssue =
  | { code: "unreadableDeadline"; value: string }
  | { code: "unreadableAudition"; value: string }
  | { code: "countryNotFound"; value: string };

// What the server action receives for each row
export type ImportPayload = {
  company: string;
  country: string | null; // English name when recognised, else as written
  city: string | null;
  website_url: string | null;
  audition_url: string | null;
  instagram: string | null;
  application_deadline: string | null; // YYYY-MM-DD
  notes: string | null;
  applied: boolean;
  announced: boolean;
  lat: number | null; // centre of the country, when recognised
  lng: number | null;
};

export type ParsedRow = {
  rowNumber: number; // 1-based row number in the sheet
  payload: ImportPayload;
  issues: ImportIssue[];
};

type Cell = string | number | boolean | Date | null | undefined;

// rows = sheet as arrays of cells (first row = headers, skipped)
export function parseRows(rows: Cell[][], auditionLabel: string): ParsedRow[] {
  const out: ParsedRow[] = [];

  rows.slice(1).forEach((row, i) => {
    const cell = (n: number) => row[n];
    const company = text(cell(0));
    if (!company) return; // blank line

    const issues: ImportIssue[] = [];

    // Country -> stored English name + marker at the country's centre
    const countryRaw = text(cell(1));
    const match = matchCountry(countryRaw);
    if (countryRaw && !match) issues.push({ code: "countryNotFound", value: countryRaw });

    // Deadline
    const deadlineRaw = cell(6);
    const deadline = parseDate(deadlineRaw);
    if (!deadline && text(deadlineRaw)) {
      issues.push({ code: "unreadableDeadline", value: text(deadlineRaw)! });
    }

    // Audition column has no field of its own any more -> keep it in the notes
    const notes: string[] = [];
    const noteRaw = text(cell(8));
    if (noteRaw) notes.push(noteRaw);
    const auditionRaw = cell(7);
    const auditionText = text(auditionRaw);
    if (auditionText) {
      const auditionDate = parseDate(auditionRaw);
      notes.push(`${auditionLabel}: ${auditionDate ?? auditionText}`);
      if (!auditionDate) issues.push({ code: "unreadableAudition", value: auditionText });
    }

    out.push({
      rowNumber: i + 2,
      issues,
      payload: {
        company,
        country: match ? match.country.en : countryRaw,
        city: text(cell(2)),
        website_url: url(cell(3)),
        audition_url: url(cell(4)),
        instagram: instagram(cell(5)),
        application_deadline: deadline,
        notes: notes.length ? notes.join("\n") : null,
        applied: bool(cell(9)),
        announced: bool(cell(10)),
        lat: match?.position?.lat ?? null,
        lng: match?.position?.lng ?? null,
      },
    });
  });

  return out;
}

// --- Cell parsers ---------------------------------------------------------------------

function text(v: Cell): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return isoFromParts(v.getFullYear(), v.getMonth() + 1, v.getDate());
  const s = String(v).trim();
  return s ? s : null;
}

const TRUE_VALUES = new Set(["x", "ja", "j", "yes", "y", "true", "1", "✓", "✔", "sant"]);

function bool(v: Cell): boolean {
  if (typeof v === "boolean") return v;
  const s = text(v)?.toLowerCase();
  return s ? TRUE_VALUES.has(s) : false; // "-", "", "nei", "no" ... -> false
}

function url(v: Cell): string | null {
  const s = text(v);
  if (!s) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s.replace(/^\/+/, "")}`;
  try {
    return new URL(withScheme).toString();
  } catch {
    return null;
  }
}

// "/vervenscd/", "@vervenscd", "instagram.com/vervenscd" -> "@vervenscd"
function instagram(v: Cell): string | null {
  const s = text(v);
  if (!s) return null;
  const handle = s
    .replace(/^https?:\/\//i, "")
    .replace(/^(www\.)?instagram\.com\//i, "")
    .replace(/^[@/]+|\/+$/g, "")
    .split(/[/?#]/)[0];
  return handle ? `@${handle}` : null;
}

// Month names/abbreviations in English and Norwegian (first 3 letters)
const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, mai: 5, may: 5, jun: 6, jul: 7,
  aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12,
};

// Excel/ODS date cells arrive as serial numbers (days since 1899-12-30); text dates in many formats
export function parseDate(v: Cell): string | null {
  if (v === null || v === undefined || v === "") return null;

  if (v instanceof Date) return isoFromParts(v.getFullYear(), v.getMonth() + 1, v.getDate());

  if (typeof v === "number") {
    if (v < 1 || v > 2958465) return null;
    const d = new Date(Math.round((v - 25569) * 86400 * 1000)); // serial -> UTC midnight
    return isoFromParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  const s = String(v).trim().toLowerCase();

  // 2026-01-25
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return isoFromParts(+m[1], +m[2], +m[3]);

  // 25.01.2026, 25/01/26, 25-1-2026 (day first, Norwegian/European order)
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
  if (m) return isoFromParts(year(m[3]), +m[2], +m[1]);

  // 25.Jan.26, 25. januar 2026, 25 jan 2026, 25-okt-26
  m = s.match(/^(\d{1,2})[.\s/-]*([a-zæøå]{3,})\.?[.\s/-]*(\d{2}|\d{4})$/);
  if (m) {
    const month = MONTHS[m[2].slice(0, 3)];
    return month ? isoFromParts(year(m[3]), month, +m[1]) : null;
  }

  return null;
}

function year(s: string): number {
  const n = +s;
  return s.length === 2 ? 2000 + n : n;
}

function isoFromParts(y: number, mo: number, d: number): string | null {
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    return null; // e.g. 31.02
  }
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
