import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ReturnRecall } from "../src/ReturnRecall";

test("return receipt reserves Still there for five answers and at least half recalled", () => {
  const line = (recalled: number, answered: number) => renderToStaticMarkup(<ReturnRecall session={{ return_recall: { recalled, answered } }} />);
  expect(line(38, 44)).toContain("Still there: 38 of 44");
  expect(line(3, 7)).toContain("Remembered 3 of 7");
  expect(line(4, 4)).toContain("Remembered 4 of 4");
  expect(line(3, 6)).toContain("Still there: 3 of 6");
  expect(line(0, 0)).toBe("");
  expect(renderToStaticMarkup(<ReturnRecall session={{}} />)).toBe("");
});
