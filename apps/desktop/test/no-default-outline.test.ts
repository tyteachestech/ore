// No thin outline by default (D368, Tyler 2026-11-28): a shape comes from its fill, its space
// or a lip, and a floating layer from its shadow (D369).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const retro = read("retro.css");

// The jobs a 1px line may do (DESIGN.md style rule 9). A new job is a design change: add it there first.
const JOBS = ["pane", "divider", "shelf", "tab", "focus", "select", "drop", "check", "swatch", "picture", "content", "link", "device", "raised"];

// Every visible 1px edge (a border, a 1px ring drawn as a shadow, a 1px outline, a border colour set outside focus)
// carries `/* edge: <job> */` right after it. An edge with no job is the default outline this rule bans.
const EDGE = /(border(?:-[a-z]+)?:\s*(?:1px|1\.5px)\s+(?:solid|dashed|dotted)[^;}]*|box-shadow:[^;}]*\b0 0 0 1px[^;}]*|outline:\s*1px[^;}]*|border(?:-[a-z]+)?-color:[^;}]*)/g;

function untagged(file: string) {
  const css = read(file);
  const out: string[] = [];
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = rule[1]!.replace(/\/\*[\s\S]*?\*\//g, "").trim();
    const body = rule[2]!;
    for (const m of body.matchAll(EDGE)) {
      const decl = m[1]!;
      if (/transparent|currentColor/.test(decl)) continue;
      if (/-color:/.test(decl) && /:focus/.test(sel)) continue;
      const after = body.slice(m.index! + decl.length, m.index! + decl.length + 40);
      const job = after.match(/^;?\s*\/\* edge: ([a-z]+) \*\//)?.[1];
      if (!job || !JOBS.includes(job)) out.push(`${file}: ${sel.split("\n").at(-1)} { ${decl} }`);
    }
    // A line drawn as a 1px-thin box (a menu's separator, a toolbar's bar).
    const fill = body.match(/(?:^|[;\s])background(?:-color)?:\s*([^;}]+);?(\s*\/\* edge: ([a-z]+) \*\/)?/);
    if (/(?:^|[;\s])(?:width|height):\s*1px/.test(body) && fill && !/transparent|none/.test(fill[1]!) && !JOBS.includes(fill[3] ?? ""))
      out.push(`${file}: ${sel.split("\n").at(-1)} { a 1px line filled ${fill[1]} }`);
  }
  return out;
}

test("every 1px edge left names its job", () => {
  expect([...untagged("styles.css"), ...untagged("retro.css")]).toEqual([]);
});

// D448 (amends D369): a floating layer keeps its one deep shadow and gains the faint edge every raised
// surface has.
test("a floating layer has a shadow and only the faint raised edge", () => {
  const floats = [...retro.matchAll(/--float:\s*([^;]+);/g)].map((m) => m[1]!);
  // One soft shadow in the light, and in the dark, where a shadow hardly shows, a deeper one.
  expect(floats.length).toBeGreaterThan(1);
  for (const f of floats) expect(f).toMatch(/^0 0 0 1px (var\(--hair\)|rgba\([\d, ]+0\.0\d+\)), 0 \d+px \d+px/);
});

test("a button that does something is a flat grey key, not an outline and with no lip", () => {
  const key = retro.match(/:is\(\.warm-start[^{]*\{([^}]*)\}/)?.[1] ?? "";
  expect(key).toMatch(/border: 0/);
  expect(key).toMatch(/background: var\(--key\)/);
  expect(key).toMatch(/box-shadow: none/);
});
