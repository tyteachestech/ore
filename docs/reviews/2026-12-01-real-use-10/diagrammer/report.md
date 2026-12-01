# Diagrammer — three days of diagrams in notes

Used the assigned Mac release page and real CLI scratch library on **December 1–3, 2026**, moving forward with `page.clock.setSystemTime` before reloads. Read the testing-effect source, built a source map, copied it into another drawing and a skill note, revised shapes/text/arrows/colour/size, renamed, followed an internal link, removed/restored drawings, checked failed saves, and edited one drawing in two windows. One short review was recorded each day. **Three confirmed findings**, including a recurrence of **F1017**. This was a compressed diagram-focused simulation, not three full study sessions; Day 2 resumed diagram work before reviewing. The iPhone page was opened with touch at 390×844, but its independent seed has **zero drawing files**, so same-diagram rendering, pan, pinch/double-tap zoom and diagram links on phone remain unverified. No native app, real sync, AI grading/tutor run, full daily goal/bonus lap, missed day, or new-exercise-limit exhaustion was tested. Repository source files were unchanged; artifacts are only in this folder. [Chronological log](log.md).

## Findings

### 1. A second window silently deletes the first window's saved diagram additions

**S1 · Mac · 2/2 valid repetitions.** A new idea already saved to disk disappears when another open window saves its own addition. The first window still displays the missing idea, with no conflict warning.

1. From a fresh Mac page, open **Learning → Your note**. Create a diagram with two labelled boxes and an arrow, or use this run's `learning-cycle`.
2. Open the same note and diagram in a second Mac page connected to the same assigned bridge. Both windows must load before either edit.
3. In window A, use **Text** to add `First window: spaced tomorrow`. Allow autosave to complete. Verify the label is in the `.excalidraw` file.
4. In window B, add `Second window: explain to a friend` elsewhere on the canvas. Allow its autosave to complete.
5. Inspect the file, then close and reopen the drawing. Repeat from two freshly loaded views, using different labels.

**Actual:** only B's new label survives. The first pair lost `First window: spaced tomorrow`; the second pair lost `First window: interleave topics` after B added `Second window: check misconceptions`. Each A label was verified on disk before B's write. The note's link stayed valid; the diagram contents were replaced. No injected failure or delay was active. Closing/reopening confirmed the loss.

**Expected:** retain independent additions from both windows, or detect the changed drawing and preserve both versions with an explicit resolution path. An older complete scene must not silently replace a newer one.

**Evidence:** [first A window](d2-window-a-unsaved-loss.png), [first B window](d2-window-b-overwrite.png), [second A window](d2-valid-window-a-loss-repeat.png), [second B window](d2-valid-window-b-loss-repeat.png), [reopened result](d2-reopened-loss.png), [saved label checks](concurrent.jsonl), [first script](d2-concurrent.cjs), [valid repeat](d2-concurrent-valid.cjs). The `round:2` records are an **excluded** coordinate mistake; only `round:1` and `round:"2-valid"` count.

**Suspected location:** `packages/core/src/diagrams.ts:70`–75 writes the submitted scene without comparing its base to the current file. `apps/desktop/src/Diagram.tsx:130`–135 submits the window's full scene. The library lock orders writes but does not reconcile stale content.

**Suggested fix:** send the version/hash the editor opened and compare it under the library lock. Merge independent element changes by identity, or reject the stale write while durably retaining its proposed scene and offering a clear conflict recovery action.

### 2. Duplicate → close → reopen discards the drawing's Undo history — F1017 recurrence

**S2 · Mac · 2/2 minimal repetitions**, plus two sightings on the larger learning map. This makes an ordinary “duplicate an idea, check the reading, change my mind” workflow require manual cleanup.

1. From a fresh page, open **Learning → Your note** and insert `/diagram`.
2. Choose **Map**, enter `Retrieve -then-> Check`, and submit with ⌘Enter. Save with **Done** and reopen the preview. This creates six elements: two boxes, their labels, an arrow and its label.
3. Focus the canvas, press ⌘A and ⌘D. Observe that **Undo is enabled**.
4. Press **Done**, wait until the overlay closes, and reopen the diagram **without reloading the page**.
5. Try Undo. Repeat Duplicate → Done → reopen on that same saved diagram.

**Actual:** Undo is disabled after both reopenings. The saved scene grew from **6 to 12**, then **12 to 24** elements, and neither duplicate could be undone after closing. The larger map had the same failure at 16→32 and 32→64. This is distinct from emptying a saved drawing: that path restored all 14 elements in both controlled checks.

**Expected:** the drawing retains its own history until the app is relaunched, as D82 and the F1017 fix promise. Closing its overlay should preserve the inverse of Duplicate.

