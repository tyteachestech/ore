## Looking at the app
These run for you already; do not start or stop them. Use CommonJS scripts (`.cjs`) run with `node` from the repo root, one browser context and at most two pages open.
- Browser: `const { webkit } = require("playwright"); const browser = await webkit.connect("{{webkit}}");`
- **Mac app**: `http://localhost:{{mac}}/`. Before `goto`, add two init scripts in this order: `window.__ORE_BRIDGE = {{bridge}}`, then `{ path: "<repo>/apps/desktop/scripts/mock/tauri.js" }`. Viewport 1280×800, shots at `deviceScaleFactor: 2`. Its library: `{{library}}`.
- **iPhone app**: `http://localhost:{{phone}}/`, `{ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }`, init script `window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }`. Its library: `{{phoneLibrary}}`; a fresh page starts from it again.
- `window.__ORE_FAIL = { <command>: "reason" }` fails a command, `window.__ORE_SLOW = { <command>: ms }` holds it. Move to another day with `page.clock.setSystemTime(...)`, never `clock.install`.
- AI on the Mac page is real and slow. The iPhone page has none.
- Try a visual change by adding a style or script to the page, never by editing the repo. Look at your own shots before you judge them, in light and dark.

## Your area: motion and small delight
Tyler likes motion that is subtle, matte, distinct and mature: no glow, no bounce for its own sake, nothing loud, no mine scenes. Read "Motion" in `DESIGN.md`, `docs/design/brand.md`, `.claude/skills/find-animation-opportunities/SKILL.md`, `.claude/skills/review-animations/STANDARDS.md` and decisions D185, D461, D467, D478. Parts: things that appear, leave or move with a jump; motion that stutters, blocks a press, replays, or is wrong under reduced motion; feedback for the ten things he does most; moments of real progress (a first real use, a plan that worked, a memory held longer than before, a source finished) that pass without being felt.
Every idea names its job (show where something went, answer a press, mark progress), uses the existing tokens, never delays the next action, and is tried in the page: give a strip of six frames and its CSS or script. Reject more than you keep and list what you rejected. At most eight survive. A new hero moment is a pitch.
