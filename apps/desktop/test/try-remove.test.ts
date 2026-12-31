import { expect, test } from "bun:test";
import type { MenuAction } from "../src/Menu";

const view = await Bun.file(new URL("../src/skill/TriesView.tsx", import.meta.url)).text();
const menu = await Bun.file(new URL("../src/Menu.tsx", import.meta.url)).text();
// Use the row and detail menus with the same plan, including the detail's navigation after a write.
const actions = new Function("PHONE", "tries", "t", "onSub", new Bun.Transpiler({ loader: "ts" }).transformSync(`
  ${menu.match(/export (const askFirst = .*;)/)![1]}
  const mine = false, rehearse = () => {}, hasRehearsal = () => false;
  ${view.slice(view.indexOf("const tryActions = "), view.indexOf("export function TriesView"))}
  ${view.slice(view.indexOf("const actions: MenuAction[]"), view.indexOf("if (rehearsing &&"))}
  return [tryActions(t, tries), actions].map(list => list.find(a => a.id === "delete"));
`));

for (const [index, where] of ["row", "detail"].entries()) {
  test(`Remove from a try's ${where} asks first only for a standalone phone plan`, async () => {
    for (const phone of [true, false]) for (const point of [true, false]) for (const ok of [true, false]) {
      const plan = { id: "a", point, note: "Draw the tree" };
      const events: unknown[] = [];
      const tries = { remove: async (t: unknown) => { events.push(t); return ok; } };
      const a: MenuAction = actions(phone, tries, plan, (s: string) => events.push(s))[index];
      a.run();
      if (phone && point) {
        expect(events).toEqual([]);
        expect(a.sub).toMatchObject([{ danger: true }]);
        a.sub![0]!.run();
      } else expect(a.sub).toBeUndefined();
      await Promise.resolve();
      expect(events).toEqual(where === "detail" && ok ? [plan, "forge"] : [plan]);
    }
  });
}
