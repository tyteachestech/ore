import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import { localDay } from "../../../packages/core/src/ids";

/** A toast; `undo` adds an Undo button and puts the step on the app's history (⌘Z), and `redo`,
 *  the step again, lets ⇧⌘Z repeat it after an undo (AGENTS.md: delete acts at once, then offers Undo).
 *  Neither may notify an undo of its own. */
/** `show` adds a Show button that goes to what the toast is about (a source just added).
 *  `quiet`: a small, frequent step (a highlight, a type switch) goes on the history with no toast;
 *  ⌘Z still names it as it takes it back. Every change he makes is a step, toast or not.
 *  Returns `forget`, which takes the step off the history when what it did is gone another way
 *  (a selection he dropped with Esc). */
/** `show`: the toast's one action: Show on a result, Try again on an error. */
/** `stay`: an error toast that stays until its Try again is pressed or its × dismisses it, for a failure only that toast can recover. */
/** `slot`: one toast at a time for it; a new one takes the place of the one showing (a retry that failed again),
 *  and a quiet one takes it away (what failed has since been saved). */
/** `made`: an `info` whose result he can't see where he is (a source added, an exercise made from a cell): the
 *  iPhone, which keeps a change that worked quiet (D398), still says it. */
/** `pending`: like quiet, but VoiceOver waits for the step's `hold(write)` to succeed. */
export type Notify = (message: string, kind?: "info" | "made" | "error" | "progress" | "quiet" | "pending", undo?: () => Promise<unknown>, redo?: () => Promise<unknown>, show?: () => void, stay?: boolean, slot?: string) => Forget;
/** What `notify` returns: call it to take the step off the history; `undo()` takes the step back as ⌘Z would
 *  (a screen's own Undo button), so it can be redone and a failure is reported the same way. `hold(write)`: the
 *  step went on the history before its own write landed (so a ⌘Z meanwhile takes back this step, not the one before
 *  it); its undo and redo wait for that write, and one that fails takes the step off (history.ts `hold`). */
export type Forget = (() => void) & { undo: () => void; hold: (write: Promise<unknown>) => void; /** Whether the step is still on the history to take back. */ live?: () => boolean; show?: (message: string) => void };

/** The system's own codes for the failures he meets most, in words that say what to do next (real-use round 8: a
 *  rating on a full disk said "ENOSPC: no space left on device"). */
const PLAIN: [RegExp, string][] = [
  [/\bENOSPC\b|no space left on device/i, "Your disk is full, so this wasn’t saved. Free some space, then try again."],
  [/\b(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ENETUNREACH|EHOSTUNREACH)\b/, "Couldn’t reach that site. Check your connection, then try again."],
  [/\bETIMEDOUT\b/, "That took too long and was stopped. Try again."],
];
const plain = (text: string, action?: string) => {
  const said = PLAIN.find(([code]) => code.test(text))?.[1];
  // The library's log line for an AI that failed (vendorFailure): its reason and next step stay, the program's words go.
  if (!said) return text.replace(/\b(claude|codex) failed \(exit \w+\)( with no output)?/, (_, ai: string, silent?: string) => `${ai[0]!.toUpperCase()}${ai.slice(1)} didn’t answer${silent ? "." : ""}`);
  return action ? `Couldn’t ${action}: ${said[0]!.toLowerCase()}${said.slice(1)}` : said;
};

/** What went wrong, in words he can act on. A JS fault (usually an empty or malformed AI reply) never
 *  reaches the UI as "Cannot read properties of null". */
export const errorText = (e: unknown, action?: string) =>
  // The AI's answer failed Ore's check twice: the library says so in its own words ("claude returned invalid enrich
  // output twice: no skills and no suggested_skill…"), which tell him nothing he can act on (F804).
  e instanceof TypeError || e instanceof SyntaxError || /returned invalid [\w-]+ output twice/.test(String(e))
    ? `${action ? `Couldn’t ${action}: g` : "G"}ot an unexpected reply. Try again, or carry on without it.`
    : plain(e instanceof Error ? e.message : String(e), action);

// localStorage holds only per-viewer conveniences (scroll positions, recent sources); it can throw or be empty.
export function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore: losing a scroll position is harmless
  }
}

/** The default draft lifetime. Review also uses it to decide when to ask a question anew. */
export const DRAFT_MS = 24 * 3600_000;

