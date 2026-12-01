# Pocket2 — four phone-only days

Used the provided WebKit phone page at 390×844, touch, dark, 2×, on December 1–4 at 08:00 Pacific, with one owned context and one page at a time. **No new product defect met the twice-reproduced threshold.** Covered a complete seeded review session, two short interrupted sessions, typed Facts, No idea, Later, second try, manual Explain checking, pasted long text, controlled link and Feed imports, follow/unfollow, reading navigation, highlights and notes, search, skill filing, swipe archive/restore, and two repetitions of network interruption. Each day used a fresh context and the same seed, as requested: the next day deliberately did not inherit the previous day's writes. Native keyboard/selection handles, notch/home indicator, actual device rotation, real internet Feed success, a skill diagram, and several reading/AI paths remain unverified. This is a compressed automated learner simulation, not four human-length sessions. [Friction log](log.md).

## Findings, most consequential first

**None confirmed.** No demonstrated data loss, crash, incorrect recorded rating, or new everyday-use obstruction reproduced twice. This is not a claim that the phone is bug-free or that every requested native interaction passed.

The main limitations encountered were:

- **External capture was unavailable in this browser environment.** The external URL attempt showed a connection reason and “Your Mac will try it” in **877 ms**. It did not import an error page as learning material. The cause was not isolated to the app, so no product severity is assigned. [Evidence](d1-link-fallback.png).
- **A phone-only week cannot produce new AI exercises here.** Finish saved recall and explicitly said the Mac drafts exercises. Review this source correctly explained that the finished source had no exercises yet. This is the stated no-AI boundary, not a regression. [Recall](d3-recall.png), [empty-source explanation](d3-empty-review.png).
- **Day 4 Home took 2,537 ms to become usable**, compared with 731–1,147 ms on the other days. First visual acknowledgement was not instrumented, so this does not establish a silent wait or a >100 ms unacknowledged tap. All retained timings are below.
- **Diagram opening could not be completed.** The seed contains no `.excalidraw` files. The phone deliberately omits Diagram from Add a block (`apps/desktop/src/editor/NoteEditor.tsx:513`); I opened and edited the seeded Habits note instead. No diagram was injected into the library.

## Known rows seen come back

None confirmed. The specified open exclusions were not refiled. In the paths reached:

- F982 held: Later remained accessible after unfollowing the last feed. [Screenshot](d2-unfollow-later.png).
- F1008 held: a pasted search phrase found the saved article and Return opened it.
- F1036 held: a finished source with zero exercises explained the missing drafting step, instead of saying only that nothing was due.
- The short-session end screen showed **<1 minute**, as Home did. It did not show the zero-minute behavior described in the concurrently updated `F-new-end-under-a-minute` row. [Day 3](d3-end.png), [Day 4](d4-end.png).

## What passed

- Day 1 completed the seeded queue: nine ratings, including three first reviews and two same-session returns after Again.
- Later deferred the agent/workflow exercise and brought it back near the end.
- A short Fact offered “Not a match. One more try”; the corrected `Because` answer recorded `retried: true` and my selected Hard rating.
- Explain checking without AI showed “Checking answers runs on your Mac for now. Mark what you got.” No endless grading spinner appeared.
- The long pasted source retained eight chapters, two paragraphs per chapter, chapter footnotes, and the last chapter's text.
- Outline navigation reached Chapter 8; its Notes fold opened and the way-back chip returned to the earlier place. Find located repeated text and Next match moved through it.
- A held mouse drag on the touch page selected two paragraphs; changing Question to Key point and writing its note persisted in annotation revisions. This is app-selection coverage, not native long-press handle certification.
- The source note survived Source → Note reopening with its exact sentence. [Saved writing](d1-writing-evidence.json).
- The controlled Feed followed in 68 ms, opened a post in 149 ms, and kept the article after a double-touch highlight.
- A second post stayed in Later after unfollow; the highlighted article remained in Sources.
- Filing the article under Learning, swiping it into Archive, and restoring it from Archive retained the source and skill. Restoration used the source menu; a late Undo toast was not assessed.
- Search found and reopened the restored article in 35 ms.
- Habits opened its existing long note and retained the added text when reopened. The test's end-of-note keyboard shortcut placed the added words at the beginning instead; that automation error is not attributed to Ore.
- Source actions dismissed through a synthetic downward touch swipe; its Skills picker selected Learning. Ordinary controls used Playwright touch taps.
- Day 3 Finish saved the recall to the source note and set the source to Done. No exercise was claimed to have been generated.
- A controlled URL import on Day 4 became a readable article in 632 ms, including the extra tap to open it.
- Two mid-Add network cuts showed a connection error and the Mac handoff in 38/30 ms after abort.
- Two mid-Follow cuts retained the link and showed a recoverable error in 9/4 ms; retries after reconnect loaded the feed in 104/53 ms.
- The final owned page/context closed. Shared WebKit and services stayed running.

