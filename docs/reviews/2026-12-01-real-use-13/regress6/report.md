# regress6 — Round 13

Used the assigned Mac release build and real scratch library over December 1–3, then the separate touch-enabled iPhone build over those same three forward-only days. Replayed the Round 12 fixes and nearby note-paste and chemical-answer cases. The friction log is [log.md](log.md). These were compressed regression visits with short reviews, not full ten-minute study sessions. All library changes went through the app. Clipboard tests dispatched browser copy/paste events and selected text with DOM ranges; native clipboard integration and iPhone selection handles were not certified. Native apps, sync, full goals, bonus laps, missed-day recovery, and exhaustion of the new-exercise allowance were not tested. No project files were changed.

## Findings

### 1. A failed picture copy inserts the destination's unrelated picture

**S2 · Mac · 2/2 controlled attachment failures, plus an offline trial and a saved/reopened repeat on Day 2.** Neighbor of F1124: the successful-copy collision is fixed; the failure fallback still saves a misleading picture reference.

1. On a fresh Mac page, open The Story Spine → Source note. Paste a red image; it saves as `images/pasted.png`. Copy the note through its editor.
2. Open Teaching → Your note. Paste a blue image, also saved as that note's `images/pasted.png`. Place the caret below it.
3. Set `window.__ORE_FAIL = { notes: "Attachment disk unavailable" }`, then paste the copied source note. Clear the hook after the attachment failure, allowing the note itself to save. This hook briefly affects all notes commands; it is cleared before the later note save.
4. Leave and reopen Teaching's note. Repeat from the blue-only note after Undo. Alternatively paste while the browser context is offline.

**Actual:** The error toast appears, but the pasted note includes a second blue picture instead of the incoming red one. Both Markdown references name `images/pasted.png`. The wrong picture survives reopening and a later simulated day. The source red image remains intact; the existing blue image also remains intact. The corruption is the new note's reference, not deletion of the image files.

**Expected:** A failed attachment must not resolve to an unrelated local file. Refuse the paste with a retry path, or retain an explicit missing-attachment placeholder that cannot display a different picture.

**Evidence:** [first failure](d1-failed-copy-0.png), [repeat](d1-failed-copy-1.png), [offline](d1-offline-copy.png), [reopened](d2-failed-copy-reopened.png), [saved Markdown](failed-copy-saved.md), [links and image hashes](audit.json). The failing paste landed in **25 / 18 ms**; offline in **25 ms**. This is correctness, not latency.

**Suspected code:** `apps/desktop/src/editor/NoteEditor.tsx:968–973` falls back to the incoming relative `src` when `onAttach` returns null, then pastes that reference into the destination. `apps/desktop/src/Notes.tsx:245–255` reports an attachment error and returns null.

**Suggested fix:** Treat a failed attachment copy as a failed paste transaction, retaining the clipboard and original selection for retry. Never substitute the destination's same-named file for an attachment that did not copy.

### 2. F1125 remains for polyatomic negative ions

**S2 · Mac and iPhone. Mac 2/2 `SO4` for `SO4−`; iPhone 2/2 for that pair and 2/2 `NO3` for `NO3-`.** The requested chloride, spaced charge, and single-element oxygen cases passed. This is the same missing-negative-charge bug through a formula containing more than one element.

1. Start a Fact review. Reveal its answer and choose Edit exercise.
2. Set the question to ask for exact notation and the answer to `SO4−`. Save, leave review, and start again.
3. Type `SO4`, select Sure, and Check. On Mac use the documented `grade` failure hook to distinguish a local match from an AI judgment.
4. Repeat through a fresh review without accepting the suggested rating. On the phone, reveal the answer, open Exercise actions → Edit exercise, and follow the same sequence; no grader hook is needed because this phone build has no AI. Repeat with `NO3-` and typed `NO3`. Restore the original wording afterward.

