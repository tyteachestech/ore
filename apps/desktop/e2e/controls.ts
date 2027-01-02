// The every-control sweep (Tyler, 2026-11-29: "checks we can do to ensure the elements all work always"). It runs
// inside every journey's page, in the engine the app ships in, and looks at every button, link and field on every
// state the journeys reach, each time the screen comes to rest. A rule here is a rule for every screen at once: a
// bug Tyler finds that a rule could have seen adds a rule here, not only a journey for the one screen (apps/desktop/CLAUDE.md).
//
//   small tap     iPhone: a control answers a touch over less than 44×44 pt around its middle (Apple's HIG)
//   zoom field    iPhone: a field's text is under 16 px, so iOS zooms the page when it takes the keyboard
//   off screen    iPhone: a control is cut by the side of the screen, or the page scrolls sideways
//   unseen        iPhone: a control that takes a tap is drawn at no opacity, waiting for a pointer that never comes
//   no name       a control VoiceOver can land on has nothing to read out
//   stray ring    iPhone: the focus ring is drawn round most of the window: a page given focus so VoiceOver or the keys start there (#617)
//   dead press    a press on a control changes nothing on screen within a second
//   low contrast text he reads is under WCAG AA against what is behind it: 4.5:1, or 3:1 for large text (24 px, or
//                 18.66 px bold). Not a switched-off control's, nor text over a picture or a gradient
//   no ring       a control holding the keyboard's focus draws nothing for it: no outline, and no rule for its focus
//                 that changes its edge, fill or shadow (a field's caret is its mark)
//   faint ring    the focus outline is under 3:1 against what it is drawn on (WCAG 1.4.11)
//   cut text      iPhone: a control's words are cut off in height or run out of the control (seen at the largest
//                 text: the journeys that set iOS's Larger Text reach it; ORE_E2E_TYPE=1.647 with ORE_E2E_SURVEY
//                 runs every phone journey at that size and lists what the sweep saw)
//   silent wait   a press started a call that is still out two seconds later, and nothing in view says Ore is working
//                 (Nielsen's first heuristic, visibility of system status; Apple's HIG on progress indicators: Tyler
//                 2026-12-05, after an audiobook heard for 20 minutes showed its wait only at the top of the book)
//   hard cut      a menu or a list to pick from hides rows under its foot and fades nothing there, so it reads as
//                 the whole list (D281: `ref={more}`, more.ts)
//
// Not seen from here, and why: safe areas and the real keyboard (a browser has neither: the iPhone simulator),
// what the Mac's own WebKit paints (a blur, F914), speed (bench).
//
// `KNOWN` holds what the first run found and no one has fixed yet, each with its findings row. It only shrinks.

/** [rule, a part of the finding's text, why it stands]. A finding matching one is let by. */
export const KNOWN: [rule: string, includes: string, why: string][] = [];

