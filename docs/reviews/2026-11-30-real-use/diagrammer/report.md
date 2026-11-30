# Diagrammer: four days thinking in diagrams

Used the supplied release Mac build in shared WebKit on **November 30–December 3, 2026**, with the separate iPhone copy on Day 3. Created eight diagrams across source and skill notes: a retrieval concept map, a practice flow, a comparison matrix, a 208-box practice map, and diagrams about agents. Covered linked nodes, arrow labels, moving, grouping, alignment, resizing, multiline/emoji labels, copying, note-block dragging, zoom/pan, Undo/Redo, reopening, naming, removal, interruption, a failed save, review, and a real tutor response. **Three repeatable S2 findings**, below; no confirmed deletion of drawing bytes. The phone seed had no diagrams, so viewing/pinch/pan could not be exercised without changing the fixture outside the allowed app workflow. Skipped native trackpad hardware, native iOS keyboard/simulator, Mac–phone sync, exhaustive shortcuts, imports, full-goal/bonus-lap endings, long books, Feed, and unrelated known issues. This was a compressed learner simulation, not four real days. Read the prior diagram sweeps, learner runs 7/8, and relevant known rows. Product files were unchanged; output stays in this folder. Checkout at completion: `b437379052bd94d5fda738c94de9ff3fa927b07c`.

[Chronological friction log](log.md) · [saved-file audit](audit.json) · [read-only audit script](audit.cjs) · [timings](timings.jsonl).

## Findings, ordered by learner cost

### 1. Naming a new diagram before its first save can leave it unreachable

**S2 · Mac · 3/3 rapid creations in the affected sequence.** The next day's note showed “Empty diagram: click to draw” for work I had already drawn. This happened in both a source note and a skill note, then in a fresh Day 4 creation. The drawing bytes remain under the old default filename; the normal note link cannot reach them. This is not a claim that the files were deleted.

1. From a fresh Mac page, open **Building Effective Agents** and its Source note, or open **AI → Your note**.
2. At the end of the note, type `/diagram` and press Enter.
3. Before drawing anything, replace the name with a fresh name, such as `fresh-rename-a`, and press Enter.
4. Immediately continue into the canvas: draw a box, type a label, press Esc to finish the label, then Done. Do not wait for the rename's background file check before drawing. The tested path also pressed ⇧⌘Enter immediately after the name's Enter; while the name still held focus, it did not expand the sheet.
5. Leave and reopen the note, or reload the page. Open the diagram preview.
6. Read the note and its sibling `diagrams/` directory to verify the mismatch.

**Expected:** the saved link and drawing filename agree, regardless of whether naming precedes the first drawing. **Actual:** the note points to the new name, while the drawing was saved under `diagram-1.excalidraw` or `diagram-2.excalidraw`. The preview presents a missing file as an empty drawing and offers to start over.

| Creation | Note target | Actual saved drawing |
| --- | --- | --- |
| Day 3, Building Effective Agents | `diagrams/agents-process.excalidraw` | `diagrams/diagram-1.excalidraw` |
| Day 3, AI skill | `diagrams/agent-choices.excalidraw` | `diagrams/diagram-1.excalidraw` |
| Day 4 fresh source repeat | `diagrams/fresh-rename-a.excalidraw` | `diagrams/diagram-2.excalidraw` |

No slow/failure hook was active for these creations. The Day 3 failures persisted into a fresh Day 4 Mac page. **Control:** drawing first, allowing its first save, then naming `system-choice` worked; note-level ⌘Z/⇧⌘Z renamed the file and link together.

**Screenshots:** [skill on return](d4-named-skill-diagram-empty.png), [source on return](d4-named-source-diagram-empty.png), [fresh repetition](d4-rename-race-repeat.png). **Files:** [Day 3](day3-mac-files.json), [fresh repeat](day4-rename-repeat-files.json), [final link inventory](audit.json).

**Suspected cause:** `apps/desktop/src/Diagram.tsx:128–135` awaits an empty save, then performs a separate asynchronous target-name lookup before changing `nameRef`. A first write can run in between. `Diagram.tsx:99` uses the name before its awaited write, whereas `:105` reads the mutable name again for the link afterward. That race fits the observed old-file/new-link pair; the exact interleaving was not instrumented. The file check and rename should be part of the same ordered operation as saving. `apps/desktop/src/editor/NoteEditor.tsx:1241` subsequently reads the new, missing name in the current note directory.

### 2. Copying a diagram block to another note pastes an empty diagram

**S2 · Mac · 2/2 destination notes: Learning and Teaching.** I could not reuse my source map in the skill note that collects what I learned. The original survived; both copies were empty.

