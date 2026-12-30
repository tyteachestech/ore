## Looking at the app
These run for you already; do not start or stop them. Use CommonJS scripts (`.cjs`) run with `node` from the repo root, one browser context and at most two pages open.
- Browser: `const { webkit } = require("playwright"); const browser = await webkit.connect("{{webkit}}");`
- **Mac app**: `http://localhost:{{mac}}/`. Before `goto`, add two init scripts in this order: `window.__ORE_BRIDGE = {{bridge}}`, then `{ path: "<repo>/apps/desktop/scripts/mock/tauri.js" }`. Viewport 1280×800, shots at `deviceScaleFactor: 2`. Its library: `{{library}}`.
- **iPhone app**: `http://localhost:{{phone}}/`, `{ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }`, init script `window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }`. Its library: `{{phoneLibrary}}`; a fresh page starts from it again.
- `window.__ORE_FAIL = { <command>: "reason" }` fails a command, `window.__ORE_SLOW = { <command>: ms }` holds it. Move to another day with `page.clock.setSystemTime(...)`, never `clock.install`.
- AI on the Mac page is real and slow. The iPhone page has none.
- Try a visual change by adding a style or script to the page, never by editing the repo. Look at your own shots before you judge them, in light and dark.

## Your area: Settings, the command palette and the keyboard
Mac first. Every action by keyboard alone: focus never lost, never hidden, never behind a sheet; Esc closes one thing at a time; shortcuts that clash, do nothing or fire while typing; the palette's ranking, its pages, Enter on a slow list, recent items, wrong or missing actions. Settings: each value saved, taken back by Undo, read again after a failure and right on the iPhone too; the same setting worded or placed differently on the two. VoiceOver names and roles from the accessibility tree. ID prefix `KEYS`.
