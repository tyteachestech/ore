# Navigation, Collected, the Reader toolbar and search

All six findings fixed in the worktree. No commit. Paths below are under `apps/desktop/`. I left the runner's port change in `scripts/sweep.ts` alone. No changes to decisions, findings, library formats, sync, sign-in, FSRS or prompts.

## Scope and evidence

I used the supplied seed, Mac WebKit page at 1280×800 and phone WebKit page at 390×844 with touch, at 2×. I inspected light, dark and reduced-motion shots locally. Paired motion strips show before on top and after below. The Mac comparisons injected the corresponding JS changes into the served bundle with Playwright routes. The phone routes used the saved original modules and the updated Vite modules. The scripts and measurements are in this directory. No server, browser process, simulator, e2e runner or bench was started.

I wrote three journeys and **did not run them**, per the batch. Their red and green logs are from separate WebKit reproductions. The other new tests ran under Bun. Search timings are measured here, from synthetic input through the next qualifying frame. They don't establish native clipboard, VoiceOver speech or release iPhone timings. I used the local design guidance when the Impeccable context launcher could not download its binary.

## Swipe Archive keeps a newly opened source [MOTION-01] · Fixed

- `src/phone/PhoneApp.tsx`, `LibraryApp.archive`. Clear only the archived ID. The existing shared archive, gesture timing and Undo stay intact.
- `e2e/journeys/phone-lists.ts`, “phone: a swipe finishing Archive leaves the source opened just above it in the Reader”. WebKit probes in `swipe.cjs` and `archive.cjs`.
- [Red](MOTION-01-red.txt) — Reader absent → present → absent after a swipe on row two and a tap on row one. [Green](MOTION-01-green.txt) — Lecture 4 stayed open. Archive contained the other source once, then zero times after Undo. The list behind the Reader deliberately retains its rows until Back. [72 related tests passed](archive-tests.txt).
- [Light](swipe-light.png) · [Dark](swipe-dark.png) · [Reduce Motion](swipe-light-still.png)
- Least certain about native gesture timing. The swipe used synthetic touch events and the next tap used the WebKit touchscreen.

## Back gives exposed tabs the first tap [MOTION-02] · Fixed

- `src/phone/PhoneApp.tsx`, `Screen.leave`, horizontal drag acceptance and the direct exits in `LibraryApp` (Settings, source, sublist, skill, course). On committed Back to the shell, restore input and focus to its active tab. Hide the departing controls from interaction and accessibility while their parent shields the pixels still covered. The first new action or the end of the slide closes it once. The original path handles nested exits, return to Search, Review and the sync lock. Note settlement still comes first.
- `e2e/journeys/phone-lists.ts`, “phone: Back hands focus and the first exposed tap to the tabs during the slide”. Probes in `back.cjs`, `reader-back.cjs`, `back-again.cjs`.
- [Red](MOTION-02-red.txt) — at 145 ms Settings started at x=375 while Sources ended at x=228. The tap hit the background and stayed on Today. [Green](MOTION-02-green.txt) — same point hit Sources, focus started on Today and covered pixels still hit the departing screen. Opening another source or reopening Settings during exit survived the first close. The reduced-motion probe initially expected a shield even with no slide. The corrected probe checks focus and the tap there. [62 related tests passed](back-tests.txt).
- [Light](back-light.png) · [Dark](back-dark.png) · [Reduce Motion](back-light-still.png)
- Least certain about native focus announcements and edge swipes interrupted by iOS. Settings and Reader were the two live tap paths.

## Collected keeps its button through +1 [MOTION-06] · Fixed

- `src/Collected.tsx`, `Collected`. Keep the button mounted in both Mac layouts. Key the feedback and rewind the existing CSS pop for a repeat before expiry. The button's existing animation, target, accessible count and phone behavior stay intact.
- `test/collected-pop.test.tsx`, “Collected (all) keeps the focused button through repeated +1 and expiry” and the same test with `one`. Probes in `collect.cjs` and `quick-collect.cjs`.
- [Red](MOTION-06-red.txt) — both focus tests failed. Mouse-down and mouse-up hit different nodes, zero clicks. [Green](MOTION-06-green.txt) — 50 tests passed. Both the individual and combined buttons retained focus across expiry and received exactly one click, opening Key points and all Collected respectively.
- [Light](collect-light.png) · [Dark](collect-dark.png) · [Compact](compact-dark.png) · [Reduce Motion, wide](wide-dark-still.png) · [Reduce Motion, compact](compact-light-still.png)
- Least certain about toolbar resizing during the press. The compact probe forced a 491 px pane with page CSS. The mark replies were simulated.

## Source actions stays at the right edge [MOTION-07] · Fixed

- `src/morph.ts`, `morph`. Measure the toolbar's own right edge around `flushSync` and use its displacement. Other page content still follows the center.
- `e2e/journeys/app.ts`, “Reader: Source actions stays under the pointer as the sidebar slides shut”. Probes in `tools.cjs` and `live-tools.cjs`.
- [Red](MOTION-07-red.txt) — x=1213 → 1317 → 1213. At 33 and 75 ms the old center hit Finish. [Green](MOTION-07-green.txt) — all five sampled points hit Source actions at x=1213. Live checks kept it there, and opening the right panel still moved it to x=859. The last trace uses a unique probe variable because WebKit already defines `window.toolbar`. Positions and hit tests are independent of this flag. [12 related tests passed](tools-tests.txt).
- [Light](tools-light.png) · [Dark](tools-dark.png) · [Reduce Motion](tools-light-still.png)
- Least certain about changing toolbar fit in the middle of a simultaneous resize and tutor docking. I exercised sidebar collapse and the notes panel.

