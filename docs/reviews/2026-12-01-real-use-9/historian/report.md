# Historian — history and getting things back

Used the supplied Mac release page over the real scratch-library bridge for December 1–3, 2026, advancing the page clock forward before each reload. Then used the separate iPhone seed at 390×844 with touch on December 3. Covered source archive/restore, highlight removal and its note/type, three source-note versions, skill-note overwrites, skill deletion with its source archived, exercise editing/retirement, diagram deletion, navigation, reload, and a failed Undo write. **Two confirmed S2 regressions.** These were compressed recovery journeys, not three full-length study sessions. The requested History-based recovery could not be performed: this build has no History/version-browser screen; its persistent history is Git, used through an agent. The app has Archive rather than Delete source; deleting a parent was therefore approximated by archiving it. Phone skill deletion and diagram editing are deliberately Mac-only. Native iOS shake/three-finger gestures, sync, full daily goals, missed days, new-exercise-limit exhaustion, and Explain grading were not tested. No repository files were changed.

## Findings

### 1. Emptying a saved drawing discards its Undo history when it closes

**S2 · Mac · F1017 returns for the empty-drawing case.** This cost the most recovery work: a three-concept map had to be entered again because its ten objects could no longer be restored in the same app session.

1. From a fresh page, open Habits → Your note. Add a Diagram block through the block menu.
2. In Map, enter `Coffee -cues-> Recall` and `Recall -strengthens-> Memory`, on separate lines. Press ⌘Enter, then Done. Reopen the saved drawing.
3. Press ⌘A, then Delete/Backspace. Undo is available while the drawing stays open.
4. Press Done, then reopen the empty diagram without reloading the app.
5. Press ⌘Z or inspect its Undo button.

**Actual:** Undo is disabled and ⌘Z does nothing. The saved `skills/habits/diagrams/diagram-1.excalidraw` has zero elements. The previous map had ten elements: three boxes, their three labels, two arrows and their two labels. The note still links the same drawing. No app recovery route remains for its old contents.

**Expected:** reopening within the same window retains the deletion's inverse, including an empty current scene. Restoring the diagram should preserve its labels and links without changing the note.

**Reproduced:** 2/2 controlled repetitions, plus an earlier sighting. Each repeat verified 10 saved elements before deletion, Undo enabled before closing, zero saved elements after Done, and Undo disabled on reopening. Same-screen delete/Undo worked. Saving the empty drawing took **208 and 210 ms**.

**Evidence:** [map before deletion](d2-map-before.png), [first empty reopening](d2-empty-reopen-1.png), [repeat 2](d2-empty-reopen-2.png), [repeat 3](d2-empty-reopen-3.png), [reproduction script](diagram-repro.cjs).

**Suspected cause:** `apps/desktop/src/draw/Editor.tsx:197–201` explicitly deletes the cached history when `live.current.els.length` is zero. Its comment addresses a never-saved empty drawing, but the condition also applies to an existing drawing whose contents were deleted.

**Suggested fix:** retain history for an existing drawing even when its current scene is empty. Distinguish a discarded, never-saved new drawing from a saved drawing with an undoable deletion; guard both cases with a reopen journey.

### 2. Quick Undo after leaving a phone skill note reverses the preceding action

**S2 · iPhone browser, hardware ⌘Z path · recurrence of the F157 class during the Back animation.** The learner changes their mind about the note but changes something else instead.

1. From a fresh phone page, open Habits and rename it **Habits historian** by tapping its title. Save with Enter and let the rename finish.
2. Tap Your note and replace its text with a recognisable sentence.
3. Tap the top-left Habits historian button to return to the skill.
4. Immediately press ⌘Z, while Back is sliding the note away.
5. Reopen the note or inspect the phone's saved files.

**Actual:** the toast says `Undone: Renamed “Habits” to “Habits historian”`. The skill becomes Habits; the new note remains saved. This also occurred earlier with a source Restore as the preceding action, rearchiving that source instead of undoing the note.

**Expected:** the just-finished note edit is the newest Undo step from the moment Back is pressed. Navigation animation must not change which action Undo addresses.

**Reproduced:** **2/2 controlled rename → note → Back → immediate Undo sequences**. Saved notes remained `Phone fast undo run 1.` and `Phone fast undo run 2.` while the name reverted. A control with **600 ms after Back** correctly undid the note. The measured key-plus-100-ms observation steps were 137 and 132 ms; those are observation windows, not a measured animation duration. Native shake and three-finger Undo were not exercised, so this report does not claim they were reproduced on a physical iPhone.

