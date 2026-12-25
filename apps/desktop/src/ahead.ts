import { localDay } from "../../../packages/core/src/ids";
import { ore } from "./ore";
import { store } from "./store";
import { timesWoken } from "./util";

/** What a review will read, asked for while he is still choosing what to review: on a big library those reads were
 *  most of the wait after Start review. Each answer is used once, by the same command on the same day, under a
 *  minute old, with no rating or other change to the queue since, in this window or outside it (the quick quiz, /ore,
 *  the other device: they wake the screens); a review that begins drops the rest. */
const asked = new Map<string, { at: number; woken: number; read: { unchanged(): boolean }; answer: Promise<unknown> }>();
const key = (args: string[]) => [localDay(new Date()), ...args].join("\0");

export function askAhead(...args: string[]) {
  const answer = ore(...args), k = key(args);
  answer.catch(() => asked.delete(k)); // asked again, and any trouble said, when he starts
  asked.set(k, { at: Date.now(), woken: timesWoken(), read: store.reader().begin(["today", "questions", "reviews"]), answer });
}
export function askedAhead<T>(...args: string[]): Promise<T> | undefined {
  const had = asked.get(key(args));
  asked.delete(key(args));
  return had && had.read.unchanged() && had.woken === timesWoken() && Date.now() - had.at < 60_000 ? had.answer as Promise<T> : undefined;
}
export const dropAhead = () => asked.clear();
