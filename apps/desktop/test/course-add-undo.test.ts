import { expect, test } from "bun:test";
import { courseAdded, importHistory } from "../src/import-actions";
import type { AddedCourse } from "../src/ore";

// One add can supply lessons, fill an old lesson's text, or just find ones already
// here. A retry or an independent edit can change other lessons before Undo.
for (const branch of ["added", "filled", "kept", "partial"]) {
  test(`course re-add Undo and Redo include restored and filed lessons on the ${branch} branch`, async () => {
    const added = branch === "added" || branch === "partial";
    const receipt: AddedCourse = {
      course: { id: "course", title: "Study", url: "https://example.com/course" },
      lessons: added ? [{ id: "new", title: "New", part: 3, type: "article" }] : [],
      filled: branch === "filled" ? [{ id: "old", title: "Old", part: 1 }] : [],
      failed: branch === "partial" ? [{ part: 4, title: "Late", error: "Offline" }] : [],
      kept: 2, restored: ["old"], revived: ["learning"], skills: ["ai", "learning"], filed: ["learning"], enrich: "skipped",
      first: { id: "old", title: "Old", status: "inbox" },
      filings: [{ id: "old", filed: ["learning"] }, { id: "active", filed: ["ai", "learning"] }],
    };
    const archived = new Set(["unrelated"]);
    const archivedSkills = new Set<string>();
    const skills = new Map([["old", ["ai", "learning"]], ["active", ["ai", "learning", "teaching"]], ["late", ["habits"]]]);
    const run = async <T,>(cmd: string, id: string, ...args: string[]): Promise<T> => {
      if (cmd === "archive") args.includes("--undo") ? archived.delete(id) : archived.add(id);
      else if (cmd === "skills" && id === "archive") args.includes("--undo") ? archivedSkills.delete(args[0]!) : archivedSkills.add(args[0]!);
      else if (cmd === "edit" && args[0] === "--filing") {
        const { filed } = JSON.parse(args[1]!) as { filed: string[] };
        const had = skills.get(id)!;
        skills.set(id, args.includes("--undo") ? had.filter((s) => !filed.includes(s)) : [...had, ...filed]);
        return { filed, topicSkills: {}, moved: false } as T;
      } else throw new Error(`Unexpected ${cmd} ${id}`);
      return { changed: true } as T;
    };
    const step = importHistory([receipt], run, async () => {});
    await step.undo!();
    expect([...archivedSkills]).toEqual(["learning"]);
    expect([...archived].sort()).toEqual(added ? ["new", "old", "unrelated"] : ["old", "unrelated"]);
    expect([...skills.values()]).toEqual([["ai"], ["teaching"], ["habits"]]);
    archived.add("active");
    await step.redo!();
    expect([...archivedSkills]).toEqual([]);
    expect([...archived]).toEqual(["unrelated", "active"]);
    expect([...skills.values()]).toEqual([["ai", "learning"], ["teaching", "ai", "learning"], ["habits"]]);
  });
}

test("a course whose every lesson failed is not called already here, and the failure names it", () => {
  const none: AddedCourse = {
    course: { id: "course", title: "Study", url: "https://example.com/course" },
    lessons: [], filled: [], failed: [1, 2].map((part) => ({ part, title: `Part ${part}`, error: "Offline." })),
    kept: 0, restored: [], revived: [], skills: [], filed: [], enrich: "skipped", first: undefined, filings: [],
  };
  expect(courseAdded(none, [], [])).toEqual({ added: "", here: false, failure: "“Study”: Lesson 1 and 1 more failed: Offline. Add the link again to retry just those." });
  // Some of it is here from before: found again, and still what failed.
  const again = courseAdded({ ...none, first: { id: "old", title: "Old", status: "inbox" } }, [], []);
  expect(again).toEqual({ added: "“Study” is already here", here: true, failure: "“Study” is already here. Lesson 1 and 1 more failed: Offline. Add the link again to retry just those." });
});
