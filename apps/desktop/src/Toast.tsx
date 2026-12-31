import { TryMoment } from "./TryMoment";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { backgroundFailed, callsOut, callsSettled, ore, PHONE, type BackgroundFailure, type BackgroundRetry } from "./ore";
import { motionMs } from "./glide";
import { History, ownsUndo, type Step } from "./history";
import { Spinner } from "./Working";
import { Hint } from "./Hint";
import { is } from "./keys";
import { Check, X } from "./icons";
import { errorText, stepLanded, stepMade, type Notify } from "./util";
import { settleOpenNotes } from "./open-notes";

/** `detail`: a second, quieter line under the message, for what he should know while a long step runs.
 *  `done`: how much of a long step is finished (0 to 1), drawn as a bar under its words.
 *  `settled`: a long step's toast that turned into its result, which shows a check or a cross where the
 *  spinner was. `step`: the step its Undo or Redo acts on. `cancel`: stops a long step (an add). */
type Toast = {
  id: number;
  message: string;
  detail?: string;
  kind: "info" | "error" | "progress";
  offer?: "undo" | "redo";
  step?: Step;
  show?: () => void;
  /** Stays until its Try again is pressed (the only way back to what failed) or its × lets it go. */
  stay?: boolean;
  done?: number;
  cancel?: () => void;
  settled?: "ok" | "bad";
  /** At most one toast per slot: a new one replaces it. */
  slot?: string;
};
type Shown = Omit<Toast, "id" | "settled">;
export type Progress = (message: string, done?: number, cancel?: () => void, detail?: string, slot?: string) => void;

/** Most toasts stacked at once; an older one drops off the top. */
const MAX = 3;
const life = (t: Shown) => (t.kind === "error" ? 8000 : t.offer || t.show ? 6000 : 3500);

/** The toasts at the bottom of a window (RareUI's stacked toast, D113): `notify` adds one, `progress`
 *  a long step's (with a bar when its share done is known), `clear` drops a long step's, `view` renders
 *  them. Up to three stack, the newest in front with the older ones' edges above it; hovering fans
 *  them out in hard frames. A long step's toast turns into its result in place.
 *  A toast with an undo also goes on the window's history, so ⌘Z takes back a run of steps and
 *  ⇧⌘Z does them again, each naming what it did; each toast's own Undo takes back its own step.
 *  Shared by the app, the quick quiz and the phone. */
