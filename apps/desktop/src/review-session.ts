import { allAsked, draftAgain, isDrafting } from "./drafting";
import { dropAhead, orAhead } from "./ahead";
import { rememberToday } from "./ReviewPick";
import { waiting } from "./Home";
import { newSession, rated, sfx, warm } from "./sfx";
import { afterAnswer, lastWin, opt, ore, PHONE, putOff, type CardFull, type ReviewEntry, type ReviewOpening, type ReviewProgress, type Grade, type ReviewResult, type SessionEnd, type Today, type Try } from "./ore";
import type { ReviewSettings } from "../../../packages/cli/src/answers";
import { Stale } from "./history";
import { store } from "./store";
import { errorText, type Forget, type Notify } from "./util";

/** Core's words (`undoReview`) for a rating Undo that can never apply: gone from the log (a restore from the
 *  library's history) or rated again since. Such a step leaves the history (`Stale`), so the next ⌘Z goes on; a
 *  test ties these words to core's (history recovery pass). */
export const RATING_GONE = /no longer in the library|rated again after that/;
const staleIfGone = (e: unknown): never => {
  throw RATING_GONE.test(errorText(e)) ? new Stale(errorText(e)) : e;
};

/** One card adds at most this much active time (D60, as in core). */
export const ACTIVE_CAP_MS = 3 * 60_000;

/** Keep going reviews every skill, since the button shows for any exercise due. After Review this source it stays on
 *  that source while it has exercises left; staying on one just finished only said nothing was due. */
export type KeepGoing = { pick: null; source?: string };

/** The session receipt, and today before and after it (for the ring and level-ups). `dig`: a skill ready to be
 *  explained whole (D325), offered once on the end screen; null when none. */
export type End = { /** What Keep going opens. */ again: KeepGoing; session: SessionEnd; today: Today; before: ReviewProgress | null; dig?: { skill: string; goal: string } | null; /** What he is trying now, in the skills he reviewed. */ tries?: Try[]; /** It crossed midnight: the ring's minutes are the new day's alone, and say so. */ turned?: boolean };

/** A rating as he gave it: the exercise, his answer and how sure he was, and the AI's grade if it gave one (D21). */
export type Answer = {
  card: CardFull;
  rating: number;
  conf?: number;
  answer: string;
  grade: Grade | null;
  /** The check still out as he rated: its grade is added to the rating once it lands (F2306). */
  late?: Promise<Grade | null> | null;
  inHead: boolean;
  /** Hints he took before answering (D358); 0 for none. */
  cued?: number;
  /** A typed Fact whose first Check missed and got its second try (D372). */
  retried?: boolean;
  /** No moment was over the goal's note as he rated, so he has seen it: this rating takes it down. */
  noteSeen: boolean;
  /** Once the rating is in the log, before anything else: its moment, its draft dropped. */
  saved?: () => void;
  /** The rating is still being seen to land (DayLine's `LAND_MS`): the next exercise waits for it, the save never does. */
  landed?: Promise<void>;
};

/** What the screen gives its session. `S` is an exercise as he has it on screen, which Later keeps for ⌘Z (D192). */
export type Screen<S> = {
  notify: Notify;
  onClose: () => void;
  /** A rating taken back (⌘Z) or given again after Review closed: today's numbers changed. */
  onLogged?: () => void;
  /** The exercise on screen as he has it, for Later; null when none can be put off (still loading, its editor open). */
  shown: () => { id: string; shown: S; answered?: boolean } | null;
  /** Keeps the time on an unfinished draft when Review leaves the exercise. */
  keepDraftTime?: (elapsedMs: number) => void;
  /** An exercise was put off with Later, or a Later taken back. */
  putOff?: (id: string, on: boolean) => void;
  /** A rating is being taken back: its moment goes at once. */
  unrated: () => void;
  /** Sends a key press on to the app history: his own ⌘Z that waited for a save, or the history's Undo or Redo. */
  press: (key: "undo" | "redo" | KeyboardEventInit) => void;
};

/** One Later on the history: the session after it (null: it ended the session), and what it changed.
 *  `elapsed`: the exercise's clock so far. */
type Put<S> = { id: string; after: ReviewEntry[] | null; off: Set<string>; won: boolean; shown: S; elapsed: number; forget?: Forget };
/** A rating of this session, with the session as it was before it. */
type Rated<S> = { card: string; ts: string; queue: ReviewEntry[]; done: number; activeMs: number; off: Set<string>; won: boolean; told: boolean; forget: Forget; day: string; ms: number; answered?: { shown: S; elapsed: number } };
type Again = { forget: Forget; setTs: (ts: string) => void };

/** What `ore due` is asked for: the picked skills, or one source. */
export const pickArgs = (pick: string[] | null, source?: string) => [...(pick ?? []).map((s) => opt("skill", s)), ...(source ? [opt("source", source)] : [])];

/** The command a review opens with. */
export const openingArgs = (pick: string[], quick = false) => ["due", "--review", ...(quick ? [] : ["--start"]), "--with-today", "--with-first", ...pick];

/** The AI's rating goes with its stamp or not at all (D21; the CLI refuses one without the other). */
const gradeArgs = (g: Grade | null | undefined) => (g?.ai ? [opt("ai-rating", String(g.rating)), opt("ai-by", `${g.ai.vendor} ${g.ai.model} ${g.ai.prompt_version}`)] : []);

/** The remixed version shown, for the CLI calls that act on it (D66). */
export const variantOpt = (c: CardFull) => (c.variant ? [opt("variant", c.variant)] : []);

/** Why a session has no cards, honestly: the pick leaves out skills with cards due, or the daily limits hold
 *  new cards back (D65), and only then "nothing is due". */
export function nothingDue(t: ReviewProgress | null, pick: string[] | null, source?: string, none = false): string {
  if (source && isDrafting(source)) return "This source’s exercises are still being drafted.";
  // No exercises at all is not "none due": waiting won't bring one, so it says what does (real-use round 5, iPhone).
  if (source && none) return `This source has no exercises yet. ${PHONE ? "AI runs on your Mac for now: it drafts them after you Finish the source." : "Mark Key points in it and Finish it: they start the next day."}`;
  if (source) return "Nothing from this source is due right now.";
  if (pick && t?.returning && t.due > 0) return "Nothing is due in the skills you picked today. Exercises are ready in the others.";
  if (pick && t && t.due > 0) return `Nothing is due in the skills you picked today. ${t.due} ${t.due === 1 ? "exercise waits" : "exercises wait"} in the others.`;
  if (t && !t.exercises) return "No exercises yet. Mark Key points in a source and Finish it: they start the next day.";
  return t?.new_waiting ? `All caught up. ${waiting(t)}` : "All caught up. Nothing is due right now.";
}

const localDay = () => new Date().toLocaleDateString("sv");

/** One review session, for Review, the quick quiz (D76) and the iPhone: when it starts and ends, what is next,
 *  the time and the day's goal it counts toward, and every step he can take back. The screen says what he did
 *  (`rate`, `later`, `retire`, `finish`) and draws what it reads here; the order things happen in is kept here:
 *  one write at a time, a rating never before its session has started, a ⌘Z never before the rating it is for.
 *  Every rating is logged at once (D59), by his choice alone (D21); nothing here touches a schedule (D22). */