/** Runs in the page before the app does. `phone`: the iPhone build. Findings land in `window.__controls`. */
export function sweep(phone: boolean) {
  const found = ((window as unknown as { __controls: Map<string, string> }).__controls = new Map<string, string>());
  const CONTROLS =
    'button, a[href], input:not([type="hidden"]), textarea, select, [contenteditable="true"], [role="button"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="switch"], [role="radio"], [role="checkbox"], [role="tab"], [role="option"]';
  // His own words and a source's own text: a link or a mark in running text is not a control with a size of its own.
  const TEXT = ".doc, .ProseMirror, .md, .answer-text";
  const label = (el: Element) => {
    const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
    const text = (el.getAttribute("aria-label") ?? (el as HTMLInputElement).placeholder ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 30);
    return `${el.tagName.toLowerCase()}${cls}${text ? ` “${text}”` : ""}`;
  };
  // The screen a control is on, so one finding is one place: the topmost phone screen or layer, or the Mac's main page.
  const where = (el: Element) => {
    const layer = el.closest('[role="dialog"], [role="menu"], [role="listbox"], .action-sheet, .sheet, .popover, .popup, .phone-tabs, .phone-skills, .phone-full, .side, .main > *');
    const cls = layer && typeof layer.className === "string" ? layer.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
    return layer ? `${layer.tagName.toLowerCase()}${cls ? "." + cls : ""}` : "page";
  };
  const add = (rule: string, el: Element, what: string) => {
    const key = `${rule}: ${label(el)} in ${where(el)}`;
    if (!found.has(key)) found.set(key, `${key}: ${what}`);
  };
  // Only what is still running: an entrance that ended and holds its last frame (fill: both) is at rest.
  // Nor one the scroll drives (a table's faded edge): it "runs" for good, and hid every button in a table from here.
  const moving = (el: Element | null) => { for (let a = el; a; a = a.parentElement) if (a.getAnimations().some((x) => x.playState === "running" && x.timeline === document.timeline)) return true; return false; };
  // Drawn, live and his to press now: not hidden, not switched off, not under a layer that has taken the screen.
  const live = (el: Element) => {
    const h = el as HTMLElement;
    if (!h.getClientRects().length || (h as HTMLButtonElement).disabled || h.getAttribute("aria-disabled") === "true") return false;
    // Inside a closed layer, not a closed layer's own trigger: Radix marks a button whose tooltip or menu is shut "closed" too.
    // And a source's page and tables, which a right-click menu opens from: their buttons are in no layer.
    if (h.closest('[aria-hidden="true"], [inert]') || (!h.matches(".doc button") && h.parentElement?.closest('[data-state="closed"]'))) return false;
    const s = getComputedStyle(h);
    return s.visibility !== "hidden" && s.pointerEvents !== "none";
  };
  // The part of the control's box inside every ancestor that clips, and the window.
  const seen = (el: Element) => {
    const b = el.getBoundingClientRect();
    const v = { top: Math.max(b.top, 0), left: Math.max(b.left, 0), bottom: Math.min(b.bottom, innerHeight), right: Math.min(b.right, innerWidth) };
    // A control drawn under 44 pt tall whose touch reaches past its box (a switch's ::after): at the top or foot of a
    // page that scrolls, the scroller's edge cuts that reach, and a scroll gives it back. Not a small tap (F1375).
    const reach = Math.max(0, (44 - b.height) / 2);
    let edge = false;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const c = getComputedStyle(a);
      if (c.overflowX !== "visible" || c.overflowY !== "visible") {
        const q = a.getBoundingClientRect();
        if (/auto|scroll/.test(c.overflowY) && a.scrollHeight > a.clientHeight && (q.top > b.top - reach || q.bottom < b.bottom + reach)) edge = true;
        v.top = Math.max(v.top, q.top); v.left = Math.max(v.left, q.left); v.bottom = Math.min(v.bottom, q.bottom); v.right = Math.min(v.right, q.right);
      }
    }
    return { b, v, edge, whole: v.top <= b.top + 0.5 && v.left <= b.left + 0.5 && v.bottom >= b.bottom - 0.5 && v.right >= b.right - 0.5 };
  };
  const named = (el: Element) => {
    const h = el as HTMLInputElement;
    if (h.getAttribute("aria-label")?.trim() || h.title?.trim() || h.placeholder?.trim()) return true;
    const by = h.getAttribute("aria-labelledby");
    if (by && by.split(/\s+/).some((id) => document.getElementById(id)?.textContent?.trim())) return true;
    if (h.id && document.querySelector(`label[for="${CSS.escape(h.id)}"]`)?.textContent?.trim()) return true;
    if (h.closest("label")?.textContent?.trim()) return true;
    if ([...h.querySelectorAll("img[alt], svg[aria-label], [aria-label]")].some((i) => (i.getAttribute("alt") ?? i.getAttribute("aria-label"))?.trim())) return true;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(h.tagName) || h.isContentEditable) return false;
    return !!h.textContent?.trim();
  };
  // How far around its middle a touch still lands on the control, each way (as `touchArea` in harness.ts): a small
  // glyph in a padded button, or one whose ::before reaches out, counts for what a finger gets.
  const touch = (el: Element) => {
    const r = el.getBoundingClientRect();
    const [cx, cy] = [r.x + r.width / 2, r.y + r.height / 2];
    const mine = (t: Element | null) => !!t && (el.contains(t) || t.closest(CONTROLS) === el || (!!t.closest("label") && t.closest("label") === el.closest("label")));
    const on = (x: number, y: number) => mine(document.elementFromPoint(x, y));
    if (!on(cx, cy)) return null;
    const reach = (dx: number, dy: number) => { let d = 0; while (d < 30 && on(cx + dx * (d + 0.5), cy + dy * (d + 0.5))) d += 0.5; return d; };
    return [reach(-1, 0) + reach(1, 0), reach(0, -1) + reach(0, 1)] as const;
  };
  // What takes the touch just past where the control stops answering, when that is inside its own box: what lies over it.
  const over = (el: Element) => {
    const r = el.getBoundingClientRect();
    const [cx, cy] = [r.x + r.width / 2, r.y + r.height / 2];
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const)
      for (let d = 0.5; d < 22; d += 0.5) {
        const [x, y] = [cx + dx * d, cy + dy * d];
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) break;
        const t = document.elementFromPoint(x, y);
        if (t && !el.contains(t) && t.closest(CONTROLS) !== el) return t;
      }
    return null;
  };
  // Lying over a control for now, as it should: a bar that stays put while the page scrolls under it, or a menu,
  // sheet or popover opened over the screen the control is on.
  const passing = (top: Element, el: Element) => {
    for (let a: Element | null = top; a && a !== document.body; a = a.parentElement) {
      if (a.contains(el)) return false;
      if (/^(fixed|sticky)$/.test(getComputedStyle(a).position) || a.matches('[role="menu"], [role="listbox"], [role="dialog"], .popover, .popup, .sheet, .action-sheet, .toast')) return true;
    }
    return false;
  };
  const opacity = (el: Element, reading = false) => {
    let o = 1;
    for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
      const alpha = Number(getComputedStyle(a).opacity);
      // A drag dims the row left behind or the panel about to close (D304). Still test the words at rest.
      if (reading && alpha < 1 && a.matches(".row.dragged, .app.folding .sidebar > *, .mynotes.folding > :not(.divider)")) continue;
      o *= alpha;
    }
    return o;
  };

  // Cut by the side of the screen itself, and his to tap there: the box it runs over, or null. Not cut by a strip that
  // scrolls sideways (which clips it first), nor a page pushed aside beneath the next one.
  const offScreen = (el: Element) => {
    if (!live(el) || moving(el)) return null;
    const { b, v } = seen(el);
    if (v.bottom - v.top < 1 || v.right - v.left < 1) return null;
    for (let a = el.parentElement; a; a = a.parentElement) if (a.scrollWidth > a.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(a).overflowX)) return null;
    const t = document.elementFromPoint((v.left + v.right) / 2, (v.top + v.bottom) / 2);
    if (!t || !(el.contains(t) || t.closest(CONTROLS) === el)) return null;
    return (b.left < -1 && v.left <= 0.5 && b.right > 1) || (b.right > innerWidth + 1 && v.right >= innerWidth - 0.5 && b.left < innerWidth - 1) ? b : null;
  };
  // Cut for a moment is a screen on its way in or out: twice on CI the sweep caught Review in the last frames of its
  // slide over Today, its animation no longer counted as running (F951). So a cut control is a finding only if it is
  // still cut once any slide (300 ms, `--t-4`) has had time to end. Timed by an animation, which runs on real time: a
  // journey's faked clock fires the page's timers early (fastForward) or never (pause). On a dot of its own, unseen,
  // outside <body>: WebKit never ends an animation with nothing to draw.
  const dots = new WeakSet<Node>();
  const later = (ms: number) => {
    const dot = document.createElement("i");
    dots.add(dot);
    document.documentElement.append(dot);
    dot.style.cssText = "position: fixed; left: 0; top: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none";
    return dot.animate([{ opacity: 0 }, { opacity: 0 }], ms).finished.then(() => dot.remove());
  };
  const cut = new Map<Element, Promise<void>>();
  const stillCut = (el: Element) => {
    if (!cut.has(el))
      cut.set(el, later(400).then(() => {
        cut.delete(el);
        const b = el.isConnected && offScreen(el);
        if (b) add("off screen", el, `it runs from ${Math.round(b.left)} to ${Math.round(b.right)} on a ${innerWidth} px screen`);
      }));
  };
  // Unseen for a moment is a menu's first frame, or its last: a finding only once any fade has had time to end.
  const unseen = new Map<Element, Promise<void>>();
  const stillUnseen = (el: Element) => {
    if (!unseen.has(el))
      unseen.set(el, later(400).then(() => {
        unseen.delete(el);
        if (el.isConnected && live(el) && !moving(el) && seen(el).whole && opacity(el) < 0.05) add("unseen", el, "it takes a tap but is drawn at no opacity (shown on hover on the Mac?)");
      }));
  };


  // A CSS colour as [r, g, b, a], whatever the engine wrote it as (rgb, color(srgb …), oklch): painted and read back.
  const inks = new Map<string, [number, number, number, number]>();
  let colorContext: CanvasRenderingContext2D | null | undefined;
  const ink = (css: string): [number, number, number, number] => {
    let c = inks.get(css);
    if (c) return c;
    const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(css);
    if (m) c = [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
    else {
      colorContext ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
      if (!colorContext) return [0, 0, 0, 0];
      colorContext.clearRect(0, 0, 1, 1);
      // A colour the canvas can't read keeps the one before it: start from none, so it reads as nothing.
      colorContext.fillStyle = "rgba(0, 0, 0, 0)";
      colorContext.fillStyle = css;
      colorContext.fillRect(0, 0, 1, 1);
      const d = colorContext.getImageData(0, 0, 1, 1).data;
      c = [d[0]!, d[1]!, d[2]!, d[3]! / 255];
    }
    inks.set(css, c);
    return c;
  };
  const compositeOver = (top: readonly number[], under: readonly number[]) => [0, 1, 2].map((i) => top[i]! * top[3]! + under[i]! * (1 - top[3]!));
  const lum = (c: readonly number[]) => { const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!); };
  const ratio = (a: readonly number[], b: readonly number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
  // The colour behind `el`, from its own fill down through its ancestors to the first solid one; null over a picture,
  // a gradient or a blur (not one colour), or when nothing solid lies under it.
  const ground = (el: Element | null): number[] | null => {
    const fills: [number, number, number, number][] = [];
    for (let a = el; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.backgroundImage !== "none" || (s.backdropFilter && s.backdropFilter !== "none")) return null;
      const c = ink(s.backgroundColor);
      if (c[3] > 0) fills.push(c);
      if (c[3] >= 0.995) return fills.reduceRight<number[]>((under, top) => compositeOver(top, under), [0, 0, 0]);
      // A layer of its own (fixed, a popup) with no fill lies over whatever is under it, which its ancestors are not.
      if (a !== el && /^(fixed|absolute)$/.test(s.position) && !fills.length) return null;
    }
    return null;
  };
  // In a layer closed or set aside, or in a control switched off: WCAG asks no contrast of it.
  const off = (el: Element) => !!el.closest("[inert], :is([role=dialog], [role=menu], [role=listbox], [role=tooltip])[data-state=closed], :disabled, [aria-disabled='true']");
  // Words he reads against what they are drawn on. One finding for each kind of text on a screen, not for each row.
  const contrast = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const done = new Set<Element>();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || done.has(el) || !n.textContent?.trim()) continue;
      done.add(el);
      if (!el.closest(".app, .phone-app, [role='dialog'], [role='menu'], [role='listbox'], .popover, .popup, .toast")) continue;
      // His own colours (a note's text), a source's own (its code, its tables), and what no one reads as words.
      if (el.closest(".ProseMirror, pre, code, .katex, math, svg, .doc td.covered, [data-contrast='own']")) continue;
      if (!el.getClientRects().length || off(el)) continue;
      const s = getComputedStyle(el);
      if (s.visibility === "hidden" || opacity(el) < 0.05 || moving(el)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getClientRects()[0];
      if (!r || r.width < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      // On top where it is drawn: text under a sheet, or clipped away, is not text he is reading.
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (at && !(at === el || el.contains(at) || at.contains(el)) && getComputedStyle(el).pointerEvents !== "none") continue;
      const low = faint(el);
      // It may be a fade that WebKit no longer lists as running: a popover's pop-in seen at 0.74 (F2217), a picked
      // button's fill half way to its new colour. A finding only if still faint once any fade has had time to end,
      // as `stillCut` waits.
      if (low && !dim.has(el)) dim.set(el, later(400).then(() => {
        dim.delete(el);
        const again = el.isConnected && el.getClientRects().length && !off(el) && opacity(el) >= 0.05 ? faint(el) : null; // faded out, or switched off since (an answer being saved)
        if (again) add("low contrast", el, again.why);
      }));
    }
  };
  const dim = new Map<Element, Promise<void>>();
  const faint = (el: Element) => {
    const s = getComputedStyle(el);
    const bg = ground(el);
    if (!bg) return null;
    const fg = ink(s.color);
    const o = opacity(el, true);
    const drawn = compositeOver([fg[0], fg[1], fg[2], fg[3] * o], bg);
    const px = parseFloat(s.fontSize);
    const need = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
    const got = ratio(drawn, bg);
    return got < need ? { why: `${got.toFixed(2)}:1, under ${need}:1 (${s.color}${o < 1 ? ` at ${o.toFixed(2)} opacity` : ""} on rgb(${bg.map(Math.round).join(", ")}), ${px} px)` } : null;
  };
  // Cut in height, or run out of the control they are in: a button whose words no longer fit (F100).
  const cutText = (el: Element) => {
    for (const t of [el, ...el.querySelectorAll("*")]) {
      if (![...t.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()) || !t.getClientRects().length) continue;
      // Words kept for VoiceOver alone (a 1 px box) are not words he sees.
      if (t.clientHeight <= 1 || t.clientWidth <= 1) continue;
      const s = getComputedStyle(t);
      if (s.overflowY !== "visible" && !/auto|scroll/.test(s.overflowY) && t.scrollHeight > t.clientHeight + 2 && !/\d/.test(s.webkitLineClamp)) return add("cut text", el, `its words are ${t.scrollHeight} px high in ${t.clientHeight} px`);
      // A number rolling to its next one leaves and comes through a slot that hides it.
      if (t === el || t.closest(".roll-slot")) continue;
      const [r, q] = [t.getBoundingClientRect(), el.getBoundingClientRect()];
      if (getComputedStyle(el).overflow === "visible" && s.position !== "absolute" && (r.bottom > q.bottom + 2 || r.top < q.top - 2 || r.right > q.right + 2 || r.left < q.left - 2)) return add("cut text", el, `its words run ${Math.round(Math.max(r.bottom - q.bottom, q.top - r.top, r.right - q.right, q.left - r.left))} px out of it`);
    }
  };
  // The rules that say what a focus looks like: any with :focus in its selector that sets something drawn.
  let focusRules: { parts: string[] }[] | undefined;
  // An outline counts by its style alone: `outline: none` also sets a colour and a width.
  // A shorthand set from a variable has no longhand to read until it is used, so the shorthands are named too.
  const DRAWN = ["outline-style", "box-shadow", "background", "border", "background-color", "background-image", "border-color", "border-top-color", "border-bottom-color", "border-left-color", "border-right-color", "color", "text-decoration-line", "opacity", "fill", "stroke"];
  const focusLooks = () => {
    if (focusRules) return focusRules;
    focusRules = [];
    const walk = (rules: CSSRuleList) => {
      for (const r of rules) {
        if (r instanceof CSSMediaRule && !matchMedia(r.conditionText).matches) continue;
        if (!(r instanceof CSSStyleRule)) { if ("cssRules" in r) walk((r as CSSGroupingRule).cssRules); continue; }
        if (!r.selectorText.includes(":focus")) continue;
        const draws = DRAWN.some((p) => { const v = r.style.getPropertyValue(p); return v && !/^(none|0(px)?|transparent|initial|inherit|unset)$/.test(v.trim()); });
        if (draws) focusRules!.push({ parts: r.selectorText.split(/,(?![^(]*\))/).filter((p) => p.includes(":focus")) });
      }
    };
    for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch { /* another origin's sheet */ } }
    return focusRules;
  };
  const keyRing = () => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body || !el.matches(CONTROLS) || !live(el) || moving(el)) return;
    let shown = false;
    try { shown = el.matches(":focus-visible"); } catch { /* an engine without it */ }
    // The iPhone rings nothing until a key is pressed: focus a screen handed on is VoiceOver's to show (styles.css).
    if (!shown || document.documentElement.matches(".phone:not([data-keys])")) return;
    // A field's caret is its mark.
    if (el.matches("input:not([type='checkbox'], [type='radio'], [type='range'], [type='button'], [type='submit']), textarea, [contenteditable='true']")) return;
    // A row of a menu or a list he arrows through is lit as the row he is on (Radix, cmdk), not ringed.
    if (el.matches('[data-highlighted], [data-selected="true"], [role="option"][aria-selected="true"]')) return;
    const s = getComputedStyle(el);
    if (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) {
      const on = ground(parseFloat(s.outlineOffset) < 0 ? el : el.parentElement);
      const c = ink(s.outlineColor);
      if (on) { const got = ratio(compositeOver(c, on), on); if (got < 3) add("faint ring", el, `its focus outline is ${got.toFixed(2)}:1 on what is behind it, under 3:1 (${s.outlineColor} on rgb(${on.map(Math.round).join(", ")}))`); }
      return;
    }
    // No outline: a rule for its focus that draws something, on it, inside it, or on what holds it.
    const near = (x: Element) => x === el || el.contains(x) || x.contains(el);
    for (const { parts } of focusLooks())
      for (const part of parts) {
        try { if ([...document.querySelectorAll(part.replace(/::[\w-]+(\([^)]*\))?\s*$/, ""))].some(near)) return; } catch { /* a selector this engine can't read */ }
      }
    add("no ring", el, "it holds the keyboard's focus and nothing is drawn for it");
  };

  // Asked of the list that scrolls itself: whether it has the strip that fades, not whether it shows now (a scroll moves it).
  const hardCut = () => {
    for (const el of document.querySelectorAll('[role="menu"], [role="listbox"], [cmdk-list]')) {
      if (el.scrollHeight - el.clientHeight < 2 || !el.clientHeight || !/auto|scroll/.test(getComputedStyle(el).overflowY) || el.closest('[data-state="closed"], [inert]')) continue;
      if (getComputedStyle(el, "::after").position !== "sticky") add("hard cut", el, `it hides ${el.scrollHeight - el.clientHeight} px of rows under its foot, and nothing says so`);
    }
  };

  const look = () => {
    // Narrowed, with the old, wider layout still standing (F1349, below): every size here is of a page on its way out.
    if (phone && document.documentElement.clientWidth > innerWidth) return;
    contrast();
    hardCut();
    // A journey that narrows the window (setViewportSize) can be looked at in the moment WebKit has the new
    // innerWidth and the old layout: on a bare page with one full-width block, 1 shrink in 40 read 320, with the
    // page still laid out (clientWidth) and scrolling 390 wide (F1349). A page that really scrolls
    // sideways is laid out at the screen's width and holds more: so only then.
    if (phone && document.documentElement.clientWidth <= innerWidth && document.documentElement.scrollWidth > innerWidth + 1) add("off screen", document.documentElement, `the page is ${document.documentElement.scrollWidth} px wide on a ${innerWidth} px screen`);
    // A feed heading takes a long press. Check its touch area without expecting a tap to act.
    for (const el of document.querySelectorAll(`${CONTROLS}, .phone-feed section > h2[tabindex]`)) {
      if (!live(el) || moving(el)) continue;
      // A note's own controls sit in its text but are not text: a toggle's arrow is a button to tap (real-use round 9).
      // Nor is a button Ore puts in a source: a table's Cover this column was 22 pt (F2849).
      const inText = !!el.closest(TEXT) && !el.matches("input, textarea, select, .toggle-caret, .doc button");
      if (!inText && el.closest('[role="menu"], [role="listbox"], [role="dialog"], .phone-app, .app') && !named(el)) add("no name", el, "nothing for VoiceOver to read out");
      if (!phone) continue;
      const { b, v, whole, edge } = seen(el);
      if (v.bottom - v.top < 1 || v.right - v.left < 1) continue;
      if (el.matches("input:not([type='checkbox'], [type='radio'], [type='range'], [type='file'], [type='button'], [type='submit'], [type='color']), textarea, select, [contenteditable='true']")) {
        const px = parseFloat(getComputedStyle(el).fontSize);
        if (px < 16) add("zoom field", el, `its text is ${px} px, under 16: iOS zooms the page when it takes the keyboard`);
      }
      if (inText) continue;
      if (offScreen(el)) stillCut(el);
      if (!whole) continue;
      cutText(el);
      if (opacity(el) < 0.05) { stillUnseen(el); continue; }
      const t = touch(el);
      if (!t || (t[0] >= 43 && t[1] >= 43) || (edge && t[0] >= 43)) continue;
      const top = over(el);
      if (top && (passing(top, el) || moving(top))) continue; // or on its way in: a fold's pages slide out from under their row
      add("small tap", el, `it answers a touch over ${t[0]}×${t[1]} pt, under 44×44 (drawn ${Math.round(b.width)}×${Math.round(b.height)}${top ? `, under ${label(top)}` : ""})`);
    }
  };

  // The focus ring round most of the window: a page the app gave focus, so VoiceOver or the arrow keys start from it.
  // iOS WebKit shows the ring on such a focus (#617). A small thing focus was sent to (a cell's output) keeps its ring.
  // Whether the stylesheets would draw an outline round `el` on a focus the engine chose to show: of the rules that
  // fit it when focused and set an outline, the one that wins (by specificity, then order) draws one. Read from the
  // rules, not from :focus-visible itself: iOS shows the ring on a focus the app sent after a tap, and a browser
  // here only after a key.
  const wouldRing = (el: Element) => {
    let best = -1, draws = false, n = 0;
    const weight = (sel: string) => (sel.match(/#[\w-]+/g)?.length ?? 0) * 10000 + (sel.match(/\.[\w-]+|\[[^\]]+\]|:(?!:|is\(|where\(|not\()[\w-]+/g)?.length ?? 0) * 100 + (sel.match(/(^|[\s>+~(])[a-z][\w-]*/g)?.length ?? 0);
    const walk = (rules: CSSRuleList) => {
      for (const r of rules) {
        if (r instanceof CSSMediaRule && !matchMedia(r.conditionText).matches) continue;
        if (!(r instanceof CSSStyleRule)) { if ("cssRules" in r) walk((r as CSSGroupingRule).cssRules); continue; }
        n++;
        const o = r.style.outline || r.style.outlineStyle;
        if (!o) continue;
        for (const part of r.selectorText.split(/,(?![^(]*\))/)) {
          let fits = false;
          try { fits = el.matches(part.replaceAll(":focus-visible", ":focus")); } catch { /* a selector this engine can't read */ }
          const w = weight(part) * 100000 + n;
          if (fits && w > best) { best = w; draws = r.style.outlineStyle !== "none" && !/none|^0/.test(o); }
        }
      }
    };
    for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch { /* another origin's sheet */ } }
    return draws;
  };
  const ring = () => {
    const el = document.activeElement as HTMLElement | null;
    if (!phone || !el || el === document.body || el.matches(CONTROLS) || moving(el)) return;
    const r = el.getBoundingClientRect();
    if (r.width * r.height > innerWidth * innerHeight * 0.4 && wouldRing(el)) add("stray ring", el, `a focus ring would be drawn round ${Math.round(r.width)}×${Math.round(r.height)} of a ${innerWidth}×${innerHeight} window when it has focus`);
  };

  // A press that changes nothing he can see: no element added, removed or changed, no focus moved, nothing scrolled,
  // within a second of it. Not for a field (the caret is its answer) nor for a link out of the app.
  // A menu opens as its button goes down: on a busy machine it stands there finished before the click comes, so that
  // press is answered already (F3274).
  let down: [Element, string | null] | null = null;
  addEventListener("pointerdown", (e) => {
    const el = (e.target as Element | null)?.closest?.(CONTROLS);
    down = el ? [el, el.getAttribute("aria-expanded")] : null;
  }, true);
  addEventListener("click", (e) => {
    const el = (e.target as Element | null)?.closest?.(CONTROLS);
    const [pressed, expanded] = down ?? [];
    down = null;
    if (el && el === pressed && el.getAttribute("aria-expanded") !== expanded) return;
    if (!el || !live(el) || el.matches("input, textarea, select, [contenteditable='true'], a[href^='http'], a[target]") || el.closest(TEXT)) return;
    // Already what a press would make it (the tab he is on, the choice that is picked): nothing to change.
    if (el.matches('[aria-selected="true"], [aria-checked="true"][role="radio"], [aria-current]:not([aria-current="false"]), [data-state="active"]')) return;
    const was = document.activeElement;
    let changed = false;
    const seenChange = () => (changed = true);
    // Its own pressed look fading back is not an answer: a move counts only on something else.
    const seenMove = (m: Event) => { if (!(m.target instanceof Node && el.contains(m.target))) changed = true; };
    // The sweep's own waiting (`later`) is no answer either.
    const mo = new MutationObserver((all) => {
      if (all.some((m) => !dots.has(m.target) && !(m.type === "childList" && [...m.addedNodes, ...m.removedNodes].every((n) => dots.has(n))))) changed = true;
    });
    mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    for (const t of ["scroll", "focusin", "focusout", "pagehide", "play", "pause"]) addEventListener(t, seenChange, { capture: true, once: true });
    for (const t of ["animationstart", "transitionrun"]) addEventListener(t, seenMove, true);
    setTimeout(() => {
      mo.disconnect();
      for (const t of ["animationstart", "transitionrun"]) removeEventListener(t, seenMove, true);
      // A click the app stopped on purpose is no press: the finger lifting after a hold, over the menu it opened (holdMenu, F945).
      if (!changed && !e.defaultPrevented && document.activeElement === was && el.isConnected) add("dead press", el, "a press on it changed nothing on screen within a second");
    }, 1000);
  }, true);

  // A press whose call is still out two seconds on (the rule is a second; two keeps a slow CI machine's ordinary
  // calls out of it), with nothing in view that says so: a toast, a working line, a bar, a busy or a switched-off control.
  // A toast counts only while it is a long step's (its Spinner): a done one's words are no wait.
  const STATUS = '[role="status"], [role="progressbar"], [aria-busy="true"], .waiting, [aria-label="Stop the reply"]'; // the last: a reply's words come in place of its dots
  // The commands that can take long (the AI, the network, work on the Mac): apps/desktop/test/waits.test.ts's SLOW and
  // feed, less the waits that list marks background (`models`) and `dig`, whose read and slow ask can't be told apart
  // from here (its ask's status is checked there). A write that is quick in use but held by a journey is not a wait.
  const SLOW_CMDS = ["enrich", "catch-up", "ask", "ask-library", "tutor", "grade", "key-points", "check", "research", "explain", "recap", "scope", "add", "tables", "audiobook", "reimport", "page-text", "recall"];
  const SLOW_FEED = ["follow", "open", "find", "--refresh"];
  const slow = (call: string) => { const [cmd, sub] = call.split(" "); return cmd === "feed" ? SLOW_FEED.includes(sub ?? "") : SLOW_CMDS.includes(cmd!); };
  // The calls out now, each by its own number (scripts/mock/tauri.js): two with the same words are two calls (F1243).
  const out = () => new Map((window as unknown as { __ORE_OUT?: Map<number, string> }).__ORE_OUT ?? []);
  const inView = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && getComputedStyle(el).visibility !== "hidden";
  };
  // The calls out as the next press or key came: a press's own calls end there (F1241: Enter sent an
  // ask a quarter second after Check, and Check was blamed for it).
  let next: (() => void)[] = [];
  const nextInput = () => { const was = next; next = []; for (const f of was) f(); };
  for (const t of ["keydown", "pointerdown", "click"]) addEventListener(t, nextInput, true);
  addEventListener("click", (e) => {
    const el = (e.target as Element | null)?.closest?.(CONTROLS);
    if (!el || el.closest(TEXT)) return;
    // The press's own calls are the ones that began in the half second after it, before any other press or key.
    const before = out();
    let upTo: Map<number, string> | null = null;
    // Queued after this click's own nextInput ran, so it ends at the next one.
    queueMicrotask(() => next.push(() => (upTo ??= out())));
    setTimeout(() => {
      const started = [...(upTo ?? out())].filter(([n, c]) => !before.has(n) && slow(c));
      if (!started.length) return;
      setTimeout(() => {
        const now = out();
        // Finish finds the key points while he writes what he remembers (D56): nothing waits on them yet, and the steps
        // that do say so. Whether he had pressed on within two seconds only told how fast the machine was.
        const writing = [...document.querySelectorAll("section.quiz textarea")].some(inView);
        const still = started.filter(([n, c]) => now.has(n) && !(writing && c.startsWith("key-points ")));
        if (!still.length || (el.isConnected && (el as HTMLButtonElement).disabled)) return;
        if (![...document.querySelectorAll(STATUS)].some(inView)) add("silent wait", el, `“ore ${still[0]![1]}” was still out two seconds after the press, and nothing in view said Ore was working`);
      }, 1500);
    }, 500);
  }, true);

  // Looked at once the screen has been still for two painted frames after its last change, and as the journey ends.
  let timer = 0;
  const queue = () => { clearTimeout(timer); timer = window.setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => { look(); ring(); keyRing(); })), 120); };
  addEventListener("DOMContentLoaded", () => new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "data-state", "aria-hidden", "open"] }));
  addEventListener("focusin", queue, true);
  addEventListener("resize", queue);
  // The journey's last look: a control cut now is looked at again once a slide would have ended, as any other is.
  (window as unknown as { __controlsCheck: () => Promise<string[]> }).__controlsCheck = async () => {
    look();
    ring();
    keyRing();
    await Promise.all([...cut.values(), ...dim.values(), ...unseen.values()]);
    return [...found.values()];
  };
}

/** The script a journey's page starts with. */
export const controlsScript = (phone: boolean) => `(${sweep.toString()})(${phone})`;
