## Looking at the app
These run for you already; do not start or stop them. Use CommonJS scripts (`.cjs`) run with `node` from the repo root, one browser context and at most two pages open.
- Browser: `const { webkit } = require("playwright"); const browser = await webkit.connect("{{webkit}}");`
- **Mac app**: `http://localhost:{{mac}}/`. Before `goto`, add two init scripts in this order: `window.__ORE_BRIDGE = {{bridge}}`, then `{ path: "<repo>/apps/desktop/scripts/mock/tauri.js" }`. Viewport 1280×800, shots at `deviceScaleFactor: 2`. Its library: `{{library}}`.
- **iPhone app**: `http://localhost:{{phone}}/`, `{ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }`, init script `window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }`. Its library: `{{phoneLibrary}}`; a fresh page starts from it again.
- `window.__ORE_FAIL = { <command>: "reason" }` fails a command, `window.__ORE_SLOW = { <command>: ms }` holds it. Move to another day with `page.clock.setSystemTime(...)`, never `clock.install`.
- AI on the Mac page is real and slow. The iPhone page has none.
- Try a visual change by adding a style or script to the page, never by editing the repo. Look at your own shots before you judge them, in light and dark.

## Your area: every state looks finished
Parts: the Mac's screens and the iPhone's, each in light and dark, at the smallest and a large window, at the largest text, with no items, one, hundreds, long and non-Latin titles, loading, and failed. Follow `.claude/skills/break-ui/SKILL.md`, `docs/guides/ui-checks.md` and `DESIGN.md`. Measure rather than judge: edges that miss each other by 1 to 6 px, uneven gaps in one group, contrast under WCAG AA, targets under 44 pt on the phone, clipped or doubled words, focus rings, two filled buttons on a screen, a thing on screen that names no job. One cause in shared CSS beats ten spots. Each finding has a crop from before and one after your trial CSS.
