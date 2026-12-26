# End-to-end journeys

`bun run e2e` runs the journeys in `apps/desktop/e2e/journeys/` on a seeded mock library, in WebKit, the Mac app's engine. The Mac journeys run on the built app and a compiled `ore`; the iPhone's, and `ORE_E2E_COVERAGE`, on the dev server. Use `ORE_E2E_MAC=chromium` to tell an engine difference from an app bug.

- **When to add one:** a UI bug slipped past the unit tests. Put it in the file for its screen in `e2e/journeys/`.
- **When to take one out** (the journeys rule in the root `AGENTS.md`): a refactor moved a family of bugs into a module with headless tests. In the same PR, plant that family's bugs in the module, as the e2e audit did in `change.ts` (`docs/reviews/2026-12-06-e2e-audit.md`). Then delete the journeys that no longer catch anything the unit tests miss, and move each deleted journey's findings guard to the test that now guards it. `ORE_E2E_COVERAGE` and `e2e/overlap.ts` find the candidates.
- **Files are independent:** each file runs in its own order on a fresh library. A journey may lean only on the ones above it in its file. A new one never changes what another file starts from: one shared library let a new journey break far-off ones (F388, F416).
- **Wait for the words you rigged:** Home opens on its last saved numbers and fresh ones replace them, so a journey that changes the `today` answer waits with `until` for what it should show. Reading once passes or fails by the machine's speed.
- **Shards in CI:** CI runs the files on ten machines, `e2e (1/10)` to `e2e (10/10)`, two at a time on each, shared out by the seconds each took in `e2e/timings.json`. The release check is on the last one.
  - `ORE_E2E_SHARD=2/10` runs one part; `ORE_E2E_LANES=2` runs it, or the whole suite, as two processes side by side.
  - `ORE_E2E_FILE=reader` runs one file.
  - A part is no shorter than its longest file. Split a file by sub-screen when CI warns it took over 400 s, when it passes 3,000 lines, or when its journeys start to lean on each other (notes.ts at 666 s held every push at 15 min, 2026-12-03).
  - Once master has run a split or a new file, refresh `timings.json` with `bun apps/desktop/e2e/timings.ts` (medians of master's last green runs).
- **Running in parallel:** `ORE_E2E_LANES=2` gives each process its own ports. Two runs you start yourself clash on 1450 to 1452, so give each its own `ORE_E2E_PORT`, `ORE_E2E_MOCK_PORT` and `ORE_E2E_PHONE_PORT`.
- **WebKit in a cloud thread:** `bash apps/desktop/scripts/cloud-webkit.sh` installs it once per container.
- **While you fix:** run the one file (`ORE_E2E_FILE`) or a name filter (`bun run e2e -- highlight`). Run the whole suite once, at the end: four whole runs of 25 min each, during one sweep, kept Tyler asking why it took so long (2026-11-29).