export class ReviewSession<S> {
  /** Set by the screen on every draw. */
  screen!: Screen<S>;
  pick: string[] | null = null;
  source?: string;

  // What the screen draws.
  queue: ReviewEntry[] | null = null;
  /** Goes up each time another exercise comes to the front. The screen starts an exercise afresh on this, not only
   *  on a new first entry: a rating and its ⌘Z can both land between two draws, and the entry is then the same one. */
  turn = 0;
  /** Ratings so far: every one is a step, a miss too (D59). */
  done = 0;
  /** A write is out: nothing else starts until it lands. */
  busy = false;
  end: End | null = null;
  /** Why the session could not start. */
  error: string | null = null;
  /** Today as the session started, for the quick quiz's ring. */
  start: ReviewProgress | null = null;
  /** D246: the day's goal closed during this session. The mole says so once, over the next exercise, and the
   *  session goes on: everything after is extra, and Esc (his Done) ends it on the end screen. */
  goalSaid = false;
  /** Active time in this session, to tell when today's goal closes (D65). */
  activeMs = 0;
  reviewed = 0;
  private practiceQueue: ReviewEntry[] = [];
  /** The source he asked to review has no exercises at all. */
  private none = false;
  private practising = false;
  get canPractise() {
    return this.practiceQueue.length > 0;
  }
  get canUndo() {
    // The window's history holds only so many steps: a rating it has let go of can't be taken back.
    // While an undo saves, its step is off the history and may come back: the button stays, disabled.
    const last = this.undos.at(-1);
    return !!last && (this.busy || (last.forget.live?.() ?? true));
  }

  /** This window's session, named by id in every call: the main window and the quick quiz can each have
   *  one open (D76), and the last one started is not always this one. `open`: not ended yet. */
  private session: { id: string; open: boolean } | null = null;
  /** Settles once this showing's `session start` has: a rating waits for it, so it never goes in unnamed. */
  private ready: Promise<unknown> = Promise.resolve();
  /** The rating already pressed, while its write is out. A close refreshes its receipt only if it saves. */
  private ratingWrite: Promise<unknown> | null = null;
  /** False once Review has closed: ⌘Z and ⇧⌘Z on a rating from it then only change the log. */
  private mounted = false;
  /** It asked to be closed: nothing more starts by itself. */
  private closing = false;
  /** Runs once the session is idle again, after it has closed. */
  private whenIdle: (() => void) | null = null;
  /** Leave asked for while a rating was saving: the session ends once it has. */
  private leaving: { endScreen: boolean } | null = null;
  /** `finish` is running: its own wait is not a rating's. */
  private ending = false;
  /** The session's end is being saved: a slow one says so, where the dimmed next exercise said nothing. */
  get finishing(): boolean {
    return this.ending;
  }
  /** The goal closed on a miss and one more card was served first (D177): the next answer ends the session. */
  private wonLast = false;
  private goalTold = false;
  private before: ReviewProgress | null = null;
  /** The local day `before` was read on. */
  private beforeDay = "";
  /** What was rated since midnight that no new day's start has counted yet (its Today read failed): the next
   *  `newDay` takes it as this session's, never as none (review of #443). */
  private turnedMs = 0;
  /** The ratings of this session, newest last, to take back with ⌘Z one after another (Anki's Undo). */
  private undos: Rated<S>[] = [];
  /** Cards retired in this session: taking back a rating before one brings the queue back without it. */
  private retired = new Set<string>();
  /** Exercises put off this session (D192), by id: once every one left is, the session ends. A rating takes its own off. */
  private off = new Set<string>();
  /** The Laters on the app history: nothing is recorded, so once Review closes there is nothing to take back. */
  private laterSteps = new Set<Forget>();
  /** An exercise ⌘Z brought back from Later: it shows again as he had it, not loaded afresh. */
  private restore: { id: string; shown: S; elapsed: number } | null = null;
  /** The opening exercise arrives armed. After that, load the next one while he answers.
   *  A rating or Later arms it. Anything else that moves the queue or changes a card (an undo, an edit,
   *  a retire, a version dropped, Try again) drops it, and that card loads afresh. */
  private ahead: { id: string; card: Promise<CardFull>; armed: boolean } | null = null;
  /** When the exercise on screen showed. */
  private shownAt = Date.now();
  /** When Ore went out of sight, while it is. */
  private awaySince: number | null = null;
  /** ⌘Z presses while a rating saved or the session wrapped up: they go to the history once that is
   *  done, so they take back the newest steps (that rating first), never an older card's meanwhile. */
  private waiting: KeyboardEventInit[] = [];
  private watchers = new Set<() => void>();
  private settling = false;

  /** The length, in ms of active review, at which this session ends itself; 0 for one that flows on. The mole's
   *  two minutes after days away (D365). */
  short = 0;
  /** The exercise it opens with: one the screen that started it already asked, or one he broke off in the middle of today. */
  first: string | undefined;
  /** Active time rated in this session, whatever day it fell on: `activeMs` starts again at midnight. */
  private ratedMs = 0;
  constructor(private quick = false, private run: typeof ore = ore) {}

  /** `draw` runs whenever what the screen draws has changed. */
  watch(draw: () => void) {
    this.watchers.add(draw);
    return () => void this.watchers.delete(draw);
  }

  private changed() {
    for (const f of this.watchers) f();
    if (this.settling) return;
    this.settling = true;
    queueMicrotask(() => {
      this.settling = false;
      this.settle();
    });
  }

  /** What follows by itself once the session is still: it ends when nothing is left, and the ⌘Z presses that waited go on. */
  private settle() {
    if (!this.mounted || this.closing) return;
    // The quick quiz with nothing due says so and waits for Esc instead of closing under his hand.
    // Again once the last rating has saved: the queue can empty while it still is (the phone's `ore` runs in the
    // page, so the rating saves inside the tap's own event and the queue is empty before it is done).
    if (this.queue && !this.queue.length && !this.end && !this.busy && !this.canPractise && !(this.quick && !this.reviewed)) void this.finish();
    if (!this.busy && this.waiting.length && !this.refused) this.sendUndos();
  }
  /** An Undo or Redo has just failed and the history is about to put its step back: a press that waited goes after
   *  that. Sent at once, a ⌘Z behind a failed one took back the rating under it instead. */
  private refused = false;
  private refuse(e: unknown): never {
    this.refused = true;
    setTimeout(() => {
      this.refused = false;
      this.settle();
    });
    throw e;
  }

  /** Counts the writes begun, so a read that crossed one is known to be old. */
  private writes = 0;
  /** Once no write is out. */
  private idle(): Promise<void> {
    if (!this.busy) return Promise.resolve();
    return new Promise((ok) => {
      const off = this.watch(() => { if (!this.busy) (off(), ok()); });
    });
  }

  private setBusy(on: boolean) {
    this.busy = on;
    if (on) this.writes++;
    this.changed();
    const leave = !on && this.leaving;
    if (leave) {
      this.leaving = null;
      if (this.mounted && !this.closing && !this.end) void this.finish(leave.endScreen);
    }
    const f = !on && this.whenIdle;
    if (f) {
      this.whenIdle = null;
      setTimeout(f);
    }
  }

