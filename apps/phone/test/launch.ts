// The iPhone stays open when accessibility reads the screen after launch and after returning (F-new-push-delegate).
// Run with bun apps/phone/test/launch.ts after sim.ts start on a disposable library.
import { readFileSync } from "node:fs";
import { join } from "node:path";

async function drive(op: string) {
  const p = Bun.spawn([process.execPath, join(import.meta.dir, "../scripts/sim.ts"), op], { stdout: "pipe" });
  const result = JSON.parse(await new Response(p.stdout).text());
  if ((await p.exited) || !result.ok) throw new Error(result.error || op);
  return result;
}

async function screenPid() {
  const { tree } = await drive("tree");
  const screen = readFileSync(tree, "utf8");
  const pid = screen.match(/Application, .*?pid: (\d+)/)?.[1];
  if (!pid || !screen.includes("WebView")) throw new Error("Accessibility could not find Ore’s web view.");
  return pid;
}

await drive("launch");
const launched = await screenPid();
await drive("home");
await drive("activate");
// activate can silently relaunch a crashed app.
if ((await screenPid()) !== launched) throw new Error("Ore restarted when returning from the Home Screen.");
console.log("Ore stayed open across launch and return.");
