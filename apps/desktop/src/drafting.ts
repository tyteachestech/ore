import type { Item } from "./ore";
import { errorText, inQuotes, load, save, wakeOpenScreens, type Notify } from "./util";
// The sources whose exercises are being drafted right now, after Finish (it can take a minute or two, with him
// already elsewhere). Review this source asks it, so "nothing is due" is never said of a source whose exercises
// are on their way (the newcomer of the 2026-11-25 simulated learner run looked for them for 82 s).
const out = new Map<string, number>();

/** `run` is this source's draft: it counts as being drafted until it settles. Returns `run`. */
export function drafting<T>(id: string, run: Promise<T>): Promise<T> {
  out.set(id, (out.get(id) ?? 0) + 1);
  const done = () => {
    const n = (out.get(id) ?? 1) - 1;
    if (n > 0) out.set(id, n);
    else out.delete(id);
  };
  run.then(done, done);
  return run;
}

/** A finished source with no exercise of its own, because he already has one for each question it opened with. */
export const allAsked = (title: string) => `${inQuotes(title)} needs no new exercises: ones you have already ask its questions.`;

export const isDrafting = (id: string) => out.has(id);

type Ore = (...args: string[]) => Promise<unknown>;
/** Sources by id, each with its title. */
type Sources = Map<string, string>;

/** Sources whose exercises failed to draft: one toast says them all (the latest reason), and its Try again drafts
 *  them all, so a second failure never hides the first one's way back. */
const undrafted: Sources = new Map();
let reason = "";
const named = (titles: string[]) => (titles.length === 1 ? `xercises for ${inQuotes(titles[0]!)}` : `xercises for ${titles.length} sources`);
function sayUndrafted(ore: Ore, notify: Notify) {
  notify(`E${named([...undrafted.values()])} weren’t drafted: ${reason}`, "error", undefined, undefined, () => void redraft([...undrafted], ore, notify), true, "drafting");
}
// He asked for this one, so it shows while it runs and says when it's done (rehearsal 2026-11-15); a
// failure takes the same slot with its own Try again. One run at a time: a week's failures are a lot of AI at once.
async function redraft(runs: [id: string, title: string][], ore: Ore, notify: Notify) {
  const what = named(runs.map(([, title]) => title));
  for (const [id] of runs) undrafted.delete(id);
  notify(`Drafting e${what}…`, "progress", undefined, undefined, undefined, false, "drafting");
  let some = false;
  let last: Promise<unknown> = Promise.resolve();
  for (const [id, title] of runs)
    last = drafting(id, last.then(() => draft(id, title, ore, notify)).then((drafted) => void (some ||= drafted), (e) => void (undrafted.set(id, title), (reason = errorText(e)))));
  await last;
  // What else failed is said again: this run took its toast.
  if (undrafted.size) sayUndrafted(ore, notify);
  // Only what was drafted is called drafted: a run that had nothing to draft from says so itself, in this slot.
  else if (some) notify(`E${what} drafted.`, "info", undefined, undefined, undefined, false, "drafting");
}

/** One source's run: whether it had something to draft from (or was rightly skipped). What it says waits for `back`. */
async function draft(id: string, title: string, ore: Ore, notify: Notify, back: Promise<unknown> = Promise.resolve()): Promise<boolean> {
  const r = (await ore("enrich", id)) as { item?: unknown; cards?: unknown[]; already_asked?: number; skipped?: string } | null;
  // An answer that is no drafting result (real-use round 8) is a failure, with its Try again, never "drafted".
  // (No answer at all is the mock with its AI off; the CLI always prints one.)
  if (r && !r.skipped && (typeof r.item !== "string" || !Array.isArray(r.cards))) throw new TypeError("ore enrich gave no drafting result");
  undrafted.delete(id);
  // A run with something to draft from that drafted nothing: say so, and what gives it something.
  const none = !!r && !r.skipped && !r.cards?.length;
  if (none) void back.then(() => notify(r.already_asked ? allAsked(title) : `No exercises came from ${inQuotes(title)}: mark a Key point to draft some.`, "info", undefined, undefined, undefined, false, "drafting"));
  else wakeOpenScreens(); // Home counts what starts tomorrow
  return !none;
}

/** Drafts a finished source's exercises. `back`: what it has to say waits for this (Finish still in front). */
export function draftExercises(id: string, title: string, ore: Ore, notify: Notify, back: Promise<unknown> = Promise.resolve()): Promise<unknown> {
  return drafting(id, draft(id, title, ore, notify, back)).catch((e) => {
    undrafted.set(id, title);
    reason = errorText(e);
    void back.then(() => sayUndrafted(ore, notify));
  });
}

/** Review this source on a finished one with no exercises (real-use round 12): this one alone. */
export const draftAgain = (id: string, title: string, ore: Ore, notify: Notify) => void redraft([[id, title]], ore, notify);

/** The failure's toast lasts only until Ore closes, and the day's catch-up fails with no window to say it in: as Ore
 *  opens, the finished sources whose exercises are still missing say why, or he takes their key points as being
 *  reviewed. Once for each failure: he may have let it go. */
export function tellUndrafted(items: Pick<Item, "id" | "title" | "undrafted">[], ore: Ore, notify: Notify): void {
  const failed = items.filter((i) => i.undrafted);
  const said = load("ore.undrafted") ?? "";
  const key = (i: (typeof failed)[number]) => `${i.id} ${errorText(i.undrafted)}`;
  const news = failed.filter((i) => !said.includes(key(i)));
  save("ore.undrafted", failed.map(key).join("\n"));
  for (const { id, title } of news) undrafted.set(id, title);
  if (!news.length) return;
  reason = errorText(news.at(-1)!.undrafted);
  sayUndrafted(ore, notify);
}
