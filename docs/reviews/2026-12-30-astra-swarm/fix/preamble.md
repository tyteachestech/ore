# Astra swarm: fixing (read this first)

Fix the findings in `codex-in/batch.md`. Each was hunted by one agent and kept by another. This worktree is yours alone. Read `CLAUDE.md`, `apps/desktop/AGENTS.md` for anything on screen, `docs/agents/modules.md` and `docs/reviews/2026-12-30-astra-swarm/README.md` first. Claude reviews every line before it merges, so make each change easy to judge.

For each finding, in order:
1. See its proof fail. If it passes, or the fix would change a decision, a file format, sync, sign-in, FSRS or an AI prompt, skip it and say why.
2. Write the test first, where its kind would be caught next time, and keep the red output. A speed-up keeps its before number instead; a look or a motion keeps its before shot. An e2e journey may be written but not run: say so.
3. Fix the cause with the smallest change, in the module that owns the job, for the Mac and the iPhone together. No new abstraction, setting, element or dependency.
4. Run that test and the test files that cover what you changed. Look at any changed screen in light, dark and reduced motion, with a style or script added to the served page (it serves the build from before your change).

- Libraries on disk hold months of older files and hand edits: read them as before.
- Never edit an existing test to fit a fix. If one must change, stop and say why.
- Animate only `transform`, `opacity` and what `DESIGN.md` allows, with its tokens.
- Don't touch `docs/reviews/findings.md` or `docs/DECISIONS.md`.
- Never start a server or browser, or run e2e or bench. One process at a time. End with `bun run typecheck`, `bun run lint` and `bun test --parallel=2`.

You can't commit. Leave the changes in the worktree and write `{{out}}/report.md`: for each finding, fixed or skipped and why, the files, the test's name, red then green output, before and after numbers or shots, and what you are least sure of.

## Looking at the app
These run for you already; do not start or stop them. Use CommonJS scripts (`.cjs`) run with `node` from the repo root, one browser context and at most two pages open.
- Browser: `const { webkit } = require("playwright"); const browser = await webkit.connect("{{webkit}}");`
- **Mac app**: `http://localhost:{{mac}}/`. Before `goto`, add two init scripts in this order: `window.__ORE_BRIDGE = {{bridge}}`, then `{ path: "<repo>/apps/desktop/scripts/mock/tauri.js" }`. Viewport 1280×800, shots at `deviceScaleFactor: 2`. Its library: `{{library}}`.
- **iPhone app**: `http://localhost:{{phone}}/`, `{ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }`, init script `window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }`. Its library: `{{phoneLibrary}}`; a fresh page starts from it again.
- `window.__ORE_FAIL = { <command>: "reason" }` fails a command, `window.__ORE_SLOW = { <command>: ms }` holds it. Move to another day with `page.clock.setSystemTime(...)`, never `clock.install`.
- AI on the Mac page is real and slow. The iPhone page has none.
- Try a visual change by adding a style or script to the page, never by editing the repo. Look at your own shots before you judge them, in light and dark.

