import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import rubric from "../../../.claude/skills/quality-review/checks.json";
import { axisScore, bracket, compare, consolidate, type Family, type Level, type VerdictFile } from "../../../.claude/skills/quality-review/score";

const guide = readFileSync(join(import.meta.dir, "../../../docs/guides/quality-rubric.md"), "utf8");
const R = { file: "screen-01.png", where: "top" };
const vote = (family: Family, axis: VerdictFile["axis"], levels: Record<string, Level | "na">, receipt: object | undefined = R): VerdictFile =>
  ({ family, run: 1, axis, verdicts: Object.entries(levels).map(([check, level]) => ({ check, level, receipt, why: "" })) });
const check = (id: string) => (rubric.checks as { id: string; blocker?: boolean }[]).find((c) => c.id === id)! as never;

describe("the rubric's checks", () => {
  test("every check in checks.json has a row in the guide, and every row has a check", () => {
    const rows = [...guide.matchAll(/^\| ([LGXV]U?\d+) \|/gm)].map((m) => m[1]);
    expect(rows.sort()).toEqual(rubric.checks.map((c) => c.id).sort());
  });
});

describe("axis score", () => {
  test("is 10 × points ÷ (2 × checks), to the nearest half", () => {
    expect(axisScore([{ check: check("V1"), level: 2 }, { check: check("V2"), level: 1 }, { check: check("V3"), level: 2 }])).toBe(8.5);
  });
  test("a 0 caps at 7 and a blocker's 0 at 4", () => {
    const many = ["V1", "V2", "V3", "V5", "V6", "V8", "V10"].map((id) => ({ check: check(id), level: 2 }));
    expect(axisScore([...many, { check: check("V3"), level: 0 }])).toBe(7);
    expect(axisScore([...many, { check: check("V4"), level: 0 }])).toBe(4);
  });
});

describe("consolidate", () => {
  test("a check takes the median of the three families, and a vote without a receipt is thrown away", () => {
    const r = consolidate({ verdicts: [
      vote("opus", "V", { V1: 2 }), vote("astra", "V", { V1: 1 }), vote("neon", "V", { V1: 1 }),
      vote("neon", "V", { V3: 0 }, { file: "screen-01.png" }),
    ] });
    expect(r.checks.find((c) => c.id === "V1")!.level).toBe(1);
    expect(r.checks.find((c) => c.id === "V3")).toMatchObject({ level: null, dropped: 1 });
  });
  test("one family's 0 against another's 2 is disputed and leaves the axis unsettled until adjudicated", () => {
    const verdicts = [vote("opus", "V", { V1: 0 }), vote("astra", "V", { V1: 2 }), vote("neon", "V", { V1: 1 })];
    expect(consolidate({ verdicts }).axes.find((a) => a.axis === "V")).toMatchObject({ disputed: ["V1"], settled: false });
    const settled = consolidate({ verdicts, adjudication: [{ check: "V1", level: 2 }] });
    expect(settled.axes.find((a) => a.axis === "V")).toMatchObject({ disputed: [], settled: true, asBuilt: 10 });
  });
  test("a code check outranks every AI vote, and the AI never grades real use or Tyler's checks", () => {
    const r = consolidate({
      verdicts: [vote("opus", "V", { V4: 2, V9: 2 }), vote("astra", "V", { V4: 2 }), vote("opus", "L", { LU1: 2 })],
      code: [{ check: "V4", level: 0, receipt: { tool: "axe", output: "2.8:1" } }],
    });
    expect(r.checks.find((c) => c.id === "V4")).toMatchObject({ level: 0, source: "code" });
    expect(r.checks.find((c) => c.id === "V9")!.level).toBeNull();
    expect(r.checks.find((c) => c.id === "LU1")!.level).toBeNull();
    expect(r.axes.find((a) => a.axis === "V")!.asBuilt).toBe(0);
  });
  test("is the same whatever order the files come in", () => {
    const files = [vote("opus", "X", { X1: 2, X2: 1 }), vote("astra", "X", { X1: 1, X2: 1 }), vote("neon", "X", { X1: 2, X2: 0 })];
    expect(consolidate({ verdicts: [...files].reverse() })).toEqual(consolidate({ verdicts: files }));
  });
});

describe("version comparison", () => {
  const both = (family: Family, prefers: "old" | "new" | "tie") =>
    (["old-first", "new-first"] as const).map((order) => ({ family, axis: "V" as const, order, prefers }));
  test("better only when two families prefer the new version in both orders", () => {
    expect(compare([...both("opus", "new"), ...both("astra", "new"), ...both("neon", "old")], "V")).toBe("better");
    const flip = [{ family: "astra" as const, axis: "V" as const, order: "old-first" as const, prefers: "new" as const },
      { family: "astra" as const, axis: "V" as const, order: "new-first" as const, prefers: "old" as const }];
    expect(compare([...both("opus", "new"), ...flip, ...both("neon", "tie")], "V")).toBe("tie");
  });
  test("bracket names the anchors around the screen and flags a score far outside them", () => {
    const beat = (family: Family, anchor: number, prefers: "screen" | "anchor") =>
      (["screen-first", "anchor-first"] as const).map((order) => ({ family, axis: "V" as const, anchor, order, prefers }));
    const bs = (["opus", "astra", "neon"] as const).flatMap((f) => [...beat(f, 6, "screen"), ...beat(f, 8, "anchor")]);
    expect(bracket(bs, "V", 7)).toEqual({ above: 6, below: 8, flag: false });
    expect(bracket(bs, "V", 10)).toMatchObject({ flag: true });
  });
});
