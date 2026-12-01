# Skillkeeper — seven organization visits

Used the supplied release Mac build and assigned big library over **December 1–7, 2026**, with forward-only page clocks, and the independent iPhone build on **Days 3 and 6**. Covered Home, daily review entries and endings, skill and collection creation/rename/move/delete/Undo, individual and two-source organization, command-palette routes, skill tabs, notes and diagrams, Back/Forward, Find’s way-back chip, and failed writes. **One new S2 finding, reproduced twice.** These were compressed organization visits, not seven realistic 10–60-minute learning sessions: most daily ratings were rapid No idea → Again checks. Full daily goals, bonus laps, exhausting the new-exercise limit, a Mac missed day, real Explain grading, native shortcut registration, native iOS and sync were not certified. Merge controls and some bulk actions could not be found; detailed limits follow. No product files, shared findings rows, installed app or live library were changed. [The friction log](log.md) is the primary record.

## Findings

### 1. Restoring an archived source requires a palette command named “Archive source”

**S2 · Mac · 2/2 valid trials, including one after reload.** This was the largest repeated organization obstacle: searching for the operation the source menu names produces no command, and the available command says the opposite of what it does.

1. From a fresh Mac page, open **All sources → To read**, open a source by its title, and archive it. This run used **Context windows | Full lecture**, ID `01M8RV987EHAR1B93Y5H8E5WC5`.
2. Open **All sources → Archived** and click that source’s title. Wait for its reader to load.
3. Open **Source actions**. It correctly offers **Restore**. Close the menu.
4. Press **⌘K**, type **Restore**, and let the search finish.
5. Replace the query with **Archive source**. Run that command, then inspect the source’s saved frontmatter.

**Actual:** “Restore” produces only **Ask your library: “Restore”**. “Archive source” is offered instead. Running it removes `archived_at`, restoring the source. The visible source menu and palette disagree about the same operation.

**Expected:** the palette offers **Restore source** when the reader is showing an archived source, and **Archive source** otherwise. Searching Restore should find the restore command.

**Reproduction:** 2/2 completed trials on Day 7; the second began after reload. The missing command was also encountered on Day 2, but that earlier encounter is not counted as a completed reproduction. One intervening driver attempt failed to open the reader after reload and is explicitly excluded. Both valid command invocations restored the file; its body still matches the independent seed. No data loss was demonstrated.

**Evidence:** [first source menu](d7-archived-source-menu.png), [first mislabeled palette action](d7-restore-mislabeled-1.png), [second source menu](d7-archived-menu-2.png), [second missing Restore result](d7-restore-missing-2.png), [second mislabeled action](d7-restore-mislabeled-2.png), [file verification](restore-proof.json).

**Suspected cause:** `apps/desktop/src/App.tsx:1836` replaces the label of every reader action whose ID is `archive` with `Archive source`, regardless of its actual label. `apps/desktop/src/Reader.tsx:3923` deliberately uses that same action ID for both Archive and Restore and supplies the correct state-dependent label and callback.

**Suggested fix:** preserve the action’s state-dependent wording when adding “source” to its palette label. Guard both states with a journey that opens an archived source, searches Restore, executes it, verifies restoration, and checks Undo.

## UX misses and workflow limits

### Successful bulk organization requires selecting the same rows again

**Where:** All sources, two picked sources, file under a skill then archive. The successful filing clears the pick; the next operation requires two more modified row clicks. The failed-write path correctly restores the pick. This is the already reported workflow cost in round 10’s searcher and round 11’s pocket5, **not a new finding or an F1111 regression**.

**Expected / suggested change:** keep rows selected after successful filing when they remain in the current view, with an explicit way to finish selecting. This needs a product choice, not another bug row.

### The requested keyboard workflow has several boundaries

- **Bulk commands:** ⌘K follows the open object, not list selections, by **D178**. Searching File with two sources picked returned Open file rather than bulk filing. The toolbar worked. This is intentional, not a defect; the task’s “every operation from ⌘K” cannot be completed literally under that decision.
- **Bulk importance and pinning:** the two-source context menu and toolbar expose neither. Filing, status changes and archive are available. Setting importance and pinning were exercised individually. If repeated bulk prioritization is a supported task, add those actions to the picked-source menu.
- **Merging:** no skill-merge action was found in the skill menu, editor or palette. Collection merging was not established either. Moving skills into one collection and deleting the redundant group is available, but is not evidence of a merge feature. A future merge would need explicit treatment of notes, goals, diagrams and assignments; this run did not manufacture one through files or CLI calls.
- **Collections from ⌘K:** creation works; rename, reorder and delete were exercised through sidebar controls. No matching palette commands were found. The screen does not explain this boundary; a consistent contextual route would reduce searching if keyboard parity is intended.

