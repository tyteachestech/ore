import { errorText, type Notify } from "./util";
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

export const isDrafting = (id: string) => out.has(id);

/** A finished source's exercises drafted when asked again (Review this source on one whose drafting failed and was
 *  never tried again: the failure's own Try again lives only until the app closes; real-use round 12). Says that it
 *  runs, then how it went, in the drafting toast's place; a failure keeps the way back. */
export function draftAgain(id: string, title: string, run: (...args: string[]) => Promise<unknown>, notify: Notify): void {
  const say = (text: string, kind: "info" | "error" | "progress", again?: () => void) => void notify(text, kind, undefined, undefined, again, !!again, "drafting");
  say(`Drafting exercises for “${title}”…`, "progress");
  void drafting(id, run("enrich", id) as Promise<{ item?: unknown; cards?: unknown[]; skipped?: string } | null>).then(
    (r) => {
      // The same reading of the answer as Finish's own run.
      if (!r || (!r.skipped && (typeof r.item !== "string" || !Array.isArray(r.cards)))) return fail(new TypeError("ore enrich gave no drafting result"));
      if (r.skipped || !r.cards?.length) return say(`No exercises came from “${title}”: mark a Key point to draft some.`, "info");
      say(`Exercises for “${title}” drafted. They start tomorrow.`, "info");
    },
    (e) => fail(e),
  );
  const fail = (e: unknown) => say(`Exercises for “${title}” weren’t drafted: ${errorText(e)}`, "error", () => draftAgain(id, title, run, notify));
}
