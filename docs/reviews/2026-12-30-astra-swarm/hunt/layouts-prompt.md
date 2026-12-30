## Looking at the app
These run for you already; do not start or stop them. Use CommonJS scripts (`.cjs`) run with `node` from the repo root, one browser context and at most two pages open.
- Browser: `const { webkit } = require("playwright"); const browser = await webkit.connect("{{webkit}}");`
- **Mac app**: `http://localhost:{{mac}}/`. Before `goto`, add two init scripts in this order: `window.__ORE_BRIDGE = {{bridge}}`, then `{ path: "<repo>/apps/desktop/scripts/mock/tauri.js" }`. Viewport 1280×800, shots at `deviceScaleFactor: 2`. Its library: `{{library}}`.
- **iPhone app**: `http://localhost:{{phone}}/`, `{ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }`, init script `window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }`. Its library: `{{phoneLibrary}}`; a fresh page starts from it again.
- `window.__ORE_FAIL = { <command>: "reason" }` fails a command, `window.__ORE_SLOW = { <command>: ms }` holds it. Move to another day with `page.clock.setSystemTime(...)`, never `clock.install`.
- AI on the Mac page is real and slow. The iPhone page has none.
- Try a visual change by adding a style or script to the page, never by editing the repo. Look at your own shots before you judge them, in light and dark.

## Your area: layouts worth pitching
Find the few layout changes you are highly confident in. Home, the skill page and the mole were rebuilt this week with Tyler's picks: learn why from the newest decisions, and propose changes to those only with strong proof. He has turned down: Quests as a whole-app layout, a shadcn swap, skill tiles and hover questions on Home, a mine scene, louder styles.
For each main screen, count what the learner's most common task costs (presses, eye jumps, words read, scrolling) and which must-haves it fails. Where it fails, make three far-apart arrangements in the page by moving what is there, on real content, light and dark, and pick one. Then argue against it as Tyler would. Keep at most three pitches, each with a before and after shot at the same size, the counts, every starred must-have, who might like it less, and your confidence out of ten. Under eight, drop it. None is a good answer.
