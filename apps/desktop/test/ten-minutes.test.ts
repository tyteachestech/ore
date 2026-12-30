import { describe, expect, test } from "bun:test";
import { afterStep, latestRecalls, pickPart, planTen } from "../src/ten-minutes";

const part = (heading: string, lines: string[] = ["a line"]) => ({ heading, lines });

describe("Ten minutes (D442)", () => {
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
  test("two parts of one name are told apart by their lines, and a recall of two that hold the same is both's", () => {
    const parts = [part("Example", ["Bread rises"]), part("Example", ["Dough rests"]), part("Example", ["Dough rests"])];
    const at = (d: number, line: string) => ({ part: "Example", at: `2026-12-0${d}T00:00:00Z`, lines: [line] });
    expect(pickPart(parts, [at(1, "Bread rises")])).toBe(1);
    expect(latestRecalls(parts, [at(1, "Bread rises"), at(2, "Dough rests"), at(3, "Rewritten since")]).map((r) => r?.at.slice(8, 10))).toEqual(["01", "02", "02"]);
    // One of a kind keeps its recalls when its lines were rewritten.
    expect(latestRecalls([part("Alone", ["New"])], [{ ...at(1, "Old"), part: "Alone" }])[0]).toBeDefined();
  });
  test("a part inside another of its name gets the recalls of its own lines, the outer one those of all of them", () => {
    const parts = [part("Example", ["Intro", "Dough rests"]), part("Example", ["Dough rests"])];
    const at = (d: number, lines: string[]) => ({ part: "Example", at: `2026-12-0${d}T00:00:00Z`, lines });
    expect(latestRecalls(parts, [at(1, ["Intro", "Dough rests"]), at(2, ["Dough rests"]), at(3, ["Rewritten since"])]).map((r) => r?.at.slice(8, 10))).toEqual(["01", "02"]);
    // The outer one's own line reworded since: its recall is still its own, not the inner one's.
    expect(latestRecalls(parts, [at(1, ["An older intro", "Dough rests"])]).map((r) => r?.at.slice(8, 10))).toEqual(["01", undefined]);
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