**Evidence:** [first wrong Undo](d3-phone-fast-undo-1.png), [second wrong Undo](d3-phone-fast-undo-2.png), [600-ms control](d3-phone-note-undo-v2.png), [reproduction script](phone-fastundo.cjs), [phone saved-file audit](phone-audit.json).

**Suspected cause:** `apps/desktop/src/phone/PhoneApp.tsx:94–108` calls the navigation callback only after the slide finishes; `Back` uses that delayed path at line 500. `apps/desktop/src/Notes.tsx:179–185` checkpoints the note on unmount. Undo can therefore run before the note joins the app history.

**Suggested fix:** settle/checkpoint the departing note synchronously when Back starts, before animating the transition. Test immediate Undo with an earlier unrelated change, plus the existing slower navigation case.

## UX misses

- **Older versions after reopening have no discoverable recovery path.** Command search for History offered only Ask your library. Two Undo steps on Home recovered source-note version one after versions two and three; redo recovered version three. After reload, ⌘Z did nothing. D82 explicitly expires the window's history on relaunch, and F813 documents agent-assisted Git recovery, so the expiry itself is not reported as a new bug. The screen should offer a contextual way to request an older version, or explain the agent recovery route. A restored-version preview should identify the object, time and exactly what will be replaced. [Search evidence](d1-history-search.png).
- **Drawing Undo and app Undo are separate without an obvious handoff.** Outside a drawing, ⌘Z could remove its note block instead of undoing its canvas changes. Reopening a non-empty drawing reaches its own stack; this is distinct from finding 1. A contextual history label should make the next undoable action clear.

## Known rows seen again

- **F1017:** fixed for reopening a non-empty drawing, but still reproduced when the saved drawing has been emptied.
- **F157:** the note-edit ordering failure recurs on the phone while Back is animating. F1031 concerns the related ordering problem when another mutation closes a note; this run's trigger is navigation followed immediately by Undo.
- **F1024 did not recur:** deleting a skill with its edited note, then restoring it, brought its note, skill metadata, topic membership and source filing back. Two restore cycles passed.
- **F1070 did not recur:** the Day 3 Mac and phone end screens showed `<1` with a lit progress dot for a sub-minute review.

## What passed

- Mac source-note edit → same-screen Undo → Redo restored the exact bytes.
- Two source-note rewrites → Home → Undo twice recovered version one; Redo twice recovered version three.
- Mac skill-note overwrite → Home → Undo/Redo restored the exact note bytes.
- Source archive → Home → Undo restored the original source metadata, leaving notes, exercises and review logs unchanged.
- Source Archive → reload → Archived → Restore worked on Mac and phone; Undo and Redo of Restore worked. New archive timestamps are expected, not unrelated corruption.
- Removing a highlight and restoring it preserved its exact passage, offsets, type and note. The appended annotation revisions remain as the audit trail.
- Removing a highlight, archiving its parent source, then undoing both restored the source and highlight.
- Skill deletion with Archive its source → All sources → Undo restored all checked canonical files exactly; repeating the delete/restore cycle passed.
- Exercise edit Undo/Redo preserved wording and its source/annotation links; retirement/restoration preserved review logs. Restored reviewed seed exercises normalised their on-disk `draft` state to `live`, consistent with their effective reviewed state; no new rating was recorded by restore.
- Phone highlight-note edit, removal and Undo retained note text and Key point type in the IndexedDB annotation log.
- Phone exercise edit/Undo/Redo and retirement/restore preserved the answer, kind, skills and source link.
- A Mac archive Undo with injected `archive: Disk temporarily unavailable` showed failure and left all checked files unchanged; clearing the failure and pressing ⌘Z again restored the source. [Failure](d3-failed-undo.png), [retry](d3-retried-undo.png).

## Saved-day reconciliation

The page clock reached the CLI correctly. [Review and session receipts](day-checks.json) contain these new Mac ratings:

| Day | Rated exercise | Rating | Recorded review time | Next due |
| --- | --- | --- | ---: | --- |
| Dec 1 | Hypercorrection effect | Good | 89,596 ms | Dec 7, 08:01:52 local |
| Dec 2 | Retrieval benefit after one week | Again | 356 ms | Dec 3, 08:08:09 local |
| Dec 3 | Five workflow patterns | Again | 272 ms | Dec 4, 08:01:30 local |

The Day 2 exercise was not yet due at Day 3's 08:00 opening; it was not incorrectly repeated then. The phone's separate review recorded **42,070 ms**, Again, on the agent-versus-workflow exercise, due December 4 at 08:06:47 local. Each retained rated session ended with one review; the Day 2 edit/retire-only session ended with zero. Day 1's end receipt says one kept, one rescued, five days added; Days 2 and 3 kept zero. The Day 3 Mac and phone endings showed one missed and `<1 min`. The Day 1 and Day 2 screenshots were taken during the ending animation; their settled numeric graphics are **not certified**. No goal or bonus-lap claim is made.

