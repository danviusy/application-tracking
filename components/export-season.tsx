"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { countryLabel } from "@/lib/countries";
import { useI18n } from "@/lib/i18n/client";
import type { Season } from "@/lib/types";
import {
  APPLICATION_ROW_SELECT,
  flattenApplication,
  type ApplicationRowRaw,
} from "@/lib/application-rows";

// "YYYY-MM-DD" -> local Date, so it becomes a real date cell in Excel/LibreOffice
function toDate(iso: string | null): Date | null {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// Same column order as the import, so an exported file can be imported again
export function ExportSeason({ season }: { season: Season }) {
  const { locale, t } = useI18n();
  const [format, setFormat] = useState<"xlsx" | "ods">("xlsx");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exportAs = async (bookType: "xlsx" | "ods") => {
    setBusy(true);
    setError(null);
    try {
      const { data, error } = await createClient()
        .from("applications")
        .select(APPLICATION_ROW_SELECT)
        .eq("season_id", season.id)
        .overrideTypes<ApplicationRowRaw[], { merge: false }>();
      if (error) throw new Error(error.message);

      // Sorted by deadline (empty last), then company name
      const applications = (data ?? [])
        .map(flattenApplication)
        .sort(
          (x, y) =>
            (x.application_deadline ?? "9999").localeCompare(y.application_deadline ?? "9999") ||
            x.company.localeCompare(y.company),
        );

      const rows = applications.map((a) => {
        const auditionDates = a.auditions;
        return [
          a.company,
          countryLabel(a.country, locale),
          a.city ?? "",
          a.website_url ?? "",
          a.audition_url ?? "",
          a.instagram ?? "",
          toDate(a.application_deadline) ?? "",
          // one audition -> date cell, several rounds -> "date, date"
          auditionDates.length === 1 ? toDate(auditionDates[0])! : auditionDates.join(", "),
          a.notes ?? "",
          a.applied ? "X" : "-",
          a.announced ? "X" : "-",
          a.accepted === true ? t.export.accepted : a.accepted === false ? t.export.denied : "",
          a.address ?? "",
        ];
      });

      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.aoa_to_sheet([t.export.headers, ...rows], {
        cellDates: true,
        dateNF: "yyyy\\-mm\\-dd", // escaped "-" so the ODS writer accepts it too
      });
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, season.title.slice(0, 31) || "Season");

      const fileName = `${season.title.replace(/[\\/:*?"<>|]+/g, "_") || "season"}.${bookType}`;
      XLSX.writeFile(workbook, fileName, { bookType });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="border p-3 flex flex-col gap-2">
      <h2 className="font-semibold text-lg">{t.export.title}</h2>
      {/* Pick a file type, then export */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={t.export.format}
          value={format}
          onChange={(e) => setFormat(e.target.value as "xlsx" | "ods")}
          className="border p-1 text-sm"
        >
          <option value="xlsx">{t.export.excel}</option>
          <option value="ods">{t.export.ods}</option>
        </select>
        <button type="button" onClick={() => exportAs(format)} disabled={busy} className="border px-3 py-1 text-sm">
          {busy ? t.export.exporting : t.export.button}
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
