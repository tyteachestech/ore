# Bookreader — four days with long books

Used the supplied Mac release page and iPhone build in WebKit for Dec 1–4, 2026, advancing each page with `setSystemTime` before reloading. Generated and imported a **320-page PDF** and a **320-page-marked EPUB** (32 chapters, contents, figures and footnotes), then read selected passages, navigated to distant chapters, used Find/next/previous, folded notes/front matter, saved and revised highlight notes, crossed chapter/page/footnote boundaries, and returned after interruptions and overnight. The existing `front-matter-plain.epub` and `figures.pdf` fixtures provided controls. This was a compressed interaction simulation, not eight full daily reading sessions or a reading of both entire books. One fixed finding recurred; other observed friction matches an open row or a documented test/setup limit. Native touch selection, inertial scrolling, actual Mac–iPhone sync, finishing the books, tutor/Explain/quiz answers, daily new-exercise limits, and a full due-queue replay were not tested.

## Findings

### F1026 recurs on reload: a recent Find destination is forgotten

**S3 · Mac and iPhone · 2/2 controlled reproductions on each device**, plus the initial Mac occurrence on Day 1. This costs a reader the place they just found, sometimes more than 140 printed pages away. The older F1026 fix covers leaving the reader inside the app; this run reaches the same lost-position behavior by reloading the page.

1. From a fresh page, import `inputs/field-notebook.epub` on Mac or `inputs/river-manual.pdf` on the phone if absent. Open the book.
2. Find a baseline passage (`Field page 031` on Mac, `Field page 041` on phone), close Find, scroll a little if desired, and let the page rest for at least 300 ms.
3. Open Find and enter `Field page 181`. Once the destination appears, close Find and **reload immediately**, inside the approximately 150 ms position-save interval. Do not wait to take a screenshot first.
4. Mac returns to Home in this harness: reopen the book. Phone restores its reader. Inspect the passage now showing.
5. Repeat with `Field page 191` as the destination.

**Actual:** both Mac attempts returned to the same earlier page-031 passage. Both phone attempts returned to **Field page 041**, after visibly reaching pages 181 and 191. A settled position followed by reload/next-day return held correctly; this is a narrow exit race, not general overnight loss. No source text or annotations were lost.

**Expected:** reopening preserves the last visible passage, including a jump immediately before the app goes away.

**Evidence:** `positions.jsonl` contains before/after visible text and screen coordinates. Screenshots: [Mac attempt 1](d2-fast-reload-0.png), [Mac attempt 2](d2-fast-reload-1.png), [phone attempt 1](phone-d2-fast-reload-0.png), [phone attempt 2](phone-d2-fast-reload-1.png). Actions are in `session.cjs`/`helpers.cjs` and `phone-day2.cjs`; the report’s steps are the standalone reproduction instructions.

**Suspected cause:** `apps/desktop/src/Reader.tsx:3126–3149` schedules the position save after 150 ms and flushes it in React’s layout-effect cleanup. A document reload does not run that component-unmount cleanup. The existing guard at `apps/desktop/e2e/journeys/reader.ts:1223` leaves through All sources rather than reloading.

**Suggested fix:** flush the pending reader position on `pagehide` (and the native application’s equivalent exit/suspend signal), while the source DOM still exists. Add a reload/reopen regression beside the existing in-app-exit test, on both builds.

## UX misses

- **Mac outline discovery, already noted by scholar/bookworm:** the thin marks at the right edge do not tell a new reader that hovering reveals chapters. I consulted `Outline.tsx` to learn the interaction. The phone’s explicit Sections control was discoverable. Suggested change: provide an equally clear, compact outline entry point on Mac; no permanent explanatory paragraph is needed.
- **Early highlight-note opening, already-open F956:** the long book looks ready to read and its Collected rows are available, but an early row press jumps without opening the note. Two fresh-open checks stayed without a popup for 2 s; a second press opened it. Screenshots `d3-collected-first-0/1.png` and `d3-collected-second-0/1.png`. `Reader.tsx:2269–2272` explicitly returns from `openPopup` until the whole book is drawn. Suggested change within F956: retain the user’s request and open it when ready, with feedback if the wait is perceptible. This is **not a new finding** and is not claimed to be worse than the known row.

## Known rows seen again