Review timing follows `review-session.ts`'s per-exercise clock, capped at three minutes by `study.ts`. The very short Days 2 and 3 are scripted reveal/rating probes, not plausible human study time. Reading and unsubmitted exercise edits do not add review credit.

## Where the minutes went

| Day | Review credited | Reading/recovery | Adding | Waiting | Lost work |
| --- | ---: | --- | --- | --- | --- |
| 1 | 1:29.596 | Source, highlight and three note versions; reading duration not timed | No new source | Rating transition 828 ms; real answer check exceeded a 5-s observation, exact total not captured | No saved text lost; older-version retrieval after reload unavailable in app |
| 2 | 0:00.356 | Skill/note/exercise and map recovery; duration not timed | Map rebuilt twice during verification; entry time not timed | Skill restore 802 ms; exercise save 313 ms; empty-map saves 208/210 ms | Ten map elements no longer undoable after each confirmed empty close |
| 3 | Mac 0:00.272; phone 0:42.070 | Next-day archive recovery and phone comparison; duration not timed | No new source | One phone toast obstruction lasted at least 5 s; restore actions 36–76 ms | Two wrong Undo actions; correction/retyping duration not timed |

These are recorded times and counts, not estimates of a human's whole session. Recovery/research time was not continuously instrumented, so no invented total minutes are supplied.

## Felt slow

- **At least 5,000 ms, phone:** after retiring and undoing an exercise, the restore/Redo toasts intercepted taps on No idea. Only one sighting; retained in the log as unconfirmed friction, not a third finding. Swiping a toast away is supported, but was not tried in that moment.
- **Over a 5-second observation, Mac Day 1:** the real answer check showed “Reading your answer…” and eventually completed. Exact end-to-end duration was not retained, so no precise performance claim.

All retained `performance.now()` action measurements, slowest first, are appended below. They include automation/actionability overhead. The two highlight timings and two quick-Undo probes include a deliberate 100-ms observation window, not 100 ms of demonstrated silence. None proves a one-second unacknowledged app wait.

| Day | Action | Milliseconds |
| --- | --- | ---: |
| 1 | D1 rate Good | 828 |
| 2 | D2 restore deleted skill from All sources | 802 |
| 2 | D2 save exercise edit | 313 |
| 2 | D2 empty drawing save 3 | 210 |
| 2 | D2 empty drawing save 2 | 208 |
| 3 | D3 phone undo removed highlight | 149 |
| 3 | D3 phone quick Undo after Back 1 | 137 |
| 3 | D3 phone quick Undo after Back 2 | 132 |
| 1 | D1 remove highlight | 131 |
| 3 | D3 phone open source | 127 |
| 1 | D1 undo highlight from Home | 114 |
| 1 | D1 archive source | 96 |
| 3 | D3 phone restore archive toast | 76 |
| 2 | D2 delete skill and archive source | 59 |
| 3 | D3 restore source after reload | 37 |
| 3 | D3 phone restore after reload | 36 |
| 1 | D1 undo archive from Home | 12 |

## Boundaries and evidence

- [Friction log](log.md), [file-change audit](audit.jsonl), [phone audit](phone-audit.json), [timings](timings.json). The `.cjs` step files are retained session snippets, not isolated regression tests; do not rerun the initial day-one setup against this already-advanced library.
- No direct library writes, CLI mutations, Git restore/reset, server startup/shutdown, app installation, or repository edits were performed. Only the app changed the supplied scratch libraries.
- One owned context at a time; Mac context closed before creating the touch phone context. All owned pages/contexts were closed at completion; the shared WebKit service was left running.
- The optional forced `Math.random = () => 0.1` ending hook caused duplicate drawing IDs in an initial map. That map was discarded through the UI; randomness was restored before the two controlled diagram reproductions. That artificial corruption is excluded from findings.
- The phone's writes live in IndexedDB; its on-disk seed was not mistaken for the changed phone library. `phone-audit.json` records the changed logical files and selected saved values.
- Not every combination in the requested lifecycle matrix was possible or executed. There was no History entry UI to inspect, no source-delete UI, no app-level restore after relaunch for a deleted skill/exercise/note/diagram, no phone skill deletion, and no phone diagram editing. Phone skill archive/bring-back and source-text cutting were not exercised. Those are coverage limits, not passing claims.
