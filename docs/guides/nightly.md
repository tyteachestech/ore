# The nightly pass on the Mac

Tyler, 2026-11-29: of the checks that keep controls working, this is the one that looks at the real thing. CI runs the
journeys in Linux Chromium and Linux WebKit, which draw no blurred backdrop and none of macOS's fonts, so a bug that
is only paint (the reader's hide blur, F914) passes there. Each night his Mac opens the built app in its own WebKit
and the iPhone build in the Simulator, takes a picture of each main screen, and compares it with the night before.

```bash
bun run nightly              # one pass now (--mac or --phone for one side)
bun run nightly install      # each night at 3:30; if the Mac slept through it, when it wakes
bun run nightly uninstall
```

Run it from `~/Developer/ore`. Pictures, `report.html` and `nightly.log` are in `~/Library/Caches/ore/nightly/`, a
folder per night, fourteen kept. A night where a screen changed or was not reached shows a notification with the
report's path; a quiet night says nothing.

## What it does

1. Seeds a scratch library (`scripts/mock/seed.ts`, the journeys' own), never `~/Ore`.
2. **Mac**: builds "Ore Nightly" when master moved: the app with the `webdriver` cargo feature and
   `src-tauri/tauri.nightly.json`. It is a separate app with its own bundle id, so its window state and settings
   are not his, and it never touches his reminder or login item. It carries `tauri-plugin-wdio-webdriver` (MIT), a
   WebDriver server inside the app, on 127.0.0.1 at `TAURI_WEBDRIVER_PORT` (4445 when unset). The app he uses is
   built without the feature and has no such server.
3. Walks the steps in `scripts/nightly-walk.ts` (Home, All sources, a source, its side panel, a skill, an exercise in
   Review, ⌘K, Settings) and saves a picture after each. The same steps run as a journey on CI ("nightly walk" in
   `e2e/journeys/app.ts`), so a renamed control fails the PR, not the night.
4. **iPhone**: `apps/phone/scripts/sim.ts` builds and opens the phone app in the Simulator on the same library and
   pictures Today, Skills and Sources, with the status bar's clock held at 9:41.
5. Compares each picture with the last night that has it. A screen counts as changed when 0.3% of its pixels differ
   (a date stays under that); the report shows before, after and where.

A changed screen is not a failure: the report names the commit, and a change he made that day is expected. It is
there to be looked at.

## Adding a screen

Add a step to `MAC_WALK` (JavaScript run in the page; it leans on the step before). Run
`ORE_E2E_FILE=app bun run e2e -- "nightly walk"` to check it reaches the screen.

## Limits

- The Mac must be on and logged in. Asleep at 3:30, the pass runs when it wakes, and "Ore Nightly" shows its window
  for about half a minute.
- It skips a night while the Mac is loaded (`mac-load.ts`). Nightly has its own build lock and never starts an install or retries one.
- Reopen the 0.3% line if nights report changes nobody made, or miss one he sees.