  private setQueue(q: ReviewEntry[] | null) {
    if (q?.[0] !== this.queue?.[0]) this.turn++;
    this.queue = q;
    this.changed();
  }

  private close() {
    this.closing = true;
    this.screen.onClose();
  }

  /** Starts the session, or after a failed start tries again. Returns what to call as the screen goes. */
  begin(): () => void {
    let live = true;
    this.closing = false;
    this.error = null;
    this.changed();
    newSession();
    warm();
    const { quick, run } = this;
    // Try again after `due` failed keeps the session already started: a second would be left open.
    const started = this.session?.open ? null : run<{ id: string }>("session", "start", ...(quick ? ["--stack"] : []));
    if (started) this.ready = started.catch(() => {});
    // --start: a session opens on a likely recall (D176); the quick quiz asks the card that is next.
    // Ask for progress with the queue so the ring and first question see the same ratings. Asked beside
    // `session start`, not after it: this read waited a whole command for a write it doesn't use.
    // What to review may have asked already.
    const args = pickArgs(this.pick, this.source);
    const opened = localDay();
    const opening = orAhead<ReviewOpening>(run, openingArgs(args, quick), started);
    dropAhead();
    opening.catch(() => {});
    void (async () => {
      try {
        if (started) {
          const s = await started;
          // Closed before the session began: it ends at once, as leaving would have ended it.
          if (!live) return void run("session", "end", s.id).catch(() => {});
          this.session = { id: s.id, open: true };
        }
        const { today, queue: q, first } = await opening;
        if (!live) return;
        if (today) {
          this.before = today;
          this.beforeDay = localDay();
          this.start = today;
          this.changed();
        }
        if (!q.length) {
          // Let Today explain an empty queue. A source with future reviews can offer those in place.
          // One skill asked for (its page's Review) can offer them too: with nothing due it only said so, where a
          // source offered practice (real-use round 13). A pick of several is the day's choice, not a wish to practise.
          if ((this.source ? !isDrafting(this.source) : this.pick?.length === 1) && !quick) {
            const future = await run<ReviewEntry[]>("due", "--review", ...args, "--early").catch(() => null);
            if (!live || this.closing) return;
            this.practiceQueue = future ?? [];
            // Asked by source, the two queues hold every exercise it has: both empty, it has none.
            this.none = !!this.source && future?.length === 0;
          }
        }
        if (!live || this.closing) return;
        const asked = q.findIndex((e) => e.id === this.first);
        if (asked > 0) q.unshift(...q.splice(asked, 1));
        // The first question can travel with the queue. Only its own head
        // can consume it, once, just like the following questions.
        if (first) this.forecasts.set(first, { day: opened, history: first.history });
        this.ahead = first && first.id === q[0]?.id ? { id: first.id, card: Promise.resolve(first), armed: true } : null;
        this.setQueue(q);
      } catch (e) {
        if (!live || this.closing) return;
        this.error = errorText(e);
        this.changed();
      }
    })();
    this.mounted = true;
    const unfollow = store.follow("retired", (keys) => this.retireHeard(keys));
    const doc = typeof document === "undefined" ? null : document;
    const seen = () => this.away(!!doc?.hidden);
    doc?.addEventListener("visibilitychange", seen);
    seen();
    return () => {
      live = false;
      this.mounted = false;
      unfollow();
      doc?.removeEventListener("visibilitychange", seen);
    };
  }

  /** Gone any other way than Esc or Done (a click away from the quick quiz, Open in source from it):
   *  this session ends, by its id, never another window's. */
  leave() {
    const s = this.session;
    if (s?.open) {
      this.keepDraftTime();
      const ended = this.run("session", "end", s.id).catch(() => {});
      // Close now, even while the rating saves. Once both writes settle, refresh this same receipt from
      // the saved reviews; never count a failed save or reopen the session (F660).
      if (this.ratingWrite) void Promise.all([ended, this.ratingWrite])
        .then(() => this.run("session", "end", s.id)).catch(() => {});
    }
    this.session = null;
  }

  /** The screen has closed for good. */
  gone() {
    // A Later recorded nothing, so ⌘Z after it has nothing of Review's to take back.
    for (const f of this.laterSteps) f();
    this.laterSteps.clear();
    // Closed with presses still waiting (a click away from the quick quiz): the history still gets them.
    if (!this.waiting.length) return;
    if (this.busy) this.whenIdle = this.sendUndos;
    else setTimeout(this.sendUndos);
  }

  /** A ⌘Z or ⇧⌘Z pressed while a write is out: it waits for it, in the order pressed. */
  holdUndo(key: KeyboardEventInit) {
    this.waiting.push(key);
  }
  private sendUndos = () => {
    // One at a time, each once the one before has begun. The history starts a step a moment after the press, so
    // sent together they all saw a session at rest, and a ⌘Z behind a ⇧⌘Z that ended the session was refused as
    // "Still saving" (F1220). While one is being done the session is busy and the rest wait here.
    const key = this.waiting.shift();
    if (!key) return;
    this.screen.press(key);
    if (!this.waiting.length) return;
    setTimeout(() => {
      if (!this.busy) this.sendUndos();
      // Still open, it sends them as it comes to rest (`settle`); closed, nothing else would.
      else if (!this.mounted) this.whenIdle = this.sendUndos;
    });
  };

  // The day and its goal.

  /** Past midnight the day's minutes start again: `t` is the new day's Today, read as if just before this session,
   *  with `add` ms of this session already in it (F184, F365). A skill's level is no day's, so
   *  the session's level-ups still count from where it started. */
  /** The session has crossed midnight. */
  private turned = false;
  private newDay(t: Today, add: number) {
    this.turned = true;
    this.turnedMs = 0;
    this.before = { ...t, skills: this.before?.skills ?? t.skills, active_ms: t.active_ms - add, met: t.active_ms - add >= t.goal_ms };
    this.beforeDay = localDay();
    this.start = this.before;
    this.activeMs = add;
    // Yesterday's goal note was yesterday's: today's goal is told when it closes.
    this.goalTold = false;
    this.goalSaid = false;
    this.changed();
  }
  private dayTurned = () => !!this.before && localDay() !== this.beforeDay;

  /** Midnight with an exercise open: drop yesterday's preview and restart the quick quiz's ring. */
  dayChanged() {
    if (!this.dayTurned()) return;
    this.dropAhead();
    void this.run<Today>("today").then((t) => this.dayTurned() && this.newDay(t, Math.min(this.turnedMs, t.active_ms)), () => {});
  }

  /** A setting changed while the session is open (paused on a source, Settings, then back): the goal it counts
   *  toward and the day's new-exercise limit follow the saved ones, as a fresh session would (Codex sweep 4). */
  settingsChanged() {
    if (this.quick) return;
    void this.run<Today>("today").then((t) => {
      const b = this.before;
      if (!b) return;
      this.before = { ...b, goal_minutes: t.goal_minutes, goal_ms: t.goal_ms, counts: t.counts, met: t.counts && (b.active_ms >= t.goal_ms || (b.met && b.active_ms < b.goal_ms)) };
      this.start = this.before;
      this.changed();
    }, () => {});
    // A source's own review is past the limits on purpose; otherwise new exercises the limit no longer lets in go.
    if (this.source) return;
    void this.run<ReviewEntry[]>("due", "--review", ...pickArgs(this.pick, this.source)).then((capped) => {
      const keep = new Set(capped.map((e) => e.id));
      // The card on screen stays: he is in the middle of it.
      this.setQueue(this.queue && this.queue.filter((e, i) => i === 0 || e.due || e.relearn || keep.has(e.id)));
    }, () => {});
  }

