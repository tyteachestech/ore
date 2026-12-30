import { expect, test } from "bun:test";
import type { Page } from "playwright";
import { settled } from "../e2e/harness";

test("settled is quiet only when no call was made between its two looks", async () => {
  // What each look sees: before the click is handled, in the instant between Undo's two writes, its second write out, then done.
  const looks = [[0, 12], [0, 13], [1, 14], [0, 14], [0, 14]] as const;
  let n = 0;
  await settled({ evaluate: async () => looks[Math.min(n++, looks.length - 1)] } as unknown as Page);
  expect(n).toBe(5);
});
