import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { levelProgress, type Strength } from "./ore";
import { ProgressRing } from "./Ring";
import { load, save } from "./util";

// Gems (D90): shape tells the state. A memory is a pebble in the skill's colour, greyed (`--skill`, set by `data-color`
// on an ancestor), half shaped when one review from cut, and a gem of flat facets once cut. Missed, the gem keeps its
// outline and colour, hollow until he wins it back. A cut gem has a grade (D197): won back, its rim is gold for good
// (`seam`); passed on a new case, it is polished and carries a sparkle (`polished`). The level is the gem being
// cut: a ring that fills toward the next level. No glow. The art lives here alone, so it can be swapped.

export type GemKind = "cut" | "ready" | "rough" | "dull" | "empty";

// A stone is eight flat facets over eight points: a rough one's points are a pebble's, a cut one's a gem's.
type P = readonly [number, number];
const CUT: readonly P[] = [[2.2, 9.6], [7.3, 4.4], [12, 4.4], [16.7, 4.4], [21.8, 9.6], [8, 9.6], [16, 9.6], [12, 20.6]];
const ROUGH: readonly P[] = [[3.6, 11.4], [6.6, 6.4], [11.4, 4.9], [16.4, 6.8], [20.2, 11.9], [8.8, 11.2], [15.4, 10.6], [12.8, 18.8]];
/** Each facet: its three points, then the way it faces. */
const FACETS = [[0, 1, 5, -0.72, -0.5, 0.48], [1, 2, 5, -0.3, -0.72, 0.62], [5, 2, 6, 0, -0.42, 0.9], [2, 3, 6, 0.3, -0.72, 0.62], [3, 4, 6, 0.72, -0.5, 0.48], [0, 5, 7, -0.62, 0.5, 0.6], [5, 6, 7, 0, 0.5, 0.86], [6, 4, 7, 0.62, 0.5, 0.6]] as const;
const C = "var(--skill, var(--accent))";
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** How far each state is cut: 0 a pebble, 1 a gem. */
const FORM: Record<GemKind, number> = { rough: 0, ready: 0.55, cut: 1, dull: 1, empty: 1 };

/** The facets of a stone `cut` that far, under a light standing at `lx` (-0.5: up and to the left), each `hue`% its own colour. */
export function facets(cut: number, lx = -0.5, hue: number | ((facet: number) => number) = mix(62, 100, cut)) {
  const at = (i: number): P => [+mix(ROUGH[i]![0], CUT[i]![0], cut).toFixed(2), +mix(ROUGH[i]![1], CUT[i]![1], cut).toFixed(2)];
  const len = Math.hypot(lx, -0.6, 0.75);
  return FACETS.map(([a, b, c, nx, ny, nz], i) => {
    let lit = (nx * lx + ny * -0.6 + nz * 0.75) / len;
    if (i > 4) lit = 0.12 + lit * 0.85;
    lit = mix(0.36 + lit * 0.2, lit, cut);
    const own = typeof hue === "number" ? hue : hue(i);
    const base = own < 100 ? `color-mix(in srgb, ${C} ${Math.round(own)}%, #85858c)` : C;
    const tone = lit < 0.45 ? `color-mix(in srgb, ${base} ${Math.round(mix(52, 100, clamp(lit / 0.45)))}%, #000)` : `color-mix(in srgb, #fff ${Math.round(((lit - 0.45) / 0.55) ** 1.5 * 72)}%, ${base})`;
    return <path key={i} d={`M${at(a)}L${at(b)}L${at(c)}Z`} fill={tone} stroke={tone} />;
  });
}
const edge = `M${[0, 1, 3, 4, 7].map((i) => CUT[i]).join("L")}Z`;

/** `breathe`: a nearly cut gem due today swells and settles slowly; one due later sits still. `cut` and `light`
 *  are for a gem caught mid-cut (`Cutting`): how far it is cut, and how far the light has gone across it. A missed gem keeps its
 *  outline and its colour, hollow until he wins it back. */
export function Gem({ kind, size = 16, breathe, seam, polished, cut, light }: { kind: GemKind; size?: number; breathe?: boolean; seam?: boolean; polished?: boolean; cut?: number; light?: number }) {
  const hollow = kind === "dull" || kind === "empty";
  return (
    <svg className="gem" data-kind={kind} data-breathe={breathe || undefined} width={size} height={size} viewBox="1 1 22 22" aria-hidden="true">
      <g strokeLinejoin="round" strokeWidth={0.5}>
        {hollow ? <path className="gem-hollow" d={edge} style={{ "--gem": kind === "empty" ? "var(--faint)" : C } as React.CSSProperties} /> : facets(cut ?? FORM[kind], light === undefined ? undefined : -0.5 + Math.sin(clamp(light) * 2 * Math.PI) * 1.6)}
        {seam && (kind === "cut" || kind === "dull") && <path className="gem-seam" d={edge} />}
      </g>
      {kind === "cut" && polished && <path className="gem-sparkle" d="M20.4 1.2 21 3.6 23 4.2 21 4.8 20.4 7.2 19.8 4.8 17.8 4.2 19.8 3.6Z" />}
    </svg>
  );
}

