"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocale } from "@/lib/actions/locale";
import { useI18n } from "@/lib/i18n/client";
import { LOCALES } from "@/lib/i18n/dictionaries";

export function LanguageSwitch() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const choose = (next: string) =>
    startTransition(async () => {
      await setLocale(next);
      router.refresh(); // re-render server components in the new language
    });

  return (
    <div role="group" aria-label={t.nav.language} className="flex gap-1 text-sm">
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => choose(l)}
          disabled={pending || l === locale}
          aria-pressed={l === locale}
          className={l === locale ? "font-semibold" : "underline"}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
