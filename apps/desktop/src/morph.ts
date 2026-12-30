import { flushSync } from "react-dom";
import { motionMs } from "./glide";

const PANES = ".app > .sidebar:not([hidden]), .app > .tutor, .mynotes";
/** What holds its own place in the window while the page moves. */
const PINNED = ".panel-toggle, .radio-orb, .tutor-bubble, .main-tools";
let settle: (() => void) | null = null;

const card = () => document.querySelector<HTMLElement>(".main > .reader > .reader-pane, .main:not(:has(> .reader > .reader-pane))");
/** The parts of the page that move: a part holding a pinned button would carry it along, so its own parts do. */
const parts = (el: Element): Element[] => [...el.children].flatMap((c) => (c.matches(PINNED) ? [] : c.querySelector(PINNED) ? parts(c) : [c]));

function pictureOf(pane: HTMLElement) {
  const el = pane.cloneNode(true) as HTMLElement;
  el.setAttribute("aria-hidden", "true");
  // A departing pane replaces its unmounted original. Keep local SVG masks so the miner keeps his face.
  for (const x of el.querySelectorAll("[id]:not(mask)")) x.removeAttribute("id");
  const tops = [pane, ...pane.querySelectorAll("*")].map((x) => x.scrollTop);
  return { el, scroll: () => [el, ...el.querySelectorAll("*")].forEach((x, i) => tops[i] && (x.scrollTop = tops[i]!)) };
}

/** Docking changes the height as well as the width. Move the empty surface between the two
 * rectangles, the tools with its top corners and the conversation with the typing field. No
 * scaling of type, second input, or reflow of the chat on every frame. */
function fitTutor(el: HTMLElement, before: DOMRect, timing: KeyframeAnimationOptions, moves: Animation[]) {
  const after = el.getBoundingClientRect();
  const surface = document.createElement("div");
  surface.className = "tutor-surface";
  surface.setAttribute("aria-hidden", "true");
  el.dataset.fitting = "";
  el.prepend(surface);
  const bounds = (r: DOMRect, floating: boolean) => ({
    left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px",
    borderRadius: floating ? "12px" : "0px",
    backgroundColor: floating ? "var(--bg-raised)" : "var(--bg-side)",
    boxShadow: floating ? "var(--float)" : "none",
  });
  const floating = el.matches(".float");
  moves.push(surface.animate([bounds(before, !floating), bounds(after, floating)], timing));
  const left = before.left - after.left, right = before.right - after.right;
  const top = before.top - after.top, bottom = before.bottom - after.bottom;
  for (const part of el.querySelectorAll(".tutor-name, .tutor-head, .tutor-turns, .tutor-foot")) {
    const header = part.matches(".tutor-name, .tutor-head");
    const x = part.matches(".tutor-name") ? left : header ? right : (left + right) / 2;
    const from: Keyframe = { translate: x + "px " + (header ? top : bottom) + "px" };
    const to: Keyframe = { translate: "0px 0px" };
    // The @ picker extends above the field, and must still take a click during the move.
    if (!header && !part.querySelector(".tutor-mention")) {
      const crop = Math.max(0, (after.width - before.width) / 2);
      const above = part.matches(".tutor-turns") ? Math.max(0, after.height - before.height) : 0;
      from.clipPath = `inset(${above}px ${crop}px 0)`;
      to.clipPath = "inset(0px 0px 0px)";
    }
    moves.push(part.animate([from, to], timing));
  }
  return () => { surface.remove(); delete el.dataset.fitting; };
}

/** Whether a slide is under way. */
export const morphing = () => document.documentElement.hasAttribute("data-morph");
/** Ends a slide still under way, so what opens next starts from where things stand. */
export const settleMorph = () => settle?.();

/** A side pane opens or closes (the sidebar, the Reader's panel, the tutor): the pane slides in from its edge or off
 *  it, and the page glides to its new width beside it. The change itself lands at once, laid out one time, so a click
 *  or a key while it moves does what it always does, and a key ends the slide. The sidebar, only hidden when it
 *  closes, slides away itself; a pane that is gone does so as a picture of itself. Either is inert.
 *  From the keyboard and under Reduce Motion nothing moves (DESIGN.md "Motion"). */
