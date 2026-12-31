import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { boldFontWeights, scaleFontSizes, typeScale } from "../src/phone/dynamic-type";

const css = ["styles.css", "retro.css", "home.css"].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")).join("\n");

function screen(preference?: string, phone = false) {
  const w = new Window(phone ? { width: 390, height: 844 } : {});
  const d = w.document;
  const style = d.createElement("style");
  // happy-dom doesn't expose Apple's accessibility switches. Enable only the requested media block.
  style.textContent = preference ? css.replaceAll(`@media (${preference})`, "@media screen") : css;
  if (phone) {
    d.documentElement.className = "phone";
    style.textContent = scaleFontSizes(boldFontWeights(style.textContent));
  }
  d.head.append(style);
  d.documentElement.dataset.page = "light";
  return w;
}

// WCAG relative luminance, compositing the ring on the surface behind it before comparing.
function contrast(foreground: string, background: string) {
  const [r, g, b, alpha] = Bun.color(foreground, "[rgba]")!;
  const base = Bun.color(background, "[rgb]")!;
  const ink = [r, g, b].map((v, i) => (v * alpha + base[i]! * (255 - alpha)) / 255);
  const linear = (x: number) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  const luma = (rgb: number[]) => rgb.reduce((l, v, i) => l + linear(v / 255) * [0.2126, 0.7152, 0.0722][i]!, 0.05);
  const ratio = luma(ink) / luma(base);
  return Math.max(ratio, 1 / ratio);
}

test.each([false, true])("text and focus contrast on the page, controls and menus, including the light reader (Increase Contrast %p)", (more) => {
  const w = screen(more ? "prefers-contrast: more" : undefined);
  const d = w.document;
  const low: string[] = [];
  for (const mode of ["home", "reader-pane"]) {
    d.body.innerHTML = `<div class="${mode}"></div>`;
    for (const bg of ["bg", "bg-raised", "bg-hover", "bg-float", "float-hover", "float-active", "key-hover"]) {
      const text = ["float-active", "key-hover"].includes(bg) ? "muted" : "faint";
      const probe = d.createElement("span");
      probe.style.cssText = `background: var(--${bg}); color: var(--${text}); outline: 2px solid var(--focus)`;
      d.body.firstElementChild!.append(probe);
      const s = w.getComputedStyle(probe);
      for (const [name, ink, min] of [[text, s.color, more ? 7 : 4.5], ["focus", s.outlineColor, more ? 4.5 : 3]] as const) {
        const ratio = contrast(ink, s.backgroundColor);
        if (ratio < min) low.push(`${mode}: ${name} on ${bg} is ${ratio.toFixed(2)}:1`);
      }
    }
  }
  w.close();
  expect(low).toEqual([]);
});

