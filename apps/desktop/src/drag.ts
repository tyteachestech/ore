import { PointerSensor, type CollisionDetection, type PointerSensorOptions, type PointerSensorProps } from "@dnd-kit/core";
import type { PointerEvent } from "react";
import { flushSync } from "react-dom";

/** A row that drags, except from what sits on it: a press on a `data-no-drag` control, or in a popover
 *  opened from the row (a portal, but its presses still bubble up the React tree to the row). The press must
 *  still reach the document, so a control never stops it to keep the row still: that leaves popovers open. */
export class RowSensor extends PointerSensor {
  static activators = [
    {
      eventName: "onPointerDown" as const,
      handler: (e: PointerEvent, options: PointerSensorOptions) => {
        const at = e.target as Element;
        const control = at.closest("[data-no-drag]");
        if (!e.currentTarget.contains(at) || (control && e.currentTarget.contains(control))) return false;
        return PointerSensor.activators[0]!.handler(e, options);
      },
    },
  ];

  /** Where he lets go is where it lands: the drag's start and where he let go are drawn before the drop is read. On
   *  a busy Mac, or let go quickly, the drop was read from an earlier move, and the row went back; a flick over before
   *  its start was drawn was never dropped, nor given up with Esc, and its title stayed beside the pointer. */
  constructor(props: PointerSensorProps) {
    let began = false;
    super({
      ...props,
      onStart: (at) => (flushSync(() => props.onStart(at)), (began = true)),
      onEnd: () => {
        // Twice: dnd-kit finds the row under the pointer with the first, and reads it for the drop with the second.
        if (began) for (let i = 0; i < 2; i++) flushSync(() => props.onMove(pointer!));
        props.onEnd();
      },
    });
  }
}

/** Where the pointer is, kept as it moves and as it lets go. A drag's own count of how far it moved also takes in
 *  how far the list scrolled under it (a long list scrolls as the pointer nears its edge), so where it began plus
 *  that count is not the pointer once the list has scrolled: the drop missed the skill under it and the carried
 *  title sat above the hand (real-use round 5). */
export let pointer: { x: number; y: number } | undefined;
if (typeof window !== "undefined") for (const t of ["pointermove", "pointerup"] as const) window.addEventListener(t, (e) => void (pointer = { x: e.clientX, y: e.clientY }), true);
/** While a button or finger is down: settles once it is up and its click has been handled. */
let press: Promise<void> | undefined;
if (typeof window !== "undefined") window.addEventListener("pointerdown", () => {
  press ??= new Promise((ok) => {
    const ends = ["pointerup", "pointercancel", "pointermove", "blur"] as const;
    const up = (e: Event) => {
      // The window's own blur (he left the app mid-press), not that of the control he was on before.
      if (e.type === "blur" && e.target !== window) return;
      // A move with nothing down: macOS kept the pointer-up to itself (the window was dragged by its top).
      if (e.type === "pointermove" && (e as MouseEvent).buttons) return;
      for (const t of ends) window.removeEventListener(t, up, true);
      // The click comes just after; on the iPhone a moment later.
      setTimeout(() => (press = undefined, ok()), 50);
    };
    for (const t of ends) window.addEventListener(t, up, true);
  });
}, true);
/** Waits out a press under way, for an answer that would move what he is pressing: let go over what came in its place,
 *  the press did that instead. */
export const letGo = (): Promise<void> | undefined => press;
/** Draws such an answer at once: drawn a moment later, as React would, a press begun in between was moved after all. */
export const drawNow = (change: () => void) => flushSync(change);
/** The sidebar skill under the pointer (`data-drop-skill`): where a dragged source would be filed. */
export const skillUnder = (): string | null => (pointer && document.elementFromPoint(pointer.x, pointer.y)?.closest<HTMLElement>("[data-drop-skill]")?.dataset.dropSkill) || null;

/** A sortable list's drop target, only while the pointer is over the list: let go anywhere else (the page beside
 *  the sidebar) and there is none, so the drag cancels instead of landing on the nearest row (Codex sweep 5). A
 *  drag from the keyboard has no pointer and goes where the arrows took it. */
export const dropWithin = (el: () => Element | null, detect: CollisionDetection): CollisionDetection => (args) => {
  const p = args.pointerCoordinates, r = el()?.getBoundingClientRect();
  if (p && (!r || p.x < r.left || p.x > r.right || p.y < r.top || p.y > r.bottom)) return [];
  return detect(args);
};

/** A drag from a handle's pointer-down (the video's edges, a side panel's divider, a note diagram's grips, a
 *  note block's or table row's handle): `move` while the button is down, then `end` once, with the pointer-up, or with null when Esc or the
 *  system cancels it (put the size back). Esc is taken here, so it never also closes the page under the drag.
 *  It listens on the window, so the drag ends cleanly even if its handle leaves the page first. */
export function resizeDrag(e: { pointerId: number; currentTarget: Element }, on: { move: (ev: globalThis.PointerEvent) => void; end: (ev: globalThis.PointerEvent | null) => void }) {
  const handle = e.currentTarget;
  handle.setPointerCapture(e.pointerId);
  const stop = (ev: globalThis.PointerEvent | null) => {
    window.removeEventListener("pointermove", on.move, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", cancel, true);
    window.removeEventListener("keydown", key, true);
    if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId);
    on.end(ev);
  };
  const up = (ev: globalThis.PointerEvent) => stop(ev);
  const cancel = () => stop(null);
  const key = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    stop(null);
  };
  window.addEventListener("pointermove", on.move, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", cancel, true);
  window.addEventListener("keydown", key, true);
}
