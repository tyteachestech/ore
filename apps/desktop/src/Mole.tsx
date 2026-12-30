import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { onPulse } from "./Lamp";
import { advance, puppet, start, type Mood } from "./mole-motion";
import { followPointer } from "./mole-pointer";
import { BRIM, REST, drawing, type Pose } from "./mole-shape";

export { HOVER, MOVES, hoverMove, type Mood } from "./mole-motion";

const BASE = drawing(REST);
const BARE = 100 * 18 / 22; // Keep the old perch height. The bottom of his silhouette sits at y=94.

/** Attach once. A glance only touches the parts that moved, without a React render per frame. */
function painter(svg: SVGSVGElement) {
  const part = (name: string) => svg.querySelector<SVGElement>(`[data-part="${name}"]`)!;
  const body = part("body"), head = part("head"), cap = part("cap"), lamp = part("lamp"), look = part("look");
  const left = part("left"), right = part("right"), curl = part("curl"), edge = part("edge");
  function set(node: SVGElement, attr: string, value: string | number) {
    const text = String(value);
    if (node.getAttribute(attr) !== text) node.setAttribute(attr, text);
  }
  return (pose: Pose, mood: Mood) => {
    const a = drawing(pose);
    set(svg, "data-mood", mood);
    set(head, "d", a.head);
    set(cap, "transform", a.cap);
    set(lamp, "r", a.lamp);
    set(lamp, "opacity", a.opacity);
    set(lamp, "transform", a.lens);
    set(look, "transform", a.face);
    set(left, "transform", a.leftEye);
    set(right, "transform", a.rightEye);
    set(left, "d", a.left);
    set(right, "d", a.right);
    set(curl, "transform", a.curl);
    set(curl, "d", a.moustache);
    // Lower him behind the fixed edge for a peek. Do not move the button or its hit target.
    set(edge, "transform", "translate(0 " + -a.drop + ")");
    set(body, "transform", "translate(0 " + a.drop + ")");
  };
}

type Props = {
  size?: number;
  bare?: boolean;
  mood?: Mood;
  /** A new turn can play the same reaction twice. */
  cue?: unknown;
  look?: boolean;
  playful?: boolean;
  /** Words arriving brighten the lit lens, even if the face has already settled. */
  signal?: () => number;
};

export function Mole({ size = 40, mood = "idle", cue, look = false, bare = false, signal, playful = false }: Props) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [s] = useState(puppet);
  const input = useRef({ signal, look });
  input.current = { signal, look };
  const focus = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const mark = svg.current!, draw = painter(mark);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    // In Chromium, polling .matches from a frame can consume a pending change event.
    let reduced = motion.matches;
    let frame: number | undefined, last = 0, eyes = 0, idle = 0, blinks = 0;
    const stopped = () => reduced || document.hidden;
    const tick = (now: number) => {
      frame = undefined;
      if (stopped()) return;
      const level = s.mood === "thinking" ? input.current.signal?.() : 0;
      const moving = advance(s, Math.max(0, Math.min(now - last, 55)), level);
      last = now;
      draw(s.v, s.mood);
      if (moving) frame = requestAnimationFrame(tick);
      else rest();
    };
    const wake = () => {
      if (frame !== undefined || stopped()) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const blink = () => {
      clearTimeout(eyes);
      s.to.open = 0;
      eyes = window.setTimeout(() => { s.to.open = 1; wake(); }, 120);
      wake();
    };
    // Only the live character idles. No animation loop or timers on a page of past replies.
    const rest = () => {
      if (!playful || stopped() || input.current.look || s.mood !== "idle" || s.to.look !== REST.look || s.to.up !== REST.up) return;
      clearTimeout(idle);
      idle = window.setTimeout(() => {
        blink();
        if (++blinks % 3 === 0) {
          s.to.look = -0.56;
          idle = window.setTimeout(() => { s.to.look = REST.look; wake(); }, 900);
        }
      }, 5000 + Math.random() * 4000);
    };
    const stop = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      clearTimeout(eyes);
      clearTimeout(idle);
    };
    const play = (action: Mood) => {
      stop();
      start(s, action, stopped());
      draw(s.v, s.mood);
      wake();
    };
    const listen = () => {
      if (!playful || stopped()) return;
      return followPointer(mark, () => s.mood === "idle" && !stopped(), (point) => {
        clearTimeout(idle);
        s.to.look = point?.look ?? REST.look;
        s.to.up = point?.up ?? REST.up;
        // His eyes lead, the heavier cap follows a fraction of the way.
        s.to.lean = point ? point.look * 0.24 : REST.lean;
        s.to.nod = point ? -point.up * 0.22 : REST.nod;
        wake();
      }, play);
    };
    let unwatch = listen();
    const changed = () => {
      reduced = motion.matches;
      unwatch?.();
      stop();
      // Only the ongoing task survives a trip away. Never restart a glance or a greeting.
      const held = mood === "thinking" || mood === "lookdown";
      const still = reduced && !document.hidden && s.mood === mood;
      start(s, held || still ? mood : "idle", true);
      draw(s.v, s.mood);
      unwatch = listen();
      rest();
    };
    motion.addEventListener("change", changed);
    document.addEventListener("visibilitychange", changed);
    const unsubscribe = mood === "thinking" && input.current.signal ? onPulse("tutor", wake) : undefined;
    focus.current = () => {
      if (s.mood !== "idle" || stopped()) return;
      clearTimeout(idle);
      clearTimeout(eyes);
      Object.assign(s.to, input.current.look ? { look: 0, up: 0 } : REST);
      if (input.current.look) blink();
      else wake();
    };
    play(mood);
    return () => {
      unwatch?.();
      stop();
      focus.current = null;
      unsubscribe?.();
      motion.removeEventListener("change", changed);
      document.removeEventListener("visibilitychange", changed);
    };
  }, [s, mood, cue, playful]);
  useLayoutEffect(() => { focus.current?.(); }, [look]);

  return (
    <svg ref={svg} className="mole" width={size} height={bare ? size * BARE / 100 : size}
      onMouseDown={bare && playful ? (e) => { if (e.button === 0) e.preventDefault(); } : undefined}
      viewBox={bare ? `0 ${94 - BARE} 100 ${BARE}` : "0 0 100 100"} overflow="visible" aria-hidden="true">
      <g data-part="body">
        <defs>
          <mask id={id} maskUnits="userSpaceOnUse" x="-8" y="-10" width="116" height="120">
            <rect data-part="edge" x="-8" y="-10" width="116" height="108" fill="white" />
            <g data-part="look" fill="black" transform={BASE.face}>
              <path data-part="left" transform={BASE.leftEye} d={BASE.left} />
              <path data-part="right" transform={BASE.rightEye} d={BASE.right} />
              <path data-part="curl" transform={BASE.curl} d={BASE.moustache} />
            </g>
          </mask>
        </defs>
        <g fill="currentColor" mask={`url(#${id})`}>
          <path data-part="head" d={BASE.head} />
          <g data-part="cap" transform={BASE.cap}>
            <path d={BRIM} />
            <circle data-part="lamp" className="mole-lamp" transform={BASE.lens} r="0" />
          </g>
        </g>
      </g>
    </svg>
  );
}

/** An empty chat (Notion AI's): the face in its circle, one line, then the starters. */
export const Greeting = ({ children }: { children: ReactNode }) => (
  <div className="tutor-hello">
    <span className="tutor-face">{children}</span>
    <h2>How can I help you today?</h2>
  </div>
);
