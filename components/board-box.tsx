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
  fixedHeight = false,
  action,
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
  /** Fixed-height box: cards that don't fit are hidden instead of making the box taller (board) */
  fixedHeight?: boolean;
  /** Shown on the same row as "See more" (e.g. a "New application" button) */
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const arrowLabel = `${sortLabel}: ${dir === "desc" ? t.home.sortDesc : t.home.sortAsc}`;

  return (
    <section className={`default-border bg-emerald-100 p-3 flex flex-col gap-2 ${fixedHeight ? "h-[32rem]" : ""}`}>
      <div className="flex justify-between items-center gap-2">
        <h3 className="font-semibold">
          {title} ({total})
        </h3>
        {/* Toggles DESC ⇄ ASC for this box only */}

        {total > 1 && (
          <Link href={toggleHref} scroll={false} aria-label={arrowLabel} title={arrowLabel} className="text-sm">
            {dir === "desc" ? "↓" : "↑"}
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-sm">{t.common.none}</p>
      ) : (
        // flex-1 + min-h-0 + overflow-hidden: takes the space that is left; cards that don't fit are cut off
        <ul className={`flex flex-col gap-2 ${fixedHeight ? "flex-1 min-h-0 overflow-hidden" : ""}`}>
          {items.map((item) => (
            <li key={item.key}>
              {/* The whole card is the link (block = fills the card) */}
              <Link
                href={`/home/${item.applicationId}/edit`}
                className="block bg-white default-border green-border p-2"
              >
                <div className="text-sm font-medium">{item.company}</div>
                {(item.deadline || alwaysShowDeadline) && (
                  <div className="text-xs">{t.home.deadline}: {item.deadline ?? t.home.noDeadline}</div>
                )}
                {item.auditionDate && <div className="text-xs">{t.home.audition}: {item.auditionDate}</div>}
                {item.appliedAt && <div className="text-xs">{t.lists.appliedOn}: {item.appliedAt}</div>}
                {item.processedAt && (
                  <div className="text-xs">{t.lists.answeredOn}: {item.processedAt.slice(0, 10)}</div>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {(seeMoreHref || action) && (
        <div className="flex items-center gap-3">
          {seeMoreHref && (
            <Link href={seeMoreHref} className="text-sm underline">
              {t.home.seeMore}
            </Link>
          )}
          {/* ml-auto pushes it to the right edge, with or without "See more" */}
          {action && <div className="ml-auto">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
