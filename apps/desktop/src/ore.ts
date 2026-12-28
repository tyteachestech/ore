import { invoke } from "@tauri-apps/api/core";
import { foundIn } from "./search-landing";
import { answersWithAi } from "./ai-commands";
import { siteOf } from "./details";
import { load, wakeOpenScreens } from "./util";
import { store } from "./store";
import { touches } from "../../../packages/cli/src/answers";
// What each `ore` command answers is described once, where it is built (packages/cli/src/answers.ts): a field
// renamed there is a type error here, never a value that silently reads as empty.
import type { Annotation, BackgroundFailure, CardFull, ReviewEntry, Intent, Item, SearchHit, Skill, SkillColor, Status, Strength } from "../../../packages/cli/src/answers";
export type * from "../../../packages/cli/src/answers";

/** The iPhone build (`ORE_PHONE=1 vite build`, apps/phone). */
export const PHONE = import.meta.env.VITE_PHONE === "1";

/** Early labels from the phone folder while the complete list is still loading. */
export const previewSkills = async (): Promise<Skill[] | undefined> => PHONE ? (await import("./phone/core")).previewSkills() : undefined;
/** The share card's skill chips (phone/core.ts `shareSkills`); nothing on the Mac. */
export const shareSkills = async (skills: { id: string; name: string; icon?: string; color?: string }[]): Promise<void> => {
  if (PHONE) (await import("./phone/core")).shareSkills(skills);
};
/** The inbox item the share card's Open asked the phone to show (phone/core.ts `shareOpen`); nothing on the Mac. */
export const shareOpen = async (): Promise<string | null> => (PHONE ? (await import("./phone/core")).shareOpen() : null);
/** A file picked on the phone goes to the inbox to be imported (phone/core.ts `queuePicked`). */
export const queuePicked = async (name: string, bytes: Uint8Array, skill?: string): Promise<void> => {
  if (PHONE) await (await import("./phone/core")).queuePicked(name, bytes, skill);
};
/** Fills what came in with a part owed (an episode's transcript), outside any command; `landed` after each (phone/core.ts `fill`). */
export const fillOwed = async (landed: () => void): Promise<void> => {
  if (PHONE) await (await import("./phone/core")).fill(landed);
};
/** Retry pending local files without waiting for a sync. The command table only exists in the phone build. Whichever
 *  screen asked, the source lists read again after it: Sources went on saying a file could not be read once the
 *  Reader's Try again had read it (F2368). Sources' own Try again asks for its lists itself and waits
 *  for them: `lists: false`. */
export const rereadLocal = async ({ lists = true } = {}): Promise<void> => {
  if (!PHONE) return;
  const read = import("./phone/core").then((core) => core.rereadLocal());
  await (lists ? store.writing(["sources"], read) : read);
};
/** Pick up changes since the last read, including changes from the Mac. */
export const pullFromMac = async (): Promise<boolean> => (PHONE ? (await import("./phone/core")).pull() : false);

// Every library read and write goes through the `ore` CLI (D30). Errors are the CLI's one-line message.

/** Runs `ore <args> --json` and returns the parsed output. */
export const ore = <T,>(...args: string[]): Promise<T> => oreWith<T>(null, ...args);

/** `ore` with `stdin` piped in (`ore diagram <item> <name> --set`). A write counts against the keys it touches
 *  (`touches`, beside the answer types) in the window's store, whichever screen made it: a list read begun before
 *  the Reader's rename landed never puts the old title back, and the lists read the renamed row once it settles.
 *  The screens that still read for themselves read again once it lands, when it takes something out of what they
 *  count or puts it back, renames what they name, or changes the daily goal (`wakes`): a skill page left open under
 *  Review or a list keeps no stale row or number (Codex sweeps 3 and 4). */
export const oreWith = <T,>(stdin: string | null, ...args: string[]): Promise<T> => {
  const keys = touches(args);
  const run = oreJob<T>(null, stdin, ...args).then((r) => {
    if (wakes(keys)) wakeOpenScreens();
    return r;
  });
  return keys.length ? store.writing(keys, run) : run;
};

/** Whether a write's keys name an answer read by a screen not yet on the store, so every one reads again. */
export const wakes = (keys: readonly string[]) => keys.some((k) => k === "names" || k === "questions" || k === "today");

