import { expect, test } from "bun:test";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { focusFiles } from "../scripts/check-focus";

test("a focused check includes new tests beside the current ones, without picking a similarly named helper", () => {
  const next = ["timeline-zoom.test.tsx", "review-new.test.ts", "review.test.ts.bak", "reviewer.test.ts", "tutor.test.ts"];
  const files = focusFiles("review", dir => dir.startsWith("apps/") ? next : ["study.test.ts"]);
  expect(files.sort()).toEqual(["./apps/desktop/test/review-new.test.ts", "./apps/desktop/test/timeline-zoom.test.tsx", "./packages/core/test/study.test.ts"]);
});

test("a typo or a whole test family moving away cannot give a green focused check", () => {
  for (const word of ["tutro", "constructor", "--watch"]) expect(() => focusFiles(word)).toThrow(/unknown/i);
  expect(() => focusFiles("review", () => ["timeline.test.ts"])).toThrow(/packages\/core\/test/);
  expect(() => focusFiles("review", () => ["hints.test.ts", "menu-focus.test.ts", "study.test.ts"])).toThrow(/apps\/desktop\/test/);
});

test("the focused checks still include each area's key regressions in this checkout", () => {
  const review = focusFiles("review"), tutor = focusFiles("tutor"), rewards = focusFiles("rewards"), sync = focusFiles("sync");
  for (const area of [review, tutor, rewards]) {
    expect(area).toContain("./apps/desktop/test/hints.test.ts");
    expect(area).toContain("./apps/desktop/test/menu-focus.test.ts");
  }
  expect(review).toContain("./apps/desktop/test/review-pending.test.tsx");
  expect(review).toContain("./apps/desktop/test/timeline.test.ts");
  expect(review).toContain("./apps/desktop/test/cue.test.ts");
  expect(review).toContain("./apps/desktop/test/rehearsal-review.test.ts");
  expect(review).toContain("./apps/desktop/test/retry-gap.test.ts");
  expect(review).toContain("./packages/core/test/answer-drawing.test.ts");
  expect(tutor).toContain("./apps/desktop/test/tutor-pending.test.tsx");
  expect(tutor).toContain("./apps/desktop/test/mole-says.test.ts");
  expect(tutor).toContain("./apps/desktop/test/mend.test.ts");
  expect(tutor).toContain("./apps/desktop/test/steady.test.ts");
  expect(tutor).toContain("./apps/desktop/test/kept.test.ts");
  expect(tutor).toContain("./packages/core/test/chats.test.ts");
  expect(rewards).toContain("./apps/desktop/test/moment.test.ts");
  expect(rewards).toContain("./apps/desktop/test/lap.test.tsx");
  expect(rewards).toContain("./apps/desktop/test/review-session.test.ts");
  expect(rewards).toContain("./apps/desktop/test/review-pick.test.ts");
  expect(rewards).toContain("./packages/core/test/level-filing.test.ts");
  expect(rewards).toContain("./packages/core/test/scheduling.test.ts");
  expect(rewards).toContain("./packages/core/test/midnight.test.ts");
  expect(rewards).toContain("./packages/core/test/local-days.test.ts");
  expect(rewards).toContain("./packages/core/test/remix.test.ts");
  expect(sync).toContain("./apps/desktop/test/phone-library.test.ts");
  expect(sync).toContain("./apps/desktop/test/phone-fs.test.ts");
  expect(sync).toContain("./apps/desktop/test/phone-shims.test.ts");
  expect(sync).toContain("./apps/desktop/test/phone-push.test.ts");
  expect(sync).toContain("./apps/desktop/test/phone-directory-reads.test.ts");
  expect(sync).toContain("./packages/core/test/sync.test.ts");
  expect(sync).toContain("./packages/core/test/restore-note.test.ts");
  expect(sync).toContain("./packages/cloud/test/sync.test.ts");
  expect(sync).toContain("./packages/cloud/test/push.test.ts");
  expect(sync).not.toContain("./packages/cloud/test/mac-sync.test.ts");
});

test("overlapping areas run every selected file once and reject even one unknown area", () => {
  const combined = focusFiles(["review", "tutor", "rewards", "review"]);
  expect(combined).toEqual([...new Set([...focusFiles("review"), ...focusFiles("tutor"), ...focusFiles("rewards")])]);
  expect(() => focusFiles(["tutor", "syncc"])).toThrow(/syncc/);
});

// Run the actual command in a tiny project. A successful pass must leave no simulated
// library behind. A failure needs its evidence, even when the child ended on a signal.
test("focused checks clean only their own successful run and keep a failed run for inspection", () => {
  const root = mkdtempSync(join(tmpdir(), "ore-focus-"));
  try {
    const app = join(root, "apps/desktop/test");
    const core = join(root, "packages/core/test");
    const script = join(root, "packages/core/scripts/check-focus.ts");
    for (const dir of [app, core, dirname(script)]) mkdirSync(dir, { recursive: true });
    copyFileSync(join(import.meta.dir, "../scripts/check-focus.ts"), script);
    writeFileSync(join(core, "study.test.ts"), 'import { test } from "bun:test"; test("study", () => {});');
    const saved = join(root, "keep");
    writeFileSync(saved, "previous");
    writeFileSync(join(app, "review.test.ts"), `
      import { test } from "bun:test";
      import { writeFileSync, symlinkSync } from "node:fs";
      import { tmpdir } from "node:os";
      test("review", () => {
        writeFileSync("location", tmpdir());
        writeFileSync(tmpdir() + "/draft", "this run");
        symlinkSync(process.cwd() + "/keep", tmpdir() + "/link");
        if (process.env.OUTCOME === "fail") throw new Error("fixture failure");
        if (process.env.OUTCOME === "signal") process.kill(process.pid, "SIGTERM");
      });
    `);
    const temp = "relative temp";
    mkdirSync(join(root, temp));
    const retained: string[] = [];
    for (const outcome of ["fail", "signal", "pass"]) {
      const run = Bun.spawnSync([process.execPath, script, "review"], {
        cwd: root, env: { ...process.env, TMPDIR: temp, OUTCOME: outcome },
      });
      const scratch = readFileSync(join(root, "location"), "utf8");
      expect(realpathSync(dirname(scratch))).toBe(realpathSync(join(root, temp)));
      expect(readFileSync(saved, "utf8")).toBe("previous");
      if (outcome === "pass") {
        expect(run.exitCode).toBe(0);
        expect(existsSync(scratch)).toBe(false);
      } else {
        expect(run.exitCode).not.toBe(0);
        expect(run.stderr.toString()).toContain(scratch);
        retained.push(scratch);
      }
    }
    expect(new Set(retained).size).toBe(2);
    for (const dir of retained) expect(readFileSync(join(dir, "draft"), "utf8")).toBe("this run");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
