import { expect, test } from "bun:test";
import { touches } from "../../../packages/cli/src/answers";
import { wakes } from "../src/ore";

const wakesScreens = (args: string[]) => wakes(touches(args));

// Codex sweep 5: a note's Linked from names the skills and sources that link to it, so renaming one,
// deleting it or putting it back reads every open screen again; a skill's goal, colour or icon doesn't.
test("a rename, delete or restore of a skill or source wakes open screens; other skill settings don't", () => {
  expect(wakesScreens(["skills", "set", "habits", "--name=Habit loops"])).toBe(true);
  expect(wakesScreens(["edit", "01ABC", "--title", "New title"])).toBe(true);
  expect(wakesScreens(["edit", "01ABC", "--title=New title"])).toBe(true);
  expect(wakesScreens(["skills", "rm", "habits"])).toBe(true);
  expect(wakesScreens(["skills", "restore", "{}"])).toBe(true);
  for (const quiet of ["--priority=high", "--color=red", "--icon=brain", "--goal=Ship it"]) expect(wakesScreens(["skills", "set", "habits", quiet])).toBe(false);
  expect(wakesScreens(["edit", "01ABC", "--author", "Ann"])).toBe(false);
});

// Codex UX sweep (iPhone): a source taken out of a skill left that skill's open page with its question and counts.
test("a source filed in or out of a skill wakes open screens", () => {
  expect(wakesScreens(["edit", "01ABC", "--skills", "learning"])).toBe(true);
  expect(wakesScreens(["edit", "01ABC", "--skills="])).toBe(true);
  expect(wakesScreens(["edit", "01ABC", "--filing", '{"filed":["learning"]}', "--undo"])).toBe(true);
});


// A course changes the same sources as the individual commands, including selective Undo/Redo.
test("course Archive, Restore, filing and rename wake dependent screens; course reads do not", () => {
  for (const args of [
    ["course", "archive", "course-id"],
    ["course", "archive", "course-id", "--lessons=one,two"],
    ["course", "archive", "course-id", "--undo", "--lessons=one,two"],
    ["course", "set", "course-id", "--skills=learning"],
    ["course", "set", "course-id", "--title=Renamed"],
  ]) expect(wakesScreens(args)).toBe(true);
  expect(wakesScreens(["course", "show", "course-id"])).toBe(false);
});

// Move 6: a write says which rows it changes, so the lists read only those once it settles.
test("a source's write touches its row; a course's every row; reads nothing", () => {
  expect(touches(["status", "01ABC", "done"])).toEqual(["sources/01ABC"]);
  expect(touches(["pin", "01ABC", "--undo"])).toEqual(["sources/01ABC"]);
  expect(touches(["edit", "01ABC", "--author", "Ann"])).toEqual(["sources/01ABC"]);
  expect(touches(["archive", "01ABC"])).toContain("sources/01ABC");
  expect(touches(["course", "archive", "c1"])).toContain("sources");
  for (const read of [["ls", "--all"], ["ls", "--ids", "a"], ["show", "01ABC"], ["today"]]) expect(touches(read)).toEqual([]);
});
