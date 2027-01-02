import { expect, test } from "bun:test";
import type { MenuAction } from "../src/Menu";

const sheet = await Bun.file(new URL("../src/Exercises.tsx", import.meta.url)).text();
const menu = await Bun.file(new URL("../src/Menu.tsx", import.meta.url)).text();

// Run the sheet's own actions and askFirst for both builds without changing the process's PHONE flag.
const draw = new Function("PHONE", "retire", "card", "of", "keys", "label", "shown", new Bun.Transpiler({ loader: "ts" }).transformSync(`
  ${menu.match(/export (const askFirst = .*;)/)![1]}
  ${sheet.slice(sheet.indexOf("const actions = "), sheet.indexOf("const onKeyDown = "))}
  return actions(card).find(a => a.id === "retire-card");
`));

test("Edit exercises asks before deleting a phone draft and retires live or Mac rows directly", () => {
  for (const phone of [true, false]) for (const state of ["draft", "live"]) {
    const card = { id: "B", state };
    const removed: unknown[] = [];
    const action: MenuAction = draw(phone, (c: unknown) => removed.push(c), card, { item: "I" }, {}, () => "", null);
    action.run();
    if (phone && state === "draft") {
      expect(removed).toEqual([]);
      expect(action.label).toBe("Delete exercise");
      expect(action.sub).toMatchObject([{ label: "Delete this exercise", danger: true }]);
      action.sub![0]!.run();
    } else {
      expect(action.label).toBe("Retire exercise");
      expect(action.sub).toBeUndefined();
    }
    expect(removed).toEqual([card]);
  }
});

// phone-drag.test.ts covers the hold timer and cancellation. Check which row opts in here.
test("an exercise row uses the phone hold menu and keeps tap to edit", () => {
  const row = sheet.match(/<WithMenu ([^\n]+)>\s*<button className="exercise-row" (.*)>/)!;
  expect(row[1]).toMatch(/\bhold\b/);
  expect(row[2]).toContain("onClick={() => edit(c)}");
});
