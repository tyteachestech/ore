import type { Review } from "./reviews.ts";
import type { SessionReceipt } from "./sessions.ts";

/** The last review before a fortnight away, kept until the first return session ends. */
export function returnAfter(reviews: readonly Review[], sessions: readonly SessionReceipt[], now: Date): string | undefined {
  const ended = new Set(sessions.filter((s) => s.type === "end").map((s) => s.id));
  // One he is in now. A start with no end from an earlier day was cut off (a crash, a closed lid): it must not keep him "just back".
  // Nor may one he quit, once a later session finished that return.
  const welcomed = new Set(sessions.filter((s) => s.type === "end").map((s) => s.return_after));
  const open = sessions.find((s) => s.type === "start" && s.return_after && !ended.has(s.id) && !welcomed.has(s.return_after) && +now - Date.parse(s.ts) < 12 * 3_600_000);
  if (open) return open.return_after;
  const last = reviews.filter((r) => Date.parse(r.ts) <= +now).at(-1)?.ts;
  if (!last || +now - Date.parse(last) < 14 * 864e5) return;
  // Finishing without an answer still ends the welcome back.
  if (welcomed.has(last)) return;
  return last;
}

/** First answers only: new exercises and retries cannot inflate what survived the break. */
export function returnRecall(reviews: readonly Review[], id: string, before: string) {
  const previous = new Map<string, string>();
  const answered = new Set<string>();
  const first = new Map<string, Review>();
  for (const r of reviews) {
    if (r.session === id && !answered.has(r.card)) {
      answered.add(r.card);
      const last = previous.get(r.card);
      if (last && last <= before) first.set(r.card, r);
    }
    previous.set(r.card, r.ts);
  }
  return { recalled: [...first.values()].filter((r) => r.rating > 1).length, answered: first.size };
}
