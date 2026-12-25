// `bun run claims`: which open PR already holds a findings row. A fake shell plays gh.
import { expect, test } from "bun:test";
import { claims } from "../scripts/claims";
import type { Run } from "../scripts/ship";

const patches: Record<string, string> = {
  "12": "@@ -1,2 +1,3 @@\n | F1 | 2026-12-01 | Reader | untouched | open | — |\n-| F2 | 2026-12-01 | Review | old words | open | — |\n+| F2 | 2026-12-01 | Review | picture jumps | fixed #12 | `x` |\n+| F-new-slow | 2026-12-25 | Home | slow list | open | — |",
  "13": "",
  "14": "TOO LARGE",
};
const sh: Run = (cmd) => {
  const pr = /pulls\/(\d+)\/files/.exec(cmd[2]!)?.[1];
  return { code: 0, out: pr ? patches[pr]! : "12 Fix the picture\n13 Docs only\n14 Rewrite the table" };
};

test("lists the rows an open PR adds or changes, not the ones around them, and says when a diff is too large to read", () => {
  expect(claims(sh)).toBe([
    "#12 Fix the picture", "  F2 Review | picture jumps | fixed #12 | `x` |", "  F-new-slow Home | slow list | open | — |",
    "#14 Rewrite the table", "  changes the table, too much to show: read its diff",
  ].join("\n"));
});

test("words narrow it to the rows that say one of them", () => {
  expect(claims(sh, ["PICTURE"])).toContain("F2 Review");
  expect(claims(sh, ["PICTURE"])).not.toContain("F-new-slow");
});

test("a failed lookup says so, rather than reading as nobody on it", () => {
  expect(() => claims(() => ({ code: 1, out: "HTTP 403" }))).toThrow("Couldn't read the open PRs");
});
