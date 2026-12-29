import { expect, test } from "bun:test";
import { shownShare } from "../src/Shown";
import { sessionLine } from "../src/end-says";
import type { SessionEnd } from "../src/ore";
test("the skill ring depends only on proofs and never needs a logged use", () => {
  expect(shownShare({ explained: 0, applied: 0 })).toBe(0);
  expect(shownShare({ explained: 5, applied: 5 })).toBe(0.5);
  expect(shownShare({ explained: 10, applied: 5 })).toBeGreaterThan(0.5);
});
test("a session names proofs and otherwise remembers the whole first-attempt count", () => {
  const s = { kept: 4, missed_count: 1 } as SessionEnd;
  expect(sessionLine(s)).toBe("Remembered 4 of 5.");
  expect(sessionLine({ ...s, explained: 3, applied: 1 })).toBe("Explained 3. Solved 1 new case.");
  expect(sessionLine({ ...s, kept: 0, missed_count: 5 })).toBe(""); // nothing recalled is never counted out loud
  expect(sessionLine({ ...s, return_recall: { recalled: 2, answered: 3 } })).toBe(""); // what survived a break has its own line
  expect(sessionLine({ ...s, applied: 2 })).toBe("Solved 2 new cases.");
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ShownLine } from "../src/Shown";
test("history needs two dates and shares MemoryLine drawing styles", () => {
  for (const history of [[], [{ date: "2026-12-01", total: 1 }]]) expect(renderToStaticMarkup(createElement(ShownLine, { history }))).toBe("");
  const line = renderToStaticMarkup(createElement(ShownLine, { history: [{ date: "2026-12-01", total: 1 }, { date: "2026-12-03", total: 3 }] }));
  expect(line).toContain("memory-path");
  expect(line).toContain("memory-fill");
  expect(line.match(/class="memory-dot"/g)).toHaveLength(2);
});