**Evidence:** [minimal first reopen](d3-duplicate-minimal-1.png), [minimal second reopen](d3-duplicate-minimal-2.png), [minimal counts/button states](duplicate-minimal.jsonl), [minimal reproduction script](d3-duplicate-minimal.cjs), [larger-map first](d3-history-lost-first.png), [larger-map repeat](d3-history-duplicate-repeat.png). `undoBefore:false` and `undoAfter:true` in the evidence mean “is the Undo button disabled?”

**Suspected location:** `apps/desktop/src/draw/Editor.tsx:41` fingerprints raw element fields; `:195`–203 restores history only when that fingerprint matches. `apps/desktop/src/draw/model.ts:589`–605 clones elements with `boundElements:null`, while `:330`–348 recomputes those bindings when saving. Thus an ordinary save/read can differ from the in-memory fingerprint despite no external edit. This mechanism is a code-supported hypothesis, not an instrumented internal trace.

**Suggested fix:** compare a canonical saved representation on both sides of the history check, or keep live bindings consistent with the saved scene. Guard Duplicate of a saved labelled/connected map followed by close/reopen and runs of Undo/Redo; retain the external-change invalidation check.

### 3. Committing a diagram name leaves drawing shortcuts and Esc unresponsive

**S2 · Mac · 2/2 renames.** Naming a map interrupts the keyboard drawing workflow and costs another click before work can continue.

1. From a fresh page, open a saved diagram and choose **Select**.
2. Click **Diagram name**, replace the name with an unused name, and press Enter.
3. Once the rename finishes, press **R**, the visible Box shortcut.
4. Press **Esc**, whose hint says it closes the diagram. Repeat with another name.

**Actual:** keyboard focus becomes `BODY`. R leaves Box unselected; Esc leaves the overlay open. This persisted after the rename completed, not just while saving. A click on a drawing tool restores keyboard use. The filename and note link themselves were updated correctly.

**Expected:** Enter returns focus to the canvas, so R selects Box and Esc follows the normal diagram close/selection rules.

**Evidence:** [first](d2-rename-focus-1.png), [second](d2-rename-focus-2.png), [focus and button states](rename-focus.jsonl), [script](d2-rename-focus.cjs). The R dispatches took 1 and 2 ms; these measure the key dispatch, not a completed response—the requested tool change never occurred.

**Suspected location:** `apps/desktop/src/Diagram.tsx:277` only blurs the name after a rename, and `:283` does the same on cancellation. The canvas keyboard handler in `apps/desktop/src/draw/Editor.tsx:732` handles only events targeted at its root.

**Suggested fix:** focus the drawing root after settling or cancelling the name. Check Enter, Esc, and a failed rename followed immediately by a drawing shortcut.

## UX misses

- **“R box, then Tab for the next idea” did not explain where typing goes.** In the source map, Tab made a new box, but the next words labelled its connecting arrow. I needed two double-clicks to name the destination boxes. Explain the handoff in the active editing state—for example, “Name the connection; Enter names the next idea”—rather than adding permanent explanatory text to the canvas. [Initial result](d1-style.png).
- **Direct links to a particular diagram were not discoverable.** The preview's menu offered Open diagram and Remove from note; the drawing offered a link on a shape. I verified a shape linking to Learning, but did not find a diagram-specific link target for citing one map among several in a note. Consider Copy link on the preview if direct diagram references are intended. This is a discoverability observation, not proof that no indirect route exists.

## Known rows seen come back

- **F1017:** history survives some reopenings, but is dropped after duplicating a saved labelled/connected map. Finding 2 gives a minimal reproduction.
- **F1088 did not recur:** saved diagram cleared → Done → reopen → Undo restored **0→14 elements**, twice. [Evidence](recovery.jsonl).
- **F990/F991 held in the sampled paths:** naming before first drawing saved under the right link; copying a source diagram block into Learning copied its drawing file.
- **F1014/F1039 held:** a failed change to a saved drawing survived reload and saved after reopening.
- **F1019 held:** an injected 2.5-second save delay displayed Saving… before closing.
- F992's old large-paste timing report was not repeated. This run does not establish a large-diagram performance regression.

## What passed

- Source and skill diagram files remained valid Excalidraw JSON with valid note links at the final audit.
- Boxes, text, bound labelled arrows, movement, resizing and colour changes survived saving/reopening. Resize changed Recall from 180×90 to 267.22×152.35.
- Copy/paste inside one drawing doubled its visible labels; same-screen Undo/Redo worked.
- Copy/paste into a second drawing retained all ten original elements.
- Copying the source diagram block into the Learning note copied all ten elements beside the destination note.
- Renaming saved drawings updated their filenames and note references; keyboard focus is the exception in finding 3.
- A shape's `ore:skill/learning` link opened Learning and closed the source diagram in 83 ms.
- Removing a diagram from its note, Undo, Redo, Undo removed/restored the reference while retaining the drawing file.
- Failed-save feedback offered Retry; reopening recovered `Keep the effortful retrieval step` and saved it.
- Slow Done showed Saving… and closed after the write.
- The due date advanced on the correct day for every recorded rating; the Day 3 queue did not prematurely repeat the exercise due at 08:04:50.

