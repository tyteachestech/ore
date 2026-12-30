## Looking at the app
These run for you already; do not start or stop them. Use CommonJS scripts (`.cjs`) run with `node` from the repo root, one browser context and at most two pages open.
- Browser: `const { webkit } = require("playwright"); const browser = await webkit.connect("{{webkit}}");`
- **Mac app**: `http://localhost:{{mac}}/`. Before `goto`, add two init scripts in this order: `window.__ORE_BRIDGE = {{bridge}}`, then `{ path: "<repo>/apps/desktop/scripts/mock/tauri.js" }`. Viewport 1280×800, shots at `deviceScaleFactor: 2`. Its library: `{{library}}`.
- **iPhone app**: `http://localhost:{{phone}}/`, `{ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }`, init script `window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }`. Its library: `{{phoneLibrary}}`; a fresh page starts from it again.
- `window.__ORE_FAIL = { <command>: "reason" }` fails a command, `window.__ORE_SLOW = { <command>: ms }` holds it. Move to another day with `page.clock.setSystemTime(...)`, never `clock.install`.
- AI on the Mac page is real and slow. The iPhone page has none.
- Try a visual change by adding a style or script to the page, never by editing the repo. Look at your own shots before you judge them, in light and dark.

## Your area: bugs the 14 patches brought
Commits on top of `4e4f32f9b`, one per patch, also in `codex-in/patches/`. You didn't write them. Give each pair of helpers a few patches and have them try to break them: what else calls the changed code, a second quick action, a slow or failed command, leaving and coming back, Undo and Redo, old files and saved state from before the patch, the other device, two patches meeting in one file (most likely in `PhoneApp.tsx`, `Reader.tsx`, `styles.css`, `Palette.tsx`, `SkillPage.tsx`, `cards.ts`). Look too for tests that would pass with the fix broken, and for code a patch left dead. Prove each against `4e4f32f9b`: it must work there or be made worse here. Name the patch in the finding. ID prefix `NEWBUG`.