const easeOut = (x: number) => 1 - (1 - x) ** 4;
/** How long a stone takes to be cut, then how long the light takes to cross it. */
export const CUT_MS = 720, LIGHT_MS = 1000;

/** A stone being cut (D467): its rough outline draws in to a gem's in one easy move, dipping a little as
 *  it is worked, then light passes once across its faces. `go` starts it; with `still` it is simply cut. */
export function Cutting({ go, still, size = 36, seam, polished }: { go: boolean; still?: boolean; size?: number; seam?: boolean; polished?: boolean }) {
  // Milliseconds since it began; Infinity once it is cut and lit.
  const [at, setAt] = useState(still ? Infinity : 0);
  useEffect(() => {
    if (!go || still) return;
    const t0 = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.max(0, now - t0);
      if (t >= CUT_MS + LIGHT_MS) return setAt(Infinity);
      setAt(t);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [go, still]);
  if (at === Infinity) return <span className="gem-cutting"><Gem kind="cut" size={size} seam={seam} polished={polished} /></span>;
  const p = Math.min(1, at / CUT_MS), light = (at - CUT_MS) / LIGHT_MS;
  return (
    <span className="gem-cutting" data-cutting>
      <span style={{ transform: `scale(${(1 - 0.045 * Math.sin(p * Math.PI)).toFixed(3)})` }}>
        <Gem kind="cut" size={size} seam={seam} cut={easeOut(p)} light={light > 0 ? light : undefined} />
      </span>
    </span>
  );
}

const FILL_MS = 600, seenKey = (id: string) => `ore.level-seen.${id}`;
type Fill = { share: number; light?: number; before?: boolean };
/** Where the level's pill stands `t` ms after it began to move from `was` to `now` (shares of a level). `up`: a level was
 *  finished on the way, so it fills whole, light crosses it, and the next one starts;
 *  `before` says it still shows the level he had. Null once it is there. */
export function fillAt(t: number, was: number, now: number, up: boolean): Fill | null {
  if (!up) return t >= FILL_MS ? null : { share: mix(was, now, easeOut(t / FILL_MS)) };
  if (t < FILL_MS) return { share: mix(was, 1, easeOut(t / FILL_MS)), before: true };
  if (t < FILL_MS + LIGHT_MS) return { share: 1, light: (t - FILL_MS) / LIGHT_MS, before: true };
  const t2 = t - FILL_MS - LIGHT_MS;
  return t2 >= FILL_MS ? null : { share: mix(0, now, easeOut(t2 / FILL_MS)) };
}

/** From the keyboard and under Reduce Motion nothing moves (D461). */
const still = () => document.documentElement.hasAttribute("data-keys") || matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Nothing lies over it and it is in the window. */
const seenOn = (el: Element | null) => {
  const r = el?.getBoundingClientRect();
  return !!r && !!el!.parentElement?.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
};

/** A skill's level as a pill that fills in the skill's colour, behind its words, as gems are cut (D473, his
 *  pick of ten). It moves when he has cut gems since he last saw it, from where it stood then; `replay` (the pointer on
 *  it) fills it again. From the keyboard and under Reduce Motion it is simply where it is. */
export function LevelPill({ id, k, replay }: { id: string; k: Pick<Strength, "solid" | "ready" | "level" | "next_level_at">; replay?: boolean }) {
  const now = levelProgress(k).share;
  const [fill, setFill] = useState<Fill | null>(null);
  const [had, setHad] = useState(k.level);
  const pill = useRef<HTMLSpanElement>(null);
  const frame = useRef(0);
  /** A real move is waiting or playing: the pointer's replay never cuts it off. */
  const real = useRef(false);
  const play = useCallback((was: number, to: number, up: boolean, done?: () => void) => {
    cancelAnimationFrame(frame.current);
    let t0 = 0;
    frame.current = requestAnimationFrame(function tick(at) {
      t0 ||= at;
      const next = fillAt(at - t0, was, to, up);
      setFill(next);
      if (next) frame.current = requestAnimationFrame(tick);
      else done?.();
    });
  }, []);
  useLayoutEffect(() => {
    // Never seen here (a new device, or before this was kept): it is simply where it is.
    const [level, share] = (load(seenKey(id)) ?? `${k.level} ${now}`).split(" ").map(Number) as [number, number];
    const done = () => (real.current = false, save(seenKey(id), `${k.level} ${now}`)); // once it has played: left before, it plays next time
    if (still() || k.level < level || (k.level === level && now <= share)) return setFill(null), done(); // a gem came loose: no show of it
    real.current = true;
    setHad(level);
    setFill({ share, before: k.level > level });
    let wait = 0;
    // The page lives on under Review and behind its other tabs: the pill holds where it stood until he can see it.
    const start = () => (seenOn(pill.current) ? play(share, now, k.level > level, done) : void (wait = window.setTimeout(start, 250)));
    start();
    return () => (clearTimeout(wait), cancelAnimationFrame(frame.current));
  }, [id, k.level, now, play]);
  useEffect(() => {
    if (replay && !real.current && !still()) play(0, now, false);
  }, [replay]); // eslint-disable-line react-hooks/exhaustive-deps
  const { share, light, before } = fill ?? { share: now };
  const c = gemCount(k);
  return (
    <span ref={pill} className="level-pill">
      <span className="level-fill" style={{ width: `${(share * 100).toFixed(1)}%` }} />
      <Gem kind="cut" size={24} light={light} />
      <span className="lv"><b>{c.kind === "ready" ? `${c.n} ${GEM_WORD.ready}` : `Level ${before ? had : k.level}`}</b>{!before && `${k.next_level_at - k.solid} to go`}</span>
    </span>
  );
}

/** The hover line for a skill's gems: what a cut gem is, the level, and the near goal. */
/** The gem breakdown's word after each count (D276): what the stone is, short enough to sit
 *  beside its number and never a noun, so "1 missed" and "214 missed" both read right. */
export const GEM_WORD = { polished: "polished", mended: "won back", cut: "cut", ready: "nearly cut", dull: "missed", rough: "rough", empty: "new" } as const;

export function gemHint(k: Pick<Strength, "solid" | "ready" | "ready_today" | "win_back">, levelLine: string): string {
  const parts = [`${k.solid} cut ${k.solid === 1 ? "gem" : "gems"}: things you'd still recall three weeks from now`, levelLine];
  if (k.ready) parts.push(`${k.ready} nearly cut: cut if you recall ${k.ready === 1 ? "it" : "them"} at the next review${k.ready_today ? ` (${k.ready_today} due today)` : ""}`);
  if (k.win_back) parts.push(`${k.win_back} came loose: missed since, review to win ${k.win_back === 1 ? "it" : "them"} back`);
  return parts.join(" · ");
}

/** The count a skill shows beside its gem (D90): its cut gems, or, before the first is cut, the ones nearly cut, so a
 *  skill's first weeks show what he has built and not a 0 (F2317, D457). */
export function gemCount(k: Pick<Strength, "solid" | "ready">): { kind: "cut" | "ready"; n: number } {
  return k.solid === 0 && k.ready > 0 ? { kind: "ready", n: k.ready } : { kind: "cut", n: k.solid };
}

/** The skill page's level line: "Level 2 · 6 gems to level 3", or before a gem is cut "5 nearly cut · 5 gems to level 1". */
export function levelWords(k: Pick<Strength, "solid" | "ready" | "level" | "next_level_at">): string {
  const line = levelProgress(k).line.replace(/^(\d+)/, (n) => `${n} ${n === "1" ? "gem" : "gems"}`);
  const c = gemCount(k);
  return `${c.kind === "ready" ? `${c.n} ${GEM_WORD.ready}` : `Level ${k.level}`} · ${line}`;
}

/** The gem being cut toward the next level: a ring fills as solid memories grow, and a fainter stretch
 *  after it shows what today's nearly cut cards would add. When they would finish the level, the gem swells
 *  and settles.
 *  `badge` puts the level on the ring (the skill page); Home leaves it to the hover. */
/** How far the level is, for a ring: the share lit, and the fainter stretch today's nearly cut gems would add. */
export function levelRing(k: Pick<Strength, "solid" | "ready_today" | "level" | "next_level_at">): { share: number; ghost: number; finishes: boolean } {
  const share = levelProgress(k).share;
  const span = Math.max(1, k.next_level_at - 5 * k.level ** 2);
  return { share, ghost: Math.min(1 - share, k.ready_today / span), finishes: k.ready_today > 0 && share + k.ready_today / span >= 1 };
}

/** `ring={false}` leaves the ring out where the skill's icon already wears them (the skill page, D370). */
export function GemRing({ k, size = 52, badge, ring = true }: { k: Pick<Strength, "solid" | "ready_today" | "level" | "next_level_at">; size?: number; badge?: boolean; ring?: boolean }) {
  const { share, ghost, finishes } = levelRing(k);
  return (
    <span className="gem-ring" data-bare={ring ? undefined : ""} style={{ width: size, height: size }}>
      {ring && <ProgressRing size={size} share={share} ghost={ghost} />}
      <Gem kind="cut" size={Math.round(size * 0.56)} breathe={finishes} />
      {badge && <span className="gem-ring-lv">Lv {k.level}</span>}
    </span>
  );
}

/** What today's review can do: nearly cut gems due today (one meaning on every screen; the total is in
 *  the hover and popover) and, off Home (`due`), missed ones to win back. */
export function NearGoal({ k, size = 18, due }: { k: Pick<Strength, "ready" | "ready_today" | "win_back">; size?: number; due?: boolean }) {
  const glow = k.ready_today;
  const cracked = due ? 0 : k.win_back;
  if (!glow && !cracked) return null;
  return (
    <span className="near-goal">
      {glow > 0 && (
        <span className="near-glow">
          <Gem kind="ready" size={size} breathe />
          {glow}
        </span>
      )}
      {cracked > 0 && (
        <span>
          <Gem kind="dull" size={size} />
          {cracked}
        </span>
      )}
    </span>
  );
}
