import { expect, test } from "bun:test";

// Each process mounts the same file for the first time, with no prior in-memory mtime.
function inspect(version: string, text: string) {
  const result = Bun.spawnSync([process.execPath, "-e", `
    import { fileStamp } from "../../packages/core/src/fsutil.ts";
    import { mountDisk, statSync } from "./src/phone/fs.ts";
    const path = "cards/01M9Z10SE0CYPN7FDF327YRJQP.md";
    const invoke = async (cmd) => {
      if (cmd === "library_scan") return { files: [[path, 123, ${JSON.stringify(version)}]], waiting: [] };
      if (cmd === "library_read") return [${JSON.stringify(text)}];
      throw new Error(cmd);
    };
    await mountDisk("/lib", "/same-library", invoke, { local: true, syncing: false });
    console.log(fileStamp(statSync("/lib/" + path)));
  `], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  expect(result.stderr.toString()).toBe("");
  expect(result.exitCode).toBe(0);
  return result.stdout.toString().trim();
}

test("a phone index recognises the same file on reopen but notices an equal-size replacement with the same date", () => {
  const first = inspect("123:3:4:5:101", "old");
  expect(inspect("123:3:4:5:101", "old")).toBe(first);
  expect(inspect("123:3:4:5:102", "new")).not.toBe(first);
});
