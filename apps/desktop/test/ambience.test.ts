import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { clock } from "../src/channels";

describe("ambience radio", () => {
  test("the clock counts minutes and seconds", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(65.9)).toBe("1:05");
    expect(clock(7505)).toBe("125:05");
    expect(clock(-3)).toBe("0:00");
  });

  test("its sounds never go in the repo: the build takes them from outside it", () => {
    const ignore = readFileSync(join(import.meta.dir, "../../../.gitignore"), "utf8");
    expect(ignore).toContain("apps/desktop/public/sounds/");
    const vite = readFileSync(join(import.meta.dir, "../vite.config.ts"), "utf8");
    expect(vite).toContain("Library/Application Support/Ore/sounds");
  });
});

test("a key pressed on the radio's pads belongs to the radio: 2 there never also rates an exercise under it", async () => {
  const { Window } = await import("happy-dom");
  const { inTextField } = await import("../src/keys");
  const doc = new Window().document;
  const pop = doc.createElement("div");
  pop.setAttribute("data-own-keys", "");
  const pad = doc.createElement("button");
  pop.append(pad);
  doc.body.append(pop);
  const outside = doc.createElement("button");
  doc.body.append(outside);
  expect(inTextField({ target: pad } as unknown as KeyboardEvent)).toBe(true);
  expect(inTextField({ target: outside } as unknown as KeyboardEvent)).toBe(false);
});
