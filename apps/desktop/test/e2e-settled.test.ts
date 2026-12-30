import { expect, test } from "bun:test";
import { quietTwice } from "../e2e/settled";

test("settled is quiet only when no call was made between its two looks", () => {
  const quiet = quietTwice();
  // Before the click is handled, in the instant between Undo's two writes, its second write out, then done.
  expect(([[0, 12], [0, 13], [1, 14], [0, 14], [0, 14]] as const).map(quiet)).toEqual([false, false, false, false, true]);
});
