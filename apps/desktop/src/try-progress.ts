/** One rule for real-use moments, shared by every place a try is written. */
type Progress = { status?: string; uses?: readonly { ts: string }[] };
export const firstUse = (t: Progress) => (t.uses?.length ?? 0) + (t.status === "done" ? 1 : 0) === 1;
export type Asked = { notYet?: string; offered?: boolean };
export const canBecomeHabit = (t: Progress, asked: Asked = {}) =>
  t.status !== "done" && !asked.offered && (t.uses ?? []).filter(u => !asked.notYet || u.ts > asked.notYet).length >= 3;
const key = (id: string) => `ore.try-habit.${id}`;
export function habitAsked(id: string): Asked {
  try {
    const v = JSON.parse(localStorage.getItem(key(id)) ?? "{}");
    return { notYet: typeof v?.notYet === "string" ? v.notYet : undefined, offered: v?.offered === true };
  } catch { return {}; }
}
export function markHabit(id: string, patch: Asked) {
  try { localStorage.setItem(key(id), JSON.stringify({ ...habitAsked(id), ...patch })); } catch { /* Asking is optional. */ }
}
