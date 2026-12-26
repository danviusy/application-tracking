import Link from "next/link";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { BoardItem, SortDir } from "@/lib/board";

// One box: title (total), sort arrow, up to N cards, optional "See more" link / footer
export function BoardBox({
  t,
  title,
  sortLabel,
  items,
  total,
  dir,
  toggleHref,
  seeMoreHref,
  alwaysShowDeadline = false,
  children,
}: {
  t: Dictionary;
  title: string;
  sortLabel: string;
  items: BoardItem[];
  total: number;
  dir: SortDir;
  toggleHref: string;
  seeMoreHref?: string;
  /** Always show the deadline line, with "not set" when there is none (Announced box) */
  alwaysShowDeadline?: boolean;
  children?: React.ReactNode;
}) {
  const arrowLabel = `${sortLabel}: ${dir === "desc" ? t.home.sortDesc : t.home.sortAsc}`;

  return (
    <section className="border rounded p-3 flex flex-col gap-2">
      <div className="flex justify-between items-center gap-2">
        <h3 className="font-semibold">
          {title} ({total})
        </h3>
        {/* Toggles DESC ⇄ ASC for this box only */}
        <Link href={toggleHref} scroll={false} aria-label={arrowLabel} title={arrowLabel} className="text-sm">
          {dir === "desc" ? "↓" : "↑"}
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="text-sm">{t.common.none}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.key} className="border rounded p-2">
              <Link href={`/home/${item.applicationId}/edit`} className="text-sm font-medium underline">
                {item.company}
              </Link>
              {(item.deadline || alwaysShowDeadline) && (
                <div className="text-xs">{t.home.deadline}: {item.deadline ?? t.home.noDeadline}</div>
              )}
              {item.auditionDate && <div className="text-xs">{t.home.audition}: {item.auditionDate}</div>}
              {item.appliedAt && <div className="text-xs">{t.lists.appliedOn}: {item.appliedAt}</div>}
              {item.processedAt && (
                <div className="text-xs">{t.lists.answeredOn}: {item.processedAt.slice(0, 10)}</div>
              )}
            </li>
          ))}
        </ul>
      )}

      {seeMoreHref && (
        <Link href={seeMoreHref} className="text-sm underline self-start">
          {t.home.seeMore}
        </Link>
      )}
      {children}
    </section>
  );
}