test("words in a skill's colour take some of the text's, as pink alone is 4.2:1 on white; its icons and marks keep it whole", () => {
  const bare = [...css.matchAll(/^([^\n{}]+)\{[^{}]*(?<![-\w])color: var\(--skill\b/gm)].map((m) => m[1]!.trim());
  expect(bare.filter((s) => !/(?:svg|::marker)$/.test(s))).toEqual([]);
});

test("Reduce Transparency keeps recall answers and hidden passages behind an opaque surface", () => {
  const w = screen("prefers-reduced-transparency: reduce");
  const d = w.document;
  d.body.innerHTML = '<div class="overlay recall"></div><div class="reader-pane"><div class="hide-veil on"></div></div>';
  for (const layer of d.querySelectorAll(".recall, .hide-veil")) {
    const s = w.getComputedStyle(layer);
    expect(Bun.color(s.backgroundColor, "[rgba]")?.[3]).toBe(255);
    expect(s.getPropertyValue("backdrop-filter")).toBe("none");
  }
  w.close();
});

test("a source or skill name leads the Mac list, above its section label and its metadata", () => {
  const w = screen();
  const d = w.document;
  d.body.innerHTML = `<div class="home"><div class="home-step home-read"><div class="home-text"><button class="home-title home-open"><span>How memory changes</span></button>
    <p class="home-sub">Nature</p></div><p class="home-time">12 min left</p></div></div>
    <div class="cp-section"><h3>Learning</h3></div>
    <div class="list"><div class="row"><span class="row-main"><span class="row-line"><span class="title">How memory changes</span></span></span></div></div>`;
  const size = (selector: string) => parseFloat(w.getComputedStyle(d.querySelector(selector)!).fontSize);
  for (const less of [".home-sub", ".home-time"]) expect(size(".home-read .home-title")).toBeGreaterThan(size(less));
  expect(size(".row .title")).toBeGreaterThan(size(".cp-section h3"));
  w.close();
});

test("phone fields grow with Dynamic Type without crossing the 16px zoom threshold at small sizes", () => {
  const w = screen(undefined, true);
  const d = w.document;
  d.body.innerHTML = '<input type="search"><textarea class="field"></textarea><input class="cp-input"><select></select>';
  for (const body of [14, 17, 28]) {
    d.documentElement.style.setProperty("--type", String(typeScale(body)));
    for (const field of d.body.children) {
      // happy-dom resolves variables but leaves CSS arithmetic unevaluated.
      const px = w.getComputedStyle(field).fontSize;
      const [, floor, base, scale] = px.match(/^calc\((?:max\(([\d.]+)px, )?([\d.]+)px \* ([\d.]+)\)?\)$/) ?? [];
      const size = Math.max(Number(floor ?? 0), Number(base) * Number(scale));
      expect(size).toBeCloseTo(Math.max(16, (field.className === "cp-input" ? 17 : 16) * typeScale(body)));
    }
  }
  w.close();
});

test("a selected segment has its own fill and a disabled choice stays legible", () => {
  const w = screen();
  const d = w.document;
  d.body.innerHTML = '<div class="seg"><button class="seg-item" data-state="on" disabled>10</button></div>';
  const track = w.getComputedStyle(d.querySelector(".seg")!);
  const chosen = w.getComputedStyle(d.querySelector("button")!);
  expect(chosen.backgroundColor).not.toBe(track.backgroundColor);
  const opacity = Number(track.opacity || 1) * Number(chosen.opacity || 1);
  expect(opacity).toBeGreaterThanOrEqual(0.45);
  expect(opacity).toBeLessThan(1);
  w.close();
});

test("phone highlight choices fit their track and every daily goal gets a 44pt target", () => {
  const w = screen(undefined, true);
  const d = w.document;
  d.body.innerHTML = `<div class="popup"><div class="intents"><button class="intent">Key point</button></div></div>
    <div class="phone-settings"><div class="settings-row-control"><div class="seg">
      ${[5, 10, 15, 20, 25, 30, 45, 60].map((n) => `<button class="seg-item">${n}</button>`).join("")}
    </div></div></div>`;
  const style = (sel: string) => w.getComputedStyle(d.querySelector(sel)!);
  const track = style(".intents").height;
  expect(parseFloat(style(".intent").minHeight)).toBeGreaterThanOrEqual(44);
  expect(track === "auto" || parseFloat(track) >= 44).toBe(true);
  expect(parseFloat(style(".seg-item").minWidth)).toBeGreaterThanOrEqual(44);
  expect(style(".seg").flexWrap).toBe("wrap");
  w.close();
});

test("icon controls show keyboard focus and a distinct press, and a disabled icon stays still", () => {
  const w = screen();
  const d = w.document;
  // happy-dom implements focus but has no pointing device. Resolve the same selectors using attributes.
  const style = d.querySelector("style")!;
  style.textContent = style.textContent.replaceAll("@media (hover: hover)", "@media screen")
    .replaceAll(":hover", "[data-hover]").replaceAll(":active", "[data-press]");
  d.body.innerHTML = '<button class="icon-btn"></button><button class="icon-button"></button>';
  for (const button of d.querySelectorAll("button")) {
    const fill = () => w.getComputedStyle(button).backgroundColor;
    button.focus();
    const rest = fill();
    expect(w.getComputedStyle(button).outlineWidth).toBe("2px");
    button.blur();
    button.dataset.hover = "";
    const hover = fill();
    expect(hover).not.toBe(rest);
    button.dataset.press = "";
    expect(fill()).not.toBe(hover);
    button.disabled = true;
    expect(fill()).toBe(rest);
  }
  w.close();
});

test("the current destination has a typographic cue on Mac and iPhone, even without color", () => {
  const w = screen();
  w.document.body.innerHTML = '<button class="side-item side-main on">Home</button><nav class="phone-tabs"><button aria-current="page">Sources</button></nav>';
  const weights = [...w.document.querySelectorAll("button")].map(b => w.getComputedStyle(b).fontWeight);
  w.close();
  expect(weights).toEqual(["600", "600"]);
});

test("large phone text can wrap a course name and long skill title", () => {
  const w = screen(undefined, true);
  w.document.body.innerHTML = '<nav class="phone-skills"><button><span class="phone-title">My professional skill</span></button></nav><div class="phone-sources"><button class="phone-course"><span class="phone-title phone-two"><span>Advanced project planning</span></span></button></div>';
  const styles = [...w.document.querySelectorAll(".phone-skills span, .phone-course span span")].map(b => w.getComputedStyle(b).whiteSpace);
  w.close();
  expect(styles).toEqual(["normal", "normal"]);
});

test("rehearsal conflict actions are separated, wrap and stay reachable at larger text sizes", () => {
  const w = screen(undefined, true);
  w.document.body.innerHTML = '<section class="rehearsal"><div role="alert"><div class="rehearsal-choices"><button>Keep my edits</button><button>Use latest plan</button></div></div></section>';
  const style = w.getComputedStyle(w.document.querySelector("div.rehearsal-choices")!);
  expect(style.flexWrap).toBe("wrap");
  expect(style.gap).toBe("12px");
  w.close();
});

// Month rehearsal, papers M2: a paper's figures are black lines on nothing, and on the dark page they vanished.
test("a figure with a see-through background keeps its black lines readable, in the text, enlarged and in Review", () => {
  const w = screen();
  const d = w.document;
  for (const page of ["dark", "light"]) {
    d.documentElement.dataset.page = page;
    for (const at of ["reader-pane|doc", "figure-zoom|x", "figure-view|x", "review|review-q", "review|review-answer", "review|review-figure"]) {
      const [outer, inner] = at.split("|");
      d.body.innerHTML = `<div class="${outer}"><div class="${inner}"><img alt="A figure"></div></div>`;
      const s = w.getComputedStyle(d.querySelector("img")!);
      const behind = Bun.color(s.backgroundColor || "transparent", "[rgba]")?.[3] ? s.backgroundColor : page === "light" && outer === "reader-pane" ? "#fbfbfa" : "#111111";
      expect({ page, at, readable: contrast("#000000", behind) >= 4.5 }).toEqual({ page, at, readable: true });
    }
  }
});

test("the quiet words on a picked menu row and a picked Settings result keep their contrast in dark (LOOKS-13)", () => {
  const w = screen();
  const d = w.document;
  d.body.innerHTML = `<div cmdk-item="" data-selected="true"><span class="sub">Create</span></div><div class="settings-result" aria-selected="true"><small>Review</small></div>`;
  const muted = d.createElement("i");
  muted.style.color = "var(--muted)";
  d.body.append(muted);
  for (const e of [d.querySelector(".sub")!, d.querySelector("small")!]) expect(w.getComputedStyle(e).color).toBe(w.getComputedStyle(muted).color);
});

test("An empty review picker box has 3:1 contrast on both themes and devices", () => {
  // happy-dom drops fractional borders. Resolve the border ink as text on the same panel.
  const border = css.match(/\.pick-box \{[^}]*border: [\d.]+px solid (var\(--[\w-]+\));/)?.[1];
  expect(border).toBeDefined();
  for (const phone of [false, true]) {
    const w = screen(undefined, phone);
    const d = w.document;
    d.body.innerHTML = `<div class="panel review-pick" style="color: ${border}"></div>`;
    for (const theme of ["light", "dark"]) {
      d.documentElement.dataset.theme = theme;
      const panel = w.getComputedStyle(d.querySelector(".review-pick")!);
      expect(contrast(panel.color, panel.backgroundColor)).toBeGreaterThanOrEqual(3);
    }
    w.close();
  }
});
