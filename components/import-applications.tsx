"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { importApplications } from "@/lib/actions/applications";
import { countryLabel } from "@/lib/countries";
import { useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { IMPORT_MAX_ROWS, parseRows, type ImportIssue, type ParsedRow } from "@/lib/spreadsheet";
import type { Season } from "@/lib/types";

export function ImportApplications({
  seasons,
  defaultSeasonId,
}: {
  seasons: Season[];
  defaultSeasonId: string;
}) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [seasonId, setSeasonId] = useState(defaultSeasonId);
  const [rows, setRows] = useState<ParsedRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ imported: number; skipped: string[] } | null>(null);
  const [pending, startTransition] = useTransition();

  const season = seasons.find((s) => s.id === seasonId);

  const onFile = async (file: File | undefined) => {
    setRows(null);
    setError(null);
    setResult(null);
    if (!file) return;
    try {
      // Loaded only when a file is picked, so the library isn't in the page bundle
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      // raw: date cells come back as serial numbers, which parseDate understands
      const data = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
        header: 1,
        raw: true,
        defval: null,
      });
      setRows(parseRows(data, t.import.auditionInNotes).slice(0, IMPORT_MAX_ROWS));
    } catch {
      setError(t.import.readError);
    }
  };

  // A deadline outside the selected season would be rejected by the database -> skip those rows
  const outsideSeason = (r: ParsedRow) =>
    !!season &&
    !!r.payload.application_deadline &&
    (r.payload.application_deadline < season.start_date ||
      r.payload.application_deadline > season.end_date);

  const importable = rows?.filter((r) => !outsideSeason(r)) ?? [];

  const runImport = () =>
    startTransition(async () => {
      setError(null);
      try {
        const res = await importApplications(seasonId, importable.map((r) => r.payload));
        // Some rows skipped (company already in the season): stay here and say which
        if (res.skipped.length > 0) {
          setResult(res);
          setRows(null);
        } else {
          router.push(`/home?season=${seasonId}`);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    });

  return (
    // Closed by default; click the title to open (same as "Past activity" on the board)
    <details className="border p-3">
      <summary className="font-semibold text-lg cursor-pointer">{t.import.title}</summary>
      <div className="flex flex-col gap-2 mt-3">

        <label htmlFor="import-season" className="text-sm">
          {t.import.season}
        </label>
        <select
          id="import-season"
          value={seasonId}
          onChange={(e) => setSeasonId(e.target.value)}
          className="border p-2 max-w-md"
        >
          {seasons.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} ({s.start_date} – {s.end_date})
            </option>
          ))}
        </select>

        <label htmlFor="import-file" className="text-sm">
          {t.import.chooseFile}
        </label>
        <input
          id="import-file"
          type="file"
          accept=".xlsx,.xls,.ods,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.oasis.opendocument.spreadsheet,text/csv"
          onChange={(e) => onFile(e.target.files?.[0])}
          className="text-sm"
        />

        {error && <p className="text-sm text-red-600">{error}</p>}

        {result && (
          <div className="text-sm flex flex-col gap-1">
            <p>{t.import.done(result.imported)}</p>
            <p>{t.import.skippedExisting(result.skipped.join(", "))}</p>
            <Link href={`/home?season=${seasonId}`} className="underline">
              {t.import.goToSeason}
            </Link>
          </div>
        )}

        {rows && rows.length === 0 && <p className="text-sm">{t.import.noRows}</p>}

        {rows && rows.length > 0 && (
          <>
            <p className="text-sm">{t.import.rowsFound(importable.length, rows.length)}</p>
            <div className="overflow-x-auto">
              <table className="text-sm border">
                <thead>
                  <tr>
                    <th className="border p-1 text-left">{t.import.row}</th>
                    <th className="border p-1 text-left">{t.form.company}</th>
                    <th className="border p-1 text-left">{t.form.country}</th>
                    <th className="border p-1 text-left">{t.form.city}</th>
                    <th className="border p-1 text-left">{t.form.deadline}</th>
                    <th className="border p-1 text-left">{t.form.applied}</th>
                    <th className="border p-1 text-left">{t.form.announced}</th>
                    <th className="border p-1 text-left">{t.import.result}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const skipped = outsideSeason(r);
                    return (
                      <tr key={r.rowNumber}>
                        <td className="border p-1">{r.rowNumber}</td>
                        <td className="border p-1">{r.payload.company}</td>
                        <td className="border p-1">{countryLabel(r.payload.country, locale)}</td>
                        <td className="border p-1">{r.payload.city}</td>
                        <td className="border p-1">{r.payload.application_deadline}</td>
                        <td className="border p-1">{r.payload.applied ? "✓" : ""}</td>
                        <td className="border p-1">{r.payload.announced ? "✓" : ""}</td>
                        <td className={skipped ? "border p-1 text-red-600" : "border p-1"}>
                          {skipped
                            ? t.import.deadlineOutsideSeason
                            : r.issues.length === 0
                              ? t.import.ok
                              : r.issues.map((i) => issueText(i, t)).join("; ")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={runImport}
              disabled={pending || importable.length === 0}
              className="border px-3 py-1 text-sm self-start"
            >
              {pending ? t.import.importing : t.import.importButton(importable.length)}
            </button>
          </>
        )}
      </div>
    </details>
  );
}

function issueText(issue: ImportIssue, t: Dictionary): string {
  switch (issue.code) {
    case "unreadableDeadline":
      return t.import.unreadableDeadline(issue.value);
    case "unreadableAudition":
      return t.import.unreadableAudition(issue.value);
    case "countryNotFound":
      return t.import.countryNotFound(issue.value);
  }
}
