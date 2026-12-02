# Maker2 — five Mac days of making exercises

Used the supplied release Mac build in connected WebKit at 1280×800 and 2× scale across December 1–5, 2026. Covered Dig, a three-use Forge technique, Try it from a source highlight, two Key points, table-cell exercises, Edit exercises, a real mole-assisted rewrite during review, retirement/Undo restore, a failed edit/reload/retry, subsequent Fact and Explain reviews, and goal-crossing Undo/Redo. **One new S2 bug, reproduced 2/2 on different cells.** Main goal announcement and quick-quiz goal ending fixes passed. These were compressed learning visits, with explicit forward clock advances for goal tests, not five full human study days. Skipped phone, imports beyond one authored Markdown source, diagrams (none encountered), native shortcuts, new-exercise-limit saturation, and a missed day. No repository product files were changed. [Chronological log](log.md), [saved-state audit](audit.json), [verification](verification.json).

## Findings

### Rewording a table exercise lets the same cell create a duplicate

**S2 · Mac · 2/2, across two cells.** The original wording and schedule survive; the problem is a second independent exercise for the same fact, costing future review time and making maintenance ambiguous.

1. From a fresh Mac page, open a source with a named table row and a nonempty value cell. This run used **Workshop recall field guide**, with `Silent recall / Duration / 30 seconds` and `Pair explanation / Duration / 2 minutes`.
2. Right-click the value → **Make an exercise of this cell**.
3. Open **Source actions → Edit exercises…** and reword its Question. Save. The first trial used a manual edit on Day 1 and then a mole-assisted rewrite on Day 2; the second used only the Exercises sheet on Day 5.
4. Reload, reopen the source, and choose **Make an exercise of this cell** on the same cell again.
5. Open **Edit exercises…**.

**Actual:** “Exercise made” appears, and the list contains both the reworded exercise and a new exercise with the original generated question. Both have the same answer and separate canonical files. First pair: “How many seconds should learners spend on silent recall?” and “Silent recall · Duration?”, both “30 seconds.” Second pair: “How much time is allotted for explaining to a partner?” and “Pair explanation · Duration?”, both “2 minutes.” The first original had already been reviewed on Days 2 and 4; the duplicate starts as a new draft.

**Expected:** an edit must not make Ore forget which cell already has an exercise. D200 explicitly says a cell makes one exercise. Reusing the menu should identify/open the existing exercise or give the existing “that cell already has an exercise” response.

**Evidence:** [first creation notice](d5-duplicate-created.png), [first pair in Exercises](d5-duplicate-list.png), [second pair after fresh reload](d5-duplicate-repeat-list.png), [four canonical records](duplicates.json). The original silent-recall question was subsequently edited once more during the failed-save recovery check; the screenshots preserve its wording at reproduction time.

**Suspected file:** `packages/core/src/cell.ts:24–27`. Duplicate detection compares `c.question === cellQuestion(row, column)`. `writeNewCard` stores no stable cell identity, so either the manual editor or the mole can defeat that check by changing the question.

**Suggested fix:** retain the originating cell's identity separately from editable question text, and use that identity for duplicate detection. Keep the existing exercise and schedule; the cell's action can take the learner to its editor.

## UX misses

### Making a table exercise does not say when it enters review

**Where:** the table menu's “Exercise made” notification, encountered on Day 1 and again on Day 5. The Exercises sheet confirms the words but supplies no scheduling context. Finish explicitly says exercises start tomorrow; the table route leaves that unstated. I checked `packages/core/src/study.ts:219` to understand the same-day exclusion for new exercises.

**Expected/change:** “Exercise made · starts tomorrow” would answer the immediate question without adding permanent screen text. The Day-1 table exercise did appear as New on Day 2, so this is a communication gap, not a scheduling failure. [Day 1](d1-table-made.png), [Day 5](d5-duplicate-created.png).

### A Dig with one eligible Key point ends without explaining the result

**Where:** Day 1, Learning → Dig. After my explanation, the panel showed its goal and Done, with no questions or result. The saved Dig had one idea and no checked state. Code explained that it needs at least two ideas to check; the screen did not. This was observed once here and was already mentioned as a narrow observation in round 16's tinkerer report; it is **not a new numbered bug or an F1042 recurrence**.

**Expected/change:** say the explanation was saved and there are not yet enough Key points for a check. Day 2, after adding two Key points, correctly asked a follow-up and saved my answer and its three idea states. [Saved Dig evidence](digs.json), [working Day-2 result](d2-dig-result.png).

## Known rows and requested retests

No confirmed recurrence of a numbered fixed bug.

