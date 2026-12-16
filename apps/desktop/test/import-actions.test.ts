import { afterEach, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { tempLibrary } from "../../../packages/core/test/helpers";
import { writeNewCard } from "../../../packages/core/src/cards";
import { itemCardSkills } from "../../../packages/core/src/skills";
import { importHistory } from "../src/import-actions";
import type { AddedSource, Item } from "../src/ore";

const scratch: string[] = [];
afterEach(() => {
  for (const root of scratch.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** The same CLI used by the Mac, with local files, no AI and a disposable library. */
async function library() {
  const lib = await tempLibrary();
  scratch.push(lib.root);
  const ore = async <T,>(...args: string[]): Promise<T> => {
    const child = Bun.spawn(["bun", join(import.meta.dir, "../../../packages/cli/src/ore.ts"), ...args, "--json"], {
      env: { ...process.env, ORE_LIBRARY: lib.root, ORE_NO_ENRICH: "1" }, stdout: "pipe", stderr: "pipe",
    });
    const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    if (code) throw new Error(err || out);
    return JSON.parse(out);
  };
  const add = async (name: string, ...skills: string[]) => {
    const path = join(lib.root, name + ".md");
    await Bun.write(path, `# ${name}\n\nRecall ${name} the following day.\n`);
    return ore<AddedSource>("add", path, "--no-enrich", ...skills.map((id) => "--skill=" + id));
  };
  const show = (id: string) => ore<Item>("show", id);
  return { lib, ore, add, show };
}

test("import Undo and Redo keep later filings and the exercise's original skill", async () => {
  const { lib, ore, add, show } = await library();
  const { id } = await add("Rehearsal", "ai");
  const exercise = writeNewCard(lib, { kind: "card", item: id, skills: ["learning"], topics: [], content_type: "fact", question: "When?", answer: "Tomorrow", rubric: [] });
  await ore("archive", id);
  const receipt = await add("Rehearsal", "learning");
  const step = importHistory([receipt], ore, async () => {});
  await ore("edit", id, "--skills=ai,learning,teaching");
  await step.undo!();
  expect(await show(id)).toMatchObject({ skills: ["ai", "teaching"], archived_at: expect.any(String) });
  expect(itemCardSkills(lib, id)[exercise.meta.id]).toEqual(["learning", "teaching"]);
  await ore("edit", id, "--skills=teaching");
  await step.redo!();
  const again = await show(id);
  expect(again.skills).toEqual(["teaching", "learning"]);
  expect(again.archived_at).toBeUndefined();
  expect(itemCardSkills(lib, id)[exercise.meta.id]).toEqual(["learning", "teaching"]);
});

test("a malformed import filing refuses the entire change", async () => {
  const { ore, add, show } = await library();
  const { id } = await add("Filing", "ai");
  for (const filing of [{ filed: ["learning", "missing"] }, { filed: ["learning"], preserved: { xyz: false } }]) {
    await expect(ore("edit", id, "--filing=" + JSON.stringify(filing))).rejects.toThrow(/filing|unknown skill/);
    expect((await show(id)).skills).toEqual(["ai"]);
  }
});