/** What he typed and hasn't sent, by id, kept in localStorage under `key`: an app quit, or iOS ending a web view left
 *  in the background, never loses it (daily-session.md: nothing is lost when a session is cut short; Notes). Each
 *  lasts for the store’s retention period from its last change (`at`). Written a moment after the last change, and at once (flushKept) as
 *  the page is hidden or goes, or the app quits (the shell's "quitting" event: ⌘Q sends the page neither). Each write
 *  puts only its own changes over what is stored, so another window (the quick quiz) keeps its own. */
export type Kept<V> = { get(id: string): V | undefined; at(id: string): number | undefined; /** Its live rows, oldest first. */ rows(): [id: string, v: V, at: number][]; set(id: string, v: V, at?: number): void; delete(id: string): void };
type Stamped<V> = { v: V; at: number };
const beforeKeptFlush = new Set<() => void>();
const flushers = new Set<() => unknown>();
/** Lets a screen capture live draft state before the app puts its drafts away. */
export function beforeFlushKept(capture: () => void) {
  beforeKeptFlush.add(capture);
  return () => void beforeKeptFlush.delete(capture);
}
/** Writes every kept draft now; settled once the writes that take a moment (a note's) have landed or failed. */
/** `leaving`: the page goes or the app quits, so a screen's live state (Review's time on a draft) is taken too. A page
 *  only hidden (⌘Tab away) keeps running: taking its time then would let another window (the quick quiz) count it again. */
export const flushKept = (leaving = true) => {
  // Start captures synchronously, before the writes. One detached editor must not strand
  // another editor's draft or keep the shell waiting for quit_ready.
  const captures = leaving ? [...beforeKeptFlush].map(async (capture) => capture()) : [];
  return Promise.allSettled([...captures, ...[...flushers].map(async (flush) => flush())]);
};
/** Runs `f` whenever the page may be going (hidden, unloading, the app quitting), until the returned call: for a
 *  write that waits on a pause in his typing, as a note's does. ⌘Q sends no `beforeunload`, so a listener of its
 *  own for that missed the quit, and the words he typed in the note's last 800 ms were never saved (F803). */
