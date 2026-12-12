// One touch on the phone is a tap, a hold or a swipe: decided here, once, so the three never overlap.

export type Drag = {
  accept: (t: { clientX: number; clientY: number }) => boolean;
  begin?: (dx: number) => boolean | void;
  move: (dx: number) => void;
  end: (dx: number, flick: number, cancelled: boolean) => void;
  /** A still touch for HOLD_MS (iOS's context menu): the touch is spent, so it can't also swipe. */
  hold?: (x: number, y: number) => void;
};

export const HOLD_MS = 500;

/** A one-finger horizontal drag on `el`. `accept` decides at touch down; a touch that turns vertical first is left
 *  to scrolling. `begin` runs when it locks horizontal, and can refuse it. A cancelled touch (a notification, the
 *  app switcher) calls `end` with `cancelled`: springs back, never commits. Returns the cleanup. */
export function trackDrag(el: EventTarget, drag: () => Drag): () => void {
  let x0 = 0, y0 = 0, t0 = 0, dx = 0, state: "idle" | "maybe" | "drag" = "idle";
  let timer: ReturnType<typeof setTimeout> | undefined;
  const page = (el as Node).ownerDocument;
  const interrupt = (e: Event) => finish(e, true);
  const stopHold = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const finish = (e: Event, cancelled: boolean) => {
    page?.removeEventListener("visibilitychange", interrupt);
    stopHold();
    const swiping = state === "drag";
    state = "idle";
    if (swiping) drag().end(dx, dx / Math.max(1, e.timeStamp - t0), cancelled);
  };
  const start = (e: TouchEvent) => {
    if (state !== "idle" || e.touches.length !== 1) finish(e, true);
    if (e.touches.length !== 1) return;
    const t = e.touches[0]!;
    if (!drag().accept(t)) return;
    [x0, y0, t0, dx, state] = [t.clientX, t.clientY, e.timeStamp, 0, "maybe"];
    page?.addEventListener("visibilitychange", interrupt);
    if (drag().hold)
      timer = setTimeout(() => {
        page?.removeEventListener("visibilitychange", interrupt);
        timer = undefined;
        state = "idle";
        drag().hold?.(x0, y0);
      }, HOLD_MS);
  };
  const move = (e: TouchEvent) => {
    if (state === "idle") return;
    // A second finger outside the row gives it no touchstart. Its first clue can be a move or the lift.
    if (e.touches.length !== 1) return finish(e, true);
    const t = e.touches[0]!;
    dx = t.clientX - x0;
    const dy = t.clientY - y0;
    if (Math.hypot(dx, dy) >= 10) stopHold();
    if (state === "maybe") {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (state = "idle");
      if (Math.abs(dx) < 10) return;
      if (drag().begin?.(dx) === false) return void (state = "idle");
      state = "drag";
    }
    e.preventDefault();
    drag().move(dx);
  };
  const end = (e: TouchEvent) => finish(e, e.type === "touchcancel" || e.touches.length > 0);
  const on = (type: string, fn: (e: TouchEvent) => void, passive: boolean) => {
    el.addEventListener(type, fn as EventListener, { passive });
    return () => el.removeEventListener(type, fn as EventListener);
  };
  const off = [on("touchstart", start, true), on("touchmove", move, false), on("touchend", end, true), on("touchcancel", end, true)];
  return () => {
    stopHold();
    page?.removeEventListener("visibilitychange", interrupt);
    off.forEach((f) => f());
  };
}
