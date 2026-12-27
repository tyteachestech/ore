import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Cutting, Gem } from "../src/Gem";
import { ProgressBar, ProgressRing, minutes, minutesText, ThumbLine } from "../src/Ring";

test("goal minutes stay below the target until enough time has elapsed (F877)", () => {
  const goal = 600_000;
  expect(minutes(573_084, goal)).toBe(9);
  expect(minutesText(599_999, goal)).toBe("9");
  expect(minutesText(45_000, goal)).toBe("<1");
  expect(minutesText(0, goal)).toBe("0");
  expect(minutesText(goal, goal)).toBe("10");
  expect(minutesText(635_000, goal)).toBe("11");
  expect(minutesText(573_084)).toBe("10");
});

const arc = (html: string, name: string) => Number(html.match(new RegExp(`class="${name}"[^>]*stroke-dashoffset="([\\d.]+)"`))?.[1]);

test("a ring is one smooth arc: how far he is, a paler arc for what today would add, and nothing at nothing (D-new-quiet-look)", () => {
  const html = renderToStaticMarkup(<ProgressRing size={56} share={0.25} ghost={0.1} />);
  expect(html.match(/<circle/g)?.length).toBe(3); // the track, today's, his
  expect(arc(html, "on")).toBeCloseTo(0.75);
  expect(arc(html, "soon")).toBeCloseTo(0.65);
  // A round end is drawn even on an arc of no length, so an empty ring's is marked to hide it.
  expect(renderToStaticMarkup(<ProgressRing size={56} share={0} />)).toMatch(/class="on"[^>]*data-none/);
  expect(html).not.toMatch(/class="on"[^>]*data-none/);
  // Never past full.
  expect(arc(renderToStaticMarkup(<ProgressRing size={56} share={1.4} ghost={1} />), "on")).toBe(0);
});

test("a ring that started the day part full shows today's part apart from what was there", () => {
  const html = renderToStaticMarkup(<ProgressRing size={56} share={0.8} since={0.5} />);
  expect(arc(html, "on fresh")).toBeCloseTo(0.2);
  expect(arc(html, "on old")).toBeCloseTo(0.5);
});

test("a bar is as full as his share, never less than nothing or more than whole", () => {
  const bar = (share: number) => renderToStaticMarkup(<ProgressBar className="home-meter" share={share} />);
  expect([bar(0.5), bar(1.4), bar(-1)].map((h) => h.match(/--at:([\d.]+)/)?.[1])).toEqual(["0.5", "1", "0"]);
});

test("how far he has read is one line on the picture, as wide as his share, and no dots (D326)", () => {
  const line = (share: number) => renderToStaticMarkup(<ThumbLine share={share} />);
  expect(line(0.62)).toContain("--at:0.62");
  expect(line(0.62)).not.toContain("<i");
  // Never wider than the picture, never negative.
  expect(line(1.4)).toContain("--at:1");
  expect(line(-1)).toContain("--at:0");
});

test("a gem's shape says its state: a pebble, half cut, a cut gem of eight faces, an outline once missed (D-new-quiet-look)", () => {
  const draw = (kind: Parameters<typeof Gem>[0]["kind"], more = {}) => renderToStaticMarkup(<Gem kind={kind} {...more} />);
  const outline = (kind: Parameters<typeof Gem>[0]["kind"]) => [...draw(kind).matchAll(/ d="(M[^"]+Z)"/g)].map((m) => m[1]).join();
  const solid = ["rough", "ready", "cut"] as const;
  for (const kind of solid) expect(draw(kind).match(/<path/g)?.length).toBe(8);
  expect(new Set(solid.map(outline)).size).toBe(3);
  // Missed or not begun: the gem's outline alone, his in its colour, the other in grey.
  for (const kind of ["dull", "empty"] as const) expect(draw(kind).match(/<path/g)?.length).toBe(1);
  expect(draw("dull")).toContain("--gem:var(--skill");
  expect(draw("empty")).toContain("--gem:var(--faint)");
  // Won back: a gold rim for good, kept if it is missed again. Polished: a sparkle.
  expect(draw("cut", { seam: true })).toContain("gem-seam");
  expect(draw("dull", { seam: true })).toContain("gem-seam");
  expect(draw("rough", { seam: true })).not.toContain("gem-seam");
  expect(draw("cut", { polished: true })).toContain("gem-sparkle");
  expect(draw("cut")).not.toMatch(/gem-seam|gem-sparkle/);
});