/** Whether a command's answer is one the app reads (an AI reply, a grade, a check), which the CLI always prints as
 *  an object. Empty output, from a run that ended without printing (or the mock's AI-off null), comes back as
 *  null: for these it is a failure, so the caller's error path says so with Try again, instead of a property
 *  read on null throwing where no catch sees it, inside a React state updater (Codex sweep 6). */
export const mustAnswer = answersWithAi;

/** A separate warning must never turn a saved rating or a session into a failed write. */
export const backgroundFailed = new Set<(failure: BackgroundFailure) => void>();
const studyCommands = new Set(["today", "remind", "session", "goal", "review", "variant"]);

/** A run's result, or a TypeError (so errorText says "got an unexpected reply") when a command that must answer didn't. */
export function answered<T>(args: string[], r: T): T {
  if (r == null && mustAnswer(args)) throw new TypeError(`ore ${args[0]} gave no answer`);
  if (studyCommands.has(args[0]!) && r && typeof r === "object" && "background_failures" in r && Array.isArray(r.background_failures)) {
    const { background_failures, ...receipt } = r;
    for (const failure of background_failures) backgroundFailed.forEach((show) => show(failure));
    return receipt as T;
  }
  return r;
}

/** `ore` run under the name `job`, which `cancelOre(job)` stops (Cancel on an add). */
export async function oreJob<T>(job: string | null, stdin: string | null, ...args: string[]): Promise<T> {
  return answered(args, await oreRun<T>(job, stdin, args));
}

/** Changes still being written whose step goes on the history only once they land (`whileOut`). ⌘Z waits for
 *  them (Toast.tsx), so it takes back that change, never the step before it (Codex UX sweeps 1 to 3). */
let out = 0;
let idle: (() => void)[] = [];
export const callsOut = () => out > 0;
/** Told whenever a change starts or stops being written (the iPhone's shake names what it would undo). */
export const outChanged = new Set<() => void>();
/** Once nothing counted is out, or after `max` ms (a write that never answers must not hold ⌘Z for good). */
/** True once nothing is out; false when `max` ms passed with a change still being written. */
export function callsSettled(max = 30_000): Promise<boolean> {
  if (!out) return Promise.resolve(true);
  return new Promise<boolean>((r) => {
    const done = (ok: boolean) => {
      clearTimeout(timer);
      idle = idle.filter((x) => x !== quiet);
      r(ok);
    };
    const quiet = () => done(true);
    const timer = setTimeout(() => done(false), max);
    idle.push(quiet);
  });
}
const counted = async <T,>(run: () => Promise<T>): Promise<T> => {
  if (!out++) outChanged.forEach((f) => f());
  try {
    return await run();
  } finally {
    // Once the caller's own continuation (its notify) has run and React has drawn what it set (Review's undo reads
    // its rendered state): a frame, or 50 ms where no frame comes (a page in the background).
    let gone = false;
    const release = () => {
      if (gone) return;
      gone = true;
      if (!--out) {
        [...idle].forEach((r) => r());
        outChanged.forEach((f) => f());
      }
    };
    const t = setTimeout(release, 50);
    requestAnimationFrame(() => setTimeout(() => (clearTimeout(t), release()), 0));
  }
};

/** Counts `p` as out until it settles and its caller has gone on: wrap the write (or the wait, as Finish's moment)
 *  of a change whose step goes on the history only after it. */
export const whileOut = <T,>(p: Promise<T>): Promise<T> => counted(() => p);

async function oreRun<T>(job: string | null, stdin: string | null, args: string[]): Promise<T> {
  // On iPhone the same commands run inside the app (src/phone/core.ts).
  if (PHONE || import.meta.env.VITE_IN_PAGE) return (await import("./phone/core")).run<T>(args, stdin);
  const call = async () => {
    try {
      return await invoke<T>("ore", { args, stdin, job });
    } catch (e) {
      throw new Error(typeof e === "string" ? e : String(e));
    }
  };
  return args[0] === "init" ? call() : firstRun(call, () => invoke("ore", { args: ["init"], stdin: null, job: null }));
}

let creating: Promise<unknown> | null = null;
/** A call has found the library this launch, so a missing one later was moved, not never made. */
const launch = { opened: false };
/** First launch on a new Mac: there is no library yet, so make the default one (~/Ore) once and
 *  try again, instead of greeting a friend with "no library at …". A library that was there and is
 *  gone (moved or renamed while Ore is open) is said so, never replaced by an empty one (Codex sweep 4). */
