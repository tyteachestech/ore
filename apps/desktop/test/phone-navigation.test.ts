import { expect, test } from "bun:test";
import { join } from "node:path";

// As in native-interaction.test.ts, isolate the phone build and its in-page library from Mac tests.
for (const [id, name] of [
  ["07", "the Reader takes focus and shortcuts away from the skill until Back"],
  ["17", "Back retraces skill note links and a missing skill leaves the note open"],
  ["13", "a skill left open overnight offers the newly due question"],
  ["18", "a late Add respects a switch to Done even after switching back"],
  ["19", "Sources reopens Done at its own offset and defaults old places to To read"],
  ["20", "Search keeps sources visible through a skills wait, failure and one retry"],
  ["24", "highlight handles keep their drags while either screen edge still navigates"],
] as const) test(`PHONE-${id} ${name}`, async () => {
  const p = Bun.spawn([process.execPath, join(import.meta.dir, "fixtures/phone-navigation.tsx"), id], {
    env: { ...process.env, VITE_PHONE: "1" }, stdout: "pipe", stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect({ code, output: code ? out + err : "" }).toEqual({ code: 0, output: "" });
});
