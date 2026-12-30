// Ore Sync on the iPhone (docs/design/ore-sync.md). With it on, the library lives in the app's own folder (lib.rs
// `library_dir`) and syncs with Ore Cloud when the app opens and comes back, a minute apart while it is
// on screen, and as it leaves (iOS gives a few seconds). The library key is the Mac's recovery code, kept in the
// Keychain; the session stays in the shell (`sync_call`), never in the page.
import { invoke } from "@tauri-apps/api/core";
import { UNREADABLE_HISTORY, checkedState, emptyState, recoverNote, sync, wasHere, type Answer, type Result, type State } from "../../../../packages/core/src/sync/client";
import { fileId, fromRecoveryCode, keysFrom, recoveryCode, type Keys } from "../../../../packages/core/src/sync/crypto";
import { httpRemote } from "../../../../packages/core/src/sync/http";
import { syncAttempt, syncTeller } from "../sync-said";
import { singleFlight, withTimeout } from "./single-flight";
import { existsSync, libraryKey, saveToDisk, syncFiles, syncFolder, syncState } from "./fs";

/** Where this phone's sync state is kept: the page's own storage, since the library's `.ore/` is rebuilt each launch. */
const STATE = "ore.sync-state";
const MISSING_LIBRARY = "This iPhone’s local library is missing files. Sync is paused. Restore the local library and try again.";

export const syncKey = () => invoke<string | null>("sync_key").catch(() => null);

let switching = false;
// The key has changed. Until the last save lands, the page still owns the old
// folder. Retry that save only, without writing a key or registering push again.
let finishing = false;
export const needsFinalSave = () => finishing;
export async function finishSyncChange() {
  if (!finishing || switching) throw new Error("Ore Sync is changing. Try again in a moment.");
  switching = true;
  try {
    await saveToDisk();
    finishing = false;
  } finally {
    switching = false;
  }
}
async function setKey(code: string, failed: string) {
  if (switching || finishing) throw new Error("Ore Sync is changing. Try again in a moment.");
  switching = true;
  replaceRun();
  try {
    await saveToDisk();
    // Before this version, a record could only have belonged to the still-active key.
    // Bind it before forgetting that key, even if the first action after upgrading is Off.
    const previous = await syncKey();
    if (previous && syncFolder()) {
      let state: PhoneState | null;
      try {
        state = savedState();
      } catch {
        state = null; // Keep the unreadable record intact. Turning sync off still works.
      }
      if (state && !state.owner) {
        const owner = await ownerOf(await keysFrom(fromRecoveryCode(previous)));
        localStorage.setItem(STATE, JSON.stringify({ ...state, owner }));
      }
    }
    if (!(await invoke<boolean>("sync_set_key", { code }))) throw new Error(failed);
    finishing = true;
    if (!code) await withTimeout(forgetPush(), 3000, "").catch(() => {});
    // The Keychain and push service can take time. A write during either still belongs on disk.
    await saveToDisk();
    finishing = false;
  } finally {
    switching = false;
  }
}

/** Ore Sync on with the Mac's recovery code. The app then restarts on the local folder. */
export async function joinSync(code: string) {
  await setKey(recoveryCode(fromRecoveryCode(code)), "Couldn’t keep the code on this iPhone. Try again.");
}

/** Off: keep this iPhone's files and their common version, forget the key and stop push. */
export async function leaveSync() {
  await setKey("", "Couldn’t turn off Ore Sync on this iPhone. Try again.");
}

/** Takes this iPhone off Ore Sync's silent push. Kept to try again at the next launch with Ore Sync off (core.ts)
 *  when the server can't be reached: a phone left on would be woken for a library it no longer syncs. */
