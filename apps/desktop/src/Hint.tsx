import * as Tooltip from "@radix-ui/react-tooltip";
import { useState, type ReactElement, type ReactNode } from "react";
import { label, useKeymap, type KeyId } from "./keys";
import { useLite } from "./Lite";
import { PHONE } from "./ore";

let tabbed = false;
if (typeof window !== "undefined") {
  window.addEventListener("keydown", (e) => (tabbed = e.key === "Tab"), true);
  window.addEventListener("pointerdown", () => (tabbed = false), true);
  // Added before any hint mounts, so it runs ahead of Radix's own scroll listener and marks the close that follows
  // (a task, not a microtask: those run between two listeners of one event).
  window.addEventListener("scroll", () => { scrolling = true; setTimeout(() => (scrolling = false)); }, true);
}
let scrolling = false;
/** Radix closes a hint when its page scrolls. A Tab onto a control at the window's edge scrolls the page to show it,
 *  so the hint Tab had just opened closed at once (F2319): a hint on the control he tabbed to stays. */
const keptThroughScroll = () => {
  const on = document.activeElement;
  return scrolling && !!on?.matches(":focus-visible") && /open/.test(on.getAttribute("data-state") ?? "");
};

/** For a hover card's trigger: opens on focus only when Tab moved it there, never on focus set by code. */
export const onlyTabbed = (e: { preventDefault: () => void }) => { if (!tabbed) e.preventDefault(); };

let at = "";
let still = false;
if (typeof window !== "undefined") window.addEventListener("pointermove", (e) => {
  const to = `${e.clientX},${e.clientY}`;
  still = to === at;
  at = to;
}, true);
/** For a hover card's trigger: opens when the pointer moves onto it, never when the page brings it under a pointer at
 *  rest (the browser sends a move then too, from the same place). */
export const onlyMoved = (e: { preventDefault: () => void }) => { if (still) e.preventDefault(); };

/** Escapes that only closed a hint: Radix marks them handled, but a hint is not a layer he sees, so the
 *  sheet under it closes on that same Esc (one press, as on a Mac). */
const hintEscapes = new WeakSet<Event>();
/** Whether something on screen already took this Esc (a menu, a field), so a sheet should not close. */
export const escTaken = (e: Event) => e.defaultPrevented && !hintEscapes.has(e);

/** Hover hint for a control, Linear-style: what it does and its shortcut, read from the keymap so a
 *  rebinding shows at once. Every control whose action has a binding uses this (AGENTS.md, UI quality
 *  bar); test/hints.test.ts fails when a binding is neither hinted nor listed as having no control. The iPhone,
 *  with no pointer to rest, never shows one. */
export function Hint({ text, keys, side = "bottom", align, alignOffset, through, off, children, ...trigger }: { text: ReactNode; keys?: KeyId | KeyId[]; side?: "top" | "bottom" | "left" | "right"; /** Where along a wide trigger (a list row) it sits: at its start, not its middle. */ align?: "start" | "center" | "end"; alignOffset?: number; /** On a row of a list: the pointer passes through it to the row it lies over, and it goes the moment the pointer leaves its own row, so it follows him down the list. */ through?: boolean; /** Shows nothing for now (what it says doesn't hold), keeping the trigger mounted. */ off?: boolean; children: ReactElement }) {
  const map = useKeymap();
  const combos = (Array.isArray(keys) ? keys : keys ? [keys] : []).map((k) => label(map[k])).filter(Boolean);
  const [open, setOpen] = useState(false);
  // A row not on screen yet can't be hovered.
  if (useLite()) return children;
  return (
    <Tooltip.Root open={off || PHONE ? false : open} onOpenChange={(o) => (o || !keptThroughScroll()) && setOpen(o)} disableHoverableContent={through}>
      {/* Opens on hover, and on focus only when Tab moved it there: focus set by code (a field
          autofocused, a panel opening) must not drop a hint over the label beside it. */}
      {/* What a wrapper hands its child (a row's right-click menu: its ref and handlers) goes on to the trigger. */}
      <Tooltip.Trigger asChild {...trigger} onFocus={onlyTabbed}>
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className={through ? "hint through" : "hint"} onEscapeKeyDown={(e) => hintEscapes.add(e)} side={side} align={align} alignOffset={alignOffset} sideOffset={6} collisionPadding={8}>
          {text}
          {combos.map((c) => (
            <kbd key={c}>{c}</kbd>
          ))}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export const HintProvider = ({ children }: { children: ReactNode }) => (
  // A hint is a label, never a thing to reach for: left hoverable, Radix kept one open while the pointer was "on its
  // way" to it, so a wide hint stayed over the next button in a row and that button's own never showed (F2204).
  <Tooltip.Provider delayDuration={400} skipDelayDuration={250} disableHoverableContent>
    {children}
  </Tooltip.Provider>
);
