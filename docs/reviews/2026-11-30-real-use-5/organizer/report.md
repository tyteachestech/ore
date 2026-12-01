# Organizer — four days with a big library

I used the supplied Mac release build in remote WebKit, one context and one page, over November 30–December 3, 2026, advancing time only forward. Each day began with one Fact review, then library organization: search and filters, single and fifty-source actions, Undo/Redo, sidebar skills and collections, a fourteen-lesson course, and a failed bulk write. I read the earlier rounds and known findings first. The main record is [log.md](log.md). This was a compressed organizer journey, not four full-length learning sessions: I did not test iPhone, native video playback, a real Finder drag, Explain/tutor quality, missed days, goal/bonus laps, or exhausting the new-exercise limit. Unsupported bulk controls are listed below rather than claimed as tested. All artifacts and scripts are in this folder; library changes went through the app. No product files were edited. The test context is closed and the supplied services were left running.

## Findings, most consequential first

### 1. Undoing an older skill move erases a later collection rename

**S2 · Mac · Residual of F1011 · 2/2**, including a repeat after reload.

1. From a fresh page, open a sidebar skill's menu and move it to another collection; I used AI and Craft/Ty Teaches Tech.
2. Rename a different collection, such as Life, to a new name.
3. Hover the toast stack to expose the older “Moved…” toast.
4. Click Undo on that older move toast, while leaving the newer rename alone.
5. Inspect the sidebar and saved skills.yaml.

**Expected:** Only the skill move reverses; the later collection name stays. **Actual:** The later name is silently replaced by its previous value. The newer rename toast remains, claiming a change that no longer exists. “Life Shelf 1” and “Life Shelf 2” both reverted to “Daily Life 1” in the two controlled trials. This loses a saved organizational edit; the learner must notice and repeat it. The two Undo operations took 734 and 497 ms, excluding recovery.

Evidence: [first screenshot](d3-layout-undo-1.png), [repeat screenshot](d3-layout-undo-2.png), [before trial 1](d3-layout-before-1.json), [after trial 1](D3-Older-move-Undo-1.json), [after trial 2](D3-Older-move-Undo-2.json), [reproduction script](layout.cjs).

Suspected code: apps/desktop/src/list-actions.ts:253–263 saves and restores the whole sidebar layout; move at line 266 uses that operation. The targeted rename inverse at line 282 fixes the original two-renames case, but does not protect a later rename from an older move's inverse. This is the previously noted, untested remainder of F1011, not a claim that its exact rename-only test regressed.

### 2. A source dragged from a long, scrolled list does not reach the sidebar skill

**S2 · Mac · 2/2 controlled trials from fresh reloads.** A short-list control succeeded.

1. From a fresh page, open All sources → To read with the supplied large library.
2. Scroll the list down roughly 600 px and choose a visible source not already in AI.
3. Drag its title far enough to activate the drag, then move onto the sidebar AI button.
4. Release, wait for writes, and inspect that source's skills.

**Expected:** The source gains AI, with a filing confirmation and an undoable change. **Actual:** The drag activates and the source dims, but release gives no filing result. Its saved skills remain unchanged. The actual pointer hit AI in both trials; this was not a drag beginning below the viewport. The floating title was displaced above the pointer during the scrolled-list drag.

Trial 1: “The complete guide to the subjunctive…” stayed Spanish. Trial 2: “A beginner's guide to worked examples” stayed Learning. Recorded gesture intervals were 1,021 and 1,002 ms, including deliberate pauses and a screenshot. On day 4, searching the first title reduced the list to one row: the same source then gained AI in 991 ms, and Undo/Redo worked. Search is a demonstrated workaround, but requires abandoning the browsing position.

Evidence: [trial 1 while dragging](d3-source-drag-check-1-held.png), [trial 1 after](d3-source-drag-check-1-after.png), [trial 2 while dragging](d3-source-drag-check-2-held.png), [trial 2 after](d3-source-drag-check-2-after.png), [trial 1 state](d3-source-drag-check-1.json), [trial 2 state](d3-source-drag-check-2.json), [successful short-list control](d4-drag-control.json), [reproduction script](source-drag-check.cjs).

Suspected code, not a proven root cause: apps/desktop/src/App.tsx:2682–2688 derives the hit-test point from the drag's starting client position plus its delta. A scroll-related difference between that delta and the actual pointer could explain the displaced drag and missed skill. I did not instrument the drag library's delta. Skill-to-skill pointer reordering itself passed.

