import { expect, test } from "bun:test";
import { mkdtempSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { command } from "../scripts/mock/phone-shell";

// The browser's disk bridge must notice the same edits as the native scanner.
test("a phone scan notices a replacement with the same size and date", () => {
  const root = mkdtempSync(join(tmpdir(), "ore-phone-scan-"));
  const scan = () => (command(root, "library_scan", {}) as { files: [string, number, string][] }).files[0]!;
  const put = (text: string) => {
    const path = join(root, ".note.tmp");
    writeFileSync(path, text);
    utimesSync(path, 1234567890, 1234567890);
    renameSync(path, join(root, "notes.md"));
  };
  try {
    put("one");
    const [, date, original] = scan();
    put("two");
    const next = scan();
    expect(next[1]).toBe(date);
    expect(next[2]).not.toBe(original);
    expect(scan()).toEqual(next);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// F-new-phone-test-link
test("a link in the library leaves the other phone files available without following it", () => {
  const root = mkdtempSync(join(tmpdir(), "ore-phone-scan-"));
  try {
    writeFileSync(join(root, "AGENTS.md"), "Notes about this library");
    symlinkSync("AGENTS.md", join(root, "CLAUDE.md"));
    const result = command(root, "library_scan", {}) as { files: [string, number, string][]; blocked: string[] };
    expect(result.files.map(([path]) => path)).toEqual(["AGENTS.md"]);
    expect(result.blocked).toEqual(["CLAUDE.md"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