  /** Which exercises still belong in this session after another window or device changed the library, each with
   *  whether a miss elsewhere already used its retry. Read again when a rating or an Undo crossed it: the older
   *  answer took away the exercise an Undo had just brought back. `and`: one no longer in the queue to ask about too. */
  async availableExercises(and?: ReviewEntry): Promise<Map<string, Pick<ReviewEntry, "relearn">>> {
    for (;;) {
      if (this.busy) await this.idle();
      const at = this.writes;
      const due = await this.available(and);
      if (at === this.writes || !this.mounted) return due;
    }
  }
  private async available(and?: ReviewEntry): Promise<Map<string, Pick<ReviewEntry, "relearn">>> {
    const args = pickArgs(this.pick, this.source);
    const due = await this.run<ReviewEntry[]>("due", "--review", "--all", ...args);
    if (!this.practising) return new Map(due.map((e) => [e.id, e]));

    const future = await this.run<ReviewEntry[]>("due", "--review", ...args, "--early");
    const current = new Map([...future, ...due].map((e) => [e.id, e]));
    return new Map([...(this.queue ?? []), ...(and ? [and] : [])].filter((e) => {
      const fresh = current.get(e.id);
      // The schedule can see a practice retry as a future review if he already rated it today.
      // Keep it at the date its miss saved, and drop it if another rating moved that date.
      return fresh && fresh.due === e.due;
    }).map((e) => [e.id, e]));
  }

  /** `due` is what is still due, read after the quick quiz or something outside Ore (the CLI, `/ore`, the phone)
   *  may have rated, changed or deleted exercises: the ones no longer due drop out, so none comes up twice. The
   *  one on screen goes only if he hasn't `started` on it. */
  stillDue(due: ReadonlyMap<string, Pick<ReviewEntry, "relearn">>, outside: boolean, started: boolean) {
    if (outside) this.dropAhead();
    const q = this.queue;
    for (const e of q ?? []) {
      // Missed once elsewhere: this is its retry, and a second miss brings no third (D21). The same entry, so an
      // exercise he is in the middle of doesn't start over.
      if (due.get(e.id)?.relearn) e.relearn = true;
      if (due.has(e.id)) this.passed.delete(e.id);
      else this.passed.add(e.id);
    }
    this.setQueue(q && (q.every((e) => due.has(e.id)) ? q : q.filter((e, i) => due.has(e.id) || (i === 0 && started))));
  }

  /** Exercises answered elsewhere while this session was open: an Undo here doesn't bring them back. */
  private passed = new Set<string>();

  /** Leaves the exercise on screen with no rating: it was rated elsewhere after he started on it, and a second
   *  rating would be a second review. Not while a write is out (its answer works out the next queue from this
   *  one), and only while that exercise is still the one in front. */
  passBy(id: string): boolean {
    if (this.busy || this.queue?.[0]?.id !== id) return false;
    this.passed.add(id);
    this.setQueue(this.queue.slice(1));
    return true;
  }

  // The exercise on screen: its card and its clock.

  // A restored answer can outlive the day its dates were computed for. Keep the original card (including
  // its review count for the rated-elsewhere check) and refresh just the forecast, without taking focus.
  private forecasts = new WeakMap<CardFull, { day: string; history: CardFull["history"] }>();
  forecast(card: CardFull) {
    const read = this.forecasts.get(card);
    return read?.day === localDay() ? read.history : undefined;
  }
  async refreshForecast(card: CardFull) {
    const day = localDay(), turn = this.turn;
    if (this.forecasts.get(card)?.day === day || card.id !== this.queue?.[0]?.id) return;
    const fresh = await this.load(card.id).catch(() => null);
    if (!fresh || this.turn !== turn || localDay() !== day) return;
    this.forecasts.set(card, { day, history: fresh.history });
    this.changed();
  }
  // An edit and the original after Bad version also return a full exercise, with dates
  // for the day the command started. Use those before asking for the same history again.
  load = async (id: string, request?: () => Promise<CardFull>) => {
    const day = localDay();
    const card = await (request ? request() : this.run<CardFull>("card", "show", id, "--review"));
    if (card.id !== id) throw new Error("This exercise changed. Close Review and start again.");
    if (card.history) this.forecasts.set(card, { day, history: card.history });
    return card;
  };
  dropAhead = () => void (this.ahead = null);
  /** Once this card is on screen, the one after it loads. */
  loadAhead(id: string) {
    if (this.ahead?.id === id) return;
    const slot = { id, card: this.load(id), armed: false };
    slot.card.catch(() => this.ahead === slot && this.dropAhead());
    this.ahead = slot;
  }
  /** The first exercise, or the one a rating or Later just moved on to. */
  takeAhead(id: string): Promise<CardFull> | undefined {
    const early = this.ahead?.armed && this.ahead.id === id ? this.ahead.card : undefined;
    this.dropAhead();
    return early;
  }
  /** The exercise as he had it when he put it off, if ⌘Z just brought it back; its clock goes on from there. */
  takeRestored(id: string): S | null {
    const back = this.restore?.id === id ? this.restore : null;
    this.restore = null;
    if (!back) return null;
    this.dropAhead();
    this.clock(back.elapsed);
    return back.shown;
  }
  /** Starts the clock of the exercise on screen, `elapsed` ms in. */
  clock(elapsed = 0) {
    this.shownAt = Date.now() - elapsed;
    if (this.awaySince !== null) this.awaySince = Date.now();
  }
  /** Ore went out of sight (the phone locked, another app in front of it on the phone, the window minimized) or
   *  came back: the time between is not review time. The three-minute cap (D60) was all that held it, so a
   *  glance at a message mid-exercise put three minutes on the day's goal. */
  away(hidden: boolean) {
    this.hidden = hidden;
    this.pause();
  }
  /** Paused under a source he opened from it (Open in source), or back: reading there is not review time either
   *  (two minutes in the Reader put two minutes on the review-only goal). */
  aside(on: boolean) {
    this.reading = on;
    this.pause();
    if (!on) for (const id of this.crossed.splice(0)) this.recheck(id, true);
    // The passage's editor can change the answer under a checked exercise. Ask that one
    // afresh, keeping the session and Later order. An unrelated edit leaves the check intact.
    if (!on) return;
    return store.follow("exercises", (keys) => {
      if (this.ahead && keys.includes(`exercises/${this.ahead.id}`)) this.dropAhead();
      if (this.queue?.[0] && keys.includes(`exercises/${this.queue[0].id}`)) {
        this.turn++;
        this.changed();
      }
    });
  }
  /** Exercises retired or brought back from the passage under a pause, with where each stood in the queue. */
  private aways = new Map<string, { entry: ReviewEntry; at: number; answered?: boolean }>();
  /** Those to look at again once he is back in Review. */
  private crossed: string[] = [];
  private checks: Promise<unknown> = Promise.resolve();
  private retireHeard(keys: readonly string[]) {
    for (const key of keys) {
      const id = key.startsWith("retired/") ? key.slice("retired/".length) : "";
      const at = this.queue?.findIndex((e) => e.id === id) ?? -1;
      if (this.reading && at >= 0) this.aways.set(id, { entry: this.queue![at]!, at });
      // What this session retires and brings back itself is not in there: it moves its own queue. One he rated before
      // he retired it in the passage is looked at too, so taking back that rating doesn't bring it back.
      if (!this.aways.has(id) && !this.retired.has(id) && !(this.reading && this.undos.some((u) => u.card === id))) continue;
      if (!this.reading) this.recheck(id);
      else if (!this.crossed.includes(id)) this.crossed.push(id);
    }
  }
  /** One retired from the passage leaves the session once he is back in it, and comes back in when that is undone.
   *  One at a time, each once no write is out. `back`: he has just come back, so one missing from the queue went under
   *  the pause (a retire reads the queue again: `settingsChanged`), never by a rating. */
  private recheck(id: string, back = false) {
    this.checks = this.checks.then(async () => {
      if (!this.mounted) return;
      const out = await this.outOfReview(id);
      while (this.busy) await this.idle();
      if (!this.mounted || !this.queue) return;
      if (this.reading) return void (this.crossed.includes(id) || this.crossed.push(id));
      if (out) {
        this.retired.add(id);
        if (this.end || !this.queue.some((e) => e.id === id)) return;
        if (this.ahead?.id === id) this.dropAhead();
        this.setQueue(this.queue.filter((e) => e.id !== id));
      } else if (!this.queue.some((e) => e.id === id) && (back || this.retired.has(id))) {
        const held = this.aways.get(id);
        // Only one still due: not one answered elsewhere meanwhile, nor one whose check above could not be read.
        if (!held || held.answered) return void this.retired.delete(id);
        const due = await this.availableExercises(held.entry).catch(() => null);
        while (this.busy) await this.idle();
        if (!this.mounted) return;
        // Not read, or in the passage again: once he is next back.
        if (!due || this.reading) return void (this.crossed.includes(id) || this.crossed.push(id));
        // An Undo meanwhile may have put it back already.
        if (!due.has(id) || held.answered || this.queue.some((e) => e.id === id)) return;
        const { entry, at } = held;
        await this.hold(async () => {
          if (this.end) await this.reopen(this.end);
          this.retired.delete(id);
          this.passed.delete(id);
          this.dropAhead();
          // Never over the one he is on.
          this.setQueue((this.queue ?? []).toSpliced(Math.max(1, at), 0, entry));
          // Nor lost again when he takes back a rating he gave without it.
          this.undos = this.undos.map((u) => (u.queue.some((e) => e.id === id) ? u : { ...u, queue: u.queue.toSpliced(Math.max(1, at), 0, entry) }));
        });
      }
    }).catch(() => {});
  }
  private hidden = false;
  private reading = false;
  private pause() {
    if (this.hidden || this.reading) this.awaySince ??= Date.now();
    else if (this.awaySince !== null) {
      this.shownAt += Math.max(0, Date.now() - this.awaySince);
      this.awaySince = null;
    }
  }
  /** A wall clock set back since it showed (a time zone fix, a sync) never makes it negative (F183). */
  private elapsed = () => Math.max(0, (this.awaySince ?? Date.now()) - this.shownAt);

