# Drawer — four days thinking in drawings

Used the supplied release Mac build in shared WebKit on November 30–December 3, 2026, with a short review each day and drawing work in the Testing Effect source note and Learning skill note. Covered boxes, bound arrows and labels, separate text, freehand, colour, grouping, copying within/between drawings, an image paste, twenty Undo/Redo steps, zoom/pan, block resizing, multiple drawings, surrounding prose, toggle/callout nesting, source rename, interruption, slow/failed saves, a 200-box drawing, a narrow window, empty creation, and two real tutor requests. **One confirmed S2 finding, reproduced three times.** The corresponding iPhone source note opened, but its separate seed has no drawings; same-drawing phone rendering and gestures remain unverified. Skipped native application quit, physical trackpad gestures, sync, imports, missed days, full-goal/bonus-lap endings, and new-exercise-limit saturation. These were compressed scripted visits, not four human-length learning days. Product files were not changed; `git status --short` was clean. Checkout: `b364a07df9e178bfc464faa5e895fbe3b4d782e8` (not independent proof of the served build's commit).

[Chronological friction log](log.md) · [Action transcript](actions.txt) · [Measurements](timings.jsonl) · [Final saved-file audit](final-audit.json)

## Findings

### 1. Pasting while a new drawing loads writes raw drawing data into the note underneath

**S2 · Mac · 3/3 attempts across Learning and Teaching notes. Related recurrence of F1015, during loading.** Copying my source explanation into a skill drawing instead filled the note with unreadable scene data. The first saved skill note grew to **11,129 bytes**, with no drawing file or diagram link. The original drawing survived. This is note pollution and a failed copy, not deletion of the original drawing.

1. From a fresh Mac page, open a source note and create a diagram with a labelled box (or a small map).
2. Once its canvas is visible, select the shapes with ⌘A and copy with ⌘C. Press Done.
3. Open a skill's note. To make the timing reliable, set `window.__ORE_SLOW = { diagram: 1500 }` before creating the destination drawing.
4. Insert `/diagram`. As soon as the sheet and its Done/name controls appear, **before the canvas/tools appear**, press ⌘V.
5. Wait for the canvas, clear the delay, and press Done. Inspect the note; leave/reopen it or read its saved Markdown.

**Expected:** the drawing owns the paste, or safely defers it until ready. A visible drawing sheet must not write into its hidden underlying note. A slow load should say it is loading.

**Actual:** `{"type":"excalidraw/clipboard",...}` is pasted into the note. The drawing stays empty and leaves no file. During the controlled loading window the sheet has a blank drawing area, with no loading message. The learner discovers the mistake only on closing it and must remove the raw data and repeat the copy.

**Repetitions:** Day 1 natural fast paste (key action 49 ms); Day 1 with a 1,500 ms diagram-reply delay; Day 4 from a freshly reopened app into a clean Teaching note with the same delay. The third repeat explicitly checked **raw text absent before**, **canvas count zero at paste**, and **raw text present afterward**. That measured loading interval was 1,990 ms, including screenshot overhead. Ordinary ⌘C/⌘V were used, not a synthetic clipboard event. Waiting until `.draw` existed was a passing control; it produced the expected skill drawing without raw text.

**Evidence:** [first polluted note](d1-skill-note.png), [second loading window](d1-paste-loading-repeat.png), [second polluted note](d1-paste-repeat-note.png), [clean-note repeat while loading](d4-paste-loading.png), [third polluted note](d4-paste-corrupt-note.png), [first saved byte count and absent link](day1-audit.json), [repeat script](repeat-paste.cjs). Raw text was subsequently removed through the note editor, so the final audit shows the recovered notes.

**Suspected cause:** `apps/desktop/src/Diagram.tsx:95` waits for the file read; `:305` mounts the drawing editor only after `initial` exists and renders no loading fallback. Clipboard capture is installed inside that child at `apps/desktop/src/draw/Editor.tsx:849–882`. Until it mounts, F1015's clipboard protection is absent. This matches the observed loading-only failure; the exact browser event path was not profiled.

## Known rows seen again

- **F1015:** raw drawing clipboard data reaches the skill note again, specifically before the drawing editor mounts. The original loaded-editor path passed.
- **F1014 / F1039:** failed edits recovered after reload in both an older saved drawing and one first saved during this sitting. No recurrence observed.
- **F1017:** closing/reopening the drawing retained its undo history within the session. Twenty label edits also undid and redid correctly.
- **F1019:** Done showed **Saving…** during the delayed write; no recurrence.
- **F992:** not reproduced. The 200-box map's paste key action returned in 51 ms. This is an action-completion measure, not a paint benchmark.
- The specified known-open exclusions were not filed again. The tutor's inability to create an editable diagram is recorded as a limitation, not a new defect: D38 keeps AI out of the note editor, and the reply candidly said its access was read-only. Its inaccurate “about 10 seconds” estimate on a 70-second request was observed once, not promoted to a repeatable finding.

## What passed

- Source and skill drawings saved and reopened across the four simulated dates; source renaming preserved their links and content.
- Boxes, labels inside/beside shapes, labelled bound arrows, and a freehand mark survived saving.
- Group/ungroup, blue stroke colour, same-drawing copy/paste/Undo, and cross-drawing paste after loading worked.
- Twenty separately committed caption edits undid to `Memory route 0` and redid to `Memory route 20` (57/65 ms for each full sequence).
- An image pasted through the drawing's clipboard handler survived in the saved scene with embedded image data. This fixture used a synthetic image clipboard event; native image drag/drop was not tested.
- Zoom buttons, fit, and Space-drag pan worked. At 780 px window width the drawing controls remained reachable.
- A diagram preview resized to `333x196`; its Markdown retained that size.
- Multiple drawings, text between them, a drawing in a toggle, and a drawing in a callout survived reopening.
- Cutting the introductory prose and pasting it below the drawings preserved their links. Note-level ⌘Z after leaving a drawing removed the last prose edit; the drawing retained its change and its separate history. Redo restored the prose.
- A 200-box map (700 elements including arrows and text) saved and reopened; typing 96 characters beside it took 231 ms in total. Delete/Undo restored its selected contents.
- Leaving a newly opened empty drawing created no additional preview or drawing file.
- A 1,500 ms delayed diagram reply retained the latest edit, displayed Saving, and closed successfully in 1,909 ms.
- Failed saves displayed Not saved/Retry; both existing-file and first-save-this-session additions survived reload and then saved successfully.
- The tutor accurately read two labelled arrows from the source drawing and suggested renaming the second Retrieval box “Recall again.”
- Each explicit review rating persisted on the intended date; drawing and tutor time did not increase review credit.

## Saved files and daily reconciliation

The canonical scratch library is `codex-out/libs/drawer`. The source directory remains `items/2026/the-testing-effect-why-retrieval-beats-rereading-01M8QR9ZNXSSP1RHJN5889XHJ6/` after its displayed title changed to **Retrieval practice — my visual notes**.

| Drawing file (relative to library) | Elements | Note link |
| --- | ---: | --- |
| `items/2026/the-testing-effect-why-retrieval-beats-rereading-01M8QR9ZNXSSP1RHJN5889XHJ6/diagrams/retrieval-cycle.excalidraw` | 54 | `![Diagram\|333x196](diagrams/retrieval-cycle.excalidraw)` |
| Same source, `diagrams/diagram-1.excalidraw` | 6 | Diagram inside the source note's list |
| Same source, `diagrams/diagram-2.excalidraw` | 12 | Diagram inside `<details><summary>Why delayed tests help</summary>` |
| Same source, `diagrams/diagram-3.excalidraw` | 6 | Diagram inside a `> [!note]` callout |
| `skills/learning/diagrams/learning-cycle.excalidraw` | 28 | `![Diagram](diagrams/learning-cycle.excalidraw)` |
| `skills/learning/diagrams/practice-200.excalidraw` | 700 | `![Diagram](diagrams/practice-200.excalidraw)` |
| `skills/learning/diagrams/diagram-1.excalidraw` | 12 | `![Diagram](diagrams/diagram-1.excalidraw)` |

Final audit: **7 valid drawing files, 818 elements, unique element IDs within each file, 7 resolvable note links, one embedded image**. The two initial polluted Learning-note pastes and final Teaching-note paste were cleaned through the UI. Some repeated prose lines came from harness retries and are not alleged app duplication. Daily inventories: [Day 1](day1-final.json), [Day 2](day2-final.json), [Day 3](day3-final.json), [final](final-audit.json).

| Day | Our rating | Saved review time | Saved next due | Session receipt |
| --- | --- | ---: | --- | --- |
| Nov 30 | Testing-effect Fact: Good | 11,431 ms | Dec 13 | 1 kept, +16 days |
| Dec 1 | Hypercorrection Fact: Hard | 7,076 ms | Dec 5 | 1 kept, +3 days |
| Dec 2 | Illusion-of-competence Explain: Good | 44,405 ms | Dec 19 | 1 kept, +20 days, Learning cut |
| Dec 3 | Workflow-patterns Fact: Good | 296 ms | Dec 11 | 1 kept, +9 days |

[Final Today](final-today.json) exactly matches these four daily sums, each short of the 10-minute goal; it reports 11 due, `new_today:0`, and a 10/day new limit. The rated future-due exercises were not seen returning early. Day 3 Today reported 7 due after that rating. This is a saved-record consistency check, not an independent recomputation of the entire queue or FSRS. The pre-existing seed rating at `2026-12-01T02:52:56.054Z` has no elapsed time and is excluded from our work. Review time uses the per-exercise clock, pauses while hidden/reading, and caps at three minutes (`review-session.ts:429–457`, `:671`). No cap was reached. Script inspection gaps affect these times; Day 4's 296 ms is explicitly not a realistic human answer time.

The Explain Check showed “Checking your answer…” and enabled the learner's rating; I chose Good before the AI check finished. Therefore the 77 ms measurement in the raw timing file is **time to the rating interface, not AI grading latency**, and there is no claim about a completed grade's quality.

The phone's corresponding source note opened by touch in 62 ms and showed the original text, **zero diagram blocks**. Its filesystem seed has zero `.excalidraw` files and is independent of the Mac copy. [Phone note](d4-phone-note.png). Code describes a view-only full-screen drawing with pinch/pan/double-tap and Done (`Diagram.tsx:330`); that is implementation intent, **not a verified phone result** in this setup.

## Where the minutes went

Reading/drawing and recovery were not continuously timed. Tool orchestration is not counted as human learning time. Waiting overlaps the activity columns.

| Day | Review credit | Reading / drawing | Adding | Measured waiting | Lost / recovery |
| --- | ---: | --- | --- | ---: | --- |
| 1 | 0:11.431 | Retrieval source and skill explanation; unmetered | Two successful drawings | New drawing 0.871 s; review entry 0.851 s | Two polluted skill-note pastes; manual cleanup/retry, duration unmetered |
| 2 | 0:07.076 | Image, prose, nesting, history, colour, pan; unmetered | Three source diagrams; no imported sources | Tutor 33.579 s | Tutor could not add editable diagram; manual drawing required |
| 3 | 0:44.405 | Large skill map, source edits, tutor reading, source rename; unmetered | One 200-box drawing | Tutor 70.571 s | No lost data; waited longer than the displayed estimate |
| 4 | 0:00.296 | Save interruption/recovery; phone note; unmetered | One skill drawing | Slow Done 1.909 s; controlled blank-load interval 1.990 s | Third polluted paste; cleaned note. Phone drawing comparison blocked by separate empty seed |

## Felt slow

All recorded action durations, slowest first. Measurements use page `performance.now()` around UI actions. Except the tutor completion observer, they measure completion of the action/readiness condition, not first painted feedback. The two setup launch attempts and restarted launch crossed navigation clock origins and are provisional. No claim is made that every >100 ms operation had no initial feedback.

| Day | Operation | ms | Interpretation |
| --- | --- | ---: | --- |
| 3 | Tutor read my drawing | 70,571 | Progress shown; “about 10 seconds” estimate was much shorter |
| 2 | Tutor asked to add drawing | 33,579 | Progress shown; replied that it could not write one |
| 4 | New drawing loading after paste | 1,990 | Injected 1,500 ms delay; blank area; screenshot overhead included |
| 4 | Done while save delayed | 1,909 | Injected 1,500 ms delay; Saving shown |
| 1 | Create source drawing | 871 | Sheet readiness, not canvas readiness |
| 1 | Begin selected review | 851 | Review ready |
| 1 | Initial setup launch | 591 | Provisional navigation measurement; excluded from findings |
| 1 | Restarted launch | 514 | Provisional navigation measurement; excluded from findings |
| 1 | Setup launch | 378 | Provisional navigation measurement; excluded from findings |
| 3 | Add 200-box map | 251 | Map dialog submission |
| 3 | Type 96 note characters | 231 | Whole string, not per-key latency |
| 1 | Rate Good | 204 | Next question ready |
| 3 | Explain Check | 77 | Rating interface ready; AI still checking |
| 2 | Redo 20 caption edits | 65 | Whole sequence |
| 4 | Phone source note | 62 | Note editor visible |
| 2 | Undo 20 caption edits | 57 | Whole sequence |
| 3 | Paste 200-box map | 51 | Key action completion; contents survived final audit |
| 1 | Paste into newly opening skill drawing | 49 | Went into underlying note; finding 1 |
| 2 | Paste within loaded skill drawing | 23 | Worked |

The active driver and final owned browser context were closed. Shared servers and installed apps were not started, stopped, or changed. An initial non-interactive setup client reached EOF but retained its connection; its execution session did not expose writable stdin for termination. No continuing test loop was left in that client. All output is inside `codex-out/drawer`; no library dump was saved.