1. From a fresh page, open **The Testing Effect: Why Retrieval Beats Rereading → Source note**. Create and save a diagram, or use this run's `retrieval-concept-map`.
2. Hover its block, click **Block actions**, then Esc to dismiss the menu while retaining the block selection. Press ⌘C.
3. Open **Learning → Your note**, put the caret on a new line at the end, and press ⌘V.
4. Wait for the preview to finish loading and open it. Repeat the paste into **Teaching → Your note**.
5. Compare the saved note link with the files beside that destination note.

**Expected:** copying the block preserves the drawing in its new note, or explicitly refuses an unsupported cross-note copy. **Actual:** both destinations save `diagrams/retrieval-concept-map.excalidraw` without copying the file or retaining its source location. Both show “Empty diagram: click to draw”; opening the first copy produced a blank editor. The file exists only beside the original source note. The mismatch is still present in the final audit.

The first paste action plus a deliberate 150 ms observation interval measured **161 ms**. The real cost was the missing drawing and the need to inspect files to understand it, not that short interval. Moving the matrix block **within its original note** worked and preserved its drawing.

**Screenshots:** [Learning paste](d2-paste-source-diagram.png), [blank opened copy](d2-copied-diagram-empty.png), [Teaching repeat after loading](d2-paste-empty-repeat-settled.png). **Files:** [first copy](day2-copy-first-files.json), [second copy](day2-copy-repeat-files.json), [final audit](audit.json).

**Suspected cause:** the ordinary editor clipboard carries the relative image link, without its originating note directory or drawing contents. `apps/desktop/src/editor/NoteEditor.tsx:1241` resolves it using the destination's `noteArgs`; the paste hook at `:875–906` handles image files, with no equivalent transfer of an embedded drawing. This is distinct from the naming race above: the original file has the correct name, but resides in another note's folder.

### 3. Pasting the large practice map takes 6–13 seconds

**S2 · Mac · 2/2 pastes, with close/reopen between attempts.** Building and rearranging the diagram was fast; duplicating it with ordinary copy/paste interrupted work for several seconds.

1. From a fresh page, open **Learning → Your note → practice-at-scale** in this run's library.
2. To construct the case from an original seed, create a diagram and use **Map** to enter 52 independent four-step flows. For each number `i` from 1 to 52, enter `Read i -then-> Recall i`, `Recall i -check-> Feedback i`, and `Feedback i -wait-> Space i`. Submit with ⌘Enter.
3. Focus the canvas, press ⌘A, ⌘C, then ⌘V. Time the paste from the key action until it returns and the duplicated labels are present.
4. Undo the paste, close, reopen, and repeat.

**Expected:** a prompt paste, or a visible pending operation if it needs seconds. **Actual:** paste took **6,604 ms**, then **12,882 ms**. The copied content eventually appeared. Undo/Redo of that already-created copy took **22/57 ms** on the first attempt. The stored original contains **208 boxes, 156 arrows, and 364 text elements: 728 elements total**, all with unique IDs. Paste doubled the visible text count from 364 to 728; Undo returned to the original.

These are page `performance.now()` measurements around real Playwright key input, including browser clipboard dispatch. There was no observed paste progress indicator. I did not instrument the first painted response or profile the engine, so these numbers do **not** prove the precise duration of a main-thread freeze or distinguish clipboard overhead from scene processing. Other testers shared the Mac; treat the spread as a range measured in this run, not a benchmark guarantee. One later Home transition also timed out in automation, but was not reproduced and is excluded as a separate finding.

**Screenshots:** [created map](d2-large-map.png), [repeated paste](d2-large-paste-repeat.png). **Evidence:** [timings](timings.jsonl), [saved original](day2-large-files.json), [final diagram counts](audit.json).

**Suspected hot path, not a proven profile:** `apps/desktop/src/draw/Editor.tsx:483–486` clones the copied scene and synchronously runs `syncAll` over both old and new elements. `apps/desktop/src/draw/model.ts:382` rewraps and measures bound labels. Undo/Redo can reuse already-built scenes, which is consistent with their much shorter timings.

## Known rows seen again

**No known fixed row was confirmed to have returned.** F18 concerns elbow/matrix/top-label data inside saved drawings; finding 1 instead strands the entire correctly written scene behind the wrong filename. Saved ordinary labels, multiline text and emoji reopened correctly in the correctly linked concept map. The old full matrix/elbow regression suite was not repeated. F692's duplicated-matrix identity and F943's WebKit style-picker issue were outside this run. Specified known-open rows were not filed again.

## What passed