  keepDraftTime = () => {
    // Capped as the goal counts it: a draft left open for hours carries no more than one exercise can.
    if (!this.end) this.screen.keepDraftTime?.(Math.min(this.elapsed(), ACTIVE_CAP_MS));
  };

  /** One write on the exercise on screen (an edit, a version dropped): nothing else starts until it is done.
   *  False if one is already out. */
  async hold(work: () => Promise<void>): Promise<boolean> {
    if (this.busy) return false;
    this.setBusy(true);
    try {
      await work();
    } finally {
      this.setBusy(false);
    }
    return true;
  }

  // What he does.

  practise() {
    if (!this.canPractise || this.busy) return;
    const q = this.practiceQueue;
    this.practiceQueue = [];
    this.practising = true;
    this.setQueue(q);
  }

  /** Ends the session; `endScreen` shows the end screen if he rated anything (never on leaving the quick quiz). */
  async finish(endScreen = true): Promise<void> {
    // Leave pressed while a rating saves: remembered, and done once it has saved (F1012: the
    // press was dropped, and the next exercise stayed up until he pressed Leave again). While it is ending
    // already, a second press has nothing left to ask for.
    if (this.busy) return void (this.ending || (this.leaving = { endScreen }));
    this.leaving = null;
    const s = this.session;
    const { quick, run, pick, source } = this;
    // Left before the session began: closing ends it once it has.
    if (!s?.open) return this.close();
    this.keepDraftTime();
    this.ending = true;
    this.setBusy(true);
    try {
      const receipt = await run<SessionEnd>("session", "end", s.id);
      s.open = false;
      if (this.reviewed && !endScreen) return this.close();
      if (!this.reviewed) {
        if (quick) return this.close();
        // Left before rating anything while cards were waiting: just close, they stay due.
        if (this.queue?.length || this.canPractise || this.practising) return this.close();
        // Nothing came up (all caught up, or the picked skills have nothing due): say so, never just vanish.
        // Finished, and still no exercise: drafting them failed or never ran, and the advice to mark and Finish is
        // for a source that hasn't been (real-use round 12). It is offered here; the Mac drafts (D78.3).
        const shown = source && this.none && !isDrafting(source) ? await run<{ title: string; status?: string; all_asked?: boolean } | null>("show", source).catch(() => null) : null;
        if (shown?.all_asked) this.screen.notify(allAsked(shown.title));
        else if (source && !PHONE && shown?.status === "done") this.screen.notify(`“${shown.title}” is finished, but no exercises were drafted from it.`, "error", undefined, undefined, () => draftAgain(source, shown.title, run, this.screen.notify), true, "drafting");
        else this.screen.notify(nothingDue(this.before, pick, source, this.none));
        return this.close();
      }
      // So is the dig a finished session may offer (D325): one skill, of the ones he reviewed; the Mac's mole reads it.
      const dig = quick || source || PHONE ? null : run<{ skill: string; goal: string } | null>("dig", "--ready", ...(pick ?? []).map((s) => opt("skill", s))).catch(() => null);
      // The try whose plan the end asks for (D476): where the check-in asks, never after a short or single-source review.
      const tries = quick || source || this.short ? []
        : Promise.all([run<Try[]>("tries", "--now", ...pickArgs(pick)), run<{ review: ReviewSettings }>("settings")]).then(([ts, s]) => (s?.review?.ask_plans === false ? [] : ts), () => []);
      // Home draws the Today it last read until a fresh one lands (F125): hand it this one,
      // so Done doesn't show the morning's progress and then push the list down when the goal line appears.
      const today = await run<Today>("today");
      rememberToday(today);
      // Left after midnight: the ring is the new day's, which this session added only what it rated since to.
      if (this.dayTurned()) this.newDay(today, Math.min(this.turnedMs, today.active_ms));
      this.end = { again: { pick: null, source: this.queue?.length && !this.practising ? source : undefined }, session: receipt, today, before: this.before, dig: await dig, tries: await tries, turned: this.turned };
      this.changed();
    } catch (e) {
      // The end itself wasn't written: his ratings and minutes are, and Try again ends this same session, so it
      // is not left open with no receipt (real-use round 13). Review still closes: he asked to leave.
      if (s.open) this.endFailed(s, e);
      else this.screen.notify(errorText(e), "error");
      this.close();
    } finally {
      this.ending = false;
      this.setBusy(false);
    }
  }

