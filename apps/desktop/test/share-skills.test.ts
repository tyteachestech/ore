import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { SKILL_COLORS } from "../src/ore";
import { sendList, shareList } from "../src/phone/share-skills";

const draw = (url: string) => Promise.resolve(`png of ${url}`);

test("the share card gets each skill's icon as a picture of the one the app draws, and its colour", async () => {
  const list = await shareList(
    [
      { id: "learning", name: "Learning", icon: "mc:brain", color: "green" },
      { id: "plain", name: "Plain" },
      { id: "old", name: "Old", icon: "📚", color: "nope" },
    ],
    draw,
  );
  expect(list).toEqual([{ id: "learning", name: "Learning", icon: "png of /skill-icons/brain.svg", color: "#2fb883", light: "#12915f" }, { id: "plain", name: "Plain" }, { id: "old", name: "Old" }]);
});

test("an icon that can't be drawn just now leaves the skill in the list without one", async () => {
  expect(await shareList([{ id: "a", name: "A", icon: "mc:anchor" }], () => Promise.reject(new Error("offline")))).toEqual([{ id: "a", name: "A" }]);
});

test("a list still drawing its icons doesn't land over a newer one", async () => {
  const sent: string[] = [];
  let drawn!: (png: string) => void;
  const send = (list: { name: string }[]) => sent.push(list[0]!.name);
  const old = sendList([{ id: "a", name: "Old name", icon: "mc:anchor" }], send, () => new Promise((ok) => (drawn = ok)));
  await sendList([{ id: "a", name: "New name", icon: "mc:anchor" }], send, draw);
  drawn("late");
  await old;
  expect(sent).toEqual(["New name"]);
});

// F1269: the share sheet kept the colours retro.css had replaced (D406), because this read styles.css alone.
test("the card's colours are the skill colours the app shows", async () => {
  const css = ["styles.css", "retro.css"].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")).join("\n");
  for (const c of SKILL_COLORS) {
    // retro.css loads last, so its values win: the dark one, then the light one.
    const [dark, light] = [...css.matchAll(new RegExp(`--c-${c}: (#[0-9a-f]{6});`, "g"))].slice(-2).map((m) => m[1]);
    expect((await shareList([{ id: "a", name: "A", color: c }]))[0]).toMatchObject({ color: dark, light });
  }
});
