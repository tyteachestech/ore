import { expect, test } from "bun:test";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { act, useState } from "react";
import { withRoot } from "./fixtures/root";
import { Swatches } from "../src/IconPicker";
import type { SkillColor } from "../src/ore";

test("a quick arrow tap on a skill's colours picks the one it moves to, also when the app is too busy to act before the key is up (F-new-arrow-tap-picks)", () => withRoot(async (w, slot, root) => {
  const picks: string[] = [];
  function Row() {
    const [color, setColor] = useState<SkillColor | "">("");
    return <Swatches className="swatches" value={color} onPick={(c) => (picks.push(c), setColor(c))} />;
  }
  await act(async () => root.render(<TooltipProvider><Row /></TooltipProvider>));
  const radios = [...slot.querySelectorAll<HTMLElement>("[role=radio]")];
  radios[0]!.focus();
  const tap = (key: string) => act(async () => {
    // Down and up both land before anything the first one put off: what a busy app does to a tap.
    for (const type of ["keydown", "keyup"]) document.activeElement!.dispatchEvent(new w.KeyboardEvent(type, { key, bubbles: true, cancelable: true }) as unknown as Event);
    await new Promise((r) => setTimeout(r, 5));
  });
  const at = () => [radios.indexOf(document.activeElement as HTMLElement), radios.findIndex((r) => r.getAttribute("aria-checked") === "true")];
  await tap("ArrowRight");
  expect(at()).toEqual([1, 1]);
  await tap("ArrowLeft");
  expect(at()).toEqual([0, 0]);
  await tap("ArrowLeft"); // round to the last
  expect(at()).toEqual([radios.length - 1, radios.length - 1]);
  expect(picks).toHaveLength(3); // each once: a pick is a step of ⌘Z
}));