## Where the minutes went

Reading, typing, organisation and diagnostic durations were not continuously metered. They are **unmeasured**, not zero. The waiting column sums the retained action intervals; it is not a full wall-clock waiting budget. Review credit comes from saved rating rows. No clock-advanced thinking time was added.

| Day | Review credit | Reading / writing | Adding / organising | Measured action intervals | Lost / repeated effort |
|---|---:|---|---|---:|---|
| 1 · Dec 1 | 96.675 s, nine ratings | Eight-chapter source, outline, Find, folded notes, two-paragraph highlight, both note types | External URL attempt; pasted text | 2.868 s | External capture unavailable; duration beyond its response unmeasured |
| 2 · Dec 2 | 0; no review session | Feed article; Habits note | Follow, Later, unfollow, filing, archive/restore, search | 0.983 s | Diagram unavailable in seed; harness setup time excluded |
| 3 · Dec 3 | 0.297 s, one rating | Short recall and Finish | Two network cuts, Follow retry, article URL and pasted text | 1.830 s | Intentional failure recovery; held-route mistake excluded |
| 4 · Dec 4 | 0.316 s, one rating | Controlled article and source note | URL capture; repeat network cuts and retry | 3.256 s | Home took 2.537 s; native checks remained proxies |

**Total saved review credit: 97.288 seconds across 11 ratings.** The sub-second Day 3/4 reviews exercise saving and interruption, not meaningful learning time. The daily goal counts review only, capped at three minutes per rated exercise (`packages/core/src/study.ts:142`); none of this run's rows hit that cap.

## Felt slow

Every retained measurement, slowest first: [felt-slow.md](felt-slow.md), with [raw timings](timings.json). The longest were:

| Day | Action | ms |
|---|---|---:|
| 4 | Fresh-page Home usable | 2,537 |
| 1 | Fresh-page Home usable | 1,147 |
| 1 | External link fallback | 877 |
| 3 | Fresh-page Home usable | 762 |
| 2 | Fresh-page Home usable | 731 |
| 4 | Controlled link through readable source | 632 |
| 1 | Pasted long source through reader controls | 526 |
| 3 | Empty-source review explanation | 458 |

These use host `performance.now()` around the action and its stated endpoint. They include automation overhead. A completion over 100 ms does not prove the tap had no earlier response. Invalid readiness selectors, screenshot time and deliberately held requests are excluded. The 381 ms Day 3 URL measurement ends when Add closes; it is not import completion. The 18 ms outline measurement is the sheet opening, not the later chapter jump.

## Saved files and daily reconciliation

The browser writes live in IndexedDB; the supplied `codex-out/libs/pocket2-phone` folder is the seed, not the destination of phone writes. Read-only IndexedDB inspection retained the review/session rows and selected writing evidence, not a full library dump. [Reconciliation script](reconcile.cjs), [summary](audit-summary.json), and `d1-audit.json` through `d4-audit.json` preserve the checks.

