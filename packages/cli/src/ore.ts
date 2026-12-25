#!/usr/bin/env bun
import "./clock.ts";
import { readSync, writeSync } from "node:fs";
import { parseArgs, type ParseArgsConfig } from "node:util";
import { cancelRun, openLibrary, refreshAgents, snapshot } from "@ore/core";
import { workerPath } from "./background.ts";
import { commands } from "./commands.ts";
import { errorLine } from "./util.ts";

type Options = NonNullable<ParseArgsConfig["options"]>;

function usage(): string {
  const lines = Object.entries(commands).map(([name, c]) => `  ore ${name} ${c.usage}`.trimEnd());
  return ["ore — Ore library CLI. Every command accepts --json.", "", ...lines, "", "Library: $ORE_LIBRARY or ~/Ore"].join("\n");
}

async function main(argv: string[]): Promise<number> {
  // The bundled helper says it has started before the Mac entrusts it with a command.
  // Read just the go-ahead. The command may itself read a paste or an attachment from stdin.
  if (argv[0] === "--from-app") {
    argv.shift();
    writeSync(1, "R");
    const go = Buffer.alloc(1);
    if (readSync(0, go, 0, 1, null) !== 1 || go.toString() !== "G") throw new Error("No command was sent. Reopen Ore and try again.");
  }
  workerPath();
  const [name, ...rest] = argv;
  if (!name || name === "--help" || name === "-h" || name === "help") {
    console.log(usage());
    return 0;
  }
  const cmd = commands[name];
  if (!cmd) throw new Error(`unknown command "${name}" (ore --help)`);
  if (rest.includes("--help") || rest.includes("-h")) {
    console.log(`ore ${name} ${cmd.usage}`);
    return 0;
  }
  // The server gives note versions a 22-character base64url name. Even a
  // leading "-" or "--" is data. Keep --json before the option terminator.
  if (name === "sync") {
    const operands = rest.filter(arg => arg !== "--json");
    const version = operands[1];
    if (operands.length === 2 && (operands[0] === "history" || operands[0] === "restore") && version && /^-[\w-]{21}$/.test(version)) {
      rest.splice(rest.indexOf(version), 1);
      rest.push("--", version);
    }
  }
  const options: Options = { json: { type: "boolean" }, ...cmd.options };
  const { values, positionals } = (() => {
    try {
      return parseArgs({ args: rest, options, allowPositionals: true, strict: true });
    } catch (e) {
      // Node's own wording explains `--` terminators; say which flag and where the right ones are listed.
      const msg = (e as Error).message;
      const flag = /^Unknown option '([^']+)'/.exec(msg)?.[1];
      // "argument is ambiguous": the flag's value is missing, or starts with "-" (a negative number, a list).
      const bare = /^Option '([^']+)' argument is ambiguous/.exec(msg)?.[1];
      throw new Error(`${flag ? `unknown option ${flag}` : bare ? `${bare} needs a value (write ${bare}=<value> for one that starts with "-")` : msg.split(". ")[0]} (ore ${name} --help)`);
    }
  })();
  // On macOS an ordinary filename can be cloud-only. A display command must not wait for a
  // download on another source. This is the CLI process's policy only (Darwin sys/resource.h).
  // Explicit imports, sync, writes and other tools keep their normal download behavior.
  const answerRead = name === "review" && (values["show-answer"] !== undefined || values["show-drawing"] !== undefined);
  const display = answerRead || ["ls", "show", "excerpt", "questions", "tries", "backlinks", "search", "today", "due", "stats"].includes(name)
    || (!positionals.length && (name === "skills" || (name === "feed" && !values.refresh)));
  if (display && process.platform === "darwin") {
    const { dlopen } = await import("bun:ffi");
    const libc = dlopen("/usr/lib/libSystem.B.dylib", { setiopolicy_np: { args: ["int", "int", "int"], returns: "int" } });
    try {
      // IOPOL_TYPE_VFS_MATERIALIZE_DATALESS_FILES, IOPOL_SCOPE_PROCESS, IOPOL_MATERIALIZE_DATALESS_FILES_OFF.
      libc.symbols.setiopolicy_np(3, 0, 1);
    } finally { libc.close(); }
  }
  const json = Boolean(values.json);
  const out = await cmd.run(positionals, values as Record<string, unknown>);
  // Library history (D5): best effort. Moving through Search results never changes the library.
  // A sync settings or history read must leave the library alone, including its hidden files.
  if (!answerRead && name !== "excerpt" && !values.cached && !((name === "sync" || name === "snapshot") && positionals.length)) {
    try {
      const lib = openLibrary();
      refreshAgents(lib); // an old library gets today's rules for agents (F814), before the snapshot records them
      snapshot(lib);
    } catch {
      /* no library yet, or git missing */
    }
  }
  if (json) console.log(JSON.stringify(out.data, null, 2));
  else if (out.text) console.log(out.text);
  return out.exitCode ?? 0;
}

// The app's Cancel on an add ends this run with SIGTERM: take out what it wrote so far, then stop.
process.on("SIGTERM", () => {
  cancelRun();
  process.exit(143);
});

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (e: unknown) => {
    const msg = errorLine(e);
    console.error(`ore: ${msg}`);
    if (process.argv.includes("--json")) console.log(JSON.stringify({ error: msg }));
    process.exit(1);
  },
);