### 3. Undo unpin cannot restore seeded pins whose timestamps omit milliseconds

**S2 · Mac · Seed-dependent · 2/2 controlled source trials**, plus an earlier incidental occurrence.

1. From a fresh page on the supplied big seed, find a pinned source with a saved pinned_at such as 2026-11-25T00:07:41Z. Examples: “Context windows | Full lecture” and “Budgeting by values | Full lecture.”
2. Right-click it and choose Unpin.
3. Press ⌘Z.
4. Inspect the error and the source's saved pin.

**Expected:** Undo restores the source's existing pin and its position. **Actual:** Undo fails with “pin: --at needs an ISO time like 2026-11-07T08:00:00.000Z, not ‘2026-11-25T00:07:41Z’”. The source stays unpinned. Manually pinning again recovers a pin, with a new timestamp rather than the original ordering value. The failed Undo attempts returned in 284 and 278 ms.

Evidence: [first error](d2-pin-undo-fails-1.png), [second error](d2-pin-undo-fails-2.png), [first saved result](D2-Legacy-undo-unpin-1.json), [second saved result](D2-Legacy-undo-unpin-2.json), [reproduction script](pin-repeat.cjs).

Suspected code: apps/desktop/src/list-actions.ts:94 passes the saved pinned_at back unchanged. packages/core/src/items.ts:405 accepts only a timestamp identical to Date.toISOString(), while its stored metadata schema at line 97 accepts a string. **Scope:** This was demonstrated on the supplied seed's timestamps without fractional seconds. Pins newly created through the app passed unpin/Undo; this is not evidence that all ordinary pin Undo operations fail.

## Known rows and other friction

- **F1011:** The older-move/later-rename case above is its remaining whole-layout undo problem. The exact two-rename regression was not re-reported.
- **F1012:** Immediate Leave after rating worked in the exercised day 1, 2 and 4 exits; no extra Leave press was needed.
- **F616:** The injected bulk failure showed an error and rolled back; I did not see a simultaneous success confirmation in this trial.
- **F739:** Each day advanced in the saved review timestamps and day totals. No return of the frozen-day behavior was observed.
- The prompt's known-open exclusions were not added as new findings. Some statuses in the shared checkout changed during the run; this report concerns the supplied served build, not a rebuild of the final checkout.
- **Archive does not suspend a source's exercises.** Fifty archived sources still supplied 22 eligible exercises to the 171-entry review-start queue before, during and after archive/restore. File flags changed correctly. packages/core/src/items.ts:386 explicitly says this is intended, so I am not reporting a scheduling defect. As a learner tidying things away, I needed code to learn that Archive leaves their exercises reviewing; the archive action should communicate this consequence.
- Filing fifty under a second skill required selecting them again: two selection presses plus Skills. Filing kept scroll near 3221–3223 px but cleared the selection. Removal from the current tab jumped to the top: Archive 3223→6 px, Undo→3544; Done 3221→6, Undo→3542; removing Learning 3221→6, Undo→3542. These are measured navigation costs, not claims of lost data. Full intermediate observations are in [bulk.jsonl](bulk.jsonl).
- There was no exposed sort control, bulk Pin/Unpin, bulk Importance, bulk Rename, or permanent source Delete. I checked the available menus and decisions rather than inventing these operations. Archive is the provided source removal path. The “Type / Author / Site / Date added” options change row details; they are not sorting. Single-source pin, importance and rename were exercised. A course is a grouped set of imported lessons, not an arbitrary reorderable collection assembled in this UI.
- Course transcript reading worked. Its embedded video reported that the app player could not start and offered YouTube. Native playback was not tested, so this remains an environment limitation rather than a new finding.

## Saved-file checks and what passed

The first snapshot contained 238 sources, 25 archived, and 290 exercises; enrichment was already active. The final snapshot contained 253 sources, 25 archived, and 408 exercises: the added Markdown source plus fourteen course lessons account for the fifteen new sources. Real enrichment was allowed to run, so exercise growth is not attributed to manual organization. [reconciliation.json](reconciliation.json) contains the daily audit.

| Day | Saved rating | Counted review time | Saved next due, local time | End receipt: reviews / kept / days |
|---|---|---:|---|---|
| Nov 30 | Good | 24.093 s | Jan 15, 2027, 08:00:46 | 1 / 1 / 30 |
| Dec 1 | Hard | 26.186 s | Dec 13, 2026, 08:00:28 | 1 / 1 / 15 |
| Dec 2 | Again | 14.868 s | Dec 3, 2026, 08:00:16 | 1 / 0 / — |
| Dec 3 | Good | 27.586 s | Dec 13, 2026, 08:00:29 | 1 / 1 / 12 |

