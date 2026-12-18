// Consolidates one assessment run into scores, with no AI and no judgement:
// the same files always give the same report. Rules: docs/guides/quality-rubric.md.
//   bun .claude/skills/quality-review/score.ts <run-folder> [--json]
// The run folder holds verdicts/*.json and, when there are any, code.json, use.json,
// tyler.json, adjudication.json, pairs.json and brackets.json (shapes below).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import rubric from "./checks.json";

export type Level = 0 | 1 | 2;
export type Axis = "L" | "G" | "X" | "V";
export const FAMILIES = ["opus", "astra", "neon"] as const;
export type Family = (typeof FAMILIES)[number];

export interface Receipt { file?: string; where?: string; quote?: string; step?: string; tool?: string; output?: string }
export interface Verdict { check: string; level: Level | "na" | "cant"; receipt?: Receipt; why?: string }
/** One reviewer session: one family, one axis, one run. */
export interface VerdictFile { family: Family; run: number; axis: Axis; verdicts: Verdict[] }
/** A grade that is not an AI vote: a code check, real use, Tyler on the device, or a settled dispute. */
export interface Fixed { check: string; level: Level | "na"; receipt?: Receipt; measured?: string; note?: string }
/** Blind comparison of the last version against this one; `order` says which was shown first. */
export interface Pair { family: Family; axis: Axis; order: "old-first" | "new-first"; prefers: "old" | "new" | "tie" }
/** Blind comparison of this screen against an axis anchor screen of a known score. */
export interface Bracket { family: Family; axis: Axis; anchor: number; order: "screen-first" | "anchor-first"; prefers: "screen" | "anchor" | "tie" }
export interface Run {
  verdicts: VerdictFile[]; code?: Fixed[]; use?: Fixed[]; tyler?: Fixed[]; adjudication?: Fixed[];
  pairs?: Pair[]; brackets?: Bracket[];
}

interface Check { id: string; axis: Axis; kind: string; blocker?: boolean }
const CHECKS = rubric.checks as Check[];
const AXES: Axis[] = ["L", "G", "X", "V"];

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const half = (x: number) => Math.round(x * 2) / 2;

/** A vote counts only with a receipt: a file and a place in it (where, quote or step). */
export const valid = (v: Verdict) =>
  v.level !== "cant" && !!v.receipt?.file && !!(v.receipt.where || v.receipt.quote || v.receipt.step);

/** 10 × points ÷ (2 × checks), to the nearest half; a 0 caps at 7, a blocker's 0 at 4. Below 1 counts as a 0. */
export function axisScore(levels: { check: Check; level: number }[]): number | null {
  if (!levels.length) return null;
  let score = half((10 * levels.reduce((s, l) => s + l.level, 0)) / (2 * levels.length));
  if (levels.some((l) => l.level < 1)) score = Math.min(score, 7);
  if (levels.some((l) => l.level < 1 && l.check.blocker)) score = Math.min(score, 4);
  return score;
}

export interface CheckResult {
  id: string; axis: Axis; level: number | "na" | null; source: "adjudication" | "code" | "tyler" | "use" | "ai" | "none";
  families: Partial<Record<Family, number | "na">>; disputed: boolean; dropped: number;
}

export function consolidate(run: Run) {
  const fixed = (list: Fixed[] | undefined, id: string) => list?.filter((f) => f.check === id).at(-1);
  const checks: CheckResult[] = CHECKS.map((c) => {
    const r: CheckResult = { id: c.id, axis: c.axis, level: null, source: "none", families: {}, disputed: false, dropped: 0 };
    const set = (f: Fixed | undefined, source: CheckResult["source"]) => {
      if (f && r.source === "none") { r.level = f.level; r.source = source; }
    };
    set(fixed(run.adjudication, c.id), "adjudication");
    set(fixed(run.code, c.id), "code");
    if (c.kind === "T") set(fixed(run.tyler, c.id), "tyler");
    if (c.kind === "U") set(fixed(run.use, c.id), "use");
    if (c.kind === "T" || c.kind === "U") return r; // never an AI vote
    for (const fam of FAMILIES) {
      const votes = run.verdicts.filter((f) => f.family === fam && f.axis === c.axis)
        .flatMap((f) => f.verdicts.filter((v) => v.check === c.id));
      const good = votes.filter(valid);
      r.dropped += votes.filter((v) => v.level !== "cant").length - good.length;
      const nums = good.map((v) => v.level).filter((l): l is Level => l !== "na");
      const nas = good.length - nums.length;
      if (good.length) r.families[fam] = nas > nums.length ? "na" : median(nums);
    }
    const famLevels = Object.values(r.families);
    const nums = famLevels.filter((l): l is number => l !== "na");
    if (r.source === "none" && famLevels.length) {
      r.source = "ai";
      r.level = famLevels.length - nums.length > nums.length ? "na" : median(nums);
      r.disputed = nums.length > 1 && Math.min(...nums) === 0 && Math.max(...nums) === 2;
    }
    return r;
  });

  const scored = (rs: CheckResult[], pick: (r: CheckResult) => number | "na" | null | undefined) =>
    axisScore(rs.flatMap((r) => {
      const l = pick(r);
      return typeof l === "number" ? [{ check: CHECKS.find((c) => c.id === r.id)!, level: l }] : [];
    }));

  const axes = AXES.map((axis) => {
    const mine = checks.filter((r) => r.axis === axis);
    const isUse = (r: CheckResult) => CHECKS.find((c) => c.id === r.id)!.kind === "U";
    const built = mine.filter((r) => !isUse(r));
    const byFamily = Object.fromEntries(FAMILIES.map((fam) => [fam,
      scored(built, (r) => (r.source === "ai" ? r.families[fam] : r.level))])) as Record<Family, number | null>;
    const famScores = Object.values(byFamily).filter((s): s is number => s !== null);
    const spread = famScores.length ? Math.max(...famScores) - Math.min(...famScores) : 0;
    const disputed = built.filter((r) => r.disputed).map((r) => r.id);
    const asBuilt = scored(built, (r) => r.level);
    const usedAt = (run.use ?? []).filter((u) => mine.some((r) => r.id === u.check && r.source === "use"))
      .map((u) => u.measured).filter(Boolean).sort()[0];
    return {
      axis, asBuilt, inUse: scored(mine.filter(isUse), (r) => r.level), inUseMeasured: usedAt ?? null,
      byFamily, spread, disputed,
      settled: !disputed.length && spread <= 2,
      pending: built.filter((r) => r.level === null).map((r) => r.id),
      fails: built.filter((r) => typeof r.level === "number" && r.level < 1).map((r) => r.id),
      change: compare(run.pairs ?? [], axis),
      bracket: bracket(run.brackets ?? [], axis, asBuilt),
    };
  });
  return { checks, axes };
}

