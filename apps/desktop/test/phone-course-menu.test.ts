import { expect, test } from "bun:test";
import { linesOf } from "../src/lines";
import type { Item } from "../src/ore";

// Run the first two lines of the phone's course menu (the rest files, moves and renames the course) with the same grouped lessons as Sources and Reading.
const phone = await Bun.file(new URL("../src/phone/PhoneApp.tsx", import.meta.url)).text();
const menu = `(c) => [${phone.match(/courseMenu: \(c, rename\) => \[\n(.*\n.*\n)/)![1]!}]`;
const actions = new Function("open", new Bun.Transpiler({ loader: "ts" }).transformSync("return " + menu));

for (const [first, second, label, target] of [
  ["reading", "inbox", "Continue", "1"],
  ["done", "inbox", "Open", "2"],
  ["done", "done", "Open", "1"],
] as const) {
  test(`phone course action for ${first} then ${second} is ${label} on lesson ${target} (PARITY-33)`, () => {
    const lessons = [first, second].map((status, i) => ({
      id: String(i + 1), status, captured_at: "2026-12-30", course: { id: "memory", title: "Memory", part: i + 1 },
    })) as Item[];
    const [course] = linesOf(lessons, second === "done" ? "done" : "toread");
    const opened: string[] = [];
    const [action, show] = actions((id: string) => opened.push(id))(course);
    expect(show.label).toBe("Show lessons");
    action.run();
    expect(opened).toEqual([target]);
    expect(action.label).toBe(label);
  });
}
