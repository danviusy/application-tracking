"use client";

import { createContext, useContext } from "react";
import { dictionaries, type Dictionary, type Locale } from "@/lib/i18n/dictionaries";

type I18n = { locale: Locale; t: Dictionary };

const I18nContext = createContext<I18n>({ locale: "en", t: dictionaries.en });

// Only the locale crosses the server -> client boundary; the dictionary contains
// functions, so the client looks it up itself.
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <I18nContext.Provider value={{ locale, t: dictionaries[locale] }}>{children}</I18nContext.Provider>
  );
}

export function useI18n(): I18n {
  return useContext(I18nContext);
}