export const onLeave = (f: () => unknown) => (flushers.add(f), () => void flushers.delete(f));
if (typeof window !== "undefined") {
  addEventListener("pagehide", () => void flushKept());
  addEventListener("beforeunload", () => void flushKept());
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && void flushKept(false));
  // The shell quits once every page has answered (`quit_ready`, main.rs), so a write is never cut off mid-way.
  if ("__TAURI_INTERNALS__" in window) void listen("quitting", () => void flushKept().then(() => invoke("quit_ready"))).catch(() => {});
}
/** `join`: both windows changed one row since `was`. It makes one of the two; without it, the newer stands whole. */
export type Join<V> = (own: Stamped<V>, other: Stamped<V>, was?: Stamped<V>) => V;
export function kept<V>(key: string, retentionMs = DRAFT_MS, join?: Join<V>): Kept<V> {
  const fresh = (e: Stamped<V>) => Date.now() - e.at <= retentionMs;
  const read = (): Map<string, Stamped<V>> | null => {
    let raw: string | null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return null;
    }
    const out = new Map<string, Stamped<V>>();
    try {
      const rows: unknown = JSON.parse(raw ?? "[]");
      if (!Array.isArray(rows)) return out;
      for (const row of rows) {
        if (!Array.isArray(row)) continue;
        const [id, e] = row;
        if (typeof id !== "string" || !e || typeof e !== "object" || typeof e.at !== "number") continue;
        if ("v" in e) out.set(id, e);
        else {
          // Written before rows were stamped: the draft with its own `at` beside its fields.
          const { at, ...v } = e;
          out.set(id, { v: v as V, at: at as number });
        }
      }
      return out;
    } catch {
      // Malformed JSON cannot be recovered but must not strand future drafts.
      return out;
    }
  };
  let m = read() ?? new Map<string, Stamped<V>>();
  // A pending edit remembers what it replaced. Retrying it must not put an older
  // answer over a newer one (or resurrect a draft cleared in the other window).
  const mine = new Map<string, Stamped<V> | undefined>();
  // When a draft was cleared, beside the drafts: words typed after that in the other window are a new draft, though
  // the row they were typed over is gone.
  const goneKey = `${key}.gone`;
  const cleared = new Map<string, number>();
  const gone = (): Record<string, number> => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(goneKey) ?? "{}");
      return v && typeof v === "object" ? (v as Record<string, number>) : {};
    } catch {
      return {};
    }
  };
  let later = 0;
  const merge = () => {
    const now = read();
    if (!now) return null;
    const at = mine.size ? gone() : {};
    for (const [id, base] of mine) {
      const own = m.get(id), other = now.get(id);
      if (join && own && other && JSON.stringify(other) !== JSON.stringify(base)) {
        now.set(id, { v: join(own, other, base), at: Math.max(own.at, other.at) });
        mine.set(id, other); // still to be stored, over what the other window has
        continue;
      }
      const since = !other && !!own && own.at > (at[id] ?? Infinity);
      if (!since && JSON.stringify(other) !== JSON.stringify(base) && (!other || !own || other.at >= own.at)) {
        mine.delete(id);
        continue;
      }
      if (own) now.set(id, own);
      else now.delete(id);
    }
    return now;
  };
  const flush = () => {
    clearTimeout(later);
    if (!mine.size) return;
    const now = merge();
    if (!now) return;
    m = now;
    if (!mine.size) return;
    for (const [id, e] of now) if (!fresh(e)) now.delete(id);
    // First, so the other window knows when as it hears of the change. On its own: with no room left for it, the
    // shorter list of drafts is what makes room.
    try {
      const at = Object.entries({ ...gone(), ...Object.fromEntries([...cleared].filter(([id]) => mine.has(id) && !m.has(id))) }).filter(([, t]) => Date.now() - t <= DRAFT_MS);
      if (at.length || localStorage.getItem(goneKey)) localStorage.setItem(goneKey, JSON.stringify(Object.fromEntries(at)));
    } catch { /* the other window may bring one back; none is lost */ }
    try {
      localStorage.setItem(key, JSON.stringify([...now]));
      mine.clear();
      cleared.clear();
    } catch {
      // Stay dirty for the next change, background or quit.
    }
  };
  flushers.add(() => {
    flush();
    if (mine.size) flush(); // A last transient failure on quit has no later timer.
  });
  const change = (id: string, entry?: Stamped<V>) => {
    if (!mine.has(id)) mine.set(id, m.get(id));
    if (entry) m.set(id, entry);
    else (m.delete(id), cleared.set(id, Date.now()));
    clearTimeout(later);
    later = window.setTimeout(flush, 300);
  };
  addEventListener("storage", (e: StorageEvent) => {
    if (e.key === key) m = merge() ?? m;
  });
  const live = (id: string) => {
    const e = m.get(id);
    return e && fresh(e) ? e : undefined;
  };
  return {
    get: (id) => live(id)?.v,
    at: (id) => live(id)?.at,
    rows: () => [...m].filter(([, e]) => fresh(e)).map(([id, e]): [string, V, number] => [id, e.v, e.at]).sort((a, b) => a[2] - b[2]),
    set: (id, v, at = Date.now()) => change(id, { v, at }),
    delete: (id) => void (m.has(id) && change(id)),
  };
}

/** How far each list was scrolled, by tab, skill page or "home": one map in localStorage for the app, as every
 *  remembered view is (the app opens one library; another is a developer's ORE_LIBRARY). */
export function keptScrolls(): Record<string, number> {
  try {
    const v = JSON.parse(load("ore.list-scroll") ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
export const keepScroll = (key: string, top: number) => save("ore.list-scroll", JSON.stringify({ ...keptScrolls(), [key]: Math.round(top) }));

/** Keeps where `ref` was scrolled, under `key` in `keptScrolls` (Finder, Linear): back on the screen, or after a
 *  relaunch, he is where he left it. What it holds may load or grow after it shows (rows, then their pictures),
 *  so the place is put back as the content grows, until it is reached or he scrolls himself (3 s at most); until
 *  then a scroll is ours and isn't kept. Written a moment after he stops scrolling, and as the screen closes. */
export function useKeptScroll(ref: RefObject<HTMLElement | null>, key: string): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const want = keptScrolls()[key] ?? 0;
    let pending = want > 0;
    const put = () => {
      if (!pending) return;
      el.scrollTop = want;
      if (el.scrollTop >= want - 1) stop();
    };
    // New rows (a mutation) and rows that grow (a picture loading, a ResizeObserver on each) both make room.
    const sized = new ResizeObserver(put);
    const watch = () => {
      for (const c of el.children) sized.observe(c);
    };
    const grows = new MutationObserver(() => (watch(), put()));
    const stop = () => {
      pending = false;
      grows.disconnect();
      sized.disconnect();
    };
    // No place kept: the top, not where the scroller was for another key (the phone's lists share one).
    if (!pending) el.scrollTop = 0;
    put();
    if (pending) (grows.observe(el, { childList: true, subtree: true }), watch());
    const giveUp = window.setTimeout(stop, 3000);
    let at: number | null = null;
    let later = 0;
    const write = () => (clearTimeout(later), at !== null && keepScroll(key, at), (at = null));
    const on = () => {
      if (pending) return;
      at = el.scrollTop;
      clearTimeout(later);
      later = window.setTimeout(write, 250);
    };
    const mine = { passive: true } as const;
    el.addEventListener("scroll", on, mine);
    for (const t of ["wheel", "pointerdown", "keydown", "touchstart"]) el.addEventListener(t, stop, mine);
    addEventListener("pagehide", write);
    return () => {
      write();
      stop();
      clearTimeout(giveUp);
      removeEventListener("pagehide", write);
      el.removeEventListener("scroll", on);
      for (const t of ["wheel", "pointerdown", "keydown", "touchstart"]) el.removeEventListener(t, stop);
    };
  }, [ref, key]);
}

