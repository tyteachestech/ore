# Editor — exercise maintenance, real-use round 8

Used the supplied release Mac page in connected WebKit at 1280×800 and 2× scale across **December 1–4, 2026**, advancing only with `setSystemTime`; then repeated the main edits on the supplied touch iPhone page at 390×844 on December 1–2. Covered Fact question/answer edits, Explain question/answer/key-point edits, five stacked Mac edits and four phone edits, Undo/Redo, retirement/restoration, deletion/restoration, first-review acceptance and individual rejection of real AI drafts, source- and skill-specific Review, a manually written key point, a paragraph highlight, and an exercise made from an original Markdown table. **Two confirmed findings.** These were compressed maintenance visits, not four complete 10–60-minute habits. AI rewording of an existing exercise, Fact↔Explain conversion, suspension, a direct manual Q/A creator, and bulk draft acceptance/rejection had no reachable controls; they are not claimed as tested. No native phone keyboard, sync, full goal, bonus lap, missed-day or daily-new-limit saturation coverage. All authored files are inside `codex-out/editor`; no repository source or findings registry changed.

## Findings

### 1. A failed exercise edit is lost when Ore reopens

**S2 · Mac · 2/2, with a fresh reload between trials.** The learner loses the question and answer they just rewrote. Previously saved wording remains intact.

1. Open a fresh Mac page, Start review, confirm the review selection, and dismiss the seeded “Did you try it?” with Not yet if shown.
2. Reveal a Fact with No idea, then choose Edit exercise.
3. Replace both Question and Answer. First observed replacements: “Why does confident error correction help me remember this?” and “Correcting a confident mistake makes the correction especially memorable.”
4. Simulate an unavailable disk using `window.__ORE_FAIL = { "card set": "Disk temporarily unavailable" }`.
5. Press Save. The error appears; the new wording stays in the editor for now.
6. Reload the page, restart Review, reveal the same exercise and reopen Edit exercise.

**Actual:** both fields contain the older saved wording. Neither replacement is offered for recovery. The second trial used a different question and answer and lost those as well. The initial error appeared in **45 ms**, so this is recovery failure, not a missing error message. Card-file checks confirmed the failed write did not corrupt the saved exercise.

**Expected:** retain the attempted edit locally across interruption, reopen it for retry, and clear it only after successful save or explicit cancellation.

**Evidence:** [first failed save](d2-edit-failed.png), [first reopening](d2-edit-lost.png), [second failed save](d2-edit-failed-repeat.png), [second reopening](d2-edit-lost-repeat.png); `step.cjs`, `audit.jsonl`, Day 2 lines in `log.md`.

**Suspected code:** `apps/desktop/src/Review.tsx:172` holds edit fields only in React state; `:735–743` reports a save failure but does not persist those fields. This is a different surface from the previously fixed source-note and diagram draft-loss rows.

**Suggested fix:** keep an exercise-edit draft keyed by exercise/version, using the existing retained-draft mechanism. Restore it after reopening and keep the failed save available to retry without silently overwriting a newer canonical edit.

### 2. Redo is dropped when it follows Undo during an exercise save

**S2 · Mac · 2/2 controlled reproductions after fresh reloads**, plus an earlier unslowed observation. The final saved wording contradicts the learner's last command.

1. Start Review from a fresh page, reveal an exercise, and open Edit exercise.
2. Change its question, for example append “In my own words.”
3. Hold the next write for 1.5 seconds with the supplied mock's documented hook: `window.__ORE_HOLD = { "card set": [1500] }`.
4. Click Save, immediately press **⌘Z**, then **⇧⌘Z**, before the write completes.
5. Wait for the write and history operations to finish, then inspect the question and its card file.

**Actual:** the original question remains on screen and disk. The toast says “Undone: Exercise edit” and offers Redo. The final Redo keypress did nothing. A new Redo press after the wait restores the changed wording. Completion took **1,945 ms** and **2,073 ms**; both trials left the entire card snapshot equal to the pre-edit snapshot, with review history unchanged.

**Expected:** process Save → Undo → Redo in the order requested, ending with the edited question and an Undo action available.

**Evidence:** [first repeat](d4-pending-redo-1.png), [second repeat](d4-pending-redo-2.png), [Redo after waiting](d4-redo-after-wait.png); `race-repeat.cjs`, `audit.jsonl`, Day 4 log. Sequential Undo/Redo after saves settle passes, so this is specifically an operation still in flight.

**Suspected code:** `apps/desktop/src/Review.tsx:769–774` holds only Undo while Review is busy. Redo goes through `Toast.tsx:190` separately, while `review-session.ts:323–332` later dispatches the held Undo. The two paths do not preserve the mixed command order.

