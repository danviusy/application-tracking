// % and _ are wildcards in ILIKE: escape them so they match literally
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// ILIKE pattern for "name contains text" (case-insensitive)
export const containsPattern = (text: string) => `%${escapeLike(text.trim())}%`;