/** Focuses `ref` while the component is mounted and hands focus back to whatever had it before
 *  (the sources list, the reader, a field), so closing a panel never strands focus on <body>. A field
 *  the panel's action just focused (Rename from ⌘K) keeps it. When what opened it is gone (a sheet that
 *  opened it has closed) or nothing had focus, `fallback` names the screen's own place for the keyboard (a
 *  layer with one says so in its markup, `data-gives-back`, for the e2e guard). `on` false: none of this; `take` false: only the giving back (the phone's Review). */
export function useFocusWhileMounted(ref: RefObject<HTMLElement | null>, fallback?: () => HTMLElement | null | undefined, on = true, take = true): void {
  // Read as it first renders: by its effect a field's autoFocus has already taken focus (the Add box's), and
  // the control that opened it was lost.
  const [prev] = useState(() => document.activeElement);
  const back = useRef(fallback);
  back.current = fallback;
  useEffect(() => {
    if (!on) return;
    const panel = ref.current;
    if (take) panel?.focus();
    return () => {
      const now = document.activeElement;
      const stranded = !now || now === document.body || !!panel?.contains(now);
      if (!stranded) return;
      const opener = prev instanceof HTMLElement && prev !== document.body && !panel?.contains(prev) ? prev : null;
      settleFocus(() => (opener && usable(opener) ? opener : back.current?.()));
    };
  }, [ref, prev, on, take]);
}

/** Can take focus and be seen: on the page, laid out, not disabled, hidden or inert. */
export const usable = (el: Element | null | undefined): el is HTMLElement =>
  el instanceof HTMLElement && el.isConnected && el.getClientRects().length > 0 && !el.matches(":disabled") && !el.closest("[hidden], [inert]");

/** Puts focus on what `pick` names, and again if that goes within `ms` with focus left on <body> (Home's Start
 *  review leaves when the review just done cleared what was due), each time on what `pick` names then. When nothing
 *  it names can take focus yet (the screen behind is still being read again, or shows a page that can't take it),
 *  the first one that can and comes within `ms` does. Ends at the first press, key or focus elsewhere, or after `ms`. */
export function settleFocus(pick: () => HTMLElement | null | undefined, ms = 2000): void {
  let placed: HTMLElement | null = null;
  const place = () => {
    const to = pick();
    if (!usable(to)) return;
    focusQuietly(to);
    // A page still loading can name what can't take focus yet (the reader's opening page has no tabindex): only
    // where focus landed counts, so the one that can, when it comes, gets it.
    placed = document.activeElement === to ? to : null;
  };
  place();
  if (typeof MutationObserver === "undefined") return;
  const seen = new MutationObserver(() => {
    if ((!placed || !placed.isConnected) && (!document.activeElement || document.activeElement === document.body)) place();
  });
  const stop = () => {
    seen.disconnect();
    clearTimeout(limit);
    removeEventListener("pointerdown", stop, true);
    removeEventListener("keydown", stop, true);
    removeEventListener("focusin", away, true);
  };
  const away = (e: Event) => void (e.target !== placed && stop());
  const limit = setTimeout(stop, ms);
  seen.observe(document.body, { childList: true, subtree: true });
  addEventListener("pointerdown", stop, true);
  addEventListener("keydown", stop, true);
  addEventListener("focusin", away, true);
}

