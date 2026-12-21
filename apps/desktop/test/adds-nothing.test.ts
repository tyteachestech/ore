import { expect, test } from "bun:test";
import { addsNothing } from "../src/adds-nothing";

test("a passage that only repeats the answer adds nothing", () => {
  const answer = "Stability is the number of days it takes for the chance of recall to fall to 90%.";
  expect(addsNothing(answer, answer)).toBe(true);
  expect(addsNothing("stability is the number of days  it takes for the chance of recall to fall to 90", answer)).toBe(true);
  expect(addsNothing("the chance of recall", answer)).toBe(true);
});

test("a passage with words the answer lacks is shown", () => {
  expect(addsNothing("Stability is the number of days it takes for recall to fall to 90%. A new memory has two or three days.", "Stability is the number of days it takes for recall to fall to 90%.")).toBe(false);
  expect(addsNothing("call", "the chance of recall")).toBe(false);
  expect(addsNothing("", "anything")).toBe(false);
  expect(addsNothing("…", "anything")).toBe(false);
});
