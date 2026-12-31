import { expect, test } from "bun:test";
import { join } from "node:path";

// Load the phone build in isolation. Other tests import Menu for the Mac.
for (const [mode, name] of [
  // F1779
  ["feed", "Feed’s Try again reopens a phone file after automatic reads stop"],
  ["questions", "Questions retry reopens a stalled highlight log on the phone (F1803)"],
  // F1971
  ["questions-note", "Questions retry reopens a stalled source note without replacing another skill"],
  ["pull", "Search cancels on a second finger or backgrounding, then accepts the next pull"],
  ["deferred", "a source row keeps its swipe after its long-press menu mounts"],
  ["sheet", "an iPhone action sheet keeps focus through steps and survives an interrupted pull"],
  ["sections", "an interrupted Sections pull restores its previous height and scroll"],
  ["row", "Reduce Motion settles the swipe at lift with one haptic per threshold crossing"],
  ["overlap", "a new swipe keeps control during spring back without losing a committed action"],
  ["search-results", "iPhone Search draws long lists in parts and keeps every option in reach of End, arrows and Return"],
  ["reading-search", "iPhone Reading searches the skill after titles, handles stale and failed reads and opens at the passage"],
  ["search-back", "iPhone Search folds in recent order and restores expanded places on Back"],
  ["note-find", "iPhone note Find stays in the active pane, returns focus and clears on leaving"],
  ["tab", "Mac sheets recover a lost ⌥Tab at the first or last reachable control"],
] as const) test(name, async () => {
  const p = Bun.spawn([process.execPath, join(import.meta.dir, "fixtures/native-interaction.tsx"), mode], { env: { ...process.env, VITE_PHONE: mode === "tab" ? "0" : "1" }, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect({ code, output: code ? out + err : "" }).toEqual({ code: 0, output: "" });
});