/** ← → in a row of radios (the group's onKeyDownCapture): focus and the pick move together, at once. Radix moves focus a
 *  tick later and picks only if the key is still down then, so a quick tap in a busy app moved the ring and picked nothing. */
export function pickWithArrows(e: ReactKeyboardEvent<HTMLElement>) {
  const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!step || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  const radios = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=radio]")];
  const at = radios.indexOf(e.target as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  e.stopPropagation(); // Radix would pick it a second time
  const next = radios[(at + step + radios.length) % radios.length]!;
  next.focus();
  next.click();
}

/** Focuses `el` without the keyboard ring unless the keyboard did what led here ("nothing highlighted until the
 *  keyboard moves"): a control focused after a click shows nothing. */
export function focusQuietly(el: HTMLElement): void {
  el.focus({ preventScroll: true, focusVisible: byKeys });
}

// Whether the last thing he did was a key, not a click: only then does a closing editor move focus.
let byKeys = false;
if (typeof window !== "undefined") {
  window.addEventListener("keydown", () => (byKeys = true), true);
  window.addEventListener("pointerdown", () => (byKeys = false), true);
}
/** Whether the last thing he did was a key, not a click or a tap. */
export const typedLast = () => byKeys;

/** When an in-place editor (the author, a skill's goal, a new question) closes from the keyboard,
 *  Enter or Esc, focus goes back to the button that opened it, so the next Tab carries on from there
 *  rather than from the top of the window. The button and the field often swap, so `ref` points at
 *  the button rendered after it closes; `fallback` takes it when that button is gone (an author just
 *  cleared). A click away leaves focus where the click put it. */
export function useFocusBack(editing: boolean, ref: RefObject<HTMLElement | null>, fallback?: RefObject<HTMLElement | null>): void {
  const was = useRef(editing);
  useEffect(() => {
    const closed = was.current && !editing && byKeys;
    was.current = editing;
    if (!closed) return;
    // After the key's own events: a button focused during Enter's keydown would take its keypress as a click and open the field again.
    const t = setTimeout(() => {
      if (!document.activeElement || document.activeElement === document.body) (ref.current ?? fallback?.current)?.focus({ preventScroll: true });
    });
    return () => clearTimeout(t);
  }, [editing, ref, fallback]);
}

const writing = new Map<string, Promise<unknown>>();
/** Runs `write` after the writes already started for `key` (a source's id), so quick edits and their
 *  ⌘Z and ⇧⌘Z land in the order he made them, each in its own `ore` process. A failed write doesn't
 *  stop the next one. */
export function inOrder<T>(key: string | readonly string[], write: () => Promise<T>): Promise<T> {
  const keys = [...new Set(typeof key === "string" ? [key] : key)];
  // Reserve every member before yielding: overlapping batches and single writes share one order.
  const prior = keys.flatMap((k) => writing.has(k) ? [writing.get(k)!] : []);
  const next = Promise.all(prior).then(write);
  const done = next.catch(() => {});
  for (const k of keys) writing.set(k, done);
  void done.then(() => {
    for (const k of keys) if (writing.get(k) === done) writing.delete(k);
  });
  return next;
}

/** A radio row's onFocus (How sure): Tab or ⇧Tab into it lands on the one picked, as a Mac radio group's
 *  does, not on the last one the keys or a click passed over. With none picked it lands on the first if
 *  the row itself took focus: Radix leaves it there after a click on the one already focused (it reads
 *  that click as the row's own), and the row can't be seen focused or answer ← →. */
export const focusPicked = (e: FocusEvent<HTMLElement>) => {
  if (e.currentTarget.contains(e.relatedTarget)) return;
  const row = e.currentTarget;
  const to = row.querySelector<HTMLElement>('[aria-checked="true"]') ?? (e.target === row ? row.querySelector<HTMLElement>('[role="radio"]') : null);
  if (to && to !== e.target) to.focus();
};

/** ⌘Z and ⇧⌘Z run a step made by whatever screen was open then. That screen updates what it shows itself,
 *  but it may since have closed and opened again as a new copy that never hears of it (Settings, a reader,
 *  Feed, a skill page). So a step that lands wakes the screens opened after it was made, and only those:
 *  each loads its own copy of the library's data again. The one that made the step is left alone, so a
 *  reload never lands over an edit he makes right after. */