export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  /** A quiet step (a highlight saved, its note) shows no toast, but VoiceOver still hears it (Codex sweep 3, a11y).
   *  The same words twice in a row get a space more, or the live region wouldn't change and stays silent. */
  const [said, setSaid] = useState("");
  const list = useRef<Toast[]>([]);
  const timers = useRef(new Map<number, number>());
  const sinking = useRef(new Map<number, Animation>());
  const held = useRef(false);
  const next = useRef(0);
  /** An undo or redo whose write failed: its toast turns into why, and the step stays where it was. */
  const failed = useRef<(step: Step, e: unknown, what: "undo" | "redo") => void>(() => {});
  /** One step taken back out of order (a toast's Undo, a screen's own Undo button). */
  const takeBack = useRef<(step: Step) => void>(() => {});
  const history = useRef(new History((step, e, what) => failed.current(step, e, what), stepLanded));

  const commit = useCallback((ts: Toast[]) => {
    for (const id of timers.current.keys()) if (!ts.some((t) => t.id === id)) (clearTimeout(timers.current.get(id)), timers.current.delete(id));
    list.current = ts;
    setToasts(ts);
  }, []);
  const drop = useCallback((id: number) => commit(list.current.filter((t) => t.id !== id)), [commit]);
  /** Its time is up: it sinks away as it came, then goes. One he presses goes at once. */
  const sink = useCallback((id: number) => {
    const el = document.querySelector<HTMLElement>(`.toast[data-id="${id}"]`);
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return drop(id);
    const away = el.animate({ opacity: 0, translate: "0 12px" }, { duration: motionMs("--t-2", 150), easing: "ease-out", fill: "forwards" });
    sinking.current.set(id, away);
    away.onfinish = () => (sinking.current.delete(id), drop(id));
  }, [drop]);
  const arm = useCallback(
    (t: Toast, ms = life(t)) => {
      clearTimeout(timers.current.get(t.id));
      timers.current.delete(t.id);
      // Held, or given new words, while it sank: it comes back up and its time starts over.
      sinking.current.get(t.id)?.cancel();
      sinking.current.delete(t.id);
      if (t.kind !== "progress" && !t.stay && !held.current) timers.current.set(t.id, window.setTimeout(() => sink(t.id), ms));
    },
    [sink],
  );
  /** Puts a toast in place of the one `over` picks (by default a long step's still running), or on top. */
  const show = useCallback(
    (t: Shown, over: (x: Toast) => boolean = (x) => x.kind === "progress" && !x.slot) => {
      const ts = list.current;
      const i = ts.findIndex(over);
      let item: Toast;
      if (i >= 0) {
        const was = ts[i]!;
        item = { ...t, id: was.id, settled: was.kind === "progress" && t.kind !== "progress" ? (t.kind === "error" ? "bad" : "ok") : was.settled };
        commit(ts.map((x, j) => (j === i ? item : x)));
      } else {
        item = { ...t, id: ++next.current };
        // The oldest drops off, but never one that stays, nor a long step still running (an audiobook heard for
        // minutes would lose its only status to three quick changes).
        const all = [...ts, item];
        while (all.length > MAX) all.splice(Math.max(0, all.findIndex((x) => !x.stay && x.kind !== "progress")), 1);
        commit(all);
      }
      arm(item);
    },
    [commit, arm],
  );
  const notify: Notify = useCallback(
    (message, kind = "info", undo, redo, go, stay, slot) => {
      const step = undo && { message, undo, redo };
      if (step) {
        // What he typed in a note still open goes on the history first, as its own step under this one: left to
        // the note's close, "Edited the note" landed on top of an Archive made after it, and ⌘Z took the words
        // and left the source archived (real-use round 5; a deleted skill's note, round 4). The note's own step
        // comes through here too, and finds nothing more to settle.
        void settleOpenNotes();
        stepMade(step);
        history.current.push(step);
        // Hide a displaced Redo while the new step saves. A failed write can give it back.
        if (list.current.some((x) => x.offer === "redo")) commit([...list.current]);
      }
      // On the iPhone a change that worked says nothing (Tyler 2026-12-01, D398): a shake or a
      // three-finger swipe takes it back, as in Mail and Notes, and a toast after every move was more noise than
      // it was worth. One that offers a way on (Show), says a failure, or says what he can't see (`made`) still
      // shows, with no Undo button: the gestures are the one way back there.
      const as = kind === "made" ? "info" : PHONE && step && kind === "info" && !go ? "quiet" : kind;
      // A slot's new toast goes in front, in place of its last one; the slot's long step still running turns into
      // its result in place, as an add's does. A quiet one lets the slot's toast go (a save that failed has since landed).
      if (slot) commit(list.current.filter((x) => x.slot !== slot || (as !== "quiet" && x.kind === "progress")));
      // A slot's toast never takes the place of another step's running one (rehearsal 2026-11-15).
      const announce = () => setSaid((was) => (was === message ? `${message}\u00a0` : message));
      if (as === "quiet") announce();
      else if (as !== "pending") show({ message, kind: as, offer: step && !PHONE ? "undo" : undefined, step, show: go, stay: stay && !!go, slot }, slot ? (x) => x.slot === slot : undefined);
      const forget = () => {
        if (!step) return;
        history.current.forget(step);
        const t = list.current.find((x) => x.step === step);
        if (t) commit(list.current.map((x) => (x === t ? { ...x, offer: undefined, step: undefined } : x)));
        else if (list.current.some((x) => x.offer === "redo")) commit([...list.current]);
      };
      const hold = (write: Promise<unknown>) => {
        if (!step) return;
        history.current.hold(step, write);
        write.then(() => {
          if (as === "pending" && history.current.holds(step)) announce();
        }, forget);
      };
      // Finish puts its step on the history at the write, but shows it only after the panel closes.
      const reveal = (message: string) => {
        if (step && !PHONE) show({ message, kind: "info", offer: "undo", step }, (t) => t.step === step);
      };
      return Object.assign(forget, { undo: () => void (step && takeBack.current(step)), hold, show: reveal, live: () => !!step && history.current.holds(step) });
    },
    [show, commit],
  );
  /** A long step's toast. `slot`: a step of its own that runs beside an add (an audiobook heard for minutes), so
   *  neither takes the other's toast; `notify` with the same slot turns it into its result. */
  const progress: Progress = useCallback((message, done, cancel, detail, slot) => show({ message, detail, kind: "progress", done, cancel, slot }, (x) => x.kind === "progress" && x.slot === slot), [show]);
  // Retry only the work that follows a saved change. Its toast is independent
  // of the receipt and never takes a step on the Undo history.
  useEffect(() => {
    const report = ({ job, card, message }: BackgroundFailure) => {
      const daily = job === "catch-up";
      const slot = card ? `remix-${card}` : job;
      const warn = (why: string) => notify(why, "error", undefined, undefined, retry, true, slot);
      async function retry() {
        progress(daily ? "Starting the daily catch-up…" : "Preparing new exercise versions…", undefined, undefined, undefined, slot);
        try {
          const result = daily
            ? await ore<BackgroundRetry>("catch-up", "--background")
            : await ore<BackgroundRetry>("remix", card ?? "--pending", "--background");
          const started = daily ? "Started the daily catch-up" : "Started preparing new exercise versions";
          const skipped = daily ? "No catch-up due" : "No new exercise versions needed";
          notify(result.started ? started : skipped, "info", undefined, undefined, undefined, false, slot);
        } catch (e) { warn(errorText(e)); }
      }
      warn(message);
    };
    backgroundFailed.add(report);
    return () => { backgroundFailed.delete(report); };
  }, [notify, progress]);
  // Only the requested progress toast. A default clear ends an add, leaving other jobs alone.
  const clear = useCallback((slot?: string) => commit(list.current.filter((t) => t.kind !== "progress" || t.slot !== slot)), [commit]);
  /** The toasts stay while the pointer or focus is on them, then give him a few seconds more. */
  const hold = () => {
    held.current = true;
    for (const t of list.current) arm(t);
  };
  const release = () => {
    held.current = false;
    for (const t of list.current) arm(t, 3000);
  };
  /** A step's toast turns into what ⌘Z or ⇧⌘Z did, brought to the front: a run of ⌘Z otherwise
   *  rewrites a toast behind the front one, which still names the step before. */
  const again = useCallback(
    (t: Shown, step: Step) => {
      const ts = list.current;
      const i = ts.findIndex((x) => x.step === step);
      if (i >= 0 && i < ts.length - 1) commit([...ts.slice(0, i), ...ts.slice(i + 1), ts[i]!]);
      show(t, (x) => x.step === step);
    },
    [show, commit],
  );
  const undone = useCallback((step: Step) => again({ message: `Undone: ${step.message}`, kind: "info", offer: step.redo && !PHONE ? "redo" : undefined, step }, step), [again]);
  // On the iPhone a change done again is as quiet as it was the first time (D398, real-use round 20): heard, not shown.
  const redone = useCallback((step: Step) => (PHONE ? (commit(list.current.filter((x) => x.step !== step)), setSaid((was) => (was === step.message ? `${step.message}\u00a0` : step.message))) : again({ message: step.message, kind: "info", offer: "undo", step }, step)), [again, commit]);
  failed.current = (step, e, what) => again({ message: `Couldn’t ${what} “${step.message}”: ${errorText(e)}`, kind: "error" }, step);
  // A change asked for just now may still be writing, its step not yet on the history: ⌘Z (the shake, the swipe)
  // waits for the calls out, then takes back the newest step, which is then that change.
  // Undo and redo run in the order asked, each after any change still out: at once when nothing is.
  const queue = useRef<Promise<void> | null>(null);
  const inTurn = (f: () => void) => {
    if (!queue.current && !callsOut()) return f();
    // A change still being written after half a minute: ⌘Z waits no longer, and says so rather than take back the
    // step before it.
    const p: Promise<void> = (queue.current ?? Promise.resolve()).then(() => callsSettled()).then((ok) => (ok ? f() : void notify("Still saving the last change. Try again in a moment.", "info"))).catch(() => {}).finally(() => {
      if (queue.current === p) queue.current = null;
    });
    queue.current = p;
  };
  const undo = useCallback(() => inTurn(() => {
    const step = history.current.undo();
    if (step) undone(step);
  }), [undone]);
  const redo = useCallback(() => inTurn(() => {
    const step = history.current.redo();
    if (step) redone(step);
  }), [redone]);
  const undoOne = (step?: Step) => (step && history.current.take(step) ? undone(step) : undo());
  takeBack.current = (step) => void (history.current.take(step) && undone(step));
  const redoOne = (step?: Step) => (step && history.current.again(step) ? redone(step) : redo());

  // ⌘Z and ⇧⌘Z walk the history; the note editor, and a text field he has typed in since the newest
  // step, keep them for their own text (`ownsUndo`).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.isContentEditable || ownsUndo(t)) return;
      // A change still being written counts as a step to come, except in a text field with nothing on the history
      // yet: there ⌘Z stays the field's own.
      const field = t.tagName === "INPUT" || t.tagName === "TEXTAREA";
      const coming = !field && (callsOut() || !!queue.current);
      if (is(e, "undo") && (history.current.canUndo || coming)) {
        e.preventDefault();
        undo();
      } else if (is(e, "redo") && (history.current.canRedo || coming)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  useEffect(() => () => timers.current.forEach((id) => clearTimeout(id)), []);

  // Collapsed, each older toast sits 6 px above the one in front; fanned, a full height and a gap.
  const box = useRef<HTMLDivElement>(null);
  const [fanned, setFanned] = useState(false);
  useLayoutEffect(() => {
    const els = [...(box.current?.querySelectorAll<HTMLElement>(":scope > .toast") ?? [])];
    const front = els.at(-1);
    if (!front) return;
    // Collapsed, an older toast takes the front one's height, so only its top edge shows.
    for (const el of els) el.style.height = fanned || el === front ? "" : `${front.offsetHeight}px`;
    let y = 0;
    for (let i = els.length - 1; i >= 0; i--) {
      const el = els[i]!;
      el.style.transform = el === front ? "" : `translateY(${-y}px)`;
      y += fanned ? el.offsetHeight + 8 : 6;
    }
  });

  // On the iPhone a toast is swiped away, down or to a side, as an iOS banner is (D317): one over the
  // row he wants need not be waited out or closed by its small ×. It follows the finger; let go past 48pt (or with
  // a flick) it leaves, otherwise it comes back. A wait's toast stays: swiping it away would hide work still going.
  useEffect(() => {
    const el = box.current;
    if (!PHONE || !el) return;
    let toast: HTMLElement | null = null, x0 = 0, y0 = 0, t0 = 0, dx = 0, dy = 0, axis: "x" | "y" | null = null;
    const start = (e: TouchEvent) => {
      toast = e.touches.length === 1 ? (e.target as HTMLElement).closest<HTMLElement>(".toast:not([data-kind='progress'])") : null;
      [x0, y0, t0, dx, dy, axis] = [e.touches[0]!.clientX, e.touches[0]!.clientY, e.timeStamp, 0, 0, null];
    };
    const move = (e: TouchEvent) => {
      if (!toast) return;
      [dx, dy] = [e.touches[0]!.clientX - x0, Math.max(0, e.touches[0]!.clientY - y0)];
      if (!axis) {
        if (Math.max(Math.abs(dx), dy) < 8) return;
        axis = Math.abs(dx) > dy ? "x" : "y";
        hold(); // it does not time out under the finger
      }
      // Taken from the page: no scroll under it, and no click on the lift (its own button, the row below).
      if (e.cancelable) e.preventDefault();
      toast.style.transition = "none";
      toast.style.translate = axis === "x" ? `${dx}px 0` : `0 ${dy}px`;
    };
    const end = (e: TouchEvent) => {
      const [it, d] = [toast, axis === "x" ? dx : dy];
      toast = null;
      if (!it || !axis) return;
      const go = e.type === "touchend" && (Math.abs(d) > 48 || Math.abs(d) / Math.max(1, e.timeStamp - t0) > 0.5);
      release();
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      it.style.transition = still ? "none" : "translate var(--t-3) var(--ease-out), opacity var(--t-3) linear";
      it.style.translate = !go ? "" : axis === "x" ? `${Math.sign(d) * innerWidth}px 0` : "0 160px";
      if (go) it.style.opacity = "0";
      // What he swiped away, by its words: a toast is rewritten in place (an undo that failed), and that news stays.
      const said = it.textContent;
      setTimeout(() => {
        const gone = go && it.isConnected && it.textContent === said;
        Object.assign(it.style, { transition: "", translate: "", opacity: "" });
        if (gone) drop(Number(it.dataset.id));
      }, still ? 0 : 200);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [drop]); // eslint-disable-line react-hooks/exhaustive-deps

  // A wheel or two-finger scroll over a toast scrolls what is under it (F944): the toasts sit outside every pane, so
  // the scroll went to the window, which never scrolls, and the text stayed put while the pointer rested there.
  // The toasts still take the pointer, so their buttons click and a hover holds them.
  useEffect(() => {
    const el = box.current;
    if (PHONE || !el) return;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // a pinch
      const under = document.elementsFromPoint(e.clientX, e.clientY).find((x) => !el.contains(x));
      const s = under && scrollerAt(under, e.deltaY ? "y" : "x");
      if (!s) return;
      e.preventDefault();
      const by = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? s.clientHeight : 1;
      s.scrollBy({ left: e.deltaX * by, top: e.deltaY * by });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  // Above the Reader's Back to where you were chip while it is up (Reader.tsx says when): the box is marked only
  // while it holds a toast. Marked whenever the chip came, the empty box was styled again at the chip's first frame,
  // and its :has() rules (styles.css) each search the whole page: a scroll of a 6 MB book stalled on the iPhone
  // (F961).
  const chipUp = useRef(false);
  const overChip = () => box.current?.toggleAttribute("data-over-chip", chipUp.current && !!box.current.querySelector(".toast"));
  useEffect(() => {
    const on = (e: Event) => ((chipUp.current = (e as CustomEvent<boolean>).detail), void overChip());
    window.addEventListener("ore:way-back", on);
    return () => window.removeEventListener("ore:way-back", on);
  }, []);
  // Review's ending tells where its foot is (Review.tsx): a toast at or below it stands just above it,
  // so Done takes the press. Measured, since the foot sits wherever the ending's own length puts it.
  const foot = useRef<{ top: number; bottom: number } | null>(null);
  const overFoot = () => {
    const b = box.current;
    if (!b) return;
    b.style.removeProperty("bottom");
    const f = foot.current;
    if (!f || !b.querySelector(".toast")) return;
    // Above it even when there is room below: a stack fans upward under the pointer, over Done from below it too.
    if (b.getBoundingClientRect().bottom > f.top - 8) b.style.bottom = `${window.innerHeight - f.top + 8}px`;
  };
  useEffect(() => {
    const on = (e: Event) => ((foot.current = (e as CustomEvent<{ top: number; bottom: number } | null>).detail), overFoot());
    window.addEventListener("ore:end-foot", on);
    return () => window.removeEventListener("ore:end-foot", on);
  }, []);
  useLayoutEffect(() => (overChip(), overFoot()), [toasts.length]);

  // Always mounted, even empty, so VoiceOver reads each toast as it comes: a live region that appears with its words often
  // stays silent. An error is an alert: the nearest live region decides, so it is read once, at once.
  const view = (
    <div
      ref={box}
      aria-live="polite"
      className={`toasts${fanned ? " fan" : ""}`}
      onMouseEnter={PHONE ? undefined : () => (setFanned(true), hold())}
      onMouseLeave={PHONE ? undefined : () => (setFanned(false), release())}
      onFocus={PHONE ? undefined : hold}
      onBlur={PHONE ? undefined : release}
    >
      <span className="sr-only">{said}</span>
      {toasts.map((t) => (
        <div key={t.id} className="toast" data-id={t.id} data-kind={t.kind} role={t.kind === "error" ? "alert" : undefined}>
          {t.kind === "progress" ? <Spinner /> : t.settled && (t.settled === "ok" ? <Check className="toast-mark ok" /> : <X className="toast-mark bad" />)}
          <span className="toast-body">
            <span className={t.done === undefined ? "toast-msg" : "toast-text"}>{t.message}</span>
            {t.detail && <span className="toast-detail">{t.detail}</span>}
            {t.done !== undefined && (
              <span className="toast-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(t.done * 100)}>
                <span style={{ transform: `scaleX(${t.done})` }} />
              </span>
            )}
          </span>
          {t.kind === "progress" && t.cancel && (
            <button
              className="toast-undo quiet"
              onClick={() => {
                t.cancel?.();
                drop(t.id);
              }}
            >
              Cancel
            </button>
          )}
          {t.show && (
            <button
              className="toast-undo"
              onClick={() => {
                t.show?.();
                drop(t.id);
              }}
            >
              {t.kind === "error" ? "Try again" : "Show"}
            </button>
          )}
          {t.stay && (
            <Hint text="Dismiss">
              <button className="icon-btn toast-x" aria-label="Dismiss" onClick={() => drop(t.id)}>
                <X size={12} aria-hidden="true" />
              </button>
            </Hint>
          )}
          {t.offer === "undo" && (
            <Hint text="Undo" keys="undo">
              <button className="toast-undo" onClick={() => undoOne(t.step)}>
                Undo
              </button>
            </Hint>
          )}
          {t.offer === "redo" && t.step && history.current.canRepeat(t.step) && (
            <Hint text="Redo" keys="redo">
              <button className="toast-undo" onClick={() => redoOne(t.step)}>
                Redo
              </button>
            </Hint>
          )}
        </div>
      ))}
    </div>
  );
  return { notify, progress, clear, view: <>{view}<TryMoment /></>, history: history.current, undo, redo };
}

/** The nearest box around `el`, itself included, that scrolls along `axis`. */
function scrollerAt(el: Element, axis: "x" | "y"): HTMLElement | null {
  for (let x: Element | null = el; x; x = x.parentElement) {
    if (!(x instanceof HTMLElement)) continue;
    const css = getComputedStyle(x);
    const o = axis === "y" ? css.overflowY : css.overflowX;
    const room = axis === "y" ? x.scrollHeight > x.clientHeight : x.scrollWidth > x.clientWidth;
    if (room && (o === "auto" || o === "scroll" || x === document.scrollingElement)) return x;
  }
  return null;
}
