import Link from "next/link";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { totalPages } from "@/lib/pagination";

// Previous / "Page x of y" / Next. `href(page)` builds the link for a page,
// keeping the page's other filters in the URL.
export function Pagination({
  t,
  page,
  total,
  href,
}: {
  t: Dictionary;
  page: number;
  total: number;
  href: (page: number) => string;
}) {
  const pages = totalPages(total);
  if (pages <= 1) return null;

  return (
    <nav aria-label={t.pagination.label} className="flex items-center gap-4 text-sm">
      {page > 1 ? (
        <Link href={href(page - 1)} className="underline">
          {t.pagination.previous}
        </Link>
      ) : (
        <span>{t.pagination.previous}</span>
      )}
      <span>{t.pagination.pageOf(Math.min(page, pages), pages, total)}</span>
      {page < pages ? (
        <Link href={href(page + 1)} className="underline">
          {t.pagination.next}
        </Link>
      ) : (
        <span>{t.pagination.next}</span>
      )}
    </nav>
  );
}
