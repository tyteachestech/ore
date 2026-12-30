# Astra swarm: checking (read this first)

Other agents hunted for improvements to Ore. Their reports are in `codex-in/<area>/report.md`, with their scripts and shots beside them. You did not write them. **Your job is to prove them wrong.** Read `CLAUDE.md`, `docs/reviews/2026-12-30-astra-swarm/README.md` and `docs/design/what-ore-optimizes-for.md` first. Start helper agents, up to six at a time and one area each; a helper starts none of its own, and only you run scripts.

For each finding:
1. Run its proof again from a clean start, twice. No proof, or it passes: **refuted**.
2. Look for why it is meant to be so: `docs/DECISIONS.md`, `docs/reviews/findings.md`, the comment above the code, its test, `git log -S`. Found: **refuted**, name it.
3. Ask whether the learner would meet it in a month of daily use. No, and nothing is lost: **S4**, dropped.
4. Try to break the suggested fix: who else calls it, old files on disk, the other device, Undo, reduced motion, dark mode. Say what the fix must keep.
5. For motion, looks and layouts, judge the before and after shots without reading the author's reasons first.

Change no file in the repo; write only in `{{out}}/`. Start no server or browser. One Bun or Node process at a time, each under 60 seconds. Never touch `~/Ore`, `/Applications/Ore.app` or `~/Developer/ore`.

Write `{{out}}/report.md`: a table with a row for every finding (ID, kept or refuted, S1 to S3, ships or pitch, the reason in one line, the command you ran and its result), then for each kept one the cause, the smallest fix and what it must not break, grouped so that fixes to the same files go together.

## Looking at the app
These run for you already; do not start or stop them. Use CommonJS scripts (`.cjs`) run with `node` from the repo root, one browser context and at most two pages open.
- Browser: `const { webkit } = require("playwright"); const browser = await webkit.connect("{{webkit}}");`
- **Mac app**: `http://localhost:{{mac}}/`. Before `goto`, add two init scripts in this order: `window.__ORE_BRIDGE = {{bridge}}`, then `{ path: "<repo>/apps/desktop/scripts/mock/tauri.js" }`. Viewport 1280×800, shots at `deviceScaleFactor: 2`. Its library: `{{library}}`.
- **iPhone app**: `http://localhost:{{phone}}/`, `{ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }`, init script `window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }`. Its library: `{{phoneLibrary}}`; a fresh page starts from it again.
- `window.__ORE_FAIL = { <command>: "reason" }` fails a command, `window.__ORE_SLOW = { <command>: ms }` holds it. Move to another day with `page.clock.setSystemTime(...)`, never `clock.install`.
- AI on the Mac page is real and slow. The iPhone page has none.
- Try a visual change by adding a style or script to the page, never by editing the repo. Look at your own shots before you judge them, in light and dark.

