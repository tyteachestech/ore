import type { Prequestion } from "./items.ts";

export const askedIn = (qs: Prequestion[]) => JSON.stringify(qs.map((p) => p.q));
export const QUESTIONS_CHANGED = "The questions changed. Copy any text you want to keep, then quit and reopen Ore.";

// Key points can arrive while he types. Only a check or a mark depends on their order.
export const answerVersion = (q: string, { after, confidence }: Pick<Prequestion, "after" | "confidence">) =>
  JSON.stringify(confidence === undefined ? [q, after] : [q, after, confidence]);
export const checkVersion = (p: Prequestion) => JSON.stringify([p.q, p.after, p.points?.map(k => k.text)]);
