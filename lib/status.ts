import type { Dictionary } from "@/lib/i18n/dictionaries";

// The fields that decide which board column / status an application is in
export type StatusInput = {
  accepted: boolean | null; // null = no answer yet
  applied: boolean;
  application_deadline: string | null;
  announced: boolean; // the company's "Utlyst"
};

// Same buckets as the board: answered → applied → missed deadline → announced → not announced
export function statusLabel(a: StatusInput, today: string, t: Dictionary): string {
  if (a.accepted === true) return t.map.status.accepted;
  if (a.accepted === false) return t.map.status.denied;
  if (a.applied) return t.map.status.applied;
  if (a.application_deadline && a.application_deadline < today) return t.map.status.missed;
  if (a.announced) return t.map.status.announced;
  return t.map.status.notAnnounced;
}
