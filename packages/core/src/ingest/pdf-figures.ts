import { zlibSync } from "fflate";
import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PDFPageProxy } from "pdfjs-dist/types/src/display/api";

// A PDF's figures (D122): the pictures its pages draw, saved as PNGs and shown by their captions, or after the page's text.
// Pictures that touch are one figure (a diagram built of tiles, a grid of photos), drawn together.
// Left out: icons and bullets (under 40 pt, unless strips of one picture), a page's own scan behind its text,
// and anything on three or more pages (a logo, a header band). Figures drawn as vector paths (most
// charts in papers) aren't pictures, so they aren't kept yet.

interface Picture {
  width: number;
  height: number;
  /** pdf.js ImageKind: 1 is 1-bit grey (rows padded to bytes), 2 RGB, 3 RGBA. */
  kind: number;
  data: Uint8Array | Uint8ClampedArray;
}
type M = [number, number, number, number, number, number];
interface Placed {
  box: [number, number, number, number]; // x0, y0, x1, y1 in page points, y up
  pic: Picture;
  /** How it is set on the page: turned a quarter, or mirrored. */
  at: M;
  /** How much of the page it covers: a scanner may store a page as strips or tiles. */
  area: number;
}

const MIN_SIDE = 40;
/** Pixels across a figure at most: the reader's column at 2×. */
const MAX_WIDTH = 1400;

const small = (group: Placed[]) => [0, 1].some((k) => Math.max(...group.map((p) => p.box[k + 2]!)) - Math.min(...group.map((p) => p.box[k]!)) < MIN_SIDE);

const mul = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

/** Where a page draws text no one sees: `font|baseline` of what falls outside the box of the figure placed there. */
const spot = (font: string, y: number) => `${font}|${Math.round(y)}`;
export const unseenText = (unseen: Set<string>, font: string, y: number) => [-0.5, 0, 0.5].some((d) => unseen.has(spot(font, y + d)));

/** The page's figures as RGBA, whether an image covers most of the page, the text a placed figure's box hides (its
 *  own PDF's page around it, a draft's), the character each font's own table can't name ("\ufffd" for a full stop)
 *  where its place in a plain font says which it is, and where a space lies under the text drawn after it (`over`).
 *  `shown`: the page as it is shown, when it is stored on its side. */