**Suggested fix:** queue both Undo and Redo behind the active Review write in one ordered sequence, preserving each command individually. Guard with a delayed-save test that checks disk contents and visible text after Save → Undo → Redo.

## UX misses

- **Finding an exercise to maintain:** Source actions offers Review this source; the skill menu offers Review this skill. Neither the source's Collected panel nor the skill page exposes its exercises for direct editing. I expected to locate an existing question without entering a recall session and revealing its answer. Consider a contextual route to inspect/edit that source's or skill's exercises, including ones scheduled later. This is a proposed scope change, not a claim that a missing approval queue is a bug: **D20 explicitly chooses first-review finishing and no approval queue**. Type conversion, suspension, direct AI rewording and bulk accept/reject were unavailable, not silently successful.
- **Discovering table exercises:** I had to read `Reader.tsx:417–462` to learn “cover the column, then right-click a covered cell.” I expected the cell's contextual menu to expose the action directly. Offer Make an exercise on ordinary body cells too, or make the covered-cell action discoverable from the column control. The existing path works once found.

## Known rows seen come back

None confirmed. These findings concern exercise-edit drafts and mixed Undo/Redo during a save; they are not re-reports of the note/diagram draft fixes or F632's repeated rating-Undo case.

The seed stores previously reviewed exercises as `state: draft`; their review history makes them effectively live (`packages/core/src/cards.ts:257`). Retire/Undo normalized one of those files to `live` on each device. This changes bytes but did not create an extra review or alter its schedule, so it is not reported as learner data corruption. A genuinely new table exercise's Delete/Undo/Redo restored exact draft/retired snapshots.

One phone toast-stack obstruction lasted through a 6-second automation tap attempt after many edits. Two isolated repeats hit No idea correctly, so this remains unconfirmed and is excluded from Findings. Native touch behavior was not established.

## What passed

- Mac Fact question and answer edits changed only the intended exercise; Undo/Redo restored exact snapshots.
- Five successive Mac question edits fully undid and redid, one step at a time, while remaining on the same exercise.
- Explain question, answer and key-point edits restored exactly; review-history contents stayed unchanged during those edits and their Undo/Redo.
- Review entered through a source and through a skill displayed editable exercises; the next rating named the exercise actually shown.
- A 1.8-second delayed card reply completed a Fact edit successfully; normal Undo/Redo afterward worked.
- A table cell created `Retrieve · What to do?` with the correct cell answer; Undo retired it and Redo restored the same ID and exact draft file.
- Deleting the new table exercise, undoing, redoing, and restoring preserved its text and original draft status.
- A hand-written key point produced a real AI Explain exercise; two AI drafts were accepted through first ratings and two others rejected individually, with exact deletion Undo/Redo.
- The real Explain grade displayed Checking your answer; the final saved rating was my Good despite the AI proposing Hard.
- Highlight creation and Key point conversion could be undone/redone; the source retained the intended paragraph and typed point.
- iPhone Fact and Explain edits, including rubric points, saved to IndexedDB; four stacked Fact edits restored exactly in both directions.
- The edited phone Fact reappeared on the next date with its saved wording; its rating used the correct exercise ID.
- Every completed Mac session receipt matched the effective saved rating count; Undo/Redo did not leave duplicate effective ratings.

## Saved-data reconciliation

[`reconciliation.json`](reconciliation.json) records the effective Mac reviews, removing reviews named by Undo records, their resulting due dates and all completed session-count checks. There are **six effective new Mac ratings** across four dates and **six matching completed session receipts** (two with zero ratings). New exercises first rated: **three on December 3**, none on the other test dates. The library ends with **21 exercise files**; real background enrichment of seed sources also added exercises, so that growth is not attributed solely to manual actions.

| Local date | Effective ratings | New first ratings | Review credit | Relevant saved result |
|---|---:|---:|---:|---|
| Dec 1 | 1 | 0 | 21.937 s | Agent/workflow exercise due Dec 19 at 08:01:54 |
| Dec 2 | 1 | 0 | 0.416 s | Edited hypercorrection exercise due Dec 7 at 08:01:26 |
| Dec 3 | 3 | 3 | 156.585 s | Edited Explain due Dec 4 at 08:00:43; table Fact and other Explain due Dec 5 |
| Dec 4 | 1 | 0 | 25.941 s | Testing-effect Fact due Dec 15 at 08:00:32 |

The days advanced in canonical review timestamps. The Day 3 Explain became available during Day 4's later visits, after its 08:00:43 due time. The edited table Fact, due December 5, was not forced into a December 4 rating. These checks are not an independent replay of every FSRS calculation or the entire queue.

Phone writes live in IndexedDB, not the supplied phone seed folder. [`phone-summary.json`](phone-summary.json) records three effective phone ratings: **55.619 seconds on Dec 1**, **19.616 seconds on Dec 2**. The two edited exercise kinds stayed Fact and Explain. The edited Fact's Dec 2 rating made it due Dec 7 at 08:01:06. All inspected phone mutations went through the UI.