export function forgetPush(): Promise<void> {
  const run = (async () => {
    const pushed = pushDevice();
    if (!pushed) return;
    const res = await viaShell(`https://sync/sync/devices/${pushed.device}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) localStorage.removeItem(PUSH);
  })();
  const mine = (forgetting = run.finally(() => { if (forgetting === mine) forgetting = null; }));
  return run;
}
// Sign out stops waiting on this after a moment, but the call goes on: a sign-in waits for its answer, or the
// late answer would take off the phone that sign-in had just put back.
let forgetting: Promise<void> | null = null;

/** Signing out here: off the silent push first, while the session that can take this iPhone off is still held.
 *  Signed out, the old account's library would go on waking it for changes it can no longer pull. */
export async function signOutHere(signOut: () => Promise<void>, patience = 3000) {
  // Sign out never waits on the network for long: on a weak one the call can hang for two minutes. Left on the
  // list, this phone keeps its mark and is taken off or told again at the next launch or sign-in.
  await withTimeout(forgetPush(), patience, "").catch(() => {});
  await signOut();
}

/** Signed in again with Ore Sync on: told to the silent push now, not at the next launch (which tells it again
 *  if this try fails). */
export async function signedInHere() {
  await forgetting?.catch(() => {});
  if (await syncKey()) await registerPush().catch(() => null);
}

/** This iPhone as Ore Sync knows it for the silent push: its push token and the id the server gave it. */
const PUSH = "ore.sync-push";
const pushDevice = (): { token: string; device: string } | null => {
  try {
    return JSON.parse(localStorage.getItem(PUSH) ?? "null") as { token: string; device: string } | null;
  } catch {
    return null;
  }
};

/** Tells Ore Sync this iPhone's push token, so a change made on the Mac wakes it to pull while it is closed
 *  (worker.ts, push.ts). iOS gives the token a moment after the app asks (Push.swift): looked for a few times. */
export async function registerPush(tries = 10, every = 1000): Promise<string | null> {
  for (let i = 0; i < tries; i++) {
    const token = await invoke<string | null>("push_token").catch(() => null);
    if (token) {
      // Told at every launch, not only when the token changes: the server may have let this device go (a wipe,
      // five newer ones, another account), and gives a known token back its own id.
      const res = await viaShell("https://sync/sync/devices", { method: "POST", body: new TextEncoder().encode(JSON.stringify({ token })) }).catch(() => null);
      const device = res?.ok ? ((await res.json()) as { device?: string }).device : undefined;
      if (!device) return null;
      localStorage.setItem(PUSH, JSON.stringify({ token, device }));
      return device;
    }
    await new Promise((r) => setTimeout(r, every));
  }
  return null;
}

/** The shell's call to Ore Sync as `fetch`, for core's client: status in two bytes, then the body. */
const viaShell = (async (url: string | URL | Request, init?: RequestInit) => {
  const u = new URL(String(url));
  const body = init?.body instanceof Uint8Array ? init.body : new Uint8Array();
  // A call lost while iOS suspended the app never answers: past the shell's own limit it has failed (F1254).
  const call = invoke<ArrayBuffer>("sync_call", body, { headers: { "x-method": init?.method ?? "GET", "x-path": encodeURIComponent(u.pathname + u.search) } });
  const out = new Uint8Array(await withTimeout(call, CALL_LIMIT, "Ore Cloud didn’t answer. Ore tries again in a moment."));
  return new Response(out.slice(2), { status: (out[0]! << 8) | out[1]!, headers: { "content-type": "application/json" } });
}) as typeof fetch;

// A phone keeps its files when sync pauses. Only this key on this folder can use their common
// version again. Sign a name no library path can have. The code itself stays in the Keychain.
const ownerOf = (keys: Keys) => fileId(keys, "\0ore.sync-state\0" + libraryKey());

type PhoneState = State & { owner?: string };
function savedState(): PhoneState | null {
  const saved = localStorage.getItem(STATE);
  if (saved === null) return null;
  try {
    const state: PhoneState = JSON.parse(saved);
    if (state?.owner !== undefined && (typeof state.owner !== "string" || !state.owner)) throw new Error(UNREADABLE_HISTORY);
    return checkedState(state);
  } catch {
    throw new Error(UNREADABLE_HISTORY);
  }
}

function historyFor(owner: string) {
  const saved = savedState();
  return saved?.owner && saved.owner !== owner ? null : saved ?? emptyState();
}

export async function noteHistory(blob?: string) {
  const code = await syncKey();
  if (!code) throw new Error("Ore Sync is off.");
  const keys = await keysFrom(fromRecoveryCode(code));
  const state = historyFor(await ownerOf(keys)) ?? emptyState();
  if (!blob) return { notes: state.notes ?? [], lastComplete: state.lastComplete };
  return recoverNote({ state, keys, remote: httpRemote("https://sync", "", viaShell) }, blob);
}

/** Longer than the shell's own limit on one call (lib.rs `sync_call`, 140 s), so the shell's words win when it has some. */
const CALL_LIMIT = 150_000;
/** A sync running longer than this is let go, and the next one starts afresh (single-flight.ts). */
const STALE = 5 * 60_000;

/** A pull this long shows how far it is (PhoneApp's toast, `ore:sync-progress` with `{ done, of }`, then
 *  `ore:sync-done` on success or `ore:sync-clear` otherwise); a few files come and go without a word. */
const LONG = 20;
/** Files taken between saves of the state (and the folder's writes before it), so a sync cut off (the app closed,
 *  iOS suspending it) carries on from there instead of starting over. */
const SAVE_EVERY = 25;

/** What a sync says, on the screen PhoneApp shows: an `ore:sync-said` event with `{ text, kind }`. */
const report = syncTeller("this iPhone", (text, kind) => dispatchEvent(new CustomEvent("ore:sync-said", { detail: { text, kind } })));

/** One sync, when Ore Sync is on (null when it's off). Each file's read and write runs in `turn`, between commands,
 *  never during one; the network waits in between hold nothing up. A failure is said (once), and answers null. */
let asked: { prefix: string; turn: <T>(f: () => Promise<T>) => Promise<T> } | null = null;
/** What he said of folders found empty, for the next sync alone: whether it runs or not. */
let emptied: Answer | undefined;
export function syncNow(prefix: string, turn: <T>(f: () => Promise<T>) => Promise<T>, fresh = false, own?: Answer): Promise<Result | null> {
  emptied = own ?? emptied;
  asked = { prefix, turn };
  return flight(fresh);
}

/** A late reply belongs to the run and library that requested it. Switching keys also ends that run. */
let latest = 0;
let showing = false;
function endProgress(success: boolean) {
  if (!showing) return;
  showing = false;
  dispatchEvent(new Event(success ? "ore:sync-done" : "ore:sync-clear"));
}
function replaceRun() {
  endProgress(false);
  return ++latest;
}

const flight = singleFlight(async (): Promise<Result | null> => {
  const own = emptied;
  emptied = undefined;
  if (switching || finishing || syncState().shared) return null;
  const { prefix, turn } = asked!;
  const root = syncFolder();
  const me = replaceRun();
  const active = () => me === latest && root === syncFolder();
  const settings = () => existsSync(`${prefix}/skills.yaml`);
  const startedWithSettings = settings();
  const current = () => {
    if (!active()) throw new Error("Ore Sync stopped.");
    if (startedWithSettings && !settings()) throw new Error(MISSING_LIBRARY);
  };
  const request = (async (url: RequestInfo | URL, init?: RequestInit) => {
    current();
    return viaShell(url, init);
  }) as typeof fetch;
  const tell = syncAttempt(report);
  {
    const code = await syncKey();
    if (!code) return null;
    const keys = await keysFrom(fromRecoveryCode(code));
    const owner = await ownerOf(keys);
    let saved: State | null;
    try {
      saved = historyFor(owner);
      // A restored or recreated folder can have a valid cursor but none of its files.
      // Check before pulling. Even one new remote edit could disguise the loss.
      if (saved && !settings()) {
        const known = Object.values(saved.files).filter(wasHere);
        if (known.some((f) => f.path === "skills.yaml") || (known.length && !known.some((f) => existsSync(`${prefix}/${f.path}`))))
          throw new Error(MISSING_LIBRARY);
      }
    } catch (e) {
      // Never checkpoint over missing files or an unreadable history.
      if (active()) tell(e instanceof Error ? e : new Error(String(e)));
      return null;
    }
    const state = saved ?? emptyState();
    const files = syncFiles(prefix, (f) => turn(() => {
      current();
      return f();
    }), state);
    // The files on disk first, then the state that says they came: never a state ahead of the folder. In its turn, or
    // a file that came in while the save ran would stop it.
    const save = () => turn(async () => {
      if (!active()) return;
      await saveToDisk();
      current();
      localStorage.setItem(STATE, JSON.stringify({ ...state, owner }));
    });
    let complete = false;
    const progress = async (done: number, of: number) => {
      current();
      if (of >= LONG) (showing = true), dispatchEvent(new CustomEvent("ore:sync-progress", { detail: { done, of } }));
      if (done % SAVE_EVERY === 0) await save();
    };
    try {
      let r: Result;
      try {
        r = await sync({ keys, remote: httpRemote("https://sync", "", request, pushDevice()?.device), files, state, emptied: own, checkpoint: save, progress });
      } catch (e) {
        // A different code tried offline, or refused by the library, must not replace a
        // paused device’s last good history with an untouched cursor. Files the server took count
        // too: another device's write in between leaves the cursor where it was.
        if (saved || state.seq || Object.values(state.files).some((f) => f.version)) await save();
        throw e;
      }
      await save();
      if (!active()) return null;
      tell(r);
      complete = !r.emptied && !r.pending && !r.refused && !r.conflicts.length;
      return r;
    } catch (e) {
      if (active()) tell(e instanceof Error ? e : new Error(String(e)));
      return null;
    } finally {
      if (me === latest) endProgress(complete && active());
    }
  }
}, STALE);
