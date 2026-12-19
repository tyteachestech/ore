import { describe, expect, test } from "bun:test";
import { afterStep, pickPart, planTen } from "../src/ten-minutes";

const part = (heading: string, lines: string[] = ["a line"]) => ({ heading, lines });

describe("Ten minutes (D-new-ten-minutes)", () => {
  test("picks a part never recalled first, in the note's order, and skips parts with no lines", () => {
    expect(pickPart([part("Empty", []), part("Spacing"), part("Retrieval")], [{ part: "Spacing", at: "2026-12-01T00:00:00Z" }])).toBe(2);
  });
  test("once every part was recalled, the one recalled longest ago", () => {
    const recalls = [
      { part: "Spacing", at: "2026-12-10T00:00:00Z" },
      { part: "Retrieval", at: "2026-12-01T00:00:00Z" },
      { part: "Retrieval", at: "2026-12-12T00:00:00Z" },
      { part: "Interleaving", at: "2026-12-05T00:00:00Z" },
    ];
    expect(pickPart([part("Spacing"), part("Retrieval"), part("Interleaving")], recalls)).toBe(2);
  });
  test("no part with lines: none", () => {
    expect(pickPart([], [])).toBeNull();
    expect(pickPart([part("Only a heading", [])], [])).toBeNull();
  });
  test("a plan has the steps that can happen, always ending on the recap", () => {
    expect(planTen(0, true)?.steps).toEqual(["recall", "read", "try", "recap"]);
    expect(planTen(0, false)?.steps).toEqual(["recall", "read", "recap"]);
    expect(planTen(null, true)).toEqual({ steps: ["try", "recap"], at: "try", part: null });
    // Nothing to recall and nothing being tried: ten minutes would be a recap of nothing.
    expect(planTen(null, false)).toBeNull();
  });
  test("after the recall comes the try or the recap: what he missed is read from the compare itself", () => {
    const ten = planTen(1, true)!;
    expect(afterStep(ten, "recall")).toBe("try");
    expect(afterStep(ten, "read")).toBe("try");
    expect(afterStep(ten, "try")).toBe("recap");
    expect(afterStep(planTen(1, false)!, "recall")).toBe("recap");
  });
});
