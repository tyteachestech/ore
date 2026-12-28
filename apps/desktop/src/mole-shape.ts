/** The miner Tyler picked in Ore-Mole.gif. One silhouette in 100 units, its feet at 94.
 * The eyes and moustache are holes, so they pick up the surface under him, even inside a button. */
export const REST = {
  look: 0.48, up: 0.14, turn: 0.48, open: 1, wink: 0, smile: 0, nod: 0, brim: 0, lean: 0, tip: 0, glow: 0, beat: 0, puff: 0, sink: 0,
};
export type Pose = typeof REST;
export const BRIM = "M-34 -7 C-32 -24 -19 -35 0 -35 C17 -35 31 -24 34 -7 C43 -5.8 48.5 -2 48.5 1.1 C48.5 4 46.6 4.8 41 4.6 C15 3.6 -15 3.6 -41 4.6 C-46.6 4.8 -48.5 4 -48.5 1.1 C-48.5 -2 -43 -5.8 -34 -7 Z";

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const round = (x: number) => Math.round(x * 100) / 100;
const pair = (x: number, y: number) => round(x) + " " + round(y);
// A hundredth of scale shifts the brim by half a unit. Keep subpixel steps even at 4×.
const scale = (v: number) => Math.round(v * 10000) / 10000;
const place = (x: number, y: number, angle = 0, sx = 1, sy = 1) =>
  "translate(" + pair(x, y) + ")rotate(" + round(angle) + ")scale(" + scale(sx) + " " + scale(sy) + ")";

/** Each curve has the same control points in both poses, even through a blink or a half smile. */
function outline(a: number[], b?: number[], t = 0) {
  const at = (i: number) => round(b ? a[i]! + (b[i]! - a[i]!) * t : a[i]!);
  let path = "M" + at(0) + " " + at(1);
  for (let i = 2; i < a.length; i += 6) path += "C" + at(i) + " " + at(i + 1) + " " + at(i + 2) + " " + at(i + 3) + " " + at(i + 4) + " " + at(i + 5);
  return path + "Z";
}

const ARC = [0, -5.6,
  3.3, -5.6, 6.1, -2.9, 7.35, 1, 8.6, 4.9, 5.4, 6.6, 3.7, 4.1, 2.2, 2, 1.2, 1, 0, 1,
  -1.2, 1, -2.2, 2, -3.7, 4.1, -5.4, 6.6, -8.6, 4.9, -7.35, 1, -6.1, -2.9, -3.3, -5.6, 0, -5.6];
function lid(open: number, smile: number) {
  const w = 4.15 + (1 - open) * 1.25, h = 1.24 + open * 6.88, r = Math.min(h, w), k = 0.552285;
  return outline([0, -h,
    w * k, -h, w, -h + r * (1 - k), w, -h + r, w, -h + r, w, h - r, w, h - r, w, h - r * (1 - k), w * k, h, 0, h,
    -w * k, h, -w, h - r * (1 - k), -w, h - r, -w, h - r, -w, -h + r, -w, -h + r, -w, -h + r * (1 - k), -w * k, -h, 0, -h],
    ARC, smile);
}

const WHISKERS = [0, 1.5,
  9, -5, 13, 4, 22, 4, 26, 4, 26, 6, 22, 9.2, 16, 14, 8, 14, 0, 8,
  -8, 14, -16, 14, -22, 9.2, -26, 6, -26, 4, -22, 4, -13, 4, -9, -5, 0, 1.5];
const CURL = [0, 1.4,
  9, -4, 13, 5, 24, -1, 27, -3, 28, 1, 25, 5, 20, 12, 8, 14, 0, 8,
  -8, 14, -20, 12, -25, 5, -28, 1, -27, -3, -24, -1, -13, 5, -9, -4, 0, 1.4];

/** His gaze leads the heavier brim. A nod squashes the cheeks without lifting the bottom edge from the field. */
export function drawing(p: Pose) {
  const g = clamp(p.look, -1.08, 1.08), u = clamp(p.up, -1.05, 1.05), turn = clamp(p.turn, -1, 1);
  const smile = clamp(p.smile), tip = clamp(p.tip, 0, 1.12), dip = clamp(p.nod, -0.65, 1.2);
  const beat = clamp(p.beat, -0.6, 1.16), puff = clamp(p.puff, -0.3, 1.18);
  // His feet stay planted. His hat and whiskers trail a nod, then catch up on the landing.
  const lean = clamp(p.lean, -1.1, 1.1), lag = clamp(p.brim - dip, -0.8, 0.8);
  const cap = place(49.6 - 1.6 * turn + 2.6 * tip + 4 * lean, 43.2 + dip * 4.5 + lag * 4 - tip * 5.7 - u * 1.35 + smile * 0.65 + beat * 1.8,
    -5.3 - turn * 10.5 + tip * 21 + beat * 1.6 + lean * 9, 1 + dip * 0.022 + beat * 0.01 - tip * 0.013, 1 - dip * 0.064 - tip * 0.023 + (u - REST.up) * 0.022 - beat * 0.045);
  const x = 50 + 2 * g + 3 * lean, y = 66 + dip * 2.8 + smile * 1.7;
  const top = 29 + dip * 5.1 + tip * 5.4 + smile * 2.5 - u * 1.75 + beat * 1.7;
  const width = 40.5 + 2.5 * dip - 1.2 * beat + 1.2 * smile, base = 25 + dip * 3 + beat * 2;
  const head = outline([x, top,
    x + 23, top, x + width, y - 18, x + width, y,
    x + width, y + 20, 50 + base, 94, 50, 94,
    50 - base, 94, x - width, y + 20, x - width, y,
    x - width, y - 18, x - 23, top, x, top]);
  const tilt = -6.3 * g + 0.6 * tip, dist = 11.1 - 0.62 * g * g;
  const open = clamp(p.open), wink = clamp(p.wink), right = lid(open, smile);
  const drop = round(90 * clamp(p.sink));
  return {
    head, cap, drop,
    face: place(50 + 9.6 * g + 3.5 * lean, 54.9 - 5 * u + 5.3 * dip + tip * 2.4 + beat * 1.1, clamp(-2 - 13 * g + tip * 4 + lean * 7, -19, 17)),
    leftEye: place(-dist, -0.6 * g, tilt, 1 + 0.05 * g, 1 + 0.04 * g),
    rightEye: place(dist, 0.6 * g, tilt, 1 - 0.05 * g, 1 - 0.04 * g),
    left: wink ? lid(open * (1 - wink), smile) : right, right,
    moustache: outline(WHISKERS, CURL, clamp(smile * 0.9 + puff * 0.65)),
    curl: place(1.45 * g - wink * 0.8, 13.6 + lag * 1.8 - wink * 0.85 + 0.8 * u - 0.8 * dip + beat * 0.7 - 1.4 * smile, 1.5 * g - 1.65 * puff + wink * 6, 0.938 + 0.05 * puff - 0.112 * g * g, 0.98 - 0.085 * smile - 0.11 * lag),
    lens: place(5 + 7 * g, -17), lamp: round(6.3 * clamp(p.glow, 0, 1.24) * (1 + beat * 0.12)),
    opacity: round(clamp(p.glow * 2.8)),
  };
}
