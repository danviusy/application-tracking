export const PAGE_SIZE = 25;

// ?page=… → a page number ≥ 1, plus the row range for Supabase's .range(from, to)
export function readPage(value: string | undefined) {
  const page = Math.max(1, Number.parseInt(value ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;
  return { page, from, to: from + PAGE_SIZE - 1 };
}

export function totalPages(total: number) {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}