**Actual:** Ore positively matches the uncharged formula and highlights Hard in both Mac trials and all four phone polyatomic-ion trials. Hard reflects the retained second-try state; it is still a positive match. No incorrect suggestion was committed. In contrast, missing charges in `Cl−`, `SO4 2-`, and `O2-` produced no positive suggestion.

**Expected:** Omitting an ionic charge must not be a local match for an exact chemical formula.

**Evidence:** [Mac first](d1-sulfate-missing-1796137822847.png), [Mac repeat](d1-sulfate-missing-1796137824146.png), [phone sulfate first](Phone-Day-1-Review-polyatomic-1.png), [phone sulfate repeat](Phone-Day-1-Review-polyatomic-2.png), [phone nitrate first](Phone-Day-1-Review-nitrate-1.png), [phone nitrate repeat](Phone-Day-1-Review-nitrate-2.png), and exact suggestions in [log.md](log.md).

**Suspected code:** `apps/desktop/src/fact-check.ts:33` recognizes a minus after a single element token, closing parenthesis, or separated count. In `SO4−`, the `O4` token is preceded by `S`, so the preceding-letter restriction excludes it and the charge disappears during normalization.

**Suggested fix:** Recognize a complete chemical formula before its charge, including multiple element symbols and bracketed groups. Guard neutral-versus-ion answers alongside the working chloride and hanging-prose-hyphen cases.

## UX misses

- A failed picture-copy toast gives the storage error but no attachment-specific recovery action. This belongs to finding 1, not a separate finding.
- The live drafting attempt remained pending after **67.791 seconds**. Review this source correctly said drafting was underway; completion was not certified. This is a recorded service wait, not evidence that Ore caused the delay.

## Known rows and fix verdicts

| Row | Result |
| --- | --- |
| F1123 | Mac and iPhone selected-word formatted paragraphs: 2/2 each preserve the prefix and neighboring day. Cross-cell formatted list: 2/2 each preserve one table and the other cells. Saved tables reopened intact. A phone single-paragraph paste across cells also kept one table; it removed the deliberately selected neighboring text, without removing unselected rows. |
| F1124 | Mac normal collision copy keeps blue and red distinct. Undo removes the incoming content; Redo and reopen restore it. Failure neighbor is finding 1. Phone image rendering could not be certified in the browser harness, as described below. |
| F1125 | Requested `Cl−`, `SO4 2-`, `O2-` missing-charge cases reject; correct charge variants and `short and long term` for `short- and long-term` match. Polyatomic unseparated negative charge recurs, finding 2. |
| F1126 | Finished source with no exercises offers Try again after reload, 2/2. Failed enrich retains retry, 2/2. While a real retry is running, Review this source says still drafting, seen twice. |
| F1127 | Restore source is found by Restore, restores, and Undo rearchives, 2/2 with reload between trials. Final state restored. |

## What passed

- Original Fact wording was restored before an intended rating was saved.
- Three Mac days wrote one intended rating each, under the page's date.
- Mac and phone table paste preserve untouched words and cells through Undo and reopening.
- The phone accepts hanging-hyphen prose and rejects the three requested missing-charge examples without AI.
- Normal picture-copy collision retains the source and destination files separately.
- Archive/restore command wording and Undo agree with the saved source state.
- Finished-source drafting failures remain recoverable after reopening.
- A pending drafting run is not described as an empty due queue or given another retry.

## Saved days and endings

[audit.json](audit.json) reads the canonical journals and image files. The preexisting seeded review is excluded. Each tested session ended with one review. Day 1's receipt records one kept, one rescued, and five days of memory; Days 2 and 3 record no kept/rescued memories. The settled Day 2/3 screenshots show the under-one-minute ring, rather than inventing a whole minute. The Mac Day 1 screenshot was taken before its ending fully appeared; its receipt, rather than that early screenshot, supports the counts. Review time is active exercise time, capped per exercise in `review-session.ts:426–453,671–672`; editing/restarting checks are not claimed as completed review minutes.