- **F1026:** confirmed recurrence through page reload, detailed above.
- **F956 remains observable:** early Collected popup request needs another press. Existing open scope; no duplicate finding.
- F1000’s Mac highlight-count control opened its Highlights group. F1040/F1083-style loss of typed highlight notes was not observed in the checked paths; the deliberately refused note edit was recovered and saved. These checks do not close unrelated routes in those rows.

## Saved data and day checks

- The Mac retained **three EPUB highlights and one PDF highlight**. Their latest notes, timestamps and status are in `verification.json`; the revised footnote note saved on Dec 3. The two boundary highlights include their intended beginning/end passages. Browser Range selection was used for these long selections, so this proves the app’s anchoring/save path, not native selection-handle mechanics. The cross-chapter programmatic selection also included the folded note’s text; that is not presented as a native-drag defect.
- The phone retained **two EPUB highlights and one PDF highlight** across all four days. The Day 1 footnote note reopened with its exact wording on Day 4 and was revised again. `phone-d1-audit.json` through `phone-d4-audit.json` are read-only extracts of IndexedDB file entries, the canonical writable layer of this supplied phone build. The disk phone seed does not receive these writes.
- The EPUB canonical text has **320 numbered page passages, 32 chapters, 32 footnotes and 32 figure references**. EPUB pages are reflowable page markers, not fixed screens. The PDF has **320 physical page objects**; page 1 is contents/front matter, so **319 Field page passages** is correct. The two Mac retained originals match the SHA-256 values in `verification.json` and the tested files retained in `inputs/`.
- **Synthetic PDF fidelity limit:** its identical chart on 32 pages is dropped by the documented repeated-image rule (`pdf-figures.ts:7–9`; `pdf.ts:1031`). Repeated opening body lines also triggered running-header removal, and its parenthesized footnote callouts remained ordinary text/paragraphs rather than linked Notes folds. These make this generated PDF unsuitable for certifying general import fidelity; they were not promoted as new bugs. The existing `figures.pdf` control displayed both figures at natural width 400 on Mac. EPUB footnote previews and Notes folds worked.
- **Stable position controls:** Mac PDF page 041 returned within 1 px on Day 3. Phone PDF page 061 returned at the same 51/144/389 px paragraph coordinates on Day 3; phone EPUB page 082 returned within 1 px on Day 4. Mac EPUB Day 3→4 visible paragraph coordinates were unchanged, but those paragraphs repeat in this synthetic book, so that comparison alone is weaker than the numbered phone/PDF checks. See `positions.jsonl`.
- **One Mac rating in this run:** Dec 1, `16:05:28.331Z` / 08:05 Pacific, Again, confidence 1, **elapsed_ms 21,164**. Its recorded next due is **Dec 2, 16:05:28.331Z**. The ending said **1 missed**, and Home changed to **<1 of 10 min**. The first screenshot was taken during the ending transition and is not evidence of a final counter defect. `study.ts:145` caps credited time at three minutes per rating; this rating is below that cap. It was not rerated on the later reading-only days.
- **No phone ratings; no ratings on Mac Days 2–4.** Phone Day 4 Home still said **0 of 10 min**, with the forgiving two-minute return option. Reading did not create review credit. No book was marked finished; no book exercise-generation, new-exercise-cap, end-ring bonus-lap or full queue-order conclusion is claimed. AI enrichment did run on Mac and recorded Codex/model/prompt metadata.
- The two supplied libraries are independent. Actual cross-device position transfer is **not verified**. D382 also explicitly describes reading progress as per device; the absence of transferred state here is not a new sync bug.

## What passed

- Both generated books opened on Mac and phone, retained titles/authors, and reached late chapters/end.
- Both outlines reached the requested chapter, with visible destination checks.
- Find located distant numbered passages; next/previous advanced and returned to the prior match on both devices.
- EPUB footnote preview and Notes expansion/collapse worked; the front-matter fixture expanded and collapsed on both devices.
- Highlight notes across footnote, chapter and PDF page boundaries saved and were present on later days.
- A deliberately refused Mac highlight-note save said the draft was kept; the revised wording survived reload and saved when reopened.
- Phone text size changed without losing page 041; bottom reading controls were usable with taps.
- Stable passage positions survived reload/overnight controls.
- The Mac PDF figure fixture rendered both retained figures.
- Four reading days created no phone review credit; the one Mac rating’s saved timestamp, elapsed time and due date were consistent.