export async function pageFigures(page: PDFPageProxy, shown: { view: number[]; place: (at: number[]) => number[] } = { view: page.view, place: (at) => at }) {
  const ops = await page.getOperatorList();
  const [left = 0, bottom = 0, right = 0, top = 0] = shown.view;
  const scanArea = (right - left) * (top - bottom) * 0.8;
  const placed: Placed[] = [];
  let pageImage = false;
  let ctm: M = [1, 0, 0, 1, 0, 0];
  const stack: M[] = [];
  let maskDepth = 0;
  let font = "";
  const unseen = new Set<string>(), seen = new Set<string>();
  const unnamed = new Map<string, string>();
  /** The start of the line being drawn, and the boxes of the forms it is drawn in. */
  let line: M = [1, 0, 0, 1, 0, 0];
  let leading = 0;
  /** Where a space lies under the text drawn after it: InDesign's mark for a soft hyphen ("Ameri ca"). */
  const over: number[][] = [];
  let space: M | undefined, moved = false;
  const forms: number[][] = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];
    // PDF.js draws a soft-mask group into a separate buffer to define transparency, not onto the page.
    if (fn === OPS.beginGroup && args[0]?.smask) maskDepth++;
    if (fn === OPS.endGroup && args[0]?.smask) maskDepth--;
    if (fn === OPS.setFont) font = args[0];
    if (fn === OPS.setLeading) leading = args[0];
    if (fn === OPS.setLeadingMoveText) leading = -args[1];
    if (fn === OPS.beginText) line = [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.setTextMatrix) line = Object.values(args.length === 1 ? args[0] : args) as M;
    else if (fn === OPS.moveText || fn === OPS.setLeadingMoveText) line = mul(line, [1, 0, 0, 1, args[0], args[1]]);
    else if (fn === OPS.nextLine) line = mul(line, [1, 0, 0, 1, 0, -leading]);
    if (fn === OPS.setTextMatrix || fn === OPS.moveText) moved = true;
    if (fn === OPS.showText) {
      const at = mul(ctm, line), y = at[5];
      const blank = (args[0] ?? []).every((g: { unicode?: string }) => !g?.unicode?.trim());
      if (moved && space && !blank && Math.hypot(at[4] - space[4], y - space[5]) < 0.1) over.push([at[4], y]);
      space = moved && blank ? at : undefined;
      moved = false;
      (forms.some((f) => y < Math.min(...f) - 1 || y > Math.max(...f) + 1) ? unseen : seen).add(spot(font, y));
      for (const g of args[0] ?? []) if (g?.unicode === "\ufffd" && page.commonObjs.has(font)) {
        const f = page.commonObjs.get(font), code: number = g.originalCharCode;
        const c = !f.composite && !f.isSymbolicFont && !f.differences?.[code] && code > 32 && code < 127 ? String.fromCharCode(code) : "\ufffd";
        unnamed.set(font, (unnamed.get(font) ?? c) === c ? c : "\ufffd");
      }
    }
    if (maskDepth > 0) continue;
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.transform) ctm = mul(ctm, args as M);
    else if (fn === OPS.paintFormXObjectBegin) {
      // A form (a figure placed as one object) carries its own matrix.
      stack.push(ctm);
      if (args[0]?.length === 6) ctm = mul(ctm, args[0] as M); // pdf.js hands it over as a Float32Array
      const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = Object.values((args[1] ?? {}) as Record<string, number>);
      const b = mul(ctm, [1, 0, 0, 1, x0, y0])[5], t = mul(ctm, [1, 0, 0, 1, x1, y1])[5];
      forms.push(args[1] ? [b, t] : [-Infinity, Infinity]);
    } else if (fn === OPS.paintFormXObjectEnd) (ctm = stack.pop() ?? ctm), forms.pop();
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      const pic = (fn === OPS.paintInlineImageXObject ? args[0] : await resolve(page, args[0])) as Picture | null;
      if (!pic?.data || ![1, 2, 3].includes(pic.kind)) continue;
      const at = shown.place(ctm) as M;
      const xs = [at[4], at[4] + at[0], at[4] + at[2], at[4] + at[0] + at[2]];
      const ys = [at[5], at[5] + at[1], at[5] + at[3], at[5] + at[1] + at[3]];
      const box: Placed["box"] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      if (Math.max(box[2] - box[0], box[3] - box[1]) < MIN_SIDE) continue;
      const w = Math.max(0, Math.min(right, box[2]) - Math.max(left, box[0]));
      const h = Math.max(0, Math.min(top, box[3]) - Math.max(bottom, box[1]));
      if ((box[2] - box[0]) * (box[3] - box[1]) > scanArea) {
        if (w * h > scanArea) pageImage = true;
        continue; // the page's scan is not a figure
      }
      placed.push({ box, pic, at, area: w * h });
    }
  }
  // A thin picture is a rule, unless it is one strip of a picture.
  const strips = groups(placed.filter((p) => small([p])), stacked).filter((g) => !small(g)).flat();
  const kept = placed.filter((p) => !small([p]) || strips.includes(p));
  const covered = kept.reduce((n, p) => n + p.area, 0);
  // `unseenText` looks half a point up and down, so what is drawn on the next point over is seen too.
  for (const s of seen) for (const d of [-1, 0, 1]) unseen.delete(s.replace(/-?\d+$/, (y) => String(Number(y) + d)));
  return { figures: groups(kept).map(draw), pageImage: pageImage || covered > scanArea, unseen, unnamed, over };
}

function resolve(page: PDFPageProxy, name: unknown): Promise<Picture | null> {
  if (typeof name !== "string") return Promise.resolve(null);
  const objs = name.startsWith("g_") ? page.commonObjs : page.objs;
  return new Promise((r) => {
    try {
      objs.get(name, (o: unknown) => r(o as Picture));
    } catch {
      r(null);
    }
  });
}

const near = (a: Placed, b: Placed, by = 6) => a.box[0] <= b.box[2] + by && b.box[0] <= a.box[2] + by && a.box[1] <= b.box[3] + by && b.box[1] <= a.box[3] + by;
/** Strips of one picture: edge to edge, their ends level. */
const stacked = (a: Placed, b: Placed) => near(a, b, 1) && [0, 1].some((k) => Math.abs(a.box[k]! - b.box[k]!) < 1 && Math.abs(a.box[k + 2]! - b.box[k + 2]!) < 1);

