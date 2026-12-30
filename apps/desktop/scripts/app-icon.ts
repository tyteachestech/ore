// The app icon (D221, D-new-app-icon-flow): a pickaxe in dots that follow its form (arcs along the head, straight rows
// down the handle), white at the head fading to gray at the grip, centred on the dark tile. Draws it and writes every
// icon file for the Mac app (the tile is 824 of 1024, with its shadow) and the iPhone app (the full square, no
// transparency). The Mac's need Xcode (iconutil and actool).
//   bun apps/desktop/scripts/app-icon.ts [--preview <dir>]   (--preview writes mac.png and phone.png there only)
// The iPhone's Xcode icon set goes to apps/phone/src-tauri/icons/ios, and every phone build copies it into the Xcode
// project (`beforeBuildCommand`), which is not in git and starts with Tauri's stock icons in each worktree.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A dot's centre, its size as a share of the pitch, and its tone from gray (0) to white (1). */
type Dot = { x: number; y: number; size: number; tone: number };
/** The arc the head follows: its radius, and how far it swings to each side. */
const R = 430;

/** The pick upright, its head an arc whose crown is at y 0, then turned 45°. `n` dots across the head, `p` apart.
 *  The head's band narrows toward each tip and its dots shrink with it, then each row loses a dot until one is left, so
 *  the tip is a point and no speck floats off an edge. */
function pickDots(p: number, n: number, sweep: number): Dot[] {
  const out: Dot[] = [], A = (R * sweep * Math.PI) / 180, W = n * p;
  const wide = (u: number) => W * (0.34 + 0.66 * Math.max(0, 1 - (u / A) ** 2) ** 0.85);
  for (const side of [1, -1]) {
    const put = (u: number, v: number, size: number, tone: number) => {
      const a = (side * (u + p / 2)) / R;
      out.push({ x: (R + v) * Math.sin(a), y: R - (R + v) * Math.cos(a), size, tone: clamp(tone) });
    };
    // Lit from outside the curve, and a little dimmer toward the lower tip.
    const tone = (u: number, f: number) => 0.86 + 0.14 * f - (side > 0 ? 0.1 * (u / A) : 0);
    const us = [0];
    while (us.at(-1)! < A) us.push(us.at(-1)! + wide(us.at(-1)!) / n);
    const k = A / us.at(-1)!;
    for (const u of us) for (let i = 0; i < n; i++) {
      const f = ((i + 0.5) / n) * 2 - 1, w = wide(u * k);
      put(u * k, (f * w) / 2, w / n / p, tone(u * k, f));
    }
    const last = wide(A) / n;
    for (let m = n - 1; m > 0; m--) for (let i = 0; i < m; i++) put(A + last * 0.92 * (n - m), (i - (m - 1) / 2) * last, last / p, tone(A, 0));
  }
  // The handle, three dots wide, and its end showing past the head.
  const top = W / 2 + 0.95 * p, rows = Math.round((585 - top) / p);
  for (let r = 0; r <= rows; r++) for (const x of [-1, 0, 1]) {
    const t = r / rows;
    out.push({ x: x * p, y: top + r * p, size: (x && r === rows ? 0.62 : 1) * lerp(1, 0.84, t), tone: lerp(0.68, 0.2, t) - 0.05 * x });
  }
  for (const x of [-1, 0, 1]) out.push({ x: x * p, y: -top, size: 1, tone: 0.66 - 0.05 * x });
  return out.map((d) => ({ ...d, x: (d.x - d.y) * Math.SQRT1_2, y: (d.x + d.y) * Math.SQRT1_2 }));
}

/** Three drawings: the full one; at 128 px fuller, brighter dots, so it keeps its white; at 64 px and under, where a dot
 *  is less than two pixels and turns to gray mush, bigger dots that fuse into one shape (as a cut gem's do, D236). */
const DRAWINGS = {
  full: { p: 27, n: 5, sweep: 47, span: 520, grow: 1, tone: (t: number) => t, lit: true },
  mid: { p: 27, n: 5, sweep: 47, span: 520, grow: 1.12, tone: (t: number) => t * 0.92 + 0.14, lit: false },
  small: { p: 34, n: 4, sweep: 47, span: 600, grow: 1.42, tone: (t: number) => t + 0.14, lit: false },
};
const drawingFor = (size: number) => (size <= 64 ? "small" : size <= 128 ? "mid" : "full");