## Where the minutes went

These are measured components, **not fabricated full-session totals**. Reading/composition dwell and setup/diagnosis were not metered continuously. “Other measured UI time” sums action-to-endpoint samples (including reopens/repeats and normal transitions), not blank waits. Intentional pauses and failed automation selectors are excluded. A 2 s diagnostic observation window is identified separately from natural lost time.

| Day | Review credited | Reading | Adding | Other measured UI time | Lost / repeated effort |
|---|---:|---|---|---:|---|
| 1 | 21.164 s Mac; 0 phone | Open both books; chapter 1; far navigation; footnote note; dwell unmetered | 1.385 s measured phone; Mac imports not timed reliably | 6.061 s | One unexpected Mac return to the older passage; unmetered recovery |
| 2 | 0 both | Chapters 3–5; boundary highlights; Notes; reload interruption; dwell unmetered | 0.000 s measured | 5.669 s | Mac 2/2 and phone 2/2 lost destinations in targeted repeats; recovery not fully timed |
| 3 | 0 both | Chapters 5–8; note revision/recovery; front matter; text size; dwell unmetered | 0.106 s measured | 3.417 s | Known F956: one extra press per early Collected opening, 2/2; 2 s probe wait each |
| 4 | 0 both | Return to reading; late chapters/end; note retention and revision; dwell unmetered | 0.000 s measured | 6.494 s | No additional distinct obstruction; native figure/sync checks limited |

## Felt slow

The slowest recorded endpoints were **1,173 ms** for phone PDF import and **1,076 / 1,045 / 1,010 ms** for distant phone PDF Find. First-feedback latency was not sampled at 100 ms for every press, so these are **not** claims of one-second silent waits. F956 explains the observed initial drawing window; no new slow-path finding is filed.

Day 1 and Day 4 requested actions, in milliseconds:

| Device / book | Day | Open | Find | Outline jump | End scroll |
|---|---:|---:|---:|---:|---:|
| Mac EPUB | 1 | 400 | 47 | 396 | 26 |
| Mac EPUB | 4 | 370 | 670 | 386 | 26 |
| Mac PDF | 1 | 253 | 511 | 392 | 37 |
| Mac PDF | 4 | 253 | 478 | 373 | 34 |
| Phone EPUB | 1 | 351 | 75 | 29 | 41 |
| Phone EPUB | 4 | 380 | 741 | 398 | 28 |
| Phone PDF | 1 | 392 | 1010 | 368 | 37 |
| Phone PDF | 4 | 365 | 954 | 401 | 21 |

These are single observed samples, not a benchmark distribution. Open waits for initial usable text (phone also waits for its entry slide). Outline timing includes actionability/transition waits when the sheet has just opened; the Day 1 phone EPUB sheet was already open, explaining its 29 ms sample. End scroll is a bounded programmatic scrollbar jump plus two animation frames, not the duration of swiping through 320 pages. Full sorted list: [felt-slow.md](felt-slow.md); raw samples: [timings.jsonl](timings.jsonl).

## Limits and cleanup

- Phone taps ran at 390×844 with touch/mobile emulation and 2× screenshots. Long selections used a browser Range and the app’s selection handler; a six-step scroll was a bounded `scrollBy` proxy. Native iOS handles, keyboard geometry and inertia require a device run. No claim of a complete physical one-handed test is made.
- Newly imported phone figure URLs have `naturalWidth=0` through this browser’s `/library-file` shim, the same IndexedDB/asset-serving boundary documented by round-6 bookworm. Native image rendering remains unverified; it is not a new product finding.
- Screenshots named `phone-d1-epub.png` and `d1-review-end.png` caught entry/ending transitions; use the settled screenshots for layout conclusions.
- No tracked repository files were changed, and no commits or pushes were made. Direct writes stayed in `codex-out/bookreader/`; library writes happened through the apps. No server, watcher, installed Ore app, real library, or other tester’s folder/port was operated.
- **Cleanup exception:** the active Mac/phone test context and final client were closed. An early stdin-less client, **PID 95594**, remained idle with one owned WebKit connection/page; the sandbox refused the attempt to terminate that exact verified process. It runs no sweep loop or writes. The supplied sweep runner should reap it when cleaning up. During recovery this idle context overlapped the working context, so the one-context limit was not perfectly met; at most two owned pages existed. The shared WebKit server was not stopped.