export function morph(change: () => void) {
  settle?.();
  const root = document.documentElement;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (root.hasAttribute("data-keys") || root.classList.contains("phone") || motion.matches) return change();
  const page = card();
  const was = page?.getBoundingClientRect();
  const tools = page?.querySelector(".reader-tools");
  const right = tools?.getBoundingClientRect().right;
  const open = new Map([...document.querySelectorAll<HTMLElement>(PANES)].map((el) => [el, { box: el.getBoundingClientRect(), floating: el.matches(".float"), home: el.parentElement!, top: el.scrollTop, picture: el.matches(".sidebar") ? null : pictureOf(el) }]));
  /** Floated out by the pointer, the sidebar is already in view where it docks, and let go it sinks back the way it came. */
  const floated = !!document.querySelector(".app > .sidebar.peek");
  flushSync(change);
  root.dataset.morph = "";

  const timing = { duration: motionMs("--t-4", 300), easing: getComputedStyle(root).getPropertyValue("--ease-out").trim() || "ease-out" };
  const moves: Animation[] = [];
  const undo: (() => void)[] = [];
  const now = new Set(document.querySelectorAll<HTMLElement>(PANES));
  /** Off the edge the pane sits on; the floating tutor shrinks to the mole it came from. */
  const away = (el: Element, box: DOMRect): Keyframe =>
    el.matches(".float") ? { opacity: 0, transform: "scale(0.96)", transformOrigin: "100% 100%" } : floated && el.matches(".sidebar") ? { opacity: 0, transform: "translateX(-24px)" } : { transform: `translateX(${el.matches(".sidebar") ? -box.right : innerWidth - box.left}px)` };
  const rest: Keyframe = { opacity: 1, transform: "none" };

  for (const el of now) if (!open.has(el)) moves.push(el.animate([away(el, el.getBoundingClientRect()), rest], timing));
  for (const [el, { box, home, top, picture, floating }] of open) {
    if (now.has(el) && el.matches(".tutor") && floating !== el.matches(".float")) {
      undo.push(fitTutor(el, box, timing, moves));
    }
    if (now.has(el) || (!picture && !el.isConnected)) continue;
    const leaving = picture?.el ?? el;
    if (picture) home.append(leaving);
    leaving.inert = true;
    leaving.dataset.leaving = floated && el.matches(".sidebar") ? "float" : "";
    const place = { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` };
    Object.assign(leaving.style, place);
    if (picture) picture.scroll();
    else leaving.scrollTop = top;
    moves.push(leaving.animate([rest, away(el, box)], { ...timing, fill: "forwards" }));
    undo.push(() => {
      if (picture) return leaving.remove();
      leaving.inert = false;
      delete leaving.dataset.leaving;
      for (const p of Object.keys(place)) leaving.style.removeProperty(p);
    });
  }

  const end = page?.isConnected ? page.getBoundingClientRect() : null;
  if (page && was && end && (was.left !== end.left || was.width !== end.width)) {
    // The card is drawn by a plain sheet that widens or narrows; the page's words only slide, so they never stretch.
    const look = getComputedStyle(page);
    const sheet = document.createElement("div");
    sheet.className = "morph-sheet";
    sheet.setAttribute("aria-hidden", "true");
    Object.assign(sheet.style, { top: `${end.top}px`, height: `${end.height}px`, background: look.background, borderRadius: look.borderRadius, boxShadow: look.boxShadow });
    document.querySelector(".app")!.prepend(sheet);
    const px = (r: DOMRect) => ({ left: `${r.left}px`, width: `${r.width}px` });
    moves.push(sheet.animate([px(was), px(end)], { ...timing, fill: "forwards" }));
    page.dataset.morph = "";
    const by = was.left + was.width / 2 - (end.left + end.width / 2);
    for (const el of parts(page)) {
      // The Reader's tools follow their right edge, including the inset beside the panel toggle.
      const dx = el === tools && right !== undefined ? right - el.getBoundingClientRect().right : by;
      if (dx) moves.push(el.animate([{ translate: `${dx}px 0` }, { translate: "0 0" }], timing));
    }
    undo.push(() => (sheet.remove(), delete page.dataset.morph));
  }
  const resize = (event: PointerEvent) => {
    if (event.target instanceof Element && event.target.closest(".divider")) done();
  };
  const done = () => {
    if (settle !== done) return;
    settle = null;
    removeEventListener("keydown", done, true);
    removeEventListener("pointerdown", resize, true);
    motion.removeEventListener("change", done);
    delete root.dataset.morph;
    for (const m of moves) m.cancel();
    for (const f of undo) f();
  };
  settle = done;
  addEventListener("keydown", done, true);
  addEventListener("pointerdown", resize, true);
  motion.addEventListener("change", done);
  // Laying the page out at its new width can take longer than the whole slide: it starts from the first frame he sees.
  for (const m of moves) m.pause();
  requestAnimationFrame(() => requestAnimationFrame(() => settle === done && moves.forEach((m) => m.play())));
  // Pressed again before it lands, the first is settled at once and the next starts from there.
  void Promise.allSettled(moves.map((m) => m.finished)).then(done);
}
