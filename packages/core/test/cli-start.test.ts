import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

// The app runs `ore` for every read and write, so what the CLI loads before it reads its arguments is paid on every
// press. A static import from a module every command loads to an importer (the web reader, the HTML parser, the
// Markdown converter) put the whole of it back at each start: 16 of a call's 62 ms (F-new-cli-start-loads-importer).
// This walks the static imports from the CLI's entry and names every package they reach. An importer's package
// belongs behind `await import()` at the place that imports, as ingest/index.ts does it.
const AT_START = ["approx-string-match", "decode-named-character-reference", "fflate", "node-diff3", "ts-fsrs", "zod"];

const SRC = join(import.meta.dir, "..", "src");
const ENTRY = join(import.meta.dir, "..", "..", "cli", "src", "ore.ts");

function staticPackages(entry: string): Map<string, string> {
  const scan = new Bun.Transpiler({ loader: "ts" });
  const from = new Map<string, string | null>([[entry, null]]);
  const packages = new Map<string, string>();
  const chain = (file: string) => {
    const out: string[] = [];
    for (let f: string | null | undefined = file; f; f = from.get(f)) out.push(f.replace(/.*\/packages\//, ""));
    return out.reverse().join(" > ");
  };
  for (const queue = [entry]; queue.length; ) {
    const file = queue.pop()!;
    for (const i of scan.scanImports(readFileSync(file, "utf8").replace(/^#!.*/, ""))) {
      if (i.kind !== "import-statement") continue; // a require() here sits inside the function that needs it
      const local = i.path === "@ore/core" ? join(SRC, "index.ts") : i.path.startsWith("@ore/core/") ? join(SRC, `${i.path.slice(10)}.ts`) : i.path.startsWith(".") ? resolve(dirname(file), i.path) : null;
      if (local) {
        if (/\.tsx?$/.test(local) && existsSync(local) && !from.has(local)) {
          from.set(local, file);
          queue.push(local);
        }
      } else if (!/^(node|bun):|^bun$/.test(i.path)) {
        const name = i.path.split("/").slice(0, i.path.startsWith("@") ? 2 : 1).join("/");
        if (!packages.has(name)) packages.set(name, chain(file));
      }
    }
  }
  return packages;
}

test("the CLI loads no importer before it knows the command", () => {
  const packages = staticPackages(ENTRY);
  const extra = [...packages].filter(([name]) => !AT_START.includes(name)).map(([name, via]) => `${name}: ${via}`);
  expect(extra).toEqual([]);
  // A package no longer loaded at start comes off the list, so the list stays what a call really pays for.
  expect(AT_START.filter((name) => !packages.has(name))).toEqual([]);
});
