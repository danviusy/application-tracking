"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

// Company-name search field. Sets ?q= on the CURRENT page 300 ms after typing stops (Enter: at
// once), keeps the other URL parameters (season, sort, …) and goes back to page 1.
// The page reads ?q= and filters its list. Must render inside <Suspense> (reads search params).
export function CompanySearchInput({ initialQuery }: { initialQuery: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const lastPushed = useRef(initialQuery.trim());

  const go = (value: string) => {
    const q = value.trim();
    if (q === lastPushed.current) return;
    lastPushed.current = q;
    const params = new URLSearchParams(searchParams.toString());
    if (q) params.set("q", q);
    else params.delete("q");
    params.delete("page"); // new search → first page
    const qs = params.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  };

  useEffect(() => {
    const timer = setTimeout(() => go(query), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to typing
  }, [query]);

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        go(query);
      }}
      className="flex items-center gap-2 border px-3 py-2 max-w-md bg-white"
    >
      <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t.search.placeholder}
        aria-label={t.search.placeholder}
        autoFocus
        className="outline-none bg-transparent w-full"
      />
    </form>
  );
}
