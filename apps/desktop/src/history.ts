/** One step he can take back: what the toast said, its inverse, and (when it can be done again) the
 *  step itself. Both go through `ore`, never a snapshot of the library, and return the write's promise
 *  (a type error otherwise, so a write can't fail unseen): if it fails, the step goes back where it was
 *  and `onFail` says why; once it lands, `onLanded` lets screens opened since read their data again. */
export type Step = { message: string; undo: () => Promise<unknown>; redo?: () => Promise<unknown>; pending?: Promise<unknown> };

const LIMIT = 50;

/** One undo run for the window, as macOS's: a text field takes ⌘Z for typing he did there after the
 *  app's newest step, and passes it to that step otherwise (a field he only clicked into, or a filter
 *  he typed before ticking a skill). A field marked data-app-undo (Review's empty answer) never keeps it. */
let tick = 0;
let stepAt = 0;
const typedAt = new WeakMap<EventTarget, number>();
// What the field held before that typing: once its own ⌘Z has taken the typing back to it, ⌘Z is the app's again.
const before = new WeakMap<EventTarget, string>();
const watched = new WeakSet<Document>();
const watchTyping = (doc: Document) => {
  if (watched.has(doc)) return;
  watched.add(doc);
  doc.addEventListener("beforeinput", (e) => {
    const t = e.target as HTMLInputElement | null;
    if (t && "value" in t && (typedAt.get(t) ?? 0) <= stepAt) before.set(t, t.value);
  }, true);
  doc.addEventListener("input", (e) => e.target && typedAt.set(e.target, ++tick), true);
};
if (typeof document !== "undefined") watchTyping(document);

/** The field he is in drops its own undo run at the app's step, so its ⌘Z can only take back typing done after
 *  it. WebKit undoes a whole run as one: a filter typed before he ticked a skill went with the letter typed after,
 *  the field never came back to what it held at the tick, and ⌘Z never reached the tick (F942). */
function forgetTyping() {
  const t = typeof document === "undefined" ? null : (document.activeElement as HTMLInputElement | null);
  if (!t || (t.tagName !== "INPUT" && t.tagName !== "TEXTAREA") || t.hasAttribute("data-app-undo")) return;
  try {
    const [from, to, way] = [t.selectionStart, t.selectionEnd, t.selectionDirection];
    if (t.tagName === "INPUT" && (t.type === "text" || t.type === "search")) {
      // A value reset alone leaves WebKit's deletion of an earlier filter in the same undo
      // run: undoing "x" after AI → Writing can produce "WritingAI". Recreate the native text
      // editor in place, keeping its value, focus and original type (F1484).
      const type = t.getAttribute("type");
      t.setAttribute("type", t.type === "text" ? "search" : "text");
      if (type === null) t.removeAttribute("type");
      else t.setAttribute("type", type);
    } else {
      const held = t.value;
      t.value = held + " "; // a set to the same value is skipped, and the run lives on
      t.value = held;
    }
    if (from !== null && to !== null) t.setSelectionRange(from, to, way ?? undefined);
  } catch {
    // A field with no caret to put back (a number, a date) keeps its value all the same.
  }
}

/** Whether ⌘Z in `el` is its own typing undo rather than the app's. */
export function ownsUndo(el: EventTarget | null): boolean {
  const t = el as HTMLElement | null;
  if (t?.ownerDocument) watchTyping(t.ownerDocument);
  if (!t || (t.tagName !== "INPUT" && t.tagName !== "TEXTAREA") || t.hasAttribute("data-app-undo")) return false;
  return (typedAt.get(t) ?? 0) > stepAt && (t as HTMLInputElement).value !== before.get(t);
}


/** The app's undo and redo stacks (⌘Z, ⇧⌘Z). They live as long as the window, so moving between
 *  screens keeps them; a relaunch starts empty. */
/** An undo or redo that can never apply: what it would change is gone, or was changed since (a restore from the
 *  library's history, another device, an agent). It says why and leaves the history. */
export class Stale extends Error {}

export class History {
  private past: Step[] = [];
  private future: Step[] = [];
  // Only the latest push can give back what it displaced if its first write fails.
  private displaced?: { step: Step; oldest?: Step; future: Step[]; branch: number };
  /** Called whenever what ⌘Z or ⇧⌘Z would take changes (the iPhone tells its shake and swipe gestures, F161). */
  onChange?: () => void;

  constructor(
    private onFail?: (step: Step, error: unknown, what: "undo" | "redo") => void,
    private onLanded?: (step: Step) => void,
  ) {}

  /** The newest undo or redo still out: the next one runs after it, so writes land in the order he asked. */
  private tail: Promise<unknown> | null = null;

  /** The steps now undone in the library, whatever the stacks say while a write is out. */
  private undone = new WeakSet<Step>();

  /** Runs one undo or redo of `step` once its turn comes: after the step's own write (`hold`), and after every
   *  undo and redo asked before it. With nothing out it runs at once. A step whose write failed is not run, and nor
   *  is a redo whose undo failed (or an undo whose redo did): what it would do again still stands. */
  private turn(step: Step, what: "undo" | "redo"): Promise<unknown> {
    const run = async () => {
      if (this.undone.has(step) === (what === "undo")) return;
      await step[what]!();
      if (what === "undo") this.undone.add(step);
      else this.undone.delete(step);
    };
    const prior = this.tail;
    const wait = step.pending;
    const p = !prior && !wait
      ? run()
      : (async () => {
          await prior?.catch(() => {});
          if (wait && !(await wait.then(() => true, () => false))) return;
          return run();
        })();
    const t: Promise<unknown> = p.catch(() => {}).then(() => {
      if (this.tail === t) this.tail = null;
    });
    this.tail = t;
    return p;
  }