## Saved days and files

[Review/session reconciliation](day-checks.json) is read from the assigned Mac library. Each of the three sessions logged exactly one rating and one session end; review time is per exercise, capped at three minutes (`packages/core/src/study.ts:142`), with the active clock in `apps/desktop/src/review-session.ts:425`–453.

| Day | Exercise / rating | Recorded time | Next due, Pacific | End receipt on disk |
| --- | --- | ---: | --- | --- |
| Dec 1 | Hypercorrection / Again | 16,868 ms | Dec 2 08:00:30 | 1 review, 0 kept |
| Dec 2 | Hypercorrection / Again | 8,656 ms | Dec 3 08:04:50 | 1 review, 0 kept |
| Dec 3 | Five workflow patterns / Good | 158,098 ms | Dec 11 08:02:51 | 1 review, 1 kept, 9 depth-days |

Day 2's review occurred at 08:04:50, after its due time. Day 3 started before hypercorrection was due, and presented the already-due workflow exercise instead. The typed workflow answer was accepted despite US/UK spelling differences. No new source or exercise was created; no new-exercise limit was exhausted. Home showed 0 of 10 minutes before each day's review. End screenshots were captured during their animations; **the settled numeric ring and full end-screen totals are not certified**. The recorded daily minutes are under the goal and exclude the diagram work. Day 3's long recorded answer time includes a driver mistake waiting for rating buttons before choosing confidence; it is not 158 seconds of productive human recall or an AI wait.

The final library has **four drawing files**: two source drawings with 10 elements each, and two Learning drawings with 64 and 24. The extra duplicates remain because their Undo histories were lost; no manual file repair was performed. Audits cover named save/reopen checkpoints, not every background autosave. [Audit snapshots](audit.jsonl).

## Where the minutes went

Times below are measured values, not estimated whole-session durations. Reading/drawing entry time and investigation time were not continuously timed.

| Day | Review credit | Reading / diagram work | Adding | Measured waiting | Lost / rework |
| --- | ---: | --- | --- | --- | --- |
| 1 | 0:16.868 | Read retrieval source; map, copy, skill adaptation | Two source diagrams and copied skill map; no source import | 290 ms create; 837 ms rating-to-ending | Arrow-label ambiguity cost two double-clicks; time not measured |
| 2 | 0:08.656 | Reopen, two-window revisions, colour/size, clearing and restoration | Two text additions independently overwritten | About 1.0 s reload-to-preview; 848 ms rating-to-ending | Two saved labels lost; two renames required a recovery click |
| 3 | 2:38.098 | Reopen, link, failed/delayed save, duplication recovery; phone entry points | One small fresh skill map; no source import | 2,721 ms delayed save, artificially injected; 83 ms link navigation | Duplicate undo history lost; manual cleanup would be needed, not timed |

## Felt slow

- **2,721 ms:** Done with the deliberate 2,500 ms diagram-command delay. Saving… was visible; this passed the feedback check.
- **Approximately 1,011 ms:** Day 2 reload until the skill preview was visible. Reload changes `performance.now()`'s origin, so this retained reading is approximate, not a reliable first-paint benchmark.
- **848 / 837 ms:** Day 2 / Day 1 rating and leave until the end screen's Keep going control appeared. These are complete transition intervals, not evidence of a silent wait.
- **290 ms:** inserting/opening the first diagram overlay; this endpoint was overlay visibility, not first canvas readiness.
- **83 ms:** following the source diagram's Learning link.
- **9 / 7 ms:** valid cross-diagram / within-diagram paste input intervals, with visible labels checked in the cross-diagram case.
- **4 / 3 ms:** redo/undo move key dispatch.
- **2 / 1 ms:** rename-following R dispatches with no tool change; finding 3.

[All retained timing records and exclusions](felt-slow.md). No natural, repeated one-second silent wait is established by these measurements. Automation locator timeouts are excluded: an incorrect Sure button role (it is a radio), missing confidence selection, an SVG text click intercepted by its canvas, and a coordinate outside the overlay were driver mistakes, not application latency findings.

## Phone limits and cleanup

The iPhone Learning note was empty; its block menu had no diagram creation entry. [Empty note](d3-phone-learning-empty.png) · [block menu](d3-phone-block-menu.png). `Diagram.tsx:334` documents view-on-phone/draw-on-Mac behavior, so inability to draw on phone is intentional. Its unsynced seed could not receive the Mac drawings through this authorized journey. Diagram viewing, pan, pinch/double-tap zoom, linked shapes, and the same diagrams on phone are **blocked coverage**, not passes or bugs. Native iOS keyboard/selection and hardware gestures were not certified.

Only one browser context was active at a time, and at most two pages. All owned pages/contexts and the bounded driver were closed. The shared WebKit service and supplied app servers were left running. No code, findings registry, live library, app installation, or other tester's files/ports were changed. No commits or pushes were made because this was expressly findings-only.