## Pasted searches start without the typing delay [SPEED-04] · Fixed

- `src/Palette.tsx`, `Palette` input capture and text-search effect. `src/App.tsx`, `App.searchSources` and filter effect. `src/HeadSearch.tsx`, `SearchField` and its callback type. `src/SkillPage.tsx`, source search callback type. Only a matching, completed paste gets the next-task search. The regular debounce, readiness, query length, title exclusions, stale-result checks and Feed lookup remain.
- `test/palette-text.test.tsx`, “a completed paste searches once without the typing delay and a replacement owns the result”. [Red](SPEED-04-red.txt) — no call for the completed paste after 1 ms. [Green](SPEED-04-green.txt) — one call. The test covers composing, typing, a short query, pending Ask, failure and stale replies. `search-more.cjs` checked the skill filter, phone search failure and replacement, Return and Back.
- I replaced “a” with “familiarity”, a text match in the assigned seed. It lacks the checker's “durability” example. Five observations per cell, median milliseconds to the result, one search per paste, same match before and after. The skill filter started its scoped command at 124 → 5 ms in a separate light-mode pair.

| Field | Before | After | Light | Dark | Reduce Motion |
| --- | ---: | ---: | --- | --- | --- |
| Mac ⌘K | 215 | 74 | [After](palette-light-after.png) | [After](palette-dark-after.png) | [After](palette-light-still-after.png) |
| All sources | 192 | 75 | [After](filter-light-after.png) | [After](filter-dark-after.png) | [After](filter-light-still-after.png) |
| iPhone Search | 171 | 17 | [After](phone-search-light-after.png) | [After](phone-search-dark-after.png) | [After](phone-search-light-still-after.png) |
| Skill sources | — | — | [After](skill-light-after.png) | [After](skill-dark-after.png) | [After](skill-light-still-after.png) |

[Mac before](mac-before.jsonl) · [Mac after](mac-after.jsonl) · [Phone before](phone-before.jsonl) · [Phone after](phone-after.jsonl)

Least certain about devices that send an ordinary typing event for a paste. Those keep the usual typing delay.

## Long iPhone search results [SPEED-08] · Fixed with the full-list guard

- `src/Palette.tsx`, `Palette`'s group rendering and navigation key capture. Reuse `LongList` from `Lite.tsx` for the phone's ranked options. It mounts 40 first, then 80 at a time without a scroll requirement. On the first navigation key, mount the rest synchronously before cmdk reads the options. No new timer or animation frame survives closing. No change to matching or grouping.
- `test/native-interaction.test.ts` and `test/fixtures/native-interaction.tsx`, `searchResults`, “iPhone Search draws long lists in parts and keeps every option in reach of End, arrows and Return”.
- [The seed](SPEED-08-seed.txt) returned zero “durability” matches. I used a script-only reproduction with 189 distinct in-memory search hits, plus a headless mock of the same count. No library edits. [Red](SPEED-08-red.txt) — the original first render mounted 189. The checker's staged prototype left first-frame End on 16/189 five times. [Control](SPEED-08-control.txt) · [Green](SPEED-08-green.txt) — first render mounted 40. First-frame End selected 189/189 five times, arrows reached 188 and 189, Home reached 1, Return and a separate touch opened 189. All 189 named options appeared in order in the [WebKit accessibility snapshot](large-light-auto.aria.txt) with no keys or scrolling.
- [Paired samples](large-samples.txt) from `rows.cjs`, after the paste change. Five runs each. Light median first results 56 → 21 ms and whole list 56 → 52 ms. Dark first results 55 → 23 ms and whole list 55 → 54 ms. `interrupt.cjs` replaced the query during append. Zero stale rows at the next frame in five runs, median 6 ms. Return from the Reader restored the expanded match.
- [Before](large-light-before.png) · [Light](large-light-auto.png) · [Dark](large-dark-auto.png) · [End](large-light-fixed.png) · [Reduce Motion](large-dark-fixed-still.png)
- Least certain about physical VoiceOver and release performance. The full accessible option list and last activation were verified in WebKit. I couldn't test spoken output, hardware keyboard behavior or release iPhone timing with the supplied pages. The synthetic list isolates rendering and doesn't measure a large library's real query cost.

## Final checks

- [TypeScript](typecheck.txt) and [lint](lint.txt) passed. The [combined search and interaction run](final-search-tests.txt) passed all 102 tests in nine files.
- [Full suite](bun-test.txt) — `bun test --parallel=2` stopped without a final summary when the sandbox blocked access to `www.youtube.com`. The partial log contains 4,137 passing lines, including all four new Bun tests, and six failures outside these changes. I did not retry or skip them.
  - `packages/cloud/test/library-worker.test.ts` and `packages/cloud/test/worker.test.ts` — the two Cloudflare runtime setups did not get a response from Wrangler within one minute.
  - `packages/core/test/intake.test.ts` — the failed screenshot band test could not open `ocr.first`. The tall or wide screenshot test [F188] reported a macOS `sysctlbyname` failure for `kern.hv_vmm_present`.
  - `packages/core/test/sync-watch.test.ts` — the burst of synced writes test and the ignored files test [F1336] each timed out after 30 seconds.