All four nonempty session receipts matched one saved rating each. All 87 captured today responses matched the rated elapsed time available at that point. Each short day's ring rounded to zero minutes as expected; no full goal or bonus lap was exercised. Day 1's screenshot was captured early in the ending animation, so its receipt is the stronger evidence. This checks persistence and displayed totals, not an independent reimplementation of FSRS or exhaustive queue ordering.

- Title search found “agent memory”; body search found the supplied phrase in source text.
- All six available content-kind filters, AI/Learning/No skill, all five seeded author choices, and an AI+author combination returned usable lists; [filters.jsonl](filters.jsonl) records the exercised filters.
- ⌘-click, shift-click selection of fifty, and ⌘A selecting the current tab's 105 rows worked.
- Archive fifty and Undo restored the exact pre-action archive flags; Redo reapplied them.
- Restore fifty, Undo and Redo saved the requested changes. The first fifty Archive rows differed by one from the prior batch because a seeded future archive timestamp sorted ahead of it; I did not mistake that fixture ordering for data loss.
- Filing fifty under Learning, then Teaching, and each Undo restored the prior skills; redo reapplied them. Filing one source under two skills also passed.
- Marking fifty Done and Undo restored the prior status; redo reapplied it.
- Removing Learning from fifty, Undo, Redo and final restoration left all source skill fields equal to the pre-action snapshot.
- Ordinary single-source pin/unpin, importance, archive/restore and their Undo/Redo worked, aside from the timestamp-specific finding.
- In-place source rename, reopen and rename again, Undo/Redo, failed write with draft retained, and successful retry worked.
- New skills and collections, skill movement between collections, collection rename/delete, and sequential Undo/Redo worked.
- Explicit pointer dragging reordered AI above Learning; Undo/Redo restored/reapplied that order.
- Deleting populated Teaching with “Keep them” and Undo restored all source and exercise skill assignments; redo and another restore worked. The dialog accounted for 66 active and 3 archived sources.
- A Markdown file entered through the shell's supplied external-drop event and appeared as a source in 1,094 ms. This tests app handling of a file drop, not native Finder event delivery.
- Adding the AI Fluency course imported all fourteen lessons; the lesson list, introduction and Next lesson opened. Filing the course under Workshop and archiving/restoring it operated on all fourteen lessons with Undo/Redo.
- Failing the 21st write of a fifty-source Archive rolled back the twenty earlier writes: no archive flags differed from before. A subsequent successful fifty-source Archive and Undo also passed.
- Home was captured at day starts and after selected bulk work. Saved review time remained correct; sidebar skill labels updated. I did not independently audit Home and every sidebar count after every individual bulk action, and the sidebar did not present a source-count total to compare.
- No page errors were captured. Failure hooks were cleared and pending calls were zero before closing the test context.

The course-filing comparison in [batch-verification.json](batch-verification.json) has two unrelated skill differences because its baseline predates background enrichment of the first two lessons. It is not evidence of a filing regression. The fifty-source field comparisons and populated-skill deletion checks use the corresponding action snapshots.

## Where the minutes went

These are measured portions of the journey, not an invented wall-clock budget. Reading and investigation time were not continuously timed. “Action intervals” sum the captured actions and include short controls, scripted pauses and optimistic writes; they must not be read as time the learner was locked out. The dedicated waiting column sums intervals over one second, still with that limitation.

| Day | Review, credited | Reading | Adding | Waiting: measured intervals over 1 s | Lost effort |
|---|---:|---|---|---:|---|
| 1 | 0.40 min | Search/browse; duration unrecorded | None | 0.60 min | Scroll position changed after archive/restore; recovery time unrecorded |
| 2 | 0.44 min | Library browsing; duration unrecorded | None | 1.74 min | Two controlled failed pin Undos; two manual repins; fifty reselected for second filing |
| 3 | 0.25 min | Course introduction and next lesson; duration unrecorded | Markdown 1.094 s; fourteen-lesson course | 0.23 min, plus course wait below | Two saved renames erased; two controlled source drops failed; recovery/investigation time unrecorded |
| 4 | 0.46 min | Filtered browsing; duration unrecorded | None | 1.34 min | Injected failure: 8.938 s to rollback, then reselect/retry; filter-removal scroll jump |