/** Better only if two of three families prefer the new version in both orders; worse the same way; else a tie. */
export function compare(pairs: Pair[], axis: Axis): "better" | "worse" | "tie" | null {
  const mine = pairs.filter((p) => p.axis === axis);
  if (!mine.length) return null;
  const both = (fam: Family, side: "old" | "new") =>
    (["old-first", "new-first"] as const).every((o) => mine.some((p) => p.family === fam && p.order === o && p.prefers === side)) &&
    !mine.some((p) => p.family === fam && p.prefers !== side);
  const count = (side: "old" | "new") => FAMILIES.filter((f) => both(f, side)).length;
  return count("new") >= 2 ? "better" : count("old") >= 2 ? "worse" : "tie";
}

/** The highest anchor the screen beats (two of three families, both orders); flagged when it and the score disagree by over 1.5. */
export function bracket(bs: Bracket[], axis: Axis, score: number | null) {
  const mine = bs.filter((b) => b.axis === axis);
  if (!mine.length) return null;
  const anchors = [...new Set(mine.map((b) => b.anchor))].sort((a, b) => a - b);
  const beats = (a: number) => FAMILIES.filter((fam) => {
    const v = mine.filter((b) => b.family === fam && b.anchor === a);
    return (["screen-first", "anchor-first"] as const).every((o) => v.some((b) => b.order === o && b.prefers === "screen")) &&
      !v.some((b) => b.prefers !== "screen");
  }).length >= 2;
  const above = anchors.filter(beats).at(-1) ?? null;
  const below = anchors.find((a) => a > (above ?? -1) && !beats(a)) ?? null;
  const flag = score !== null && ((above !== null && score < above - 1.5) || (below !== null && score > below + 1.5));
  return { above, below, flag };
}

const read = <T,>(dir: string, name: string): T | undefined =>
  existsSync(join(dir, name)) ? (JSON.parse(readFileSync(join(dir, name), "utf8")) as T) : undefined;

export function loadRun(dir: string): Run {
  const vdir = join(dir, "verdicts");
  return {
    verdicts: existsSync(vdir)
      ? readdirSync(vdir).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(vdir, f), "utf8")))
      : [],
    code: read(dir, "code.json"), use: read(dir, "use.json"), tyler: read(dir, "tyler.json"),
    adjudication: read(dir, "adjudication.json"), pairs: read(dir, "pairs.json"), brackets: read(dir, "brackets.json"),
  };
}

export function report(r: ReturnType<typeof consolidate>): string {
  const n = (x: number | null) => (x === null ? "–" : String(x));
  const rows = r.axes.map((a) =>
    `| ${a.axis} | ${a.settled ? n(a.asBuilt) : `unsettled (${n(a.asBuilt)})`} | ${n(a.inUse)}${a.inUseMeasured ? ` (${a.inUseMeasured})` : ""} | ${FAMILIES.map((f) => n(a.byFamily[f])).join(" / ")} | ${a.change ?? "–"} | ${a.bracket ? `${n(a.bracket.above)}–${n(a.bracket.below)}${a.bracket.flag ? " ⚑" : ""}` : "–"} | ${[...a.fails.map((c) => `${c} fails`), ...a.disputed.map((c) => `${c} disputed`), ...a.pending.map((c) => `${c} pending`)].join(", ") || "–"} |`);
  const dropped = r.checks.filter((c) => c.dropped).map((c) => `${c.id} (${c.dropped})`).join(", ");
  return [
    "| Axis | As built | In use | Opus / Astra / Neon | vs last version | Bracket | Open |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
    ...(dropped ? ["", `Votes thrown away for missing receipts: ${dropped}.`] : []),
  ].join("\n");
}

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) { console.error("usage: bun .claude/skills/quality-review/score.ts <run-folder> [--json]"); process.exit(1); }
  const result = consolidate(loadRun(dir));
  console.log(process.argv.includes("--json") ? JSON.stringify(result, null, 2) : report(result));
}
