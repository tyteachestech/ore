import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initLibrary } from "../src/init.ts";
import type { Library } from "../src/library.ts";
import { TYLER_SKILLS } from "../src/skills.ts";

export async function tempLibrary(): Promise<Library> {
  const root = mkdtempSync(join(tmpdir(), "ore-test-"));
  await initLibrary(root, TYLER_SKILLS); // a new library has none; the tests file things under Tyler's nine
  return { root };
}