export async function firstRun<T>(call: () => Promise<T>, init: () => Promise<unknown>, seen = launch): Promise<T> {
  try {
    const r = await call();
    seen.opened = true;
    return r;
  } catch (e) {
    if (!(e instanceof Error && e.message.startsWith("no library at"))) throw e;
    if (seen.opened) {
      const at = e.message.slice("no library at ".length).replace(/ \(run .*$/, "");
      throw new Error(`Your library is no longer at ${at}: it was moved, renamed or deleted. Put the folder back there, then try again.`);
    }
    await (creating ??= init().catch((err) => {
      creating = null;
      throw new Error(typeof err === "string" ? err : String(err));
    }));
    return call();
  }
}

/** Stops the run named `job`: `ore` takes out what it wrote so far, and its call fails. */
export const cancelOre = (job: string): Promise<void> => invoke<void>("ore_cancel", { job }).catch(() => {});

/** `--name=value` in one argument: node's parseArgs rejects a separate value that starts with "-"
 *  (a Markdown list), so free text always goes in this form. */
export const opt = (name: string, value: string) => `--${name}=${value}`;

/** The locked write decides whether this removed a single mark or a standalone typed
 *  entry. Undo only what it actually removed, even if the list was out of date. */
export function removeEntry(id: string, field: "question" | "apply") {
  let whole = false;
  return async (remove: boolean) => {
    if (remove) {
      const saved = await ore<Annotation>("annotate", id, opt("field", field), "--status", "deleted");
      whole = saved.status === "deleted";
    } else if (whole) await ore("annotate", id, "--status", "open");
    else await ore("annotate", id, opt("mark", field), "--enabled", "true");
  };
}

/** The two source tabs (D28): To read holds inbox (not opened yet) and reading (started) sources. */
export type Tab = "toread" | "done" | "archived";
/** The combined catalog is split by archived_at before filtering by status. */
export const inTab = (s: Status, tab: Tab) => tab !== "archived" && (tab === "done") === (s === "done");
export const INTENTS: Intent[] = ["keep", "card", "question", "apply"];

/** A course's lessons among `items`, in course order. */
export const lessonsOf = (items: Item[], course: string): Item[] =>
  items.filter((i) => i.course?.id === course).sort((a, b) => a.course!.part - b.course!.part);
/** The picture that stands for a course: its own cover, else its first lesson's thumbnail that has one. */
export function courseThumb(lessons: Item[]): Pick<Item, "type" | "thumbnail"> | undefined {
  const own = lessons.find((l) => l.course_cover)?.course_cover;
  return own ? { type: "article", thumbnail: own } : lessons.find((l) => l.thumbnail);
}
/** Who made a course: the author its lessons share. A playlist of several speakers has none. */
export function courseAuthor(lessons: Item[]): string | undefined {
  const names = new Set(lessons.flatMap((l) => l.author ?? []));
  return names.size === 1 ? [...names][0] : undefined;
}
/** A pin time that lists a source between two pinned ones (they list by `pinned_at`): halfway
 *  between them, or a second past the end it goes to. */
export function pinBetween(before?: string, after?: string): string {
  const a = before ? Date.parse(before) : NaN;
  const b = after ? Date.parse(after) : NaN;
  const t = !Number.isNaN(a) && !Number.isNaN(b) ? Math.round((a + b) / 2) : !Number.isNaN(b) ? b - 1000 : !Number.isNaN(a) ? a + 1000 : Date.now();
  return new Date(t).toISOString();
}

/** What a list's search knows a source by (`ranked`): its title first, then its course, author, site, skills and type. */
export const searchFields = (i: Item, site?: string, skills: string[] = []): (string | undefined)[] => [i.title, i.course?.title, i.author, siteName(site), ...skills, i.type];
/** Each source's `searchFields` with its site and its skills by name, worked out once per list and not on every
 *  key: a site is a parsed URL, which on a big library was most of a key's time (bench "filter sources"). */
export function searchFieldsOf(items: Item[], skills: Pick<Skill, "id" | "name">[]): (i: Item) => (string | undefined)[] {
  const names = new Map(skills.map((s) => [s.id, s.name]));
  const of = (i: Item) => searchFields(i, siteOf(i.url), i.skills.map((id) => names.get(id) ?? id));
  const by = new Map(items.map((i) => [i, of(i)]));
  return (i) => by.get(i) ?? of(i);
}
/** A site as searched: its name without the ending ("nytimes" for nytimes.com, "bbc.co" for bbc.co.uk), or
 *  "com" would find nearly every web page as one types "Complete" (bench "filter sources"). */
const siteName = (site?: string) => site?.replace(/\.[^.]+$/, "");
/** The lesson to open next: the one he is in, by when each was last read, else the first one not done (null when all
 *  are). He skipped lesson 3 for lesson 4, and Home, Today and Sources kept offering lesson 3 (course M39). */
export const nextLesson = (lessons: Item[]): Item | null =>
  lessons.filter((l) => l.status === "reading").sort((a, b) => lastRead(b).localeCompare(lastRead(a)))[0] ?? lessons.find((l) => l.status !== "done") ?? null;

export const SKILL_COLORS = ["gray", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"] as const satisfies readonly SkillColor[];

/** Where a search match lands in its source (Reader's `jumpTo`), for ⌘K and a list's search alike: the words in
 *  its text (those its snippet shows, then the passage they sit in on a line of its own: `foundIn`), a
 *  highlight's popup, the words in its source note; an exercise at what it was made from (a highlight, a
 *  passage, the source note). */
const inText = (h: SearchHit, query: string) => {
  const { words, near } = foundIn(h.snippet ?? "", query);
  return `find:${words}${near ? `\n${near}` : ""}`;
};
export const landing = (h: SearchHit, query: string): string | undefined =>
  h.kind === "item" ? inText(h, query) : h.kind === "notes" ? `note:${foundIn(h.snippet ?? "", query).words}` : h.kind === "annotation" ? `ann:${h.ref}`
    : h.annotation ? `ann:${h.annotation}` : h.origin && (h.origin === "note" ? "note:" : `q:${h.origin.start}:${h.origin.end}\n${h.origin.exact}`);

export const loadSkills = () => ore<Skill[]>("skills");

export const visible = (a: Annotation) => a.status !== "deleted";

/** Where the next level stands, framed from the last level until halfway and from the goal after
 *  (D63: motivation sags in the middle when it is counted from one end only). */
export function levelProgress(k: Pick<Strength, "solid" | "level" | "next_level_at">): { share: number; line: string } {
  const from = 5 * k.level ** 2;
  const left = k.next_level_at - k.solid;
  const since = k.solid - from;
  const share = Math.max(0, Math.min(1, since / Math.max(1, k.next_level_at - from)));
  return { share, line: k.level > 0 && since > 0 && since < left ? `${since} since level ${k.level}` : `${left} to level ${k.level + 1}` };
}

/** `ore session end` (D62). */
/** The end screen says how many were rescued only when they are a minority of the session: over a backlog
 *  (the normal state, docs/design/daily-session.md) nearly every card is, so the line would say nothing. */
export const rescuedWorthSaying = (s: { reviews: number; rescued: number }) => s.rescued > 0 && s.rescued * 2 < s.reviews;

/** How far ahead the closing card may come from, and how likely its recall must be. */
const LAST_WIN_WINDOW = 10;
const LAST_WIN_AT = 0.6;
/** D177: when the goal closes on a miss, the session's last moment is a failure, and hard tasks that come
 *  last raise quitting (Kang 2022). One more card first: the likeliest recall of the next ten, moved to the
 *  front. Null when none is likely enough, and the session ends as it did. Never the card just missed or a
 *  new one. Order only: every card keeps its own schedule (D22). */
export function lastWin(queue: ReviewEntry[]): ReviewEntry[] | null {
  let best = -1;
  queue.slice(0, LAST_WIN_WINDOW).forEach((e, i) => {
    if (!e.relearn && e.due && (e.retrievability ?? 0) >= LAST_WIN_AT && (best < 0 || e.retrievability > queue[best]!.retrievability)) best = i;
  });
  return best < 0 ? null : [queue[best]!, ...queue.slice(0, best), ...queue.slice(best + 1)];
}

/** Exercises between a miss and its retry in the session; core's `RELEARN_GAP` (queue.ts) is the same rule across sessions. */
export const AGAIN_GAP = 3;
/** The queue once its first card is answered. A miss comes back once (D59), a few cards later; a second
 *  miss waits for its next FSRS date. Answered, a new card is live: it comes back as one he has seen. */
export function afterAnswer(q: ReviewEntry[], again: boolean, retryDue?: string): ReviewEntry[] {
  if (!q.length) return q;
  const [head, ...rest] = q;
  if (!again || head!.relearn) return rest;
  return [...rest.slice(0, AGAIN_GAP), { ...head!, relearn: true, state: "live", due: retryDue ?? head!.due }, ...rest.slice(AGAIN_GAP)];
}

/** The highlights a card was planned from (D118: `annotation`, then `also`), as review shows them after the answer. */
export function cardQuotes(c: Pick<CardFull, "annotation" | "also">, annotations: Annotation[], read: (exact: string, start?: number) => string, isCode?: (exact: string, start: number) => boolean): { text: string; at: string; code?: boolean }[] {
  const ids = new Set([c.annotation, ...(c.also ?? [])].filter((id): id is string => !!id));
  return [...ids].flatMap((id) => {
    const a = annotations.find((x) => x.id === id && x.status !== "deleted");
    if (!a) return [];
    const start = a.anchor?.start ?? a.start;
    return isCode?.(a.exact, start) ? [{ text: a.exact, at: a.id, code: true }] : [{ text: read(a.exact, start), at: a.id }];
  });
}

/** Later (D192, Anki's Bury for one session): the exercise on screen goes to the end of the session, nothing
 *  recorded. `off` is what he has put off this session before. Null when every exercise left, this one too,
 *  has been put off: the session ends and they stay due, so Laters in a row can never go round forever. */
export function putOff(queue: ReviewEntry[], off: ReadonlySet<string>): ReviewEntry[] | null {
  const [head, ...rest] = queue;
  if (!head || rest.every((e) => off.has(e.id))) return null;
  return [...rest, head];
}

/** The gap worth naming on the end screen (D177): a week or more. */
const LONG_GAP_DAYS = 7;
export const longGapText = (s: { longest_days?: number }) => ((s.longest_days ?? 0) >= LONG_GAP_DAYS ? `You recalled one you last saw ${s.longest_days} days ago` : null);

/** A span of memory in the unit a person would say it in (D197): days to two months, months to two years, then years. */
export function depthText(days: number): string {
  const d = depthParts(days);
  return `${d.n} ${d.unit}`;
}
/** `depthText` in its two parts: the number as written and its unit. */
export function depthParts(days: number): { n: string; unit: string } {
  const n = Math.round(days);
  if (n < 60) return { n: String(n), unit: n === 1 ? "day" : "days" };
  if (n < 730) return { n: String(Math.round(n / 30.44)), unit: "months" };
  return { n: (n / 365.25).toFixed(1).replace(/\.0$/, ""), unit: "years" };
}

/** When he last added or opened a source: To read lists the last touched first (D110). */
export const touched = (i: Pick<Item, "captured_at" | "opened_at">) => (i.opened_at && i.opened_at > i.captured_at ? i.opened_at : i.captured_at);
/** When he last read it, on either device: opened (the files, and this device's `ore.opened`) or moved on in it
 *  (`ore.moved`, places.ts). */
export const lastRead = (i: Pick<Item, "id" | "captured_at" | "opened_at">) => [touched(i), load(`ore.opened.${i.id}`) ?? "", load(`ore.moved.${i.id}`) ?? ""].sort()[2]!;
/** A source list's order on both devices: pinned first, in the order he pinned them (Raycast), then last touched first
 *  (D110). Listed one by one (a skill page, a filtered list), a course's lessons keep the places they have between
 *  them, in course order: added first to last, they stood last lesson first. */
export function inListOrder(items: Item[]): Item[] {
  const order = [...items].sort((a, b) => Number(!a.pinned_at) - Number(!b.pinned_at) || (a.pinned_at ?? "").localeCompare(b.pinned_at ?? "") || touched(b).localeCompare(touched(a)));
  const lessons = new Map<string, Item[]>();
  return order.map((i) => {
    if (!i.course || i.pinned_at) return i;
    const { id } = i.course;
    if (!lessons.has(id)) lessons.set(id, lessonsOf(order, id).filter((l) => !l.pinned_at));
    return lessons.get(id)!.shift()!;
  });
}