- New source and skill drawings were created on all four Mac days; the naming failures above qualify the Day 3/4 outcomes.
- Free-side + controls grew connected nodes; arrow labels and bound connections followed node movement.
- The concept map's saved labels reopened for further editing; multiline text and emoji remained in the file.
- Multi-selection, movement, grouping/ungrouping, alignment and resizing took Undo/Redo in the exercised paths.
- Wheel deltas panned; Space-drag panned; zoom and fit worked. No physical trackpad pinch claim.
- Copy/paste within the large diagram preserved objects, and Undo removed the copy; its wait is finding 3.
- Source text copied into a shape arrived with Ore's quote and source attribution.
- Dragging the diagram block within its note changed its order; Undo/Redo preserved the linked drawing.
- Esc during a held drag restored the prior scene exactly; subsequent Esc presses closed the editor.
- Naming an already-saved drawing, then note-level Undo/Redo, kept the filename and link together.
- Remove from note followed by Undo restored the drawing block. That action retains the drawing file by design.
- An injected diagram write failure displayed Not saved/Retry, retained the open drawing when Done failed, and saved after the fault was cleared and Retry was clicked.
- The phone accepted a Fact answer and explicit rating without AI, and preserved a source-note edit when switching back to the source and note.
- Review kept my diagrams hidden while recalling. The Day 4 Explain answer was graded 2/2 with visible checking feedback; the final rating remained my choice.
- The tutor read the actual concept map by name, described its labels/arrows accurately, and explained the ambiguity about when retrieval strengthens memory. [Completed response](d4-tutor-diagram-complete.png).
- Keeping the tutor's proposed exercise saved a new `from: tutor` exercise with evidence; it was not reviewed before its next-day eligibility.

## Day and saved-file checks

The final Mac library contains **6 sources, 19 exercise files, and 8 drawing files**. It has **five broken diagram links**: three from naming before the first save and two from cross-note copying. Original drawings were not deleted. File snapshots were taken after the named save/reopen checkpoints; they are **not** a claim that every background autosave was sampled.

| Day | Effective ratings performed | Saved review credit | Receipt / day check |
| --- | --- | ---: | --- |
| Nov 30, Mac | 1 Good | 38,248 ms | Receipt: 1 kept, +18 days; final week says short. |
| Dec 1, Mac | 1 Again, 1 Good | 14,151 ms | Receipt: 1 kept, +23 days, AI gem; final week says short. |
| Dec 2, phone | 1 Good | 7,728 ms | Phone receipt: 1 kept, +5 days. Mac remains 0 ms for this day, correctly: the copies do not sync. |
| Dec 3, Mac | 2 Good | 38,862 ms | Receipt: 2 kept, +34 days, Learning gem; Home shows <1 of 10 min. |

The final app-generated `today` response exactly matches all three Mac daily sums, reports `met:false`, `new_today:0`, a 10/day new limit, 11 due/eligible entries and 4 waiting new exercises. Its skill counts overlap because an exercise can belong to multiple skills. This was **not** a saturation test of the new-exercise limit or an independent recomputation of the entire queue.

Saved next due dates for this run's Mac ratings are Dec 15 (testing-effect Fact), Dec 2 (hypercorrection Again), Dec 19 (agent/workflow), Dec 13 (five patterns), and Dec 21 (illusion-of-competence Explain). The Again remains due after the Mac's day without review. The separate phone's hypercorrection Good is due Dec 8. No future-due rated exercise was observed returning early. Day changes used only `setSystemTime`, forward, before reload. The seed contains pre-existing historical ratings and a Nov 30 receipt with no elapsed time; these are not counted as this run's work.