  /** The step's own write, still out (it went on the history at once, as the change showed): its undo and redo
   *  wait for it. One that fails takes the step off, as `forget`. */
  hold(step: Step, write: Promise<unknown>) {
    step.pending = write;
    write.then(
      () => {
        if (step.pending === write) step.pending = undefined;
        if (this.displaced?.step === step) this.displaced = undefined;
      },
      () => this.forget(step),
    );
  }

  /** A write that failed leaves the library as it was, so its step goes back: ⌘Z (or ⇧⌘Z) tries it again. One
   *  that can never apply (`Stale`: what it would take back is gone or was changed since) leaves the history, so the
   *  next ⌘Z goes on to the step before (history recovery pass, app-02). */
  private watch(step: Step, run: Promise<unknown>, what: "undo" | "redo", /** The steps that stood before it on its stack. */ under: Step[]) {
    const branch = this.branch;
    run.then(() => this.onLanded?.(step), (e) => {
      const [from, to] = what === "undo" ? [this.future, this.past] : [this.past, this.future];
      const drop = (list: Step[]) => void (list.includes(step) && list.splice(list.indexOf(step), 1));
      drop(from);
      if (this.displaced) drop(this.displaced.future);
      if (e instanceof Stale) drop(to);
      // Back where it was, under anything he did since; a redo he has done something new after is over.
      else if (!to.includes(step) && (what === "undo" || branch === this.branch)) to.splice(to.findLastIndex((s) => under.includes(s)) + 1, 0, step);
      this.onChange?.();
      this.onFail?.(step, e, what);
    });
  }

  /** Counts the times the redo steps were let go. */
  private branch = 0;

  /** A new step; anything undone before it can no longer be redone. */
  push(step: Step) {
    stepAt = ++tick;
    forgetTyping();
    this.branch++;
    this.displaced = { step, oldest: this.past.at(-LIMIT), future: this.future, branch: this.branch };
    this.past = [...this.past.slice(1 - LIMIT), step];
    this.future = [];
    this.onChange?.();
  }

  /** Takes back the newest step and returns it. A step that can't be redone ends the redo run,
   *  so redo never replays an older step over one that is still undone. */
  undo(): Step | undefined {
    const step = this.past.pop();
    if (!step) return;
    this.watch(step, this.turn(step, "undo"), "undo", [...this.past]);
    this.future = step.redo ? [...this.future, step] : [];
    if (!step.redo) this.branch++;
    this.onChange?.();
    return step;
  }

  /** Does again the step undone last and returns it. */
  redo(): Step | undefined {
    const step = this.future.pop();
    if (!step?.redo) return;
    this.past.push(step);
    this.watch(step, this.turn(step, "redo"), "redo", [...this.future]);
    this.onChange?.();
    return step;
  }

  /** Takes back one step out of order, from its own toast's Undo (Linear: each toast undoes its own
   *  step). Returns false when it was already undone or forgotten. */
  take(step: Step): boolean {
    if (!this.past.includes(step)) return false;
    const under = this.past.slice(0, this.past.indexOf(step));
    this.past = this.past.filter((s) => s !== step);
    const run = this.turn(step, "undo");
    this.future = step.redo ? [...this.future.filter((s) => s !== step), step] : [];
    if (!step.redo) this.branch++;
    this.watch(step, run, "undo", under);
    this.onChange?.();
    return true;
  }

  /** Does one undone step again, from its own toast's Redo. */
  again(step: Step): boolean {
    if (!step.redo || !this.future.includes(step)) return false;
    const under = this.future.slice(0, this.future.indexOf(step));
    this.future = this.future.filter((s) => s !== step);
    this.past.push(step);
    this.watch(step, this.turn(step, "redo"), "redo", under);
    this.onChange?.();
    return true;
  }

  /** Takes a step off the history without running it: what it did is already gone. */
  forget(step: Step) {
    this.past = this.past.filter((s) => s !== step);
    this.future = this.future.filter((s) => s !== step);
    const lost = this.displaced;
    if (lost?.step === step) {
      this.displaced = undefined;
      if (step.pending) {
        if (lost.oldest) this.past.unshift(lost.oldest);
        if (lost.branch === this.branch) this.future.unshift(...lost.future);
      }
    } else if (lost) {
      if (lost.oldest === step) lost.oldest = undefined;
      lost.future = lost.future.filter((s) => s !== step);
    }
    this.onChange?.();
  }

  /** What ⌘Z and ⇧⌘Z would take back or do again. */
  get undoName() {
    return this.past.at(-1)?.message;
  }
  get redoName() {
    return this.future.at(-1)?.message;
  }

  /** Whether `step` can still be taken back: not undone, forgotten, or let go past the limit. */
  holds = (step: Step) => this.past.includes(step);
  canRepeat = (step: Step) => this.future.includes(step);
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
}