test("a stone at a session's end waits as a pebble, is cut in one move, and is cut at once when nothing may move (D239)", () => {
  const faces = (html: string) => [...html.matchAll(/ d="(M[^"]+Z)"/g)].map((m) => m[1]).join();
  const waiting = renderToStaticMarkup(<Cutting go={false} />);
  expect(waiting).toContain("data-cutting");
  expect(faces(waiting)).toBe(faces(renderToStaticMarkup(<Gem kind="rough" size={36} />)));
  const cut = renderToStaticMarkup(<Cutting go still seam />);
  expect(cut).not.toContain("data-cutting");
  expect(faces(cut)).toContain(faces(renderToStaticMarkup(<Gem kind="cut" size={36} />)));
  expect(cut).toContain("gem-seam");
  // Halfway, it is neither.
  const half = faces(renderToStaticMarkup(<Gem kind="cut" size={36} cut={0.5} />));
  expect([faces(waiting), faces(cut)]).not.toContain(half);
});

test("the mark beside a wait is one arc on its track, whatever the wait is for", async () => {
  const { Spinner } = await import("../src/Working");
  const html = renderToStaticMarkup(<Spinner />);
  expect(html.match(/<circle/g)?.length).toBe(1);
  expect(html.match(/<path/g)?.length).toBe(1);
  expect(html).toContain('aria-hidden="true"');
});

test("nothing glows but the lamp and a reward (D323): no blurred shadow in a colour elsewhere, and no halo behind a gem", async () => {
  const css = (await Bun.file(new URL("../src/styles.css", import.meta.url)).text()) + (await Bun.file(new URL("../src/retro.css", import.meta.url)).text());
  // The reward glow: the day's goal met (Home's ring, the end screen's) and a to-do ticked.
  const reward = /^(\.home-goal \.ring|@keyframes (goal-glow|ticked)|@media \(prefers-reduced-motion: reduce\) \{ \.home-goal \.ring)/;
  const glows = css.split("\n").filter((l) => /drop-shadow\(|box-shadow:[^;]*(?<!0 )\b0 0 [1-9]\d*px (var\(--c-|var\(--skill|color-mix)/.test(l) && !l.includes("--lamp") && !reward.test(l));
  expect(glows.map((l) => l.slice(0, 40))).toEqual([]);
  expect(/\.gem\[data-polished\][^{]*\{[^}]*gradient/.test(css)).toBe(false);
  expect(/\.quiz-done-badge \{[^}]*box-shadow/.test(css)).toBe(false);
});

test("a source's type is written in sentence case, like every other label", async () => {
  const css = await Bun.file(new URL("../src/styles.css", import.meta.url)).text();
  expect(/\.kind-line \{[^}]*uppercase/.test(css)).toBe(false);
  const filters = await Bun.file(new URL("../src/filters.ts", import.meta.url)).text();
  const kinds = filters.match(/const KINDS[^\n]*/)![0].match(/: "([^"]+)"/g)!.map((k) => k.slice(3, -1));
  for (const k of kinds) expect(k[0]).toBe(k[0]!.toUpperCase());
});

test("a failed feed has one main button: Try again; Unfollow is quiet", async () => {
  const feed = await Bun.file(new URL("../src/Feed.tsx", import.meta.url)).text();
  const line = feed.slice(feed.indexOf('className="feed-error"'), feed.indexOf("</div>", feed.indexOf('className="feed-error"')));
  expect(line.match(/className="pill-btn"/g)?.length).toBe(1);
  expect(line).toContain('className="settings-btn" onClick={() => unfollow(f)}');
});
