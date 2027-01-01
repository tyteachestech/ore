import { expect, test } from "bun:test";
import { place } from "../src/Marks";

const at = (tops: number[], room: number) => place(tops.map((top) => ({ top, want: 1 })), room, 20).map(({ top, col }) => ({ top, col }));

test("marks that start on one line stand side by side where the margin has room, else one under the other, never past the pane's edge", () => {
  // A wide margin: leftwards, one button apart (F21).
  expect(at([100, 100, 140], 71)).toEqual([{ top: 100, col: 0 }, { top: 100, col: 1 }, { top: 140, col: 0 }]);
  // With Note open beside a wide column the margin holds one.
  expect(at([100, 100, 100], 32)).toEqual([{ top: 100, col: 0 }, { top: 120, col: 0 }, { top: 140, col: 0 }]);
  // One that moved down keeps clear of the next line's own, whichever came first.
  expect(at([100, 100, 127], 32)).toEqual([{ top: 100, col: 0 }, { top: 120, col: 0 }, { top: 140, col: 0 }]);
  expect(at([127, 100, 100], 32)).toEqual([{ top: 127, col: 0 }, { top: 100, col: 0 }, { top: 147, col: 0 }]);
  // No room at all: still there to press.
  expect(at([100], 12)).toEqual([{ top: 100, col: 0 }]);
  // One highlight's other marks take what is left of the margin, and no more.
  expect(place([{ top: 100, want: 3 }, { top: 100, want: 1 }], 61, 20)).toEqual([{ top: 100, col: 0, count: 2 }, { top: 120, col: 0, count: 1 }]);
});