Total recorded action intervals by day were 39.950, 116.230, 33.906 and 89.499 seconds. Day 3 includes the two separately captured controlled drag intervals. The course import is not in those totals: request time to the final lesson's created_at spans at least 36.545 seconds, with “Reading the course…” progress visible. Exact press-to-usable completion was not captured, so this is a lower-bound persistence span, not a precise UI latency. Reading, test setup, screenshots outside timed actions and code investigation are not added into these totals.

## Felt slow

The biggest repeated cost was waiting for fifty-source writes to finish: approximately 5.3–6.6 seconds on day 1 and 10.4–12.9 seconds for most day 2/day 4 changes. The list generally responded optimistically before those writes finished. This run does not establish a continuous blank wait or a missing 100 ms acknowledgement for those actions; it establishes slow completion and the selection/scroll costs documented above.

These are action-to-observed-completion intervals measured with performance.now(), not continuous UI-blocking measurements. Bulk intervals finish when the page has no pending CLI calls; the list normally changes optimistically sooner. Each bulk measurement includes a 100 ms observation after the Playwright action returns. Search intervals include the recorded 300/400 ms debounce allowances. Drag intervals include deliberate pointer pauses; the two controlled failed drags also include a screenshot. Earlier exploratory drag/Undo labels describe attempted actions, not proof that a source moved. The successful short-list control is explicitly named.

The following table contains all 134 timing-log entries plus the two controlled drag intervals, slowest first. It is also saved separately in [felt-slow.md](felt-slow.md). The course lower bound is described above rather than mixed with directly timed UI actions.

