import { flushSync } from "react-dom";
import { motionMs } from "./glide";

const PANES = ".app > .sidebar:not([hidden], .peek), .app > .tutor, .mynotes";
/** What holds its own place in the window while the page moves. */
const PINNED = ".panel-toggle, .skill-rail-toggle, .radio-orb, .tutor-bubble, .main-tools";
let settle: (() => void) | null = null;

const card = () => document.querySelector<HTMLElement>(".main > .reader > .reader-pane, .main:not(:has(> .reader > .reader-pane))");
/** The parts of the page that move: a part holding a pinned button would carry it along, so its own parts do. */
const parts = (el: Element): Element[] => [...el.children].flatMap((c) => (c.matches(PINNED) ? [] : c.querySelector(PINNED) ? parts(c) : [c]));

function pictureOf(pane: HTMLElement) {
  const el = pane.cloneNode(true) as HTMLElement;
  el.inert = true;
  el.setAttribute("aria-hidden", "true");
  el.dataset.leaving = "";
  for (const x of el.querySelectorAll("[id]")) x.removeAttribute("id");
  const tops = [pane, ...pane.querySelectorAll("*")].map((x) => x.scrollTop);
  return { el, scroll: () => [el, ...el.querySelectorAll("*")].forEach((x, i) => tops[i] && (x.scrollTop = tops[i]!)) };
}

/** A side pane opens or closes (the sidebar, the Reader's panel, the tutor): the pane slides in from its edge or off
 *  it, and the page glides to its new width beside it. The change itself lands at once, laid out one time, so a click
 *  or a key while it moves does what it always does. A pane that closed slides away as a picture of itself, inert.
 *  From the keyboard and under Reduce Motion nothing moves (DESIGN.md "Motion"). */
export function morph(change: () => void) {
  settle?.();
  const root = document.documentElement;
  if (root.hasAttribute("data-keys") || root.classList.contains("phone") || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  const page = card();
  const was = page?.getBoundingClientRect();
  const open = new Map([...document.querySelectorAll<HTMLElement>(PANES)].map((el) => [el, { box: el.getBoundingClientRect(), home: el.parentElement!, picture: pictureOf(el) }]));
  /** Floated out by the pointer, the sidebar is already in view where it docks. */
  const floated = !!document.querySelector(".app > .sidebar.peek");
  flushSync(change);
  root.dataset.morph = "";

  const timing = { duration: motionMs("--t-4", 300), easing: getComputedStyle(root).getPropertyValue("--ease-out").trim() || "ease-out" };
  const moves: Animation[] = [];
  const undo: (() => void)[] = [];
  const now = new Set(document.querySelectorAll<HTMLElement>(PANES));
  /** Off the edge the pane sits on; the floating tutor shrinks to the mole it came from. */
  const away = (el: Element, box: DOMRect): Keyframe =>
    el.matches(".float") ? { opacity: 0, transform: "scale(0.96)", transformOrigin: "100% 100%" } : { transform: `translateX(${el.matches(".sidebar") ? -box.right : innerWidth - box.left}px)` };
  const rest: Keyframe = { opacity: 1, transform: "none" };

  for (const el of now) if (!open.has(el) && !(floated && el.matches(".sidebar"))) moves.push(el.animate([away(el, el.getBoundingClientRect()), rest], timing));
  for (const [el, { box, home, picture }] of open) {
    if (now.has(el)) continue;
    home.append(picture.el);
    Object.assign(picture.el.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    picture.scroll();
    moves.push(picture.el.animate([rest, away(el, box)], { ...timing, fill: "forwards" }));
    undo.push(() => picture.el.remove());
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
    for (const el of parts(page)) moves.push(el.animate([{ translate: `${by}px 0` }, { translate: "0 0" }], timing));
    undo.push(() => (sheet.remove(), delete page.dataset.morph));
  }
  const done = () => {
    if (settle !== done) return;
    settle = null;
    delete root.dataset.morph;
    for (const m of moves) m.cancel();
    for (const f of undo) f();
  };
  settle = done;
  // Pressed again before it lands, the first is settled at once and the next starts from there.
  void Promise.allSettled(moves.map((m) => m.finished)).then(done);
}
