import { expect, test } from "bun:test";
import React, { act } from "react";
import { Window } from "happy-dom";

// React detects support for input events once, when the first root module loads.
const w = new Window();
const g = globalThis as Record<string, unknown>;
const before = { window: g.window, document: g.document };
Object.assign(g, { window: w, document: w.document });
const { withRoot } = await import("./fixtures/root");
Object.assign(g, before);

// Give Shown and the menu's tap handler the phone flag without changing the Mac modules in other tests.
const menu = await Bun.file(new URL("../src/Menu.tsx", import.meta.url)).text();
const shown = await Bun.file(new URL("../src/Shown.tsx", import.meta.url)).text();
const counts = new Function("React", "Popover", new Bun.Transpiler({ loader: "tsx", tsconfig: { compilerOptions: { jsx: "react" } } }).transformSync(`
  const PHONE = true, { useEffect, useState, useRef } = React;
  ${menu.slice(menu.indexOf("function swallowLift"), menu.indexOf("/** Opens a row's menu")).replaceAll("export ", "")}
  ${shown.slice(shown.indexOf("const rowsOf"), shown.indexOf("/** Cumulative proof")).replaceAll("export ", "")}
  return ShownCounts;
`));

test("a tap dismissing Explained does not open Reading, and the next tap does", () => withRoot(async (w, host, root) => {
  // Only the trigger needs to mount: the dismissal happens on the outside button.
  const ShownCounts = counts(React, { ...await import("@radix-ui/react-popover"), Portal: () => null });
  let opened = 0;
  const tap = async (el: HTMLElement) => {
    for (const type of ["pointerdown", "pointerup", "click"]) {
      await act(async () => {
        el.dispatchEvent(new w.PointerEvent(type, { pointerType: "touch", bubbles: true, cancelable: true, composed: true }) as unknown as Event);
      });
    }
  };
  await act(async () => root.render(<><ShownCounts value={{ explained: 1 }} /><button id="reading" onClick={() => opened++}>Reading</button></>));
  const reading = host.querySelector<HTMLElement>("#reading")!;
  const trigger = host.querySelector<HTMLElement>(".shown-count")!;
  await tap(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await tap(reading);
  expect(opened).toBe(0);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  await tap(reading);
  expect(opened).toBe(1);
}));
