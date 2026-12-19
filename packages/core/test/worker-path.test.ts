// F2165: background AI work started by the Mac app inherits the app's bare PATH. The worker finds his own.
import { expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { workerPath } from "../../cli/src/background.ts";

function shell(dir: string, body: string) {
  const p = join(dir, "shell");
  writeFileSync(p, `#!/bin/sh\n${body}\n`);
  chmodSync(p, 0o755);
  return p;
}

test("a background worker with no claude or codex on its PATH takes the login shell's (F2165)", () => {
  const dir = mkdtempSync(join(tmpdir(), "ore-worker-path-"));
  const tools = join(dir, "nvm/bin");
  mkdirSync(tools, { recursive: true });
  for (const name of ["claude", "codex"]) { writeFileSync(join(tools, name), "#!/bin/sh\n"); chmodSync(join(tools, name), 0o755); }
  // rc files print their own lines and may exit non-zero without a terminal: only the marked part counts.
  const noisy = shell(dir, `echo "welcome back"; printf '__ORE_PATH__%s' "${tools}:/usr/bin"; exit 3`);
  const env: Record<string, string | undefined> = { ORE_BACKGROUND: "1", PATH: "/usr/bin:/bin", SHELL: noisy };
  workerPath(env);
  expect(env.PATH).toBe(`${tools}:/usr/bin:/usr/bin:/bin`);

  // A command he runs himself, or a worker that already finds both, starts no shell.
  const never = shell(dir, `printf '__ORE_PATH__/wrong'`);
  const mine = { PATH: "/usr/bin:/bin", SHELL: never };
  workerPath(mine);
  expect(mine.PATH).toBe("/usr/bin:/bin");
  const found = { ORE_BACKGROUND: "1", PATH: tools, SHELL: never };
  workerPath(found);
  expect(found.PATH).toBe(tools);

  // A shell that hangs or says nothing leaves the PATH as it was.
  for (const body of ["sleep 30", "exit 1"]) {
    const stuck = { ORE_BACKGROUND: "1", PATH: "/usr/bin:/bin", SHELL: shell(dir, body) };
    workerPath(stuck, 300);
    expect(stuck.PATH).toBe("/usr/bin:/bin");
  }
});