/** The dots as SVG circles, their ink centred on the canvas, `scale` times the Mac icon's size. */
function drawn(kind: keyof typeof DRAWINGS, scale: number) {
  const { p, n, sweep, span, grow, tone, lit } = DRAWINGS[kind];
  const dots = pickDots(p, n, sweep), rad = (d: Dot) => 0.46 * p * d.size;
  const x0 = Math.min(...dots.map((d) => d.x - rad(d))), x1 = Math.max(...dots.map((d) => d.x + rad(d)));
  const y0 = Math.min(...dots.map((d) => d.y - rad(d))), y1 = Math.max(...dots.map((d) => d.y + rad(d)));
  const k = (span * scale) / Math.max(x1 - x0, y1 - y0);
  const circles = (fill: (d: Dot) => string) => dots.map((d) =>
    `<circle cx="${(512 + (d.x - (x0 + x1) / 2) * k).toFixed(2)}" cy="${(512 + (d.y - (y0 + y1) / 2) * k).toFixed(2)}" r="${(rad(d) * k * grow).toFixed(2)}" fill="${fill(d)}"/>`).join("");
  const gray = (d: Dot) => { const t = clamp(tone(d.tone)); return `rgb(${[74, 74, 77].map((v) => Math.round(lerp(v, 255, t))).join(",")})`; };
  return lit ? `<g filter="url(#ds)">${circles(gray)}</g>${circles(() => "url(#dm)")}` : circles(gray);
}

