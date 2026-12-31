import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// Both the loading timeout and a playback failure reach the bottom-mounted phone player.
const source = readFileSync(new URL("../src/Video.tsx", import.meta.url), "utf8");
const errors = [...source.matchAll(/<div className="video-error">\s*\{(owed \?.*)\}/g)];
for (const [index, name] of ["load timeout", "playback error"].entries()) {
  test(`phone recording ${name} never points below the player (PARITY-30)`, () => {
    const message = new Function("PHONE", "owed", "book", `return ${errors[index]![1]}`);
    expect(message(true, false, false)).toContain("The transcript is available.");
    expect(message(false, false, false)).toContain("Its transcript is below.");
    expect(message(true, true, false)).toContain("transcript is on its way");
    expect(message(true, false, true)).not.toContain("transcript");
  });
}