/** Pictures whose boxes touch (within 6 pt), joined into one figure each, in reading order. */
function groups(placed: Placed[], touch: (a: Placed, b: Placed) => boolean = (a, b) => near(a, b)): Placed[][] {
  const out: Placed[][] = [];
  for (const p of placed) {
    const hit = out.filter((g) => g.some((q) => touch(p, q)));
    const merged = [p, ...hit.flat()];
    for (const g of hit) out.splice(out.indexOf(g), 1);
    out.push(merged);
  }
  // Each picture over those the page drew before it. Top of the page first (PDF y grows upward).
  return out.map((g) => placed.filter((p) => g.includes(p))).sort((a, b) => Math.max(...b.map((p) => p.box[3])) - Math.max(...a.map((p) => p.box[3])));
}

const turned = (p: Placed) => Math.abs(p.at[1]) > Math.abs(p.at[0]);

/** One figure's pictures drawn into one RGBA image at their places, as they are turned there, nearest pixel. */
function draw(group: Placed[]) {
  const x0 = Math.min(...group.map((p) => p.box[0]));
  const y1 = Math.max(...group.map((p) => p.box[3]));
  const w = Math.max(...group.map((p) => p.box[2])) - x0;
  const h = y1 - Math.min(...group.map((p) => p.box[1]));
  // As sharp as its sharpest picture, within MAX_WIDTH.
  const scale = Math.min(Math.max(...group.map((p) => (turned(p) ? p.pic.height : p.pic.width) / (p.box[2] - p.box[0]))), MAX_WIDTH / w);
  const W = Math.max(1, Math.round(w * scale));
  const H = Math.max(1, Math.round(h * scale));
  const rgba = new Uint8Array(W * H * 4).fill(255);
  for (const p of group) {
    const { box, pic, at: [a, b, c, d] } = p;
    const side = turned(p);
    const left = Math.round((box[0] - x0) * scale);
    const top = Math.round((y1 - box[3]) * scale);
    const bw = Math.max(1, Math.round((box[2] - box[0]) * scale));
    const bh = Math.max(1, Math.round((box[3] - box[1]) * scale));
    const row1 = Math.ceil(pic.width / 8);
    for (let y = 0; y < bh && top + y < H; y++) {
      for (let x = 0; x < bw && left + x < W; x++) {
        const across = side ? (b > 0 ? bh - 1 - y : y) : a < 0 ? bw - 1 - x : x;
        const down = side ? (c > 0 ? bw - 1 - x : x) : d < 0 ? bh - 1 - y : y;
        const sx = Math.min(pic.width - 1, Math.floor((across * pic.width) / (side ? bh : bw)));
        const sy = Math.min(pic.height - 1, Math.floor((down * pic.height) / (side ? bw : bh)));
        const o = ((top + y) * W + left + x) * 4;
        if (pic.kind === 1) {
          const v = (pic.data[sy * row1 + (sx >> 3)]! >> (7 - (sx & 7))) & 1 ? 255 : 0;
          rgba[o] = rgba[o + 1] = rgba[o + 2] = v;
        } else {
          const n = pic.kind === 2 ? 3 : 4;
          const s = (sy * pic.width + sx) * n;
          const alpha = n === 4 ? pic.data[s + 3]! / 255 : 1;
          // Transparent parts show what is under them, white at the last, as on the page.
          for (let k = 0; k < 3; k++) rgba[o + k] = Math.round(pic.data[s + k]! * alpha + rgba[o + k]! * (1 - alpha));
        }
      }
    }
  }
  return { width: W, height: H, rgba, box: { l: x0, b: y1 - h, r: x0 + w, t: y1 } };
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** RGBA pixels as a PNG file (RGB, as figures sit on white). */
export function png(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const raw = new Uint8Array(height * (width * 3 + 1));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) raw.set(rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 3), y * (width * 3 + 1) + 1 + x * 3);
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const v = new DataView(out.buffer);
    v.setUint32(0, data.length);
    out.set(new TextEncoder().encode(type), 4);
    out.set(data, 8);
    v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlibSync(raw, { level: 6 })), chunk("IEND", new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out;
}
