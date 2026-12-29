import { localDay } from "../../../packages/core/src/ids";
import { ore } from "./ore";
import { store } from "./store";
import { timesWoken } from "./util";

/** What a review will read, asked for while he is still choosing what to review (ReviewPick): on a big library those
 *  reads were most of the wait after Start review. An answer stands for a minute, on the same day, until a rating
 *  or another change to the queue or his plans, in this window or outside it (the quick quiz, /ore,
 *  Terminal, the other device: `timesWoken`). */
const asked = new Map<string, { fresh: () => boolean; answer: Promise<unknown> }>();

export function askAhead<T = unknown>(...args: string[]): Promise<T> {
  const at = Date.now(), day = localDay(new Date()), woken = timesWoken();
  const read = store.reader().begin(["today", "questions", "reviews", "tries"]);
  const answer = ore<T>(...args);
  answer.catch(() => {}); // asked again, and any trouble said, when he starts
  asked.set(args.join("\0"), { answer, fresh: () => Date.now() - at < 60_000 && day === localDay(new Date()) && woken === timesWoken() && read.unchanged() });
  return answer;
}

/** `ore <args>`: the answer asked for ahead if it still stands once `after` is done, else read now. */
export async function orAhead<T>(run: <R>(...args: string[]) => Promise<R>, args: string[], after?: Promise<unknown> | null): Promise<T> {
  const had = asked.get(args.join("\0"));
  asked.delete(args.join("\0"));
  if (had?.fresh()) {
    const [got] = await Promise.allSettled([had.answer, after]);
    if (got.status === "fulfilled" && had.fresh()) return got.value as T;
  }
  return run<T>(...args);
}
export const dropAhead = () => asked.clear();
