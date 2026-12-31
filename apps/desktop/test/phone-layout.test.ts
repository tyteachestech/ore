import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

test("Free recall can wrap Mark done without saving above Continue on a narrow phone", () => {
  expect(css.match(/\.phone \.quiz-q\.recall ~ \.quiz-foot \{([^}]+)\}/)?.[1]).toContain("flex-wrap: wrap");
  const skip = css.match(/\.phone \.quiz-q\.recall ~ \.quiz-foot \.quiz-ghost \{([^}]+)\}/)?.[1];
  expect(skip).toContain("height: auto");
  expect(skip).toContain("white-space: normal");
});

test("Rename stays inside Today and Sources and the field itself takes a 44pt tap", () => {
  const home = readFileSync(new URL("../src/home.css", import.meta.url), "utf8");
  const today = home.match(/\.phone \.home-source \.row-rename \{([^}]+)\}/)?.[1] ?? "";
  const sources = css.match(/\.phone-sources \.phone-row-rename input \{([^}]+)\}/)?.[1] ?? "";
  for (const field of [today, sources]) {
    expect(field).toContain("min-width: 0");
    expect(field).toContain("height: 44px");
  }
  expect(today).toContain("width: calc(100% + 10px)");
  expect(sources).toContain("margin-left: -6px");
});

test("Reading and Questions leave three whole buttons below the grabber before search opens", () => {
  const top = css.match(/\.phone-skill-sheet \.sheet-top:has\(\.sheet-head > \.icon-btn\) \{([^}]+)\}/)?.[1] ?? "";
  const title = css.match(/\.phone-skill-sheet \.sheet-head h2:has\(\+ \.icon-btn\) \{([^}]+)\}/)?.[1] ?? "";
  expect(top).toContain("padding-top: clamp(14px, calc(14px + (var(--type, 1) - 1) * 240px), 38px)");
  expect(title).toContain("min-width: 0");
  expect(title).toContain("min(calc(22px * var(--type, 1)), calc((100vw - 196px) / 5.25))");
  expect(css).toMatch(/\.phone-skill-sheet \.sheet-head > \.icon-btn \{ flex: none;/);
});

const overview = readFileSync(new URL("../src/skill/skill-home.css", import.meta.url), "utf8");

test("Skill overview uses the phone type transform and makes room for scaled actions", async () => {
  const vite = readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8");
  expect(vite.match(/name: "dynamic-type"[\s\S]*?\.test\(id\)/)?.[0] ?? "").toContain("skill\\/skill-home");
  const { scaleFontSizes, boldFontWeights } = await import("../src/phone/dynamic-type");
  const scaled = scaleFontSizes(boldFontWeights(overview));
  expect(scaled).toMatch(/\.phone \.sh-name \{[^}]*18px \* var\(--type/);
  expect(scaled).toMatch(/\.sh-cover \.t, \.sh-open \.t \{[^}]*500 \+ var\(--bold/);
  expect(overview).not.toMatch(/\.phone \.sh-lead \.home-acts \{[^}]*nowrap/);
  expect(overview).toMatch(/\.phone \.skill-page \.home-acts > button \{[^}]*height: auto/);
});

test("Skill history can move below the counts and long count labels can wrap", () => {
  expect(css).toMatch(/\.skill-shown \{[^}]*flex-wrap: wrap/);
  expect(overview).not.toMatch(/\.pocket \.skill-shown \{[^}]*nowrap/);
  expect(overview).not.toMatch(/\.pocket \.shown-count \{[^}]*nowrap/);
  expect(overview).toMatch(/\.pocket \.shown-line \{ width: 116px; height: 24px/);
});

test("The expanded memory estimate grows with its header and keeps Undo at the top", () => {
  const head = css.match(/\.phone \.review-head:has\(\.moment-more\[aria-expanded="true"\]\) \{([^}]+)\}/)?.[1] ?? "";
  const chip = css.match(/\.phone \.review-moment:has\(\.moment-more\[aria-expanded="true"\]\) \{([^}]+)\}/)?.[1] ?? "";
  expect(head).toContain("height: auto");
  expect(head).toContain("align-items: flex-start");
  expect(chip).toContain("height: auto");
  expect(chip).toContain("min-height: 44px");
});

test("Reader leaves the selection and its actions clear of the toast stack, including with audio", () => {
  const lift = css.match(/\.touch-highlight\) \.toasts \{([^}]+)\}/)?.[1] ?? "";
  expect(lift).toContain("env(safe-area-inset-bottom");
  expect(lift).toContain("max(136px, 12px + var(--tools-lift) + var(--audio-bar))");
  const reader = readFileSync(new URL("../src/Reader.tsx", import.meta.url), "utf8");
  const clearance = reader.slice(reader.indexOf("const touchBar"), reader.indexOf("}, [touchSel, barShown]"));
  expect(clearance).toContain(".toasts .toast");
  expect(clearance).toContain("toast.getBoundingClientRect().top");
});

test("Highlight actions keep their icons and fit their labels on small phones", () => {
  const bar = css.match(/\.touch-highlight \{ width: ([^;]+);/)?.[1];
  expect(bar).toBe("calc(100vw - 16px)");
  const actions = css.match(/\.touch-highlight button \{ display: ([^}]+)/)?.[1] ?? "";
  expect(actions).toContain("min(calc(13px * var(--type, 1))");
  expect(css).toMatch(/\.touch-highlight button svg \{ flex: none; \}/);
});

test("A large phone sheet gives Recall and Questions the keyboard inset without shrinking the scrim", () => {
  const sheet = css.match(/\.phone-sheet-layer\[data-large\] \.phone-sheet \{([^}]+)\}/)?.[1] ?? "";
  expect(sheet).toContain("margin-bottom: var(--keyboard, 0px)");
  expect(sheet).toContain("top: calc(env(safe-area-inset-top) + 10px)");
  expect(css.match(/\.phone-sheet-layer \{([^}]+)\}/)?.[1]).toContain("inset: 0");
});

test("Add your first source keeps its 52pt minimum and can fit a second line", () => {
  const action = css.match(/\.phone \.empty-start \.pill-btn\.home-go \{([^}]+)\}/)?.[1] ?? "";
  expect(action).toContain("min-height: 52px");
  expect(action).toContain("height: auto");
  expect(action).toContain("padding-block: 8px");
});

test("Review passage arrows take 44pt taps clear of the Open in source target", () => {
  const arrows = css.match(/\.phone \.review-quotes button \{([^}]+)\}/)?.[1] ?? "";
  expect(arrows).toContain("width: 44px");
  expect(arrows).toContain("height: 44px");
  const gap = css.match(/\.phone \.review-quotes \+ figcaption \{ margin-top: (\d+)px/)?.[1];
  expect(Number(gap)).toBeGreaterThan((44 - 24) / 2);
});

test("By feed gives the long-press heading a 44pt target in the space above its name", () => {
  const target = css.match(/\.phone \.phone-feed section > h2\[tabindex\] \{([^}]+)\}/)?.[1] ?? "";
  expect(target).toContain("min-height: 44px");
  expect(target).toContain("align-items: flex-end");
  expect(target).toContain("margin-top: 10px");
});

test("A message over a skill's note rises above the keyboard bar, not to where the hidden toolbar was", () => {
  expect(css).toMatch(/\.phone body:has\(\.kb-bar\) \.toasts \{ bottom: calc\(var\(--kb-bar-inset\) \+ 12px\); \}/);
  expect(css).toMatch(/\.phone body:not\(:has\(\.kb-bar\)\) \.phone-app:has\(\.phone-skill-tools\)[^{]* \.toasts \{/);
});