## Known rows seen come back

**None confirmed.** The restore label mismatch is new, not a recurrence assigned an existing F number.

Relevant fixes that held on the exercised paths:

- **F1068:** the skill page refreshed after its review. Workshop Design’s nearly-cut count changed from two to one after its Day-6 Again and remained one on Day 7. Its zero cut gems agrees with the saved reviewed exercises’ stability being below 21 days. The nearly-cut prediction was observed, not independently recalculated with FSRS.
- **F1070:** settled sub-minute endings showed **<1 min** with a lit progress dot; Day 7’s screenshot is explicit. Day 1’s screenshot was taken during entrance animation and is not proof of its settled numeral.
- **F991 / F1121:** a same-session whole-note copy brought the drawing into the source note. This run did not repeat the reload-between-copy-and-paste variant.
- **F1017 / F1108:** a saved drawing retained Undo after a new box, rename and close/reopen. An early disabled-Undo observation was not repeated and is not a finding.
- **F1111:** an injected failed two-source archive returned both selected rows and allowed retry; Undo restored them after success.
- **F1035:** Undo restored a seeded pin timestamp without milliseconds.
- **F739:** saved rating dates and due dates followed the page’s forward-only days.

## What passed

- Created Workshop Practice, renamed it Workshop Design, and created Facilitation with Teaching Lab through ⌘K; creation and rename Undo/Redo persisted.
- Moved Workshop Design into the collection through ⌘K and undid/redid it.
- Renamed Teaching Lab to Practice Lab, reordered it, deleted it, and undid those changes through sidebar controls.
- Filed Context windows under Workshop Design and Facilitation; its exercise received the same assignments.
- Changed that source to Light, unpinned it and restored its original pin with Undo; archive/restore and their Undo paths saved.
- Filed two sources under Workshop Design and archived/restored them through Undo; both stayed intact.
- Deleted Workshop Design through ⌘K and undid the deletion; its note, drawing and three existing source assignments returned.
- A failed skill rename showed the injected disk error in 19 ms, retained the edit, and saved on a later Enter; Undo restored the old name.
- Drew and named a Recall diagram, reopened and edited it, and copied it with its note into a source note; both linked files exist.
- Back and Forward between the skill and source worked once title clicks targeted the row rather than its embedded skill picker.
- Added an original workshop runbook, found its final copper-compass section, and used the way-back chip to return to the opening.
- Filed and pinned the runbook through ⌘K; pin Undo/Redo saved.
- Phone skill creation, rename, tap Undo/Redo and note writing persisted across the forward-only Day-4/5/6 reloads.
- Quick quiz through the supplied `quiz-open` hook displayed a real answer check, accepted the human Hard rating, and left cleanly.

## Saved files and daily reconciliation

[Reconciliation](reconciliation.json) reads canonical review/session logs and the two linked diagram files. The `d*-audit.json` snapshots are supporting observations, not a full transaction log. The first audit’s source-directory traversal missed the nested year folders; its invalid source counts were removed and that limitation is recorded in the file. Later traversal and the final audit include the year folders.

| Pacific day | Mac ratings | Credited review | Phone ratings / credited review | Mac receipt |
|---|---:|---:|---:|---|
| Dec 1 | 1 | 33.741 s | — | 1 rating, 0 kept |
| Dec 2 | 1 | 11.174 s | — | 1 rating, 0 kept |
| Dec 3 | 1 | 0.277 s | 1 / 0.516 s | 1 rating, 0 kept |
| Dec 4 | 1 | 0.430 s | No study | 1 rating, 0 kept |
| Dec 5 | 1 | 0.484 s | No study | 1 rating, 0 kept |
| Dec 6 | 2 | 39.761 s | 1 / 0.482 s | Two sessions: 0 kept, then 1 kept |
| Dec 7 | 1 | 0.506 s | — | 1 rating, 0 kept |

**Mac total: 8 ratings, 86.373 seconds. Phone total: 2 ratings, 0.998 seconds.** These durations expose the compressed nature of the checks; subsecond ratings are save-path checks, not meaningful learning. The eight Mac session receipts each agree with their associated rating count. All eight Mac exercises were already due when rated. All timestamps move forward. Seven deliberate Again ratings scheduled their next day; the quick quiz’s Hard scheduled December 8. No false Good was recorded and no new exercise occupied a first-review place, so this run cannot validate the daily new-exercise cap.

