// Coming back after a break (D408): a source he left a week or more ago asks where he stopped before
// he reads on, then reminds him from the last pages he read. Recalling first is the retrieval step; the recap
// after it is the check (BookOrbit's "where you stopped", made retrieval-first, 2026-12-09).

/** How long a source rests before opening it asks where he was. */
export const COMEBACK_DAYS = 7;
/** Less than this read and there is nothing to come back to: the start of a source is where he is. */
export const COMEBACK_MIN_CHARS = 600;

/** How long the question stays for a source once asked, so a reader remounted by a text read again keeps it. */
export const COMEBACK_KEEP_MS = 10 * 60_000;

/** This far on from where he stopped, about a screen, he is reading again and the question is past. */
export const COMEBACK_READ_ON_CHARS = 1500;

/** Whether opening this source asks where he stopped: last opened `COMEBACK_DAYS` or more ago, not finished, not a
 *  chat he carries on, and read past its first few paragraphs to `readTo` (a body offset). */
export function comebackDue(d: { opened_at?: string; status?: string; chat?: unknown; preview?: unknown }, readTo: number | undefined, now = Date.now()): boolean {
  if (!d.opened_at || d.status === "done" || d.chat || d.preview || !readTo || readTo < COMEBACK_MIN_CHARS) return false;
  const was = Date.parse(d.opened_at);
  return Number.isFinite(was) && now - was >= COMEBACK_DAYS * 86_400_000;
}