  private endFailed(s: { id: string; open: boolean }, e: unknown): void {
    const { run } = this, { notify } = this.screen;
    const again = (): void =>
      void run("session", "end", s.id).then(
        () => {
          s.open = false;
          notify("Session ended.", "info", undefined, undefined, undefined, false, "session-end");
        },
        (e) => say(e),
      );
    const say = (e: unknown) => void notify(`Your ratings are saved, but this session’s end wasn’t: ${errorText(e)}`, "error", undefined, undefined, again, true, "session-end");
    say(e);
  }

  /** Records his rating and moves on. A second press while it saves does nothing; one that fails to save says
   *  why and leaves the exercise, its clock and the session as they were. */
  async rate(a: Answer): Promise<void> {
    if (this.busy) return;
    const { card, rating } = a;
    this.setBusy(true);
    let goalClosed = false, saved = false;
    try {
      const elapsed = this.elapsed();
      await this.ready;
      const args = [
        card.id,
        opt("rating", String(rating)),
        ...(a.conf ? [opt("confidence", String(a.conf))] : []),
        ...(a.answer.trim() ? [opt("answer", a.answer)] : []),
        ...gradeArgs(a.grade),
        opt("elapsed-ms", String(elapsed)),
        ...variantOpt(card),
        ...(a.inHead ? ["--in-head"] : []),
        ...(a.cued ? [opt("cued", String(a.cued))] : []),
        ...(a.retried ? ["--retried"] : []),
        ...(this.session ? [opt("session", this.session.id)] : []),
      ];
      await this.submit(args, rating, elapsed, undefined, a.late, a.landed);
      saved = true;
      // Its sound, once it is saved: a rating that failed to save is silent.
      rated(rating);
      a.saved?.();
      // The day's goal closing (D65) is told by the mole; the session flows on (D246).
      goalClosed = await this.closes(elapsed);
    } catch (e) {
      // Retired or deleted elsewhere while it was on screen (an agent's `ore card retire`, the iPhone): no rating
      // can ever save, so it leaves the session as a retire here would, instead of an exercise that can't be rated.
      const out = await this.outOfReview(card.id);
      if (out) {
        this.retired.add(card.id);
        this.dropAhead();
        this.screen.notify(`This exercise was ${out} elsewhere, so it left this review.`, "info");
        if (this.queue?.[0]?.id === card.id) this.setQueue(afterAnswer(this.queue, false));
      } else this.screen.notify(errorText(e), "error");
    } finally {
      // A Leave pressed during a save that failed is let go: the exercise stays up with its error, to rate again.
      if (!saved) this.leaving = null;
      this.setBusy(false);
    }
    // The mole's goal note stays until the next rating; one still waiting behind a moment (a gem cut by the
    // rating that closed the goal) gets its turn first.
    if (!saved) return;
    this.flowOn(rating, goalClosed, a.noteSeen);
  }

  /** Whether the day's goal is met by the minutes rated so far, when it was open as the session began. */
  private async closes(elapsed: number): Promise<boolean> {
    // Past midnight the day's minutes start again: read the new day's Today, as if it was read just before this
    // rating, so the goal and the ring count today's minutes, not yesterday's plus these (F184).
    if (this.dayTurned()) {
      const add = this.turnedMs + Math.min(elapsed, ACTIVE_CAP_MS);
      const t = await this.run<Today>("today").catch(() => null);
      if (t) this.newDay(t, Math.min(add, t.active_ms));
      else this.turnedMs = add;
    }
    const b = this.before;
    return !!b && b.counts && !b.met && b.active_ms + this.activeMs >= b.goal_ms;
  }

  /** What follows a saved rating, given or given again (⇧⌘Z): the next exercise, or the goal's moment. A rating
   *  given again that closes the goal ends the quick quiz and tells the goal as the first time did (real-use
   *  round 17: it moved on as if the goal were still open). */
  private flowOn(rating: number, goalClosed: boolean, noteSeen?: boolean): void {
    // A Leave pressed during the save is already ending the session: nothing more is shown or said behind it.
    if (this.ending || this.end) return;
    // One more after a miss (D177) is picked from the queue as it stands after this rating.
    if (this.winAfter(rating)) this.moveOn();
    if (this.goalTold && noteSeen) {
      this.goalSaid = false;
      this.changed();
    }
    if (this.shortOver(rating)) return;
    if (!goalClosed || this.goalTold) return this.moveOn();
    // D177: a goal that closes on a miss gets one more card first, a likely recall, so its moment doesn't
    // follow a failure. Once only: whatever he answers next, the goal is told.
    const win = !this.practising && rating === 1 && !this.wonLast ? lastWin(this.queue ?? []) : null;
    if (win) {
      this.wonLast = true;
      return this.setQueue(win);
    }
    // The quick quiz is a glance: it still ends at the goal. A full session flows on (D246).
    if (this.quick) return void this.finish();
    this.moveOn();
    this.goalTold = true;
    this.goalSaid = true;
    this.changed();
    // After the rating's own sound, so the two are heard apart.
    sfx("goal", { after: 0.5 });
  }

  /** Whether the exercise is out of review in the library now: retired, or no longer there. A read that fails for
   *  another reason (a lock, a slow disk) is not taken for gone. */
  private outOfReview(id: string): Promise<"retired" | "deleted" | null> {
    return this.run<{ state: string }>("card", "show", id).then(
      (c) => (c.state === "retired" ? "retired" : null),
      (e) => (/^no card matches/.test(errorText(e)) ? "deleted" : null),
    );
  }