let clock = 0;
const made = new WeakMap<object, number>();
const screens = new Map<(step?: object) => void, number>();
export const stepMade = (step: object) => void made.set(step, ++clock);
export const stepLanded = (step: object) => {
  const at = made.get(step) ?? 0;
  for (const [wake, since] of screens) if (since > at) wake(step);
};
/** A write he starts now that lands later (a highlight, its type or note): call it at his action, before any wait,
 *  and pass it the write; screens opened from that moment read again once it lands, as after a step. */
export function wakeOnLanding(): (write: Promise<unknown>) => void {
  const token = {};
  stepMade(token);
  return (write) => void write.then(() => stepLanded(token), () => {});
}

/** `run` once at a time: a call while one is still going gets that one's promise and starts nothing, so a screen
 *  read again mid-way (a wake) never starts a second slow job (a feed refresh). */
export function singleFlight<T>(run: () => Promise<T>): () => Promise<T> {
  let going: Promise<T> | null = null;
  return () => (going ??= run().finally(() => (going = null)));
}

/** Said when the library may have changed outside the app (back after time away, the phone's pull): the CLI, `/ore`
 *  or the other device wrote beside it. Every open screen reads again (F173). */
export const LIBRARY_BACK = "ore:library-back";
export function wakeScreens() {
  wakeOpenScreens();
  dispatchEvent(new Event(LIBRARY_BACK));
}
/** A write from one screen that changes what another open one shows (a source archived under an open skill page,
 *  an exercise retired in Review over it): every screen that reads the library reads it again. Review and the note
 *  editor aren't among them, so the screen making the change isn't reloaded under him. */
export function wakeOpenScreens() {
  woken++;
  for (const wake of screens.keys()) wake();
}

/** Grows each time the screens are woken, and as he leaves the window (he may rate in Terminal, and a short trip
 *  wakes no screen): what was read before then may be old. */
export const timesWoken = () => woken;
let woken = 0;
globalThis.addEventListener?.("blur", () => void woken++);

/** Today's local date ("2026-11-14"): changes when midnight passes, checked every 30 s and when the window comes
 *  back, so a screen left open overnight (Home's Today) reads the new day instead of keeping yesterday's (F172). */
export function useDay(): string {
  const key = () => localDay(new Date());
  const [day, setDay] = useState(key);
  useEffect(() => {
    const check = () => setDay(key());
    const every = setInterval(check, 30_000);
    addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => (clearInterval(every), removeEventListener("focus", check), document.removeEventListener("visibilitychange", check));
  }, []);
  return day;
}

/** Changes when a step made before this screen opened lands. "steps" leaves out general refreshes,
 *  including the screen's own writes, when it already shows those and receives reloads separately. */
export function useLibraryChanges(which: "all" | "steps" = "all"): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const wake = (step?: object) => { if (step || which === "all") setN((x) => x + 1); };
    screens.set(wake, ++clock);
    return () => void screens.delete(wake);
  }, [which]);
  return n;
}

/** A progress bar in words (the finish quiz's): the step he is on, never one past the last once every step is done. */
export const stepLabel = (segments: string[]) => `Step ${Math.min(segments.filter((s) => s === "done").length + 1, segments.length)} of ${segments.length}`;

/** A number with its thing, singular for one: "1 lesson", "1,200 words". */
export const count = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? "" : "s"}`;

/** A title in a toast's message, cut to 50 characters: a toast holds two lines (D403), and a paper's whole title
 *  filled both and left out what the message was for ("… to Done", "… under Statistics"). */
export const brief = (title: string) => {
  const all = [...title];
  return all.length > 50 ? `${all.slice(0, 49).join("").trimEnd()}…` : title;
};
/** The same, in quotes. */
export const inQuotes = (title: string) => `“${brief(title)}”`;

/** Review's guard line on an Explain marked down: the points he marked missed (a point not marked yet isn't one),
 *  of all its points, a count of one in the singular. */
export const missedOf = (marks: (boolean | undefined)[]) => {
  const n = marks.filter((m) => m === false).length;
  return `${n} of ${count(marks.length, "key point")} ${n === 1 ? "is" : "are"} marked missed.`;
};

/** The reader's Reading for chip: what the number counts, so it reads without a hover (D276). */
export const readingFor = (n: number) => `Reading for ${count(n, "question")}`;

/** True while the window is narrower than `px`. */
export function useNarrow(px: number): boolean {
  const query = `(max-width: ${px - 1}px)`;
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setNarrow(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return narrow;
}