| Day | Milliseconds | Action |
|---|---:|---|
| 2 | 12861 | D2 Undo file 50 Teaching |
| 4 | 12792 | D4 Restore Learning assignments |
| 4 | 12437 | D4 Undo archive 50 for queue check |
| 4 | 11947 | D4 Remove Learning from 50 |
| 4 | 11922 | D4 Redo remove Learning 50 |
| 2 | 11857 | D2 Undo file 50 Learning |
| 2 | 11838 | D2 File 50 Teaching |
| 2 | 11379 | D2 Redo file 50 Teaching |
| 2 | 11319 | D2 File 50 Learning |
| 4 | 11255 | D4 Undo remove Learning 50 |
| 4 | 11210 | D4 Archive 50 after failed write |
| 2 | 10812 | D2 Redo move 50 Done |
| 2 | 10811 | D2 Redo file 50 Learning |
| 2 | 10723 | D2 Move 50 Done |
| 2 | 10425 | D2 Undo move 50 Done |
| 4 | 8938 | D4 Archive 50 fails on 21 |
| 1 | 6629 | D1 Undo archive 50 |
| 1 | 6582 | D1 Redo archive 50 |
| 1 | 5939 | D1 Restore 50 |
| 1 | 5817 | D1 Redo restore 50 |
| 1 | 5529 | D1 Archive 50 |
| 1 | 5328 | D1 Undo restore 50 |
| 3 | 3516 | D3 File course Workshop |
| 3 | 3296 | D3 Undo course filing |
| 3 | 3106 | D3 Redo course filing |
| 3 | 1094 | D3 Drop external Markdown |
| 2 | 1082 | D2 Redo one importance |
| 2 | 1071 | D2 One unpin |
| 3 | 1037 | D3 New Workshop skill |
| 3 | 1021 | Controlled long-list source drag 1 (failed; includes pauses and screenshot) |
| 3 | 1002 | Controlled long-list source drag 2 (failed; includes pauses and screenshot) |
| 4 | 991 | D4 Source drag short list control |
| 4 | 889 | D4 Rate Good and Leave |
| 3 | 887 | D3 Delete populated Teaching keep sources |
| 1 | 864 | Rate Good and leave |
| 3 | 860 | D3 Pointer reorder AI |
| 1 | 858 | Day 1 launch |
| 2 | 846 | D2 File one Learning |
| 3 | 793 | D3 Next course lesson |
| 3 | 756 | D3 Delete collection |
| 3 | 734 | D3 Older move Undo 1 |
| 4 | 722 | D4 Archive one |
| 3 | 716 | D3 Archive course |
| 3 | 703 | D3 New collection and Facilitation skill |
| 4 | 697 | D4 Save rename after failure |
| 2 | 694 | D2 Redo rename one |
| 3 | 689 | D3 Drag visible title onto AI |
| 1 | 679 | Review selection |
| 2 | 676 | D2 Legacy unpin 1 |
| 2 | 675 | D2 Recover legacy pin 2 |
| 2 | 671 | D2 One pin |
| 2 | 670 | D2 Legacy unpin 2 |
| 2 | 669 | D2 Recover legacy pin 1 |
| 3 | 665 | D3 Pointer drag source Workshop |
| 4 | 656 | D4 Restore one |
| 2 | 652 | D2 Redo second filing |
| 4 | 649 | D4 Undo repeated rename |
| 3 | 643 | D3 Redo delete Teaching |
| 4 | 620 | D4 Redo repeated rename |
| 4 | 615 | Day 4 reload |
| 2 | 598 | D2 Undo second filing |
| 2 | 592 | D2 Undo one importance |
| 2 | 586 | D2 Undo rename one |
| 3 | 554 | D3 Undo actual skill drag |
| 3 | 553 | D3 Open course introduction |
| 3 | 544 | D3 Undo delete Teaching |
| 3 | 534 | D3 Undo new Facilitation |
| 3 | 527 | D3 Redo collection rename |
| 2 | 526 | D2 One importance Focus |
| 3 | 526 | D3 Restore Teaching again |
| 3 | 497 | D3 Older move Undo 2 |
| 3 | 488 | D3 Move Workshop collection |
| 3 | 486 | D3 Undo source drag |
| 3 | 485 | D3 Redo course archive |
| 2 | 476 | Day 2 reload |
| 2 | 459 | D2 Rename one |
| 2 | 449 | D2 File one Teaching |
| 3 | 448 | D3 Redo new Facilitation |
| 4 | 445 | D4 Redo archive one |
| 3 | 444 | D3 Rename Practice collection |
| 2 | 442 | D2 Redo one filing |
| 3 | 437 | D3 Restore course again |
| 3 | 434 | D3 Redo source drag |
| 3 | 431 | D3 Move AI Craft |
| 3 | 430 | D3 Undo course archive |
| 4 | 427 | D4 Undo restore one |
| 4 | 419 | D4 Undo successful source drag |
| 1 | 416 | Search body Researchers found the effect |
| 3 | 412 | Day 3 reload |
| 3 | 412 | D3 Redo actual skill drag |
| 4 | 412 | D4 Redo successful source drag |
| 2 | 411 | D2 Undo pin |
| 2 | 411 | D2 Redo pin |
| 3 | 409 | D3 Undo skill drag |
| 3 | 406 | D3 Undo collection rename |
| 3 | 406 | D3 Redo delete collection |
| 2 | 405 | D2 Undo one filing |
| 3 | 403 | D3 Undo delete collection |
| 3 | 403 | D3 Redo skill drag |
| 3 | 400 | D3 Undo Workshop move |
| 4 | 398 | D4 Undo archive one |
| 3 | 391 | D3 Redo Workshop move |
| 1 | 390 | Day 1 launch |
| 3 | 389 | D3 Restore collection again |
| 4 | 385 | D4 Redo restore one |
| 2 | 383 | D2 Undo unpin |
| 1 | 336 | Open All sources |
| 1 | 332 | Search title agent memory |
| 2 | 284 | D2 Legacy undo unpin 1 |
| 2 | 278 | D2 Legacy undo unpin 2 |
| 3 | 272 | D3 Rate Again |
| 2 | 122 | D2 Redo unpin |
| 3 | 114 | D3 Drag AI above Learning |
| 3 | 102 | D3 Drag source onto Workshop |
| 2 | 77 | D2 Check answer |
| 1 | 67 | Start review |
| 4 | 65 | D4 Filter Skill AI |
| 4 | 64 | D4 Filter Kind Article |
| 1 | 58 | Skill AI filter |
| 4 | 57 | D4 Filter Skill No skill |
| 4 | 53 | D4 Filter Kind Text |
| 3 | 51 | D3 Show course lessons |
| 4 | 50 | D4 Filter Author Maya Patel |
| 1 | 48 | AI plus author Sam filter |
| 4 | 44 | D4 Filter Kind Video |
| 1 | 43 | Check Fact answer |
| 4 | 43 | D4 Filter Author Ana Ruiz |
| 4 | 42 | D4 Filter Kind PDF |
| 4 | 41 | D4 Filter Kind Snippet |
| 4 | 39 | D4 Filter Kind Book |
| 4 | 39 | D4 Filter Author Lena Fischer |
| 4 | 38 | D4 Filter Skill Learning |
| 1 | 35 | Kind Article filter |
| 4 | 35 | D4 Filter Author J. Chen |
| 4 | 34 | D4 Filter Author Sam Okafor |
| 4 | 29 | D4 Failed rename |