| Day | Ratings / first reviews | Saved receipt | Screen checked |
|---|---|---|---|
| 1 | 9 / 3 | 5 kept, 2 rescued, 32 memory days, `caught_up: true` | 5 kept, +32 days, 2 missed; Home 1 of 10 min and caught-up explanation |
| 2 | 0 / 0 | No review receipt | Home began at zero from the seed |
| 3 | 1 Hard / 0 | 1 kept, 5 memory days | <1 min, 1 kept, +5 days |
| 4 | 1 Good / 0 | 1 kept, 12 memory days | <1 min, 1 kept; screenshot caught the depth counter at +5 during animation, so the settled +12 visual was not verified |

All 11 rating timestamps fall on their intended local days. First reviews aside, prior due dates precede their ratings except the two intentional same-session returns after Again. Their stored future due dates are expected; the review session brings misses back before those dates. The Day 1 short Fact records the second try. The eight seeded exercise files supplied the review content; the three first reviews did not exhaust the daily new-exercise allowance. No missed-day scheduling or carryover claim is possible because each next day resets to the seed.

The Day 1 source/highlight note text is in [writing evidence](d1-writing-evidence.json). Day 2's final feed list is empty after unfollow, with the Later post retained in its own log; the Habits note is in [Day 2 evidence](d2-writing-evidence.json). Day 3's new source has `status: done`, a finish timestamp on Dec 3, and the exact recall in notes; [source evidence](d3-source-evidence.json). Day 4's source note and failed-link queue entry are in [Day 4 evidence](d4-source-evidence.json).

## Test limits and harness corrections

- Fresh daily contexts intentionally discard the previous day's IndexedDB. Reopen checks were within each day. There was no cross-device sync or between-day persistence test.
- Feed success and successful article URLs used original small HTML/RSS responses intercepted at `https://pocket2.example.org/`. They test the real phone import/core/UI against controlled network data, not a public feed's extraction or native HTTP. The initial same-origin fixture was rejected by Follow's hostname validation; an attempted native adapter was unused because this build's fetch is the browser's native fetch. Neither is a product finding.
- Network cuts used `context.setOffline(true)` plus aborting the pending request. On Day 3 a retained route also caught an automatic retry and held the import queue; removing it released the work. That artificial stall and its downstream waits are excluded. Day 4 used one-shot routes to avoid it.
- One browser context/page existed at a time; the initial non-PTY driver exited without a learner page. The final driver terminated after closing its owned context. No server, watcher, browser launch, simulator or Mac app was started.
- Native long-press selection handles, genuine keyboard appearance, home-bar/notch safe areas, edge-back gesture animation and haptics were not tested. Reading scrolls included Playwright scroll-into-view and app jumps, so this is not a one-handed native-scroll certification.
- At 390×500 the keyboard stand-in is only a viewport resize. Forced 844×390 landscape is also only a browser proxy; the native app is portrait-locked. [Keyboard proxy](d4-keyboard-proxy.png), [landscape proxy](d4-landscape-proxy.png). No device bug is inferred from either.
- Settled note, source-sheet and Feed target samples found no undersized visible controls. The reader's 28 pt Sections drawing had an expanded hit area and was disabled on the short article; the original-site link's 42.4 pt geometry is affected by this WebKit's font scaling. No confirmed missed tap. [Samples](controls.jsonl). This was not an exhaustive 44×44 audit of every control.
- A chapter's folded footnote text was opened; a separate footnote preview tap was not completed. No skill diagram was available. Tutor/Ask answers, every selection AI action, write-storage failure recovery, bonus laps and new-exercise-limit saturation were not tested.
- Only `codex-out/pocket2/` was written directly. No product files, findings registry, library seed, installed app, commits or pushes were changed. Final checkout observed at `be81412680f02aa038930ad591ce45e0c27ce30d`; the working tree changed concurrently, and no exact served-build hash is claimed.