Review credit is measured per exercise and capped at three minutes by `review-session.ts`; none of these recorded attempts hit that cap. Drawing/reading/tutor time did not increase the daily review counter. See [audit.json](audit.json), [final app response](final-bridge.jsonl), and [phone's actual IndexedDB files](day3-phone-indexeddb.json). The phone's filesystem seed was not mistaken for its changed in-page data.

## Where the minutes went

Reading and drawing wall time were not continuously metered. Tool-call intervals include inspection and orchestration, so I do not turn them into fictional learner minutes. Waiting below lists measured operations over one second, and overlaps the other activities; do not add the columns.

| Day | Review credit | Reading / drawing | Adding | Waiting measured | Lost / recovery |
| --- | ---: | --- | --- | --- | --- |
| 1 | 0:38.248 | Retrieval article; concept map and skill flow; unmetered | 2 diagrams; input time unmetered | No valid measured operation over 1 s | No confirmed learner friction after harness correction. |
| 2 | 0:14.151 | Matrix, source quotation, note-block move, 208-box practice map; unmetered | 2 diagrams; 208-box map generation 176 ms | Two large pastes: 19.486 s total | Two empty cross-note copies; recovery/investigation seconds unmetered. |
| 3 | Phone 0:07.728; Mac 0 | Agent reading/diagrams; phone source note; unmetered | 2 Mac diagrams, later found stranded | Phone launch 1.292 s | Phone viewing blocked by missing fixture; two naming failures discovered next day. |
| 4 | 0:38.862 | Review, tutor map feedback, rename/retry/interruption checks; unmetered | 2 diagrams, 1 tutor exercise | Tutor 25.941 s; grade ≤12.030 s, inspection gap included | Three stranded drawings confirmed; one deliberate failed-save recovery. |

## Felt slow

Longest first: tutor request **25.941 s** with a working message; repeated large-map paste **12.882 s**; Explain grade **≤12.030 s** including an inspection gap; first large-map paste **6.604 s**; phone launch **1.292 s**. The tutor timing ends when Stop disappears; text was still finishing its display reveal immediately afterward, so the completed screenshot was taken separately. There was no confirmed naturally occurring blank wait over one second outside the paste concern, and no comprehensive first-feedback-under-100-ms measurement. Short action timings measure action completion, not individual first-painted frames.

Every recorded timing is listed below, including the initial setup measurements excluded from product conclusions.

| Day | Operation | Milliseconds |
| --- | --- | ---: |
| 4 | Day 4 tutor diagram request | 25,941 |
| 2 | Day 2 repeat large-map paste | 12,882 |
| 4 | Day 4 Explain grade (upper bound includes inspection gap) | 12,030 |
| 2 | Day 2 large-map paste | 6,604 |
| 3 | Day 3 phone launch | 1,292 |
| 1 | Day 1 begin selected review | 840 |
| 3 | Day 3 create diagram | 796 |
| 1 | Day 1 create diagram | 790 |
| 2 | Day 2 create diagram | 790 |
| 2 | Day 2 create diagram | 788 |
| 4 | Day 4 create diagram | 788 |
| 3 | Day 3 create diagram | 787 |
| 1 | Day 1 launch (initial harness launch; closed before journey) | 405 |
| 3 | Day 3 Mac launch | 381 |
| 1 | Day 1 launch | 365 |
| 2 | Day 2 launch | 361 |
| 2 | Day 2 rate Again | 306 |
| 1 | Day 1 create diagram | 285 |
| 1 | Day 1 open Testing Effect | 243 |
| 1 | Day 1 rate Good | 206 |
| 2 | Day 2 build 208-node practice diagram | 176 |
| 2 | Day 2 paste source diagram into skill note | 161 |
| 1 | Day 1 draw retrieval box (excluded: fixed-randomness setup) | 147 |
| 2 | Day 2 reopen 208-node diagram | 84 |
| 2 | Day 2 large-map align left | 83 |
| 1 | Day 1 grow memory node | 73 |
| 3 | Day 3 phone open source note | 58 |
| 2 | Day 2 redo pasted copy | 57 |
| 2 | Day 2 large-map save and close | 54 |
| 2 | Day 2 large-map zoom in | 52 |
| 1 | Day 1 reopen concept map | 42 |
| 2 | Day 2 large-map fit | 42 |
| 4 | Day 4 resize multiline box | 42 |
| 1 | Day 1 fact check | 39 |
| 1 | Day 1 move connected memory | 36 |
| 2 | Day 2 large-map nudge | 24 |
| 2 | Day 2 drag diagram block | 22 |
| 2 | Day 2 undo pasted copy | 22 |
| 2 | Day 2 large-map undo | 20 |
| 1 | Day 1 trackpad pan | 18 |
| 2 | Day 2 large-map redo | 18 |
| 2 | Day 2 large-map pan | 17 |
| 2 | Day 2 large-map select all | 15 |
| 2 | Day 2 large-map group | 9 |
| 2 | Day 2 large-map ungroup | 7 |
| 2 | Day 2 large-map copy | 4 |

## Boundaries and cleanup

The optional `Math.random = () => 0.1` cart hook also makes diagram element IDs identical (`draw/model.ts:98`). It corrupted the initial setup drawing. I discarded that content through the app, closed that page, and opened one without the hook before all reported findings. Its early box timing is excluded. The retained [interactive harness](journey.cjs) now omits that hook; it is not an unattended replay of the whole journey. Incorrect automation locators/timeouts are excluded from learner costs.

Only one owned context and one page were open at a time, except the brief handoff logic never exceeded the stated two-page limit. The phone context replaced the Mac context; the Mac returned afterward. All owned pages/contexts are closed. Shared WebKit and servers remain running. No source edits, test-suite run, commit, installation, real-library access, or direct scratch-library write was performed. `git status --short` was clean at completion. The missing phone diagrams prevent a verdict on D235 viewing, pinch, pan and double-tap zoom; those need a seeded drawing in a future run.