- **Round 17 goal Redo fix (#669): main Review passed 1/1.** Two forward 160-second intervals crossed the five-minute goal. Undo removed the crossing rating; Redo announced the goal again and continued. [Original](d3-goal.png), [Undo](d3-goal-undo.png), [Redo](d3-goal-redo.png). The Redo screenshot catches the text typing in; the visible goal region and Done are present.
- **Quick quiz goal Redo passed 2/2**, on Days 4 and 5. Each original crossing ended; Undo reopened its exercise; Redo returned to Goal met. [Day 4](d4-quick-redo.png), [Day 5](d5-quick-redo.png). Day 5 included interrupted harness attempts before the completed final retest; only the final sequence is counted as a pass.
- **F1183 (#667):** a completed Explain check survived reload and reopening that source's Review, retaining the answer and all three marks. [Before](d2-explain-checked.png), [reopened](d2-check-restored.png).
- **F1176:** an injected `card set` failure retained the rewritten question across reload; reopening the editor recovered it, and retry saved it. [Failed](d5-edit-failed.png), [recovered](d5-edit-recovered.png).
- **F1164:** the Forge exercise button opened its source's Review and showed the saved generated Explain question. [Forge](d3-forge-mine.png), [review](d3-forge-checked.png).

## Saved days, exercise text and due dates

**15 effective ratings**, excluding seed history and undone ratings, match independent `ts-fsrs` transitions from each saved preceding state: **zero differences** in due date or other state fields. This checks this run's transitions, not the provenance of synthetic seed history. [Audit script](audit.cjs), [verification](verification.json).

- The table exercise remained a Fact through its manual edit, mole rewrite, retirement/restore and failed-save recovery. First Good on Dec 2 scheduled Dec 4; it returned with the rewritten text on Dec 4 and accepted “30 seconds.” [Return](d4-table-return.png).
- The two Key points were included in the generated prequestion Explain exercise's `also` and evidence fields. It received a real 3/3 check on Day 2 and saved my Good rating, despite the model suggesting Easy. AI did not record my rating for me.
- The other two guide Explain exercises were rated Hard and Again on Day 2, both due Dec 3. They returned on later visits. The missed transfer exercise was reviewed successfully on Day 4.
- The manually added Forge try kept three dated uses, coaching, and its Explain exercise. Its first review was Day 3. The source-highlight Try it kept its Day-4 reflection, generated an Explain exercise, and appeared as New on Day 5; its answer was checked 3/3 and I rated Good. [Day-5 check](d5-highlight-try-checked.png).
- Dig kept the Day-1 and Day-2 explanations and the Day-2 follow-up. It did not directly produce a new standalone exercise in this observed path; its output was the saved reflection and idea check. I do not claim a direct Dig-to-exercise operation that the screen did not offer.
- Final Home values matched saved capped review time: Day 1 `<1 of 10`, Day 2 about 2 minutes, Day 3 about 6 of 5, Day 4 about 6 of 5, Day 5 about 7 of 5. New-day Home reset to zero. The Day-2 goal was changed from ten to five only after review, for subsequent tests.
- Source and skill edits, retirement and restore added no ratings. Newly created duplicate drafts are intentionally left in the scratch library as evidence; no user's library was involved.

The audit includes session receipts. The Day-5 quick session originally ended with two ratings, then was reopened by Undo and left with one effective rating when that test page closed. Its older two-review receipt describes the state before Undo, not an extra effective rating. Repeated receipts for the same quick session after Redo are not additional sessions. Day-wide Home time and a session's memories-kept count are different scopes.

## Where the minutes went

Review is saved credit, capped at three minutes per rating. It includes artificial thinking intervals and time spent with Review visible while operating the harness. Reading/writing was not continuously timed. Waiting overlaps those activities and must not be added to review credit. No invented total human-session duration is supplied.

| Day | Review credit / ratings | Reading / applying | Adding | Measured waiting | Lost / extra work |
|---|---:|---|---|---:|---|
| Dec 1 | 0:11.942 / 1 | Source reading, goal and first Forge reflection; unmetered | One 124-word source; table + Forge exercises | 2.061 s | Had to interpret blank Dig result |
| Dec 2 | 2:20.611 / 4 | Dig and second Forge use; unmetered | No source imports | 21.577 s | No lost writing observed |
| Dec 3 | 6:27.317 / 3 | Third Forge use and exercise; unmetered | No source imports | 16.260 s | Goal test used 320 s simulated thinking |
| Dec 4 | 6:22.340 / 3 | Source revisit and highlighted try; unmetered | No source imports | 0.305 s | Quick goal test used 320 s simulated thinking |
| Dec 5 | 7:20.209 / 4 | Exercise maintenance and recovery; unmetered | No source imports | 16.350 s | Two duplicate exercises; 3 extra cell creations to demonstrate both pairs |

## Felt slow

[Every retained measurement, slowest first](felt-slow.md). The main real waits were the Forge Explain check, the Day-5 Try it check, Dig's questions, and the mole rewrite. Each displayed a waiting state; slow AI alone is not reported as a bug. The table duplicate action completed in 522 ms but produced the wrong result.

Two early instruments were unsuitable for measuring complete AI latency: Explain rating buttons appeared after 42 ms while checking continued, and the Dig feedback observer attached after the result was available. A 4,047 ms “Rate Good” timer waited for a next question while the app was correctly asking for a second press over missed points. These are labelled/excluded in the timing ledger. Selector mistakes, the 500 ms deliberate-rating guard, and automation timeouts are not product latency findings. This run did not comprehensively instrument first visual acknowledgement at 100 ms.

## What passed

- The authored source imported with headings, paragraphs and its table intact.
- Ordinary table-cell creation, question editing, retirement and Undo restore worked.
- The mole's proposed rewrite required explicit acceptance and persisted to the original exercise.
- Real Explain answers displayed feedback, preserved model/prompt provenance and kept the learner's rating.
- Completed checks and failed exercise-edit drafts survived reopening in the tested paths.
- Key points and Try it marks survived, and their exercises reached subsequent reviews.
- Forge kept all three dated reflections and opened its generated exercise directly.
- Main and quick goal Undo/Redo behaved correctly in the completed retests.
- All 15 effective scheduling transitions matched `ts-fsrs`; daily credit matched the sampled Home totals.

## Limits and cleanup

Only `codex-out/maker2` contains written test artifacts. Library mutations went through the app; the audit only read files. No servers, watchers or browsers were launched; no repository edits, commits, pushes, app installation, personal library access, or other tester resources. At most one owned context and one owned page were active during the continuing journey. Two initial driver setup attempts ended before the first rating; one lacked writable stdin and one was interrupted after a wrong selector. They are excluded from findings. Quick quiz used the documented mock label/event, not a native global shortcut. Final owned pages/context and the interactive driver were closed. Screenshots are 2×; non-image artifacts remain below 200 KB.
