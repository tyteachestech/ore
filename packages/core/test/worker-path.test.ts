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

// F2165 again: the worker put his login PATH in process.env, but Bun.spawn with no `env` hands a child the PATH this
// process began with. claude and codex from npm start with `#!/usr/bin/env node`, and under nvm or fnm that node is
// only on his login PATH: found by its full path, claude still could not start, and the background work still failed.
test("an AI run started after the worker took his login PATH runs claude with that PATH (F2165)", async () => {
  const { runAgent } = await import("../src/ai/adapter.ts");
  const { tempLibrary } = await import("./helpers.ts");
  const { z } = await import("zod");
  const tools = mkdtempSync(join(tmpdir(), "ore-nvm-bin-"));
  // nvm's bin: node and the claude it runs, side by side, neither on the PATH this test process began with.
  writeFileSync(join(tools, "ore-test-node"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} "$@"\n`);
  writeFileSync(join(tools, "claude"), `#!/usr/bin/env ore-test-node\nconsole.log(JSON.stringify({ is_error: false, structured_output: { ok: true }, modelUsage: { "claude-fake-1": { outputTokens: 1 } } }));\n`);
  for (const name of ["ore-test-node", "claude"]) chmodSync(join(tools, name), 0o755);
  const saved = { PATH: process.env.PATH, ORE_AI: process.env.ORE_AI };
  process.env.PATH = `${tools}:${saved.PATH}`; // what workerPath does
  process.env.ORE_AI = "claude";
  try {
    const lib = await tempLibrary();
    const r = await runAgent(lib, { prompt: "check", input: {}, schema: z.object({ ok: z.boolean() }), cwd: lib.root });
    expect(r.data).toEqual({ ok: true });
  } finally {
    process.env.PATH = saved.PATH;
    if (saved.ORE_AI === undefined) delete process.env.ORE_AI;
    else process.env.ORE_AI = saved.ORE_AI;
  }
});
