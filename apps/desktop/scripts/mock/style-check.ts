// Lints the rendered app against DESIGN.md's style rules, which a regex over CSS can't see:
//   nested frames   a box (visible edge or its own fill) inside another box on the page; only floating layers may nest
//   off-ramp text   a computed UI font size outside the DESIGN.md ramp (reading text has its own scale)
//   stray scroll    a horizontal scrollbar nobody asked for: content a few px wider than its scrolling column
//   icon            an icon (icons.tsx, skill icons) drawn at a size other than 20 or 40px (16 in a chip), so
//                   it is off the sizes the set is tuned at, or cut by a parent that hides overflow, so it reads as clipped,
//                   or bigger than the button it sits in, so it sits off the button's centre (F20)
//   icon bleed      a masked skill icon in the rounded corner of a parent that hides overflow: WebKit (the Mac app) lets
//                   the icon's unmasked colour through along the corner's soft edge, a hairline arc beside the icon (F105)
// Run against the mock (scripts/mock/README.md): bun apps/desktop/scripts/mock/style-check.ts [http://localhost:1420/]
// `bun run e2e` runs it too, on its own mock (ORE_BRIDGE names that mock's bridge port).
import { chromium, type Page } from "playwright";

const RAMP = [11, 12, 13, 14, 15, 16, 17, 20, 24, 28, 30, 40];
const url = process.argv[2] ?? "http://localhost:1420/";

async function audit(page: Page, screen: string) {
  // At rest: a skill's icon leans in under the pointer, which the last click left on its row (D-new-skill-flair).
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  const found = await page.evaluate((ramp) => {
    const out: string[] = [];
    const name = (el: Element) => el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : "");
    const floats = (el: Element) => !!el.closest('[role="dialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper], .popover, .panel, .toast, .popup');
    const isBox = (el: Element) => {
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden") return false;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 40) return false; // controls, chips and rows are not boxes
      const edges = ["Top", "Right", "Bottom", "Left"].filter((side) => parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0 && s.getPropertyValue(`border-${side.toLowerCase()}-style`) !== "none").length;
      const inset = /inset/.test(s.boxShadow) && !/inset\s+\d+px\s+0/.test(s.boxShadow);
      return edges >= 3 || inset;
    };
    for (const el of document.querySelectorAll("main *, .app *")) {
      if (!isBox(el) || floats(el)) continue;
      let up = el.parentElement;
      while (up && up !== document.body) {
        if (isBox(up) && !floats(up)) { out.push(`nested frame: ${name(el)} inside ${name(up)}`); break; }
        up = up.parentElement;
      }
    }
    const sizes = new Map<string, number>();
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest(".doc, .note-editor")) continue; // reading text has its own em-based scale
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      const px = parseFloat(getComputedStyle(el).fontSize);
      if (!ramp.includes(Math.round(px * 2) / 2)) { const k = `${px}px ${name(el)}`; sizes.set(k, (sizes.get(k) ?? 0) + 1); }
    }
    for (const [k] of sizes) out.push(`off-ramp text: ${k}`);
    for (const el of document.querySelectorAll("body *")) {
      const x = getComputedStyle(el).overflowX;
      if ((x === "auto" || x === "scroll") && el.scrollWidth > el.clientWidth) out.push(`stray scroll: ${name(el)} is ${el.scrollWidth - el.clientWidth}px too wide`);
    }
    const icons = [...document.querySelectorAll("svg[data-icon], .skill-icon.glyph")];
    for (const el of icons) {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).visibility === "hidden") continue;
      if (![16, 20, 40].includes(r.width) || r.height !== r.width) out.push(`icon: ${name(el)} in ${name(el.parentElement!)} drawn at ${r.width}x${r.height}`);
      const btn = el.parentElement?.closest("button");
      if (btn) {
        const u = btn.getBoundingClientRect();
        if (r.left < u.left - 0.5 || r.right > u.right + 0.5 || r.top < u.top - 0.5 || r.bottom > u.bottom + 0.5) out.push(`icon: ${name(el)} overhangs ${name(btn)} (${r.width}px in ${u.width}x${u.height})`);
      }
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
        const s = getComputedStyle(up);
        if (s.overflowX === "visible" && s.overflowY === "visible" && s.clipPath === "none") continue;
        const u = up.getBoundingClientRect();
        if (el.matches(".skill-icon.glyph")) {
          const corners = [["TopLeft", u.left, u.top], ["TopRight", u.right, u.top], ["BottomLeft", u.left, u.bottom], ["BottomRight", u.right, u.bottom]] as const;
          for (const [side, x, y] of corners) {
            const rad = parseFloat(s.getPropertyValue(`border-${side.replace(/[A-Z]/g, (c, i) => (i ? "-" : "") + c.toLowerCase())}-radius`)) || 0;
            if (rad && r.left < x + rad && r.right > x - rad && r.top < y + rad && r.bottom > y - rad) { out.push(`icon bleed: ${name(el)} in the rounded corner of ${name(up)}, which hides overflow`); break; }
          }
        }
        // The fold of a list that scrolls is not a cut: an icon half past the top or bottom of a scroller is on its
        // way in or out (Home's skills at the window's foot, once its rows grew, D453). Only its sides count there.
        const scrollsY = (s.overflowY === "auto" || s.overflowY === "scroll") && up.scrollHeight > up.clientHeight;
        const scrollsX = (s.overflowX === "auto" || s.overflowX === "scroll") && up.scrollWidth > up.clientWidth;
        const outX = !scrollsX && (r.left < u.left - 0.5 || r.right > u.right + 0.5), outY = !scrollsY && (r.top < u.top - 0.5 || r.bottom > u.bottom + 0.5);
        const past = r.left < u.left - 0.5 || r.right > u.right + 0.5 || r.top < u.top - 0.5 || r.bottom > u.bottom + 0.5;
        if (u.width && past && !outX && !outY) break; // past the fold only: whatever is above this scroller can't cut it further
        if (u.width && (outX || outY)) {
          // A scrolled-away icon is hidden, not clipped.
          if (r.bottom > u.top && r.top < u.bottom && r.right > u.left && r.left < u.right) out.push(`icon: ${name(el)} cut by ${name(up)}`);
          break;
        }
      }
    }
    return [...new Set(out)];
  }, RAMP);
  for (const f of found) console.log(`${screen}  ${f}`);
  return found.length;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
if (process.env.ORE_BRIDGE) await page.addInitScript(`window.__ORE_BRIDGE = ${Number(process.env.ORE_BRIDGE)}`);
await page.addInitScript({ path: new URL("./tauri.js", import.meta.url).pathname });
await page.goto(url);
await page.waitForTimeout(1500);
let n = await audit(page, "home");
// A skill with sources: the first row is one in no collection (they come first, D36), which has none.
await page.locator(".sidebar .side-item:not(.side-main)", { hasText: "Learning" }).first().click();
await page.waitForTimeout(1200);
n += await audit(page, "skill");
// Its sources are the list in the note's place's Reading tab: ⌘1.
await page.keyboard.press("Meta+1");
await page.locator(".desk-tabs [role=tab][aria-selected=true]", { hasText: "Reading" }).waitFor();
await page.waitForTimeout(800);
n += await audit(page, "skill sources");
await page.locator(".skill-page .list .row").first().click();
await page.waitForTimeout(1500);
n += await audit(page, "reader");
await browser.close();
console.log(n ? `${n} findings` : "clean");
process.exit(n ? 1 : 0);