/** The tile lit from above, and each dot's highlight and shadow. */
const DEFS = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2d2d2f"/><stop offset=".55" stop-color="#1a1a1b"/><stop offset="1" stop-color="#101011"/></linearGradient>
<radialGradient id="lp" cx=".36" cy=".2" r=".8"><stop stop-color="#fff" stop-opacity=".09"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="rm" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".2"/><stop offset=".22" stop-color="#fff" stop-opacity=".07"/><stop offset=".8" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient>
<radialGradient id="dm" cx=".38" cy=".28" r=".82"><stop stop-color="#fff" stop-opacity=".55"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".24"/></radialGradient>
<filter id="ds" x="-10%" y="-10%" width="120%" height="125%" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="7" stdDeviation="5" flood-color="#000" flood-opacity=".75"/></filter>
<filter id="ts" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-opacity=".42"/></filter>`;
/** macOS: the tile is 824 of the 1024 canvas with a 185 corner, a hairline edge and its own shadow. */
const macSvg = (size: number) => { const t = `x="100" y="100" width="824" height="824" rx="185"`; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs>${DEFS}</defs>
<rect ${t} fill="#111" filter="url(#ts)"/><rect ${t} fill="url(#g)"/><rect ${t} fill="url(#lp)"/><rect x="102.5" y="102.5" width="819" height="819" rx="182.5" fill="none" stroke="url(#rm)" stroke-width="5"/>${drawn(drawingFor(size), 1)}</svg>`; };
/** iPhone: the full square, which iOS rounds itself. */
const phoneSvg = (size: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs>${DEFS}</defs><rect width="1024" height="1024" fill="url(#g)"/><rect width="1024" height="1024" fill="url(#lp)"/>${drawn(drawingFor(size), 1024 / 824)}</svg>`;

/** The Mac's icon.icns, and Assets.car: current macOS draws the second, and with only the first it puts a light frame
 *  round the icon at 16 and 32 px. Apple's own tools write both: an .icns packed by hand with PNGs at 16 and 32 px
 *  showed there as coloured noise. */
function macIcon(png: Map<number, Buffer>, icns: string, car?: string) {
  const tmp = mkdtempSync(join(tmpdir(), "ore-icon-")), flat = join(tmp, "icon.iconset"), set = join(tmp, "A.xcassets/AppIcon.appiconset");
  for (const dir of [flat, set, join(tmp, "out")]) mkdirSync(dir, { recursive: true });
  const images = [16, 32, 128, 256, 512].flatMap((pt) => [1, 2].map((scale) => ({ idiom: "mac", size: `${pt}x${pt}`, scale: `${scale}x`, filename: `icon_${pt}x${pt}${scale === 2 ? "@2x" : ""}.png` })));
  for (const i of images) for (const dir of [flat, set]) writeFileSync(join(dir, i.filename), png.get(parseInt(i.size) * parseInt(i.scale))!);
  execFileSync("iconutil", ["-c", "icns", flat, "-o", icns]);
  if (!car) return;
  writeFileSync(join(set, "Contents.json"), JSON.stringify({ images, info: { version: 1, author: "xcode" } }));
  execFileSync("xcrun", ["actool", join(tmp, "A.xcassets"), "--compile", join(tmp, "out"), "--platform", "macosx", "--minimum-deployment-target", "13.0", "--app-icon", "AppIcon", "--output-partial-info-plist", join(tmp, "p.plist")]);
  copyFileSync(join(tmp, "out/Assets.car"), car);
}

/** The Xcode icon set's files and their pixel sizes. */
const IOS: [string, number][] = [["20x20@1x", 20], ["20x20@2x", 40], ["20x20@2x-1", 40], ["20x20@3x", 60], ["29x29@1x", 29], ["29x29@2x", 58], ["29x29@2x-1", 58], ["29x29@3x", 87],
  ["40x40@1x", 40], ["40x40@2x", 80], ["40x40@2x-1", 80], ["40x40@3x", 120], ["60x60@2x", 120], ["60x60@3x", 180], ["76x76@1x", 76], ["76x76@2x", 152], ["83.5x83.5@2x", 167], ["512@2x", 1024]];

if (import.meta.main) {
  const at = process.argv.indexOf("--preview"), preview = at >= 0 ? process.argv[at + 1] : undefined;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // Each size is drawn from the vectors at that size, never scaled down from a bigger picture.
  const shoot = async (svg: string, size: number, clear: boolean) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0;background:${clear ? "transparent" : "#1b1b1b"}">${svg.replace("<svg ", `<svg width="${size}" height="${size}" style="display:block" `)}</body>`);
    return page.screenshot({ omitBackground: clear });
  };
  // Tauri refuses an icon PNG with no alpha channel, and a screenshot of an opaque page has none (it stopped every
  // iPhone build once). A canvas always writes RGBA, so Tauri's files come from one.
  const rgba = async (svg: string, size: number) => {
    const url = await page.evaluate(async ([svg, size]) => {
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await img.decode();
      const c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d")!.drawImage(img, 0, 0, size, size);
      return c.toDataURL("image/png");
    }, [svg, size] as const);
    const png = Buffer.from(url.split(",")[1]!, "base64");
    if (png[25] !== 6) throw new Error(`icon at ${size}px is not RGBA`);
    return png;
  };
  if (preview) {
    mkdirSync(preview, { recursive: true });
    writeFileSync(join(preview, "mac.png"), await shoot(macSvg(1024), 1024, true));
    writeFileSync(join(preview, "phone.png"), await shoot(phoneSvg(1024), 1024, false));
  } else {
    for (const [app, svg] of [["desktop", macSvg], ["phone", phoneSvg]] as const) {
      const dir = join(import.meta.dir, "../..", app, "src-tauri/icons"), png = new Map<number, Buffer>();
      for (const size of [16, 32, 64, 128, 256, 512, 1024]) png.set(size, await rgba(svg(size), size));
      for (const [name, size] of [["32x32", 32], ["128x128", 128], ["128x128@2x", 256], ["icon", 512]] as const) writeFileSync(join(dir, `${name}.png`), png.get(size)!);
      macIcon(png, join(dir, "icon.icns"), app === "desktop" ? join(dir, "Assets.car") : undefined);
    }
    // Opaque, with no alpha channel: what the App Store asks of an iPhone icon.
    const set = join(import.meta.dir, "../../phone/src-tauri/icons/ios");
    mkdirSync(set, { recursive: true });
    for (const [name, size] of IOS) writeFileSync(join(set, `AppIcon-${name}.png`), await shoot(phoneSvg(size), size, false));
  }
  await browser.close();
}