| Mac day | Recorded time | Rating | Next due |
| --- | ---: | --- | --- |
| Dec 1 | 19,473 ms | Good | Dec 7, 08:04:05 local |
| Dec 2 | 16,690 ms | Again | Dec 3, 08:00:36 local |
| Dec 3 | 6,378 ms | Again | Dec 4, 08:00:40 local |

The finished Habits source retains Done and December 3 `finished_at`. Its real enrichment recorded Codex provenance and prequestions. A completed exercise-drafting result was not observed before leaving the Mac context. No new-exercise-limit claim follows from this run.

[phone-audit.json](phone-audit.json) reads the browser's IndexedDB writes, not the untouched phone seed on disk. It contains exactly three intended ratings: December 1 Good, **12,140 ms**, due December 7; December 2 Again, **283 ms**, due December 3; December 3 Again, **291 ms**, due December 4. Each matching session receipt has one reviewed; the first has one kept and one rescued, the others none. The restored original Fact wording is in the Day 1 review answer. The table note persists after reload; the temporary phone image was undone.

## Where the minutes went

These are measured review times and sampled action waits, not estimates of human reading time. Reading, writing, and investigation were interleaved and not separately timed. Waiting overlaps the activity and must not be added to it. Driver timeouts, setup errors, and intentional settling pauses are excluded from learner costs.

| Day | Review | Reading/writing | Adding | Waiting | Lost / detours |
| --- | ---: | --- | --- | --- | --- |
| Mac 1 | 0.325 min | Table and picture notes; not separately timed | Two colored note pictures | Copy 187 ms; selected table paste 12–18 ms | Wrong copied picture twice; wrong chemical match twice |
| Mac 2 | 0.278 min | Restore/Undo, reopen failed picture copy | None | Restore 55 / 63 ms | Wrong picture persists in saved note |
| Mac 3 | 0.106 min | Read and finish Habits; retry exercise drafting | None | Empty-source retry offered in 1.604 / 1.610 s; real drafting pending at 67.791 s | No additional confirmed loss |
| Phone 1 | 0.202 min | Charge answers and table note; not separately timed | None | Open 1.297 s; selected table paste 29 / 18 ms | Missing polyatomic charges accepted four times |
| Phone 2 | 0.0047 min | Reopen table, single-paragraph neighbor, image smoke check | Temporary note image, undone | Review start 1.194 s; paste 21 / 13 ms | Image rendering untestable in supplied browser |
| Phone 3 | 0.0049 min | Review and saved-state check | None | Review start 866 ms | None observed |

## Felt slow

The complete captured intervals are in [waits.md](waits.md), slowest first. Start/retry timings include UI transitions. The 67.791-second drafting interval is a lower bound on an unfinished wait. First-frame feedback was not instrumented for every press; these timings do not certify the 100 ms acknowledgement rule globally.

## Boundaries

Phone picture-copy coverage stopped at its image smoke check: the new picture was written and linked, but its `/library-file/lib/…/images/pasted.png` URL had `naturalWidth=0`. The supplied browser serves files from its disk seed, while new phone writes live in IndexedDB; the native phone asset path was not available. This is a harness limitation, not a reported product defect. The temporary image was undone. Phone note/charge actions used real touch taps (Playwright page/locator tap); keyboard shortcuts were used for Undo and automated text selection, not to certify native selection handles.

No drawing was encountered or created in these journeys, so diagram editing is not certified.

The one active browser context was reused sequentially for Mac and phone; no additional browser or server was launched. No files were written outside `codex-out/regress6` except app-mediated changes to the assigned scratch library. Tests used only assigned ports. Repo status remained clean. All report links resolve, and the final non-screenshot artifacts total about 100 KB, below the 200 KB cap. The owned browser context is closed. The run's own scripts include failed locator attempts, which are harness overhead and excluded from findings and timing claims.