Review credit follows `min(elapsed_ms, 180000)` per rating. `review-session.ts:425–453` starts and pauses the exercise clock; reading opened from Review and hidden-window time are excluded. No rating here reached the cap. Reading and organizing produced no extra review rows. Phone writes were checked in IndexedDB’s virtual files, not assumed to appear in its read-only seed folder. Both phone reviews followed their simulated dates; the second visit had two intervening no-study days. No sync claim is made.

Final Workshop Design has **four active sources**: Context windows, notification hygiene, incubation, and the new runbook. The four displayed To read rows agree with the saved assignments. Its five existing exercises comprise three reviewed and two unreviewed drafts; all three reviewed stabilities are below 21 days, consistent with zero cut gems. The runbook’s background AI work may continue independently after this snapshot; no new AI drafts are certified here.

The skill note’s diagram has **four elements** and its copied source-note diagram **three**. This is expected: a further box was added to the skill drawing after the copy. Both retain the Recall label and their own valid links. Context windows is finally unarchived and its source body is byte-identical to the independent seed.

## Where the minutes went

The run did not record reliable wall-clock totals for reading and organization. Those cells remain **not measured**, rather than treating driver work or code inspection as learner time. The measured wait column sums recorded action-to-checked-state intervals; it is not additive to review time and does not include every action.

| Day | Review credited, Mac + phone | Reading / note work | Adding / organization | Recorded waits | Lost |
|---|---:|---|---|---:|---|
| 1 | 0.562 min | Not measured | Skills and collection; not measured | 3.084 s | None demonstrated |
| 2 | 0.186 min | Context windows; not measured | Filing, importance, pin, archive; not measured | 0.041 s | Restore command search; not timed |
| 3 | 0.013 min | Phone note; not measured | Two-source work and phone skill; not measured | 1.922 s | Reselecting two rows |
| 4 | 0.007 min | Skill note and drawing; not measured | Diagram rename; not measured | 2.215 s | Driver targeting corrections excluded |
| 5 | 0.008 min | Diagram copy/edit; not measured | Skill delete/Undo; not measured | 2.243 s | Whole-note selection required another ⌘A |
| 6 | 0.671 min | Real quiz answer; included in review | Failed rename recovery; not measured | 19.203 s | No lost text demonstrated |
| 7 | 0.008 min | Runbook Find/way-back; not measured | Restore checks, pin, failed bulk retry; not measured | 2.391 s | Restore label investigation; not timed |

## Felt slow

[Every measured interval, slowest first](felt-slow.md). The longest observed check was the quick quiz’s real answer check: **17.514 seconds**, including a command-dispatch gap, so it is an upper-bound observation rather than precise model latency. **Reading your answer…** was visible at the 100 ms check. Review entry took **0.844–1.418 seconds** in the measured skill entries; rating and leaving took **0.825–0.844 seconds**. These completion times include automation overhead and do not by themselves establish missing first feedback. No additional blank-wait defect was confirmed twice.

## Boundaries and cleanup

- Native Ctrl+Option+Q could not be certified: the browser shim makes shell calls no-ops. Pressing it created no quiz window. The explicitly supplied quick-quiz page and `quiz-open` hook were used as a substitute, clearly separated from native shortcut success.
- Phone checks used touch-enabled WebKit at 390×844 and dark mode. Rename Undo/Redo used visible tap controls. Hardware Enter/Escape was used for field commitment/dismissal; native keyboard and gestures were not tested. A later source-action script lost its place, so phone archive/restore is not claimed as passed.
- Source-note copying initially copied only the paragraph. Selecting the whole note with two ⌘A presses then copied the diagram successfully. Several scripts initially clicked a row’s embedded skill picker or expected a hidden note to be open; these are driver mistakes, not app bugs. Corrections are retained in the log/commands.
- The first noninteractive runner left an extra idle Home page connected. It was identified and its own execution session interrupted at cleanup, exit 130. Thus the one-context limit was not maintained throughout; during quick-quiz testing an extra idle page also exceeded the intended two-page limit. No load-related performance finding is inferred from this run. The working context was closed normally. No shared WebKit server, app server, bridge or other tester process was stopped.
- No product tests, builds, commits or pushes were run because this task authorized findings and artifacts only. Everything written by the tester is inside `codex-out/skillkeeper`; library mutations went through the app. Screenshots are 2×. Non-image artifacts remain below 200 KB.