Card-file audit entries contain before/after changes; an empty change list for Undo/Redo means equality with the expected snapshot. The first phone audit read only the IndexedDB overlay: Undo materializing an original seed file is not a difference in effective content. Subsequent phone checks merged the seed and overlay. Histories/due dates are canonical in review logs, not fields in these card files. History checks were explicit for the later edit transactions and reconciled at the end; no claim is made that every intermediate operation received a complete independent schedule replay.

## Where the minutes went

Review is saved goal credit, **not total test wall time**. It includes maintaining an exercise while it remains in Review, and can overlap AI waiting. Reading, editing investigation and tool orchestration were not continuously metered; no estimated minute totals are substituted.

| Day | Review | Reading/tending | Adding | Waiting | Lost/rework |
|---|---:|---|---|---|---|
| 1 | 0.366 min | Source/skill control discovery; six successful edits | None | Save 465 ms; rating 482 ms | No confirmed loss; maintenance route unavailable |
| 2 | 0.007 min | Original table and hand-written key point | Import 834 ms; cell exercise 315 ms | Background AI not continuously metered | Two failed-save attempts lost both rewritten fields |
| 3 | 2.610 min | Three new exercises edited/reviewed; two rejected | Four AI drafts had arrived after Finish | Real grade complete by 16.724 s; delayed-save probe 2.335 s | No loss in settled edit history |
| 4 | 0.432 min | Skill review; paragraph highlight/key point | No new source | Controlled mixed-history probes 1.945/2.073 s | Redo ignored twice; one extra Redo restores the edit |
| Phone Dec 1–2 | 1.254 min | Fact/Explain edits, stack, retirement, return | None | Fact save 82 ms | No confirmed recurring phone defect |

## Felt slow

All successfully recorded completion waits, slowest first. Timers use Node's `performance.now()` around the action; these are completion measurements, not first-paint measurements. Selector timeouts and inspection gaps are excluded except the explicitly labeled grade upper bound.

| Wait | Time | What was visible / interpretation |
|---|---:|---|
| Real Explain grade | ≤16,724 ms | Checking your answer appeared; includes a gap between controller calls, so only an upper bound |
| Fact save, forced slow card reply | 2,335 ms | Includes the injected 1,800 ms delay; edit completed |
| Save → Undo → Redo repeat 2 | 2,073 ms | Injected 1,500 ms write hold; final Redo dropped |
| Save → Undo → Redo repeat 1 | 1,945 ms | Same controlled hold and failure |
| Skill-specific review to question | 1,336 ms | Exercise-loading state; usable question afterward |
| Source-specific review to question | 1,065 ms | Getting your exercises shown |
| Markdown file add to table visible | 834 ms | Source opens while enrichment runs |
| Good rating completion | 482 ms | Next exercise loaded |
| Fact question/answer save | 465 ms | Edited text visible afterward |
| Explain three-field save | 458 ms | Edited question/answer/key points visible afterward |
| Make table-cell exercise | 315 ms | Exercise made toast, file confirmed |
| Phone Fact save | 82 ms | Edited text visible afterward |
| Home Start review to picker | 71 ms | Picker, not the first exercise |
| Phone obstruction repeat 1 tap | 49 ms | No obstruction; answer revealed |
| Failed exercise save to error | 45 ms | Disk temporarily unavailable |
| Phone obstruction repeat 2 tap | 42 ms | No obstruction; answer revealed |

The first 791 ms mixed-history probe cleared `__ORE_SLOW` before the bridge read it; it is excluded as a controlled-delay result. No twice-confirmed wait over one second with no visible state was established.

## Limits and cleanup

- Settled-edit checks passed; this does not certify editing a remixed exercise, every cross-screen Undo stack, phone table creation, or the unavailable management actions listed above.
- The Day 4 paragraph's final Key point survived. Additional AI exercises from that last mark were not observed before closing; only the earlier hand-written point's generated exercise is certified.
- Hand edits of two AI drafts retained their original AI provenance metadata. This is recorded in the audit, but not promoted without a settled rule distinguishing original authorship from latest editing authorship.
- Cart end screens were captured, but several shots preceded their number animation. Canonical session counts were reconciled; no claim is made that every animated end-screen number was visually verified.
- No full goal, bonus lap, missed day, large library or new-exercise-limit exhaustion tested.
- Closed the tester's page/context and exited its driver. Supplied servers and shared WebKit were left running. One context and one page at a time.
- Tracked Git status remained clean. Read checkout HEAD: `46bc3fa7d24ae97ca4593cbabea13253ebf16661`; served bundles were not independently hash-matched. No commits or pushes, per findings-only instructions.
