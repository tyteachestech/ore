import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { readLimits } from "../scripts/bench-limits";
import { join } from "node:path";
import { parse } from "yaml";

const workflow = parse(readFileSync(join(import.meta.dir, "../../../.github/workflows/bench.yml"), "utf8"));

// Run the actual step with no browser or network. Distinguish a failed build or
// broken interaction from a complete measurement that exceeded its budget.
for (const job of ["bench", "stress"]) test(`the ${job} job stops on a broken build or interaction (F1943)`, () => {
  const measure = workflow.jobs[job].steps.find((step: { run?: string }) => step.run?.includes("bun run bench")).run.replaceAll("${{ matrix.part }}", "mac");
  function run(first: number, second = 0) {
    const result = Bun.spawnSync(["bash", "-e", "-c", `
      function bun() {
        echo "called: $*"
        case " $* " in
          *" --no-build "*) return ${second} ;;
          *) return ${first} ;;
        esac
      }
      ${measure}
    `]);
    const calls = result.stdout.toString().split("\n").filter((s) => s.startsWith("called: "));
    expect(calls[0]).toContain("run bench");
    return [result.exitCode, calls.length];
  }
  expect(run(0)).toEqual([0, 1]);
  expect(run(1)).toEqual([1, 1]);
  expect(run(137)).toEqual([137, 1]);
  expect(run(75)).toEqual([0, 2]);
  expect(run(75, 1)).toEqual([1, 2]);
  expect(run(75, 75)).toEqual([75, 2]);
});

test("the two stress jobs time every budget between them, and an unknown part is refused", () => {
  expect(workflow.jobs.stress.strategy.matrix.part).toEqual(["mac", "phone"]);
  const result = Bun.spawnSync([process.execPath, join(import.meta.dir, "../scripts/bench.ts"), "--stress", "--part", "ipad"]);
  expect(result.exitCode).not.toBe(0);
  expect(result.stderr.toString()).toContain("--part takes mac or phone");
});

test("a speed check needs a readable comparison with at least one timed step (F1944, F1945)", () => {
  const dir = mkdtempSync(join(tmpdir(), "ore-limits-"));
  const file = join(dir, "limits.json");
  try {
    for (const mode of ["baseline", "budgets"] as const) {
      expect(() => readLimits(file, mode)).toThrow();
      for (const json of ["{}", "null", "[]", '{"runner: fixed work": 12}', '{"startup": "fast"}', '{"startup": {"ms":0}}']) {
        writeFileSync(file, json);
        expect(() => readLimits(file, mode)).toThrow();
      }
      const limits = mode === "baseline" ? { startup: 420 } : { startup: { ms: 400 } };
      writeFileSync(file, JSON.stringify(limits));
      expect(readLimits(file, mode)).toEqual(limits);
      rmSync(file);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