  /** Writes a rating and moves on. The first time (`again` absent) it goes on the app history, so
   *  ⌘Z takes it back and ⇧⌘Z gives it again: the same rating, answer and time. Throws if the write fails. */
  private async submit(args: string[], rating: number, elapsed: number, again?: Again, late?: Answer["late"], landed?: Promise<void>) {
    const { run } = this;
    const was = { queue: this.queue ?? [], done: this.done, activeMs: this.activeMs, off: new Set(this.off), won: this.wonLast, told: this.goalTold };
    // An Undo on the end screen whose reopen failed (F618): open the session again before the next rating. If
    // that fails too, the rating still goes in, as one in no session, and he can carry on (code review of #538).
    if (this.session && !this.session.open) {
      try {
        await run("session", "reopen", this.session.id);
        this.session.open = true;
      } catch (e) {
        this.screen.notify(errorText(e), "error");
        args = args.filter((a) => !a.startsWith("--session="));
      }
    }
    const writing = run<ReviewResult>("review", ...args);
    this.ratingWrite = writing;
    const r = await writing.finally(() => { if (this.ratingWrite === writing) this.ratingWrite = null; });
    await landed;
    this.reviewed++;
    const id = args[0]!;
    // Answered: a miss's relearn pass is a new turn, not one he put off.
    this.off.delete(id);
    let ts = r.ts;
    again?.setTs(ts);
    const setTs = (t: string) => void (ts = t);
    // Taken back by the time it lands, the log refuses it; given again (⇧⌘Z), the rating carries it.
    // Landed while it is being given again, it waits for the time that rating gets.
    let regiven: Promise<unknown> | null = null;
    late?.then(async (g) => {
      const grade = gradeArgs(g);
      args.push(...grade);
      await regiven?.catch(() => {});
      return grade.length ? run("review", id, opt("grade", ts), ...grade) : null;
    }).catch(() => {});
    const forget: Forget =
      again?.forget ??
      this.screen.notify(
        "Rating",
        "quiet",
        // With Review closed, only the log changes (its session stays ended), and Home reads its numbers again.
        (): Promise<unknown> => (this.mounted && this.undoRated(ts)) || run("review", id, opt("undo", ts)).then(() => this.screen.onLogged?.(), staleIfGone),
        // Given again after Review closed: its session has ended, so the rating goes in with none.
        (): Promise<unknown> => (regiven =
          (this.mounted && this.redoRated(id, args, rating, elapsed, { forget, setTs })) ||
          run<{ ts: string }>("review", ...args.filter((a) => !a.startsWith("--session="))).then((x) => (setTs(x.ts), this.screen.onLogged?.()))),
      );
    // What he typed and its check go with the step: ⌘Z to change a rating brings them back, never a blank field to
    // type and check again (real-use round 4). One he only revealed comes back unanswered, as Anki's does.
    const on = this.screen.shown();
    const answered = on?.id === id && on.answered ? { shown: on.shown, elapsed } : undefined;
    const away = this.aways.get(id);
    if (away) away.answered = true;
    this.undos = [...this.undos, { card: id, ts: r.ts, ...was, forget, day: this.beforeDay, ms: Math.min(elapsed, ACTIVE_CAP_MS), answered }];
    // Every rating is a step, a miss too: a rating always moves "Exercise N of M" on, and a miss adds its retry
    // as one more step (D59).
    this.done++;
    if (this.ahead) this.ahead.armed = true;
    this.activeMs += Math.min(elapsed, ACTIVE_CAP_MS);
    this.ratedMs += Math.min(elapsed, ACTIVE_CAP_MS);
    const next = this.queue && afterAnswer(this.queue, rating === 1, this.practising ? r.due_next : undefined);
    // The rating that ends the session (the quick quiz at its goal, two minutes at their end) leaves this exercise
    // on screen while the ending is fetched: moved on, the next question showed for most of a second and was then
    // taken away. `moveOn` shows it after all if the session goes on.
    if (this.endsHere()) this.held = next;
    else {
      // One held by a rating since taken back (Undo on the end screen) is stale: never shown over this one.
      this.held = undefined;
      this.setQueue(next);
    }
  }
  /** The queue after a rating that looked like the session's last, not yet shown. */
  private held: ReviewEntry[] | null | undefined;
  private endsHere(): boolean {
    if (this.end || this.dayTurned()) return false;
    const b = this.before;
    const goal = this.quick && !!b && b.counts && !b.met && !this.goalTold && b.active_ms + this.activeMs >= b.goal_ms;
    return goal || (!!this.short && this.ratedMs >= this.short);
  }
  /** Whether one more comes after this miss before an ending (D177), picked from the queue as the rating left it. */
  private winAfter = (rating: number) => !this.practising && rating === 1 && !this.wonLast && !!lastWin((this.held !== undefined ? this.held : this.queue) ?? []);
  /** Shows the queue a rating held back, when the session did not end on it after all (one more after a miss). */
  private moveOn() {
    if (this.held === undefined) return;
    const next = this.held;
    this.held = undefined;
    this.setQueue(next);
  }

  /** The Undo button: takes the newest rating back as ⌘Z would, so it can be given again. */
  undoLast() {
    this.undos.at(-1)?.forget.undo();
  }

  /** ⌘Z: takes back the last rating and shows that card again, unanswered. On the end screen it
   *  opens the session again, back on that card (Anki's Undo after Congratulations). */
  private async undoRating() {
    const last = this.undos.at(-1);
    if (!last || this.busy) return;
    const { end } = this;
    this.screen.unrated();
    this.dropAhead();
    // The history is already moving this step to Redo. Forgetting it here can erase that
    // entry when a held Undo runs behind the history's previous write.
    this.setBusy(true);
    try {
      await this.run("review", last.card, opt("undo", last.ts)).catch((e) => {
        if (e instanceof Stale || !RATING_GONE.test(errorText(e))) throw e;
        this.undos = this.undos.slice(0, -1);
        throw new Stale(errorText(e));
      });
      if (end) await this.reopen(end);
      this.reviewed--;
      // A rating from before midnight's rollover: the count is the new day's now, so only its own time comes off.
      this.activeMs = last.day === this.beforeDay ? last.activeMs : Math.max(0, this.activeMs - last.ms);
      this.ratedMs = Math.max(0, this.ratedMs - last.ms);
      // One rated after midnight that no new day counted yet: it is no longer this session's either.
      if (this.turnedMs) this.turnedMs = Math.max(0, this.turnedMs - last.ms);
      this.off = new Set(last.off);
      // D177's one more goes with the rating that earned it.
      this.wonLast = last.won;
      // So does the goal's note: undo the rating that closed the goal and it is open again, to be told again.
      if (!last.told) {
        this.goalTold = false;
        this.goalSaid = false;
      }
      this.done = last.done;
      this.undos = this.undos.slice(0, -1);
      const away = this.aways.get(last.card);
      if (away) away.answered = this.undos.some((u) => u.card === last.card);
      if (last.answered) this.restore = { id: last.card, ...last.answered };
      this.setQueue(last.queue.filter((e) => !this.retired.has(e.id) && (e.id === last.card || !this.passed.has(e.id))));
    } catch (e) {
      this.refuse(e);
    } finally {
      // A failure goes to the history, which says why and puts the step back (one that can never apply, `Stale`, leaves it).
      this.setBusy(false);
    }
  }

  /** From the end screen back into its session, for an Undo that is already written. */
  private async reopen(end: NonNullable<typeof this.end>) {
    // Left while the Undo saved: the session stays ended.
    if (!this.session) return;
    try {
      await this.run("session", "reopen", end.session.id);
      if (this.session) this.session.open = true;
      else await this.run("session", "end", end.session.id);
    } catch (e) {
      // What he took back is already gone. Keep its Undo completed; the next rating retries reopening.
      this.screen.notify(errorText(e), "error");
    }
    this.end = null;
  }

  /** The history's undo and redo of a rating while Review shows it: the write's promise, or null when it isn't the session's to do. */
  private undoRated = (ts: string) => {
    if (this.undos.at(-1)?.ts !== ts) {
      // An older rating's own Undo: changed in the log alone, the exercises and counts here would no longer match it.
      if (this.undos.some((u) => u.ts === ts)) return Promise.reject(new Error("Undo the newer ratings first."));
      return null;
    }
    // Asked for past Review's own keys, which hold a ⌘Z while a write is out (the palette over it, the phone's
    // shake): refused, so the history keeps the step, never counted as taken back with the rating still in the log.
    return this.busy ? Promise.reject(new Error("Still saving. Try again in a moment.")) : this.undoRating();
  };
  // ⇧⌘Z right after ⌘Z: that card is showing again, so the rating goes in again and Review moves on.
  private redoRated(id: string, args: string[], rating: number, elapsed: number, again: Again) {
    if (this.end || !this.queue?.some((e) => e.id === id)) return null;
    if (this.busy) return Promise.reject(new Error("Still saving. Try again in a moment."));
    if (this.queue[0]!.id !== id) return Promise.reject(new Error("Another exercise is open. Answer it first."));
    this.setBusy(true);
    // Busy until what follows the rating is under way too: an ending it brings (the goal in the quick quiz, two
    // minutes at their end) begins as the session comes to rest, never a moment after, where a held ⌘Z slipped in
    // ahead of it and was then refused mid-ending (F1220).
    return this.submit(args, rating, elapsed, again).then(async () => this.flowOn(rating, await this.closes(elapsed))).catch((e) => this.refuse(e)).finally(() => this.setBusy(false));
  }

