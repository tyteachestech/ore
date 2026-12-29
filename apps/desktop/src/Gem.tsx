import { useEffect, useState } from "react";

// A gem means one thing: he used this for real (D478). Its flat facets are the art of a try's stone too.
// A stone is eight flat facets over eight points: a rough one's points are a pebble's, a cut one's a gem's.
type P = readonly [number, number];
const CUT: readonly P[] = [[2.2, 9.6], [7.3, 4.4], [12, 4.4], [16.7, 4.4], [21.8, 9.6], [8, 9.6], [16, 9.6], [12, 20.6]];
const ROUGH: readonly P[] = [[3.6, 11.4], [6.6, 6.4], [11.4, 4.9], [16.4, 6.8], [20.2, 11.9], [8.8, 11.2], [15.4, 10.6], [12.8, 18.8]];
/** Each facet: its three points, then the way it faces. */
const FACETS = [[0, 1, 5, -0.72, -0.5, 0.48], [1, 2, 5, -0.3, -0.72, 0.62], [5, 2, 6, 0, -0.42, 0.9], [2, 3, 6, 0.3, -0.72, 0.62], [3, 4, 6, 0.72, -0.5, 0.48], [0, 5, 7, -0.62, 0.5, 0.6], [5, 6, 7, 0, 0.5, 0.86], [6, 4, 7, 0.62, 0.5, 0.6]] as const;
const C = "var(--skill, var(--accent))";
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** The facets of a stone `cut` that far, under a light standing at `lx` (-0.5: up and to the left), `hue`% its own colour. */
export function facets(cut: number, lx = -0.5, hue = mix(62, 100, cut)) {
  const at = (i: number): P => [+mix(ROUGH[i]![0], CUT[i]![0], cut).toFixed(2), +mix(ROUGH[i]![1], CUT[i]![1], cut).toFixed(2)];
  const len = Math.hypot(lx, -0.6, 0.75);
  return FACETS.map(([a, b, c, nx, ny, nz], i) => {
    let lit = (nx * lx + ny * -0.6 + nz * 0.75) / len;
    if (i > 4) lit = 0.12 + lit * 0.85;
    lit = mix(0.36 + lit * 0.2, lit, cut);
    const base = hue < 100 ? `color-mix(in srgb, ${C} ${Math.round(hue)}%, #85858c)` : C;
    const tone = lit < 0.45 ? `color-mix(in srgb, ${base} ${Math.round(mix(52, 100, clamp(lit / 0.45)))}%, #000)` : `color-mix(in srgb, #fff ${Math.round(((lit - 0.45) / 0.55) ** 1.5 * 72)}%, ${base})`;
    return <path key={i} d={`M${at(a)}L${at(b)}L${at(c)}Z`} fill={tone} stroke={tone} />;
  });
}
/** The gem of a real use. `cut` and `light` are for one caught mid-cut: how far it is cut, and how far the light has gone across it. */
export function Gem({ size = 16, cut = 1, light }: { size?: number; cut?: number; light?: number }) {
  return (
    <svg className="gem" width={size} height={size} viewBox="1 1 22 22" aria-hidden="true">
      <g strokeLinejoin="round" strokeWidth={0.5}>{facets(cut, light === undefined ? undefined : -0.5 + Math.sin(clamp(light) * 2 * Math.PI) * 1.6)}</g>
    </svg>
  );
}

const easeOut = (x: number) => 1 - (1 - x) ** 4;
const CUT_MS = 720, LIGHT_MS = 700;

/** A stone being cut (D467): its rough outline draws in to a gem's in one easy move, dipping a little as it is worked,
 *  then light passes once across its faces. With `still` it is simply cut. */
export function Cutting({ still, size = 36 }: { still?: boolean; size?: number }) {
  // Milliseconds since it began; Infinity once it is cut and lit.
  const [at, setAt] = useState(still ? Infinity : 0);
  useEffect(() => {
    if (still) return;
    const t0 = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.max(0, now - t0);
      if (t >= CUT_MS + LIGHT_MS) return setAt(Infinity);
      setAt(t);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [still]);
  if (at === Infinity) return <Gem size={size} />;
  const p = Math.min(1, at / CUT_MS), light = (at - CUT_MS) / LIGHT_MS;
  return <span className="gem-cutting" style={{ transform: `scale(${(1 - 0.045 * Math.sin(p * Math.PI)).toFixed(3)})` }}><Gem size={size} cut={easeOut(p)} light={light > 0 ? light : undefined} /></span>;
}
