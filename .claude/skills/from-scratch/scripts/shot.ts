// Usage: bun shot.ts <iphone|mac> <file.html> <out.png> [state-js]
// Screenshot of a prototype at 2x, dark. state-js runs first (open a sheet, scroll, …).
import { chromium } from "playwright";
import { size } from "./device";
const [device, file, out, state] = process.argv.slice(2);
const b = await chromium.launch();
const p = await (await b.newContext({ ...size(device), colorScheme: "dark", deviceScaleFactor: 2 })).newPage();
await p.goto("file://" + file);
await p.waitForTimeout(600);
if (state) { await p.evaluate(state); await p.waitForTimeout(700); }
await p.screenshot({ path: out });
await b.close();
