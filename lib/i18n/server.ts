import { dictionaries, type Locale } from "@/lib/i18n/dictionaries";

// The app is Norwegian only. The English dictionary is kept, unused, in case a language choice comes back.
export const LOCALE: Locale = "no";

export async function getLocale(): Promise<Locale> {
  return LOCALE;
}

export async function getI18n() {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}
