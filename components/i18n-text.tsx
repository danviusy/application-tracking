"use client";

import { useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries";

// Translated text for the parts of a page that render OUTSIDE <Suspense> (headings,
// loading fallbacks). They read the language from the provider in app/home/layout.tsx,
// so the page itself never touches cookies and navigations stay instant.

const TITLES = {
  home: (t: Dictionary) => t.home.title,
  newApplication: (t: Dictionary) => t.newApplication.title,
  editApplication: (t: Dictionary) => t.edit.title,
  newSeason: (t: Dictionary) => t.season.newTitle,
  editSeason: (t: Dictionary) => t.season.editTitle,
  companies: (t: Dictionary) => t.companies.title,
  editCompany: (t: Dictionary) => t.companies.editTitle,
  applications: (t: Dictionary) => t.lists.title,
  allCompanies: (t: Dictionary) => t.search.title,
};

export function PageTitle({ page }: { page: keyof typeof TITLES }) {
  const { t } = useI18n();
  return <h1 className="font-bold text-2xl">{TITLES[page](t)}</h1>;
}

export function LoadingText() {
  const { t } = useI18n();
  return <p className="text-sm">{t.common.loading}</p>;
}
