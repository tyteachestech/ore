// The iPhone stays open when accessibility reads the screen after launch and after returning.
// Run with bun apps/phone/test/launch.ts after sim.ts start on a disposable library.
import { readFileSync } from "node:fs";
import { join } from "node:path";

async function drive(op: string) {
  const p = Bun.spawn([process.execPath, join(import.meta.dir, "../scripts/sim.ts"), op], { stdout: "pipe" });
  const result = JSON.parse(await new Response(p.stdout).text());
  if ((await p.exited) || !result.ok) throw new Error(result.error || op);
  return result;
}

async function checkScreen() {
  const { tree } = await drive("tree");
  if (!readFileSync(tree, "utf8").includes("WebView")) throw new Error("Accessibility could not find Ore’s web view.");
}

await drive("launch");
await checkScreen();
await drive("home");
await drive("activate");
await checkScreen();
console.log("Ore stayed open across launch and return.");
