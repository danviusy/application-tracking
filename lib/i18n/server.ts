import { cookies, headers } from "next/headers";
import { dictionaries, isLocale, LOCALE_COOKIE, type Locale } from "@/lib/i18n/dictionaries";

// Language for this request: the saved choice (cookie), else the browser's language.
// Reads request data, so call it inside <Suspense> (cacheComponents is on).
export async function getLocale(): Promise<Locale> {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;

  const accept = (await headers()).get("accept-language") ?? "";
  return /^(nb|nn|no)\b/i.test(accept) ? "no" : "en";
}

export async function getI18n() {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}
