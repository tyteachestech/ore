import { expect, test } from "bun:test";
import type { Page } from "playwright";
import { rateFive, waitForQuiet } from "../scripts/bench-steps";

// The same question text can repeat. Review's data-done counts saves, even when
// a session runs out of exercises or a click removes the buttons without a save.
function review(available: number, saved = available, loading = false) {
  const actions: string[] = [];
  let done = 0, timed = false;
  const time = async (_page: Page, act: () => Promise<void>) => {
    await act();
    timed = true;
    return { ms: 123 };
  };
  const page = {
    locator: (selector: string) => ({
      isVisible: async () => selector === ".review-q" && !(loading && done === 2) && done < available,
      or: () => ({ first: () => ({ waitFor: async () => { loading = false; } }) }),
      getAttribute: async (attr: string) => {
        expect(timed).toBe(true); // the count is checked outside the timed action
        expect([selector, attr]).toEqual([".review", "data-done"]);
        return String(Math.min(done, saved));
      },
    }),
    getByRole: (_role: string, { name }: { name: string }) => {
      const press = (how: string) => {
        actions.push(how + " " + name);
        if (name === "Hard") done++;
      };
      return {
        isVisible: async () => name === "No idea",
        click: async () => press("click"),
        tap: async () => press("tap"),
        waitFor: async ({ state }: { state: string }) => expect([name, state]).toEqual(["Good", "detached"]),
      };
    },
  } as unknown as Page;
  return { page, actions, time };
}

for (const action of ["click", "tap"] as const) {
  for (const [shown, saved] of [[0, 0], [3, 3], [5, 4]] as const) {
    test(`Review with ${saved} saves cannot pass as five ratings by ${action} (F-new-bench-short-review)`, async () => {
      const { page, time } = review(shown, saved);
      await expect(rateFive(page, action, time)).rejects.toThrow(`saved ${saved} of 5`);
    });
  }

  test(`a loading exercise still gets its ${action}`, async () => {
    const { page, actions, time } = review(8, 8, true);
    await rateFive(page, action, time);
    expect(actions).toHaveLength(10);
  });

  test(`the fifth rating can end Review by ${action} without changing the sample`, async () => {
    const { page, actions, time } = review(5);
    expect(await rateFive(page, action, time)).toEqual({ ms: 123 });
    expect(actions).toEqual(Array(5).fill([action + " No idea", action + " Hard"]).flat());
  });
}

// A synthetic browser clock and an outer stop keep this test fast even if the
// benchmark loses its own timeout. The predicate runs on the fake page.
function clock(inflight: number, busy = false, timeout = 30_000) {
  let now = 0;
  const evaluate = (fn: () => unknown) => new Function("window", "performance", `return (${fn})();`)(
    { __bench: { inflight, last: busy ? now : 0 } }, { now: () => now },
  );
  const page = {
    evaluate,
    waitForTimeout: async (ms: number) => {
      now += ms;
      if (now > 65_000) throw new Error("still polling after the test limit");
    },
    waitForFunction: async (fn: () => boolean, _arg: unknown, options: { polling: number; timeout?: number }) => {
      const deadline = options.timeout ?? timeout;
      expect(options.polling).toBe(50);
      while (!evaluate(fn)) {
        if (deadline && now >= deadline) throw Object.assign(new Error("poll timed out"), { name: "TimeoutError" });
        now += options.polling;
        if (now > 65_000) throw new Error("still polling after the test limit");
      }
    },
  } as unknown as Page;
  return { page, elapsed: () => now };
}

for (const stuck of ["call", "long task"]) {
  test(`the speed check fails on a never-quiet ${stuck} (F-new-bench-idle)`, async () => {
    const timeout = stuck === "call" ? 30_000 : 60_000;
    const { page, elapsed } = clock(stuck === "call" ? 1 : 0, stuck === "long task", timeout);
    await expect(waitForQuiet(page)).rejects.toThrow(/did not settle/);
    expect(elapsed()).toBe(timeout);
  });
}

test("the quiet check still polls every 50 ms until more than 300 ms have passed", async () => {
  const { page, elapsed } = clock(0);
  await waitForQuiet(page);
  expect(elapsed()).toBe(350);
});

test("the quiet check preserves an unexpected browser error", async () => {
  const lost = async () => { throw new Error("lost page"); };
  const failed = { evaluate: lost, waitForFunction: lost } as unknown as Page;
  await expect(waitForQuiet(failed)).rejects.toThrow("lost page");
});
