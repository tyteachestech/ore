import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "../src/icons";
import { Arrow } from "../src/SideCursor";

const all = Object.entries(icons).filter(([name]) => /^[A-Z]/.test(name)) as [string, icons.Icon][];

// D409, D-new-solid-icons: every icon is one of MingCute's smooth drawings (line-icons.ts), none a grid of dots, all in one
// frame, so any two line up. A name missing from line-icons.ts would draw an empty path.
test("every icon draws smooth ink in the one frame", () => {
  expect(all.length).toBeGreaterThan(90);
  for (const [name, I] of all) {
    const html = renderToStaticMarkup(<I />);
    expect(html, name).toContain('width="20" height="20" viewBox="-1 -1 26 26"');
    expect(html, name).toMatch(/<path d="[Mm][^"]{8,}"|<rect /);
    expect(html, name).not.toContain("<circle");
  }
  expect(renderToStaticMarkup(<Arrow ref={{ current: null }} className="side-cursor" />)).not.toContain("<circle");
});

// Finish's Key point button: marked and not marked must not look the same.
test("a key point's icon differs when it is off", () => {
  expect(renderToStaticMarkup(<icons.KeyPointIcon />)).not.toBe(renderToStaticMarkup(<icons.KeyPointOff />));
});

test("importance lights one more bar per level", () => {
  const faint = (I: icons.Icon) => renderToStaticMarkup(<I />).split("opacity=").length - 1;
  expect([icons.ImportanceFocus, icons.ImportanceNormal, icons.ImportanceLight].map(faint)).toEqual([0, 1, 2]);
});
