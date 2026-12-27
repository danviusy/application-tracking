import { redirect } from "next/navigation";
import { isBox, readDir } from "@/lib/board";
import { allCompaniesHref } from "@/lib/search";

// Old "See more" address: now "All companies" with that box's filter
export default async function OldBoardBoxPage({
  params,
  searchParams,
}: {
  params: Promise<{ box: string }>;
  searchParams: Promise<{ season?: string; dir?: string; q?: string; page?: string }>;
}) {
  const { box } = await params;
  const sp = await searchParams;
  redirect(
    allCompaniesHref({
      filter: isBox(box) ? box : "all",
      season: sp.season,
      dir: readDir(sp.dir),
      q: sp.q,
      page: Number(sp.page) || 1,
    }),
  );
}
