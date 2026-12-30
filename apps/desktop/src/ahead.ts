import { localDay } from "../../../packages/core/src/ids";
import { ore } from "./ore";
import { store } from "./store";
import { load, save, timesWoken } from "./util";

/** What a review will read, asked for while he is still choosing what to review (ReviewPick): on a big library those
 *  reads were most of the wait after Start review. An answer stands for a minute, on the same day, until a rating
 *  or another change to the queue or his plans, in this window or outside it (the quick quiz, /ore,
 *  Terminal, the other device: `timesWoken`). */
const asked = new Map<string, { fresh: () => boolean; answer: Promise<unknown> }>();

/** One answer stands for a read whichever question it opens on: the session puts the one Home asked first itself. */
const key = (args: string[]) => args.filter((a) => !a.startsWith("--open-on=")).join("\0");

export function askAhead<T = unknown>(...args: string[]): Promise<T> {
  const at = Date.now(), day = localDay(new Date()), woken = timesWoken();
  const read = store.reader().begin(["today", "questions", "reviews", "tries"]);
  const answer = ore<T>(...args);
  answer.catch(() => {}); // asked again, and any trouble said, when he starts
  asked.set(key(args), { answer, fresh: () => Date.now() - at < 60_000 && day === localDay(new Date()) && woken === timesWoken() && read.unchanged() });
  return answer;
}

/** `ore <args>`: the answer asked for ahead if it still stands once `after` is done, else read now. */
export async function orAhead<T>(run: <R>(...args: string[]) => Promise<R>, args: string[], after?: Promise<unknown> | null): Promise<T> {
  const had = asked.get(key(args));
  asked.delete(key(args));
  if (had?.fresh()) {
    const [got] = await Promise.allSettled([had.answer, after]);
    if (got.status === "fulfilled" && had.fresh()) return got.value as T;
  }
  return run<T>(...args);
}
export const dropAhead = () => asked.clear();

/** The question Home asks, kept through a quit as today's numbers are (ReviewPick.tsx): a big library takes 1.5 s to read
 *  it on the iPhone, and Start review waits for it. `at`: when Home first asked it. */
export type Opening = { id: string; question: string; skill?: string; at: number };
const KEPT = "ore.today-first";
/** Undefined until one is read, null with nothing to ask. */
let last: Opening | null | undefined;
export const keepOpening = (o: Opening | null | undefined) => (save(KEPT, o ? JSON.stringify(o) : ""), void (last = o));
export const lastOpening = () => (last === undefined ? (last = keptOpening()) : last);
export function keptOpening(): Opening | undefined {
  try {
    const o = JSON.parse(load(KEPT) || "null") as Opening | null;
    return o && stands(o) ? o : undefined;
  } catch {
    return undefined;
  }
}
/** Home stays on its question while that is due, so nothing moves under a finger, but for two days at most: by then
 *  another is likelier to be recalled (D176). */
export const stands = (o: Opening) => Date.now() - o.at < 2 * 86_400_000;
