import { TooltipProvider } from "@radix-ui/react-tooltip";
import { expect, test } from "bun:test";
import { act } from "react";
import { withRoot } from "./fixtures/root";
import { quiet } from "./fixtures/stub";

const saved = (goal_minutes: number) => ({ review: { goal_minutes, new_per_day: 5, plan: "", reminder: "", ask_plans: true, weekdays_only: false } });

for (const retry of [false, true]) {
  test(`phone Settings clears a failed read on ${retry ? "Try again" : "reload"} (PARITY-21)`, () => withRoot(async (w, slot, root) => {
    const { PhoneSettings } = await import("../src/phone/Settings");
    let attempts = 0;
    Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args?: string[] } = {}) => {
      if (args?.[0] !== "settings") return false;
      if (!attempts++) throw "Read refused";
      return saved(20);
    } } });
    const show = (reload: number) => act(async () => root.render(<TooltipProvider><PhoneSettings reload={reload} notify={quiet} switching={false} /></TooltipProvider>));
    await show(0);
    expect(slot.textContent).toContain("Read refused");
    if (retry) {
      const button = [...slot.querySelectorAll("button")].find(b => b.textContent?.includes("Try again"));
      expect(button).toBeDefined();
      await act(async () => button!.click());
    } else await show(1);
    expect(slot.querySelector('[aria-label="Minutes a day"] [data-state="on"]')?.textContent).toBe("20");
    expect(slot.textContent).not.toContain("Read refused");
  }));
}

test("a late phone Settings read cannot replace a newer goal edit (PARITY-21)", () => withRoot(async (w, slot, root) => {
  const { PhoneSettings } = await import("../src/phone/Settings");
  const late = Promise.withResolvers<ReturnType<typeof saved>>();
  let reads = 0;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args?: string[] } = {}) =>
    args?.[0] === "settings" ? reads++ ? late.promise : saved(10) : false } });
  for (const reload of [0, 1]) await act(async () => root.render(<TooltipProvider><PhoneSettings reload={reload} notify={quiet} switching={false} /></TooltipProvider>));
  const minutes = slot.querySelector('[aria-label="Minutes a day"]')!;
  await act(async () => [...minutes.querySelectorAll("button")].find(b => b.textContent === "20")!.click());
  expect(minutes.querySelector('[data-state="on"]')?.textContent).toBe("20");
  await act(async () => late.resolve(saved(10)));
  expect(minutes.querySelector('[data-state="on"]')?.textContent).toBe("20");
}));
