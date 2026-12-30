// What Ore Sync says after a sync, the same on the Mac and the iPhone: each conflict, and a refusal or a failure
// once while it lasts (the same news a minute later isn't news), said again if it comes back after a good sync.
import { emptiedText, type Emptied, type Result } from "../../../packages/core/src/sync/client";

export type SyncSay = (text: string, kind: "info" | "error") => void;

// Last run in this app, including waits and failures after a previous successful sync.
let problem = "";
export const syncProblem = () => problem;
/** The folders whose files all went here, while sync waits for him to say what to do. */
let emptied: Emptied[] | undefined;
export const syncEmptied = () => emptied;
let answers = 0;
/** Call as he answers, before the sync that carries it out. Put back can take minutes, and the question must not stand
 *  there meanwhile, nor come again from a sync already under way. One that still needs his answer asks again. */
export function syncAnswered() {
  answers++;
  if (emptied) problem = "";
  emptied = undefined;
  window.dispatchEvent(new window.Event(SYNC_UPDATED));
}
const asksForSignIn = /sign in to Ore Cloud|check that Ore Sync is on and you’re signed in/i;
let signIn = 0;
/** The Mac's `ore sync` (sync/mac.ts) and the iPhone's shell (lib.rs `sync_call`) say a call that never reached the server so. */
const OFFLINE = /^Can’t reach Ore Cloud\b/;
/** Keep unrelated warnings, such as a full library. */
export function signedInToSync() {
  signIn++;
  if (asksForSignIn.test(problem)) problem = "";
}
export const SYNC_UPDATED = "ore:sync-updated";

/** Start before the first await. An old request can still ask for the sign-in that just succeeded, or what he just answered. */
export function syncAttempt(report: ReturnType<typeof syncTeller>): typeof report {
  const started = signIn, answered = answers;
  return (result) => {
    if (started !== signIn && result instanceof Error && asksForSignIn.test(result.message)) return;
    if (answered !== answers && !(result instanceof Error) && result.emptied) return;
    report(result);
  };
}

export function syncTeller(device: string, say: SyncSay) {
  const told = new Set<string>();
  /** The pause for empty folders as last said. */
  let asked = "";
  /** The failures said since the last good sync: each once, so an earlier one never hides the next. */
  const failed = new Set<string>();
  return (r: Pick<Result, "changed" | "conflicts" | "replaced" | "refused" | "pending" | "emptied"> | Error) => {
    problem = r instanceof Error ? r.message : r.emptied ? emptiedText(r.emptied) : r.refused || (r.pending ? "Some changes are waiting. Ore will retry automatically." : "");
    emptied = r instanceof Error ? undefined : r.emptied;
    if (typeof window !== "undefined") window.dispatchEvent(new window.Event(SYNC_UPDATED));
    if (r instanceof Error) {
      asked = ""; // His answer may have been lost with it: the pause is said again.
      // Offline is ordinary and loses nothing: no toast, and Settings › Ore Cloud says it (D422).
      if (OFFLINE.test(r.message)) return;
      // What went wrong, up to the first path: one failure to write names another temporary file each time.
      const kind = r.message.split("/")[0]!;
      if (!failed.has(kind)) (failed.add(kind), say(`Ore Sync couldn’t sync: ${r.message}`, "error"));
      return;
    }
    if (r.emptied) {
      if (asked !== problem) say(`${problem} You can choose in Settings › Ore Cloud.`, "error");
      asked = problem;
      return;
    }
    asked = "";
    if (!r.pending && !r.refused) failed.clear();
    // Exercises put back from an older backup can be hundreds.
    if (r.conflicts.length > 3) say(`${r.conflicts.length} files changed on both devices: kept ${device}’s, the others are versions.`, "info");
    else for (const p of r.conflicts) say(/^(?:items|skills)\/.+\/notes\.md$/.test(p)
      ? "Both devices edited this note. See Note history in Settings › Ore Cloud."
      : `Changed on both devices: kept ${device}’s, the other is a version. ${p.split("/").pop()}`, "info");
    // One line however many: a device that lost its history can hold hundreds.
    if (r.replaced?.length) {
      const [n, own] = [r.replaced.length, device[0]!.toUpperCase() + device.slice(1)];
      const where = /Mac/.test(device) ? "in the library’s .ore/conflicts folder" : `on ${device}`;
      say(n === 1
        ? `The synced copy of ${r.replaced[0]!.split("/").pop()} replaced the one on ${device}. ${own}’s copy is set aside ${where}.`
        : `The synced copies of ${n} files replaced the ones on ${device}. ${own}’s copies are set aside ${where}.`, "info");
    }
    if (!r.pending) told.delete("pending");
    else if (!r.refused && !told.has("pending")) (told.add("pending"), say(problem, "info"));
    if (!r.refused) told.delete("refused");
    else if (!told.has("refused")) (told.add("refused"), say(r.refused, "error"));
  };
}