  /** A two-minute session (D365) ends itself at the rating, given or given again, that brings its time
   *  to two minutes. After a miss, one he will likely recall comes first, as before the goal's moment and sharing
   *  its once a session (D177), so it does not end on a failure. True if it ended or served that one. */
  private shortOver(rating: number): boolean {
    if (!this.short || this.end || this.ratedMs < this.short) return false;
    const win = !this.practising && rating === 1 && !this.wonLast ? lastWin(this.queue ?? []) : null;
    if (win) {
      this.wonLast = true;
      this.setQueue(win);
    } else void this.finish();
    return true;
  }

  /** Later (D192, Anki's Bury for this session): the exercise goes to the end of the session, before or after
   *  its answer, and nothing is recorded: no rating, no review line, no FSRS change (D21, D22), no minutes.
   *  When every exercise left has been put off the session ends, and they stay due. On the app history: ⌘Z
   *  brings it back as it was, ⇧⌘Z puts it off again (`redo`). */
  later(redo?: Put<S>): boolean {
    // Put off again (⇧⌘Z), it is the exercise the step holds: the screen may not have drawn it yet. Asked while
    // it still showed the one before (a ⇧⌘Z straight behind the ⌘Z that brought this one back), the step gave up
    // and its press went on to redo the rating under it, in no session (F1219).
    // Drawn, it goes as it is now (he may have answered since the ⌘Z); not yet, as the step held it, with its
    // own clock: the one running is still the exercise on screen's.
    const drawn = this.screen.shown();
    const on = redo && drawn?.id !== redo.id ? { id: redo.id, shown: redo.shown, elapsed: redo.elapsed } : drawn && { ...drawn, elapsed: this.elapsed() };
    const { queue } = this;
    if (!on || on.id !== queue?.[0]?.id || !queue || this.end || this.busy) return false;
    const p: Put<S> = Object.assign(redo ?? ({} as Put<S>), { id: on.id, after: putOff(queue, this.off), off: new Set(this.off), won: this.wonLast, shown: on.shown, elapsed: on.elapsed });
    this.off.add(on.id);
    this.screen.putOff?.(on.id, true);
    // D177's one more after a miss was this one: put off, it is no answer, so the next one he answers takes that turn.
    this.wonLast = false;
    if (!redo) {
      p.forget = this.screen.notify("Later", "quiet", () => (this.mounted && this.undoLater(p)) || this.passOn(p, "undo"), () => (this.mounted && this.redoLater(p)) || this.passOn(p, "redo"));
      this.laterSteps.add(p.forget);
    }
    if (!p.after) {
      void this.finish();
      return true;
    }
    if (this.ahead) this.ahead.armed = true;
    this.setQueue(p.after);
    return true;
  }
  /** A Later the session has moved past (its exercise has left the session: answered in the quick quiz, retired
   *  on its next turn): nothing is left to take back, so it leaves the history and the press goes on to the step
   *  before it, never spent on nothing. */
  private passOn(p: Put<S>, what: "undo" | "redo") {
    setTimeout(() => {
      if (p.forget) {
        p.forget();
        this.laterSteps.delete(p.forget);
      }
      this.screen.press(what);
    });
    return Promise.resolve();
  }
  // ⌘Z after a Later: the exercise is the current one again, as he had it, wherever the session has put it since
  // (a step since, like a Retire, may have moved the rest). One that ended the session opens it again on it.
  private undoLater(p: Put<S>): Promise<void> | null {
    const { queue, end } = this;
    if (!queue) return null;
    if (this.busy) return Promise.reject(new Error("Still saving. Try again in a moment."));
    const at = queue.findIndex((e) => e.id === p.id);
    if (at < 0 || (end && at !== 0)) return null;
    this.off = new Set(p.off);
    this.screen.putOff?.(p.id, false);
    this.wonLast = p.won;
    if (end) {
      this.setBusy(true);
      return this.run("session", "reopen", end.session.id)
        .then(() => {
          if (this.session) this.session.open = true;
          // Its clock goes on from the Later, so the time on the end screen never counts (D60).
          this.clock(p.elapsed);
          this.end = null;
        })
        .finally(() => this.setBusy(false));
    }
    this.dropAhead();
    this.restore = { id: p.id, shown: p.shown, elapsed: p.elapsed };
    this.setQueue([queue[at]!, ...queue.slice(0, at), ...queue.slice(at + 1)]);
    return Promise.resolve();
  }
  private redoLater = (p: Put<S>) => (this.queue?.[0]?.id === p.id && this.later(p) ? Promise.resolve() : null);

  /** Retires the exercise on screen (a new one is deleted) and moves on; on the history. False if it did not. Undone
   *  while the session is still on screen, its end screen too, the exercise is in front of him again, as he had it. */
  async retire(card: { id: string; state: string }, isNew: boolean): Promise<boolean> {
    if (this.busy) return false;
    const { run } = this;
    const { notify } = this.screen;
    this.dropAhead();
    this.setBusy(true);
    try {
      // The state its file had: a new exercise he has rated reads as live, but is still a draft underneath.
      const did = await run<{ was?: string } | null>("card", "retire", card.id);
      const { id } = card, state = did?.was ?? card.state;
      this.retired.add(id);
      const entry = this.queue?.[0], on = this.screen.shown();
      const was = on?.id === id ? { id, shown: on.shown, elapsed: this.elapsed() } : undefined;
      notify(
        isNew ? "Exercise deleted" : "Exercise retired",
        "info",
        async () => {
          if (state === "retired") return;
          const did = await this.hold(async () => {
            this.dropAhead();
            await run("card", "restore", id, opt("state", state));
            this.retired.delete(id);
            if (!this.mounted || !entry || !this.queue) return;
            if (this.end) await this.reopen(this.end);
            if (was) this.restore = was;
            this.setQueue([entry, ...this.queue.filter((e) => e.id !== id)]);
          });
          if (!did) throw new Error("Still saving. Try again in a moment.");
        },
        async () => {
          const did = await this.hold(async () => {
            this.dropAhead();
            await run("card", "retire", id);
            this.retired.add(id);
            this.setQueue(this.queue && this.queue.filter((e) => e.id !== id));
          });
          if (!did) throw new Error("Still saving. Try again in a moment.");
        },
      );
      this.setQueue(this.queue && afterAnswer(this.queue, false));
      return true;
    } catch (e) {
      notify(errorText(e), "error");
      return false;
    } finally {
      this.setBusy(false);
    }
  }
}
