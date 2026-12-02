# Keyboard coverage and remaining work

The exact Settings inventory is [shortcuts-visible.txt](shortcuts-visible.txt). **Observed** means a visible or saved result was checked; it does not mean every edge case passed. **Attempted** means keys were sent but the effect was not cleanly verified. **Not certified** is deliberately not a pass. Option-Tab/Shift-Option-Tab were used for full control traversal in this WebKit setup; no click, tap, mouse move, programmatic focus or DOM event dispatch was used.

## General and sources

| Actions / keys | Status |
| --- | --- |
| Command palette ⌘K; Add source ⌘N; Settings ⌘,; shortcuts ⌘/ | Observed. Added original lesson; saved settings and binding edits. Palette wording miss is in report. |
| Sidebar ⇧⌘S; Home ⌘0; To read ⌘1; Done ⌘2; Feed ⌘3 | Observed navigation/toggle. To read/Done remain scoped to the chosen skill. |
| Go back ⌘[ / forward ⌘] | Attempted after reader/list navigation; not separately compared against a route-history assertion. |
| Open file ⌘O; original ⇧⌘O; Finder ⇧⌘R | File picker not run. Original/Finder shortcuts dispatched, but native destinations unavailable for certification. |
| Tutor ⌘J; stop ⌘.; Start review ⌘R | Observed, including custom Tutor binding and live stop. |
| Ambience ⌥⌘A | Attempted; playback not certified. |
| Quick quiz from any app ⌃⌥Q | Not certified: native OS shortcut cannot be tested by the browser page. |
| Undo ⌘Z / Redo ⇧⌘Z | Observed for source pin, settings reset, diagram and draft deletion/restoration. Not an exhaustive undo audit. |
| Copy Markdown ⌘C; path ⌥⌘C; original link ⇧⌘C | Copy-path/link dispatched. Clipboard destination fidelity not certified. |
| Find ⌘F | Reader text search observed; list filter attempted in scoped source lists but not a full list-search audit. |
| Rename ⌥⌘R; archive ⇧⌘A; pin ⌥⌘P | Observed; renamed then Undo, archived then Undo, pin toggles. |
| Move through list ↑/↓; open Enter; actions ⌃Enter | Observed list focus and actions; Enter opened source. |
| Run selection ⇧↑/⇧↓; all ⌘A; clear Esc | All/clear dispatched on one-source scoped list. Multi-row run selection not certified. |
| Shift-click / Command-click selection | Not run: prohibited mouse interaction. |

## Feed

| Actions / keys | Status |
| --- | --- |
| Read/unread ⇧⌘U; Later ⇧⌘L | Observed before keeping posts; Later undone. |
| Arrows / Enter | Observed opening and keeping posts by keyboard. |
| Next J / previous K | Not certified before the recent posts were all kept. |
| Keep every recent post; revisit Recent · All | Observed, required F1190 pass twice. |

## Review and quiz

| Actions / keys | Status |
| --- | --- |
| Hint ⌘'; No idea ⌘Backspace | Observed, Hint also tested on custom ⌃⌥H. |
| Answered in my head ⌥Enter | Ineligible new/Fact examples did nothing; intended scope checked. No eligible older-Explain completion certified here. Existing keyboarder UX report covers the misleading unqualified sheet label. |
| Edit E; retire/delete ⇧⌘Backspace | Observed editor opening/cancel; deletion and Undo restored the new exercise file. |
| Ask / | Observed after checking/revealing the answer. While typing an answer, / correctly enters text. |
| Bad version B; Practise anyway Enter | Not certified: an appropriate variant/early-practice state was not reached. |
| Later ⌘L | Observed skip without a rating. |
| Confidence 1/2/3 | Used in new-exercise checks; not every confidence/rating Cartesian combination tested. |
| Rating 1/2/3/4 | Again, Hard, Good persisted and were reconciled. Easy was not separately saved. |
| Accept suggested rating Enter | Not separately certified; deliberate rating keys used for the audited records. |
| Leave Esc | Observed; recorded ratings retained. |
| Finish ⇧⌘Enter; next/check/save ⌘Enter | Observed source Finish, recall, three quiz checks and completion. |
| Supporting passage ↓/↑ | Observed in source quiz. |

## Reader, highlight and notes

| Actions / keys | Status |
| --- | --- |
| Side panel ⌥⌘S; note N; Collected C; Your questions Q | N and side-panel toggles observed. C/Q dispatched; panel content not independently saved/asserted. |
| Recall chapter M; hide/show source ⌥H | M attempted on a short source without a chapter flow; chapter-specific behavior and ⌥H not certified. |
| Listen L; Explain word ⌃⌘D | Not certified; no selected-word Explain journey or speech playback validation. |
| Course previous/next ⌥⌘←/→ | Not certified: no course enrolled in this journey. |
| Reading focus ↑/↓, widen ⇧↑/↓; H highlight | Focus and H used to make the lesson Key point. Widening combinations not exhaustively verified. |
| Larger/smaller ⌘=/⌘-; reader Esc | Observed. |
| Find Enter / Shift-Enter / ⌘G / ⇧⌘G | Observed forward/reverse matches. |
| Partial-word/sentence/paragraph selection gestures | Not run: mouse selection forbidden. |
| Highlight types 1/2/3/4 | Key point 2 verified in annotations; other conversions not certified. |
| Highlight note Tab / save Enter / close Esc | Observed annotation note retained. |
| Remove highlight Backspace; remove selected source text ⇧Backspace | Not certified. |
| Note duplicate ⌘D; block move ⇧⌘↑/↓ | Duplicate produced two copies of Formatting check; move up/down returned blocks. |
| Bold ⌘B; italic ⌘I; underline ⌘U; strike ⇧⌘X; code ⌘E | Bold observed in editor markup. Other marks toggled twice in a controlled selection; final content persisted, but every intermediate mark was not inspected. |
| Last text colour/highlight ⇧⌘H | Attempted in earlier bulk sequence; not certified. |
| Failed note save then reload | Error and recovery observed; canonical notes.md checked. |

## Video and listening

Space, K, left arrow, J, right arrow, L, [, ] are listed. The seed source named “Agent memory | Full lecture” rendered as text with no video/audio/iframe. No actual play/pause, seek or speed result is certified. This is a coverage limitation, not a media bug or a reason to relabel the seed.

## Diagram

| Actions / keys | Status |
| --- | --- |
| Select V, Hand H, Box R, Diamond D, Ellipse O, Arrow A, Line L, Pen P, Text T, Eraser E | Tool selection observed for every key in [diagram-tool-keys.json](diagram-tool-keys.json); drawing behavior for every tool not tested. |
| Keep tool Q; tool numbers 1–8/0 | Pressed-state transitions recorded and correct. |
| Type a map M | Created and saved Recall → Check → Correct with link labels. |
| Matrix ⇧M | Created a blank comparison matrix; cell-by-cell editing not certified. |
| Linked node Tab | Label then Retry node created. |
| Sibling ⇧Enter; existing-node link ⇧L | Attempted with the wrong selection/text-edit context; no pass. Extra scratch label “l” came from the attempted sequence. |
| Link editor ⇧⌘K; shape ⇧R; tidy ⇧T; edit text Enter | Dispatched; individual transformations not certified. |
| All commands /; shortcuts ⇧/ | Open/close attempted; complete menu contents not audited. |
| Duplicate ⌘D; delete Backspace; select all ⌘A; group ⌘G; ungroup ⇧⌘G | Exercised in the map, with Undo/Redo. Detailed per-element geometry not asserted. |
| Forward/back ⌘]/⌘[; front/back ⇧⌘]/⇧⌘[ | Dispatched in bounded sequence; stacking order not independently verified. |
| Edge align ⇧⌘←/→/↑/↓; centre align ⌥H/⌥V; spacing ⌥⇧H/⌥⇧V | Dispatched with Undo; exact geometry not verified. |
| Flip ⇧H/⇧V; lock ⇧⌘L | Dispatched; final state not independently verified. |
| Copy/paste style ⌥⌘C/⌥⌘V; PNG ⌥⇧C | Dispatched; clipboard/style fidelity not certified. |
| Zoom ⌘=/⌘-; 100% ⌘0; fit ⇧1; selection ⇧2 | Observed zoom controls/scene response, not a pixel geometry audit. |
| Grid ⌘'; other-shape snapping ⌥S | Toggle actions exercised; drag snapping not tested without mouse. |
| Close ⌘Enter; full window ⇧⌘Enter; Find ⌘F | Observed; Find located Check, saved reopening retained the map. |
| Style S then 1–5/⇧1–5/QWE/ZXC/ADF | Palette/keys dispatched; style at pointer is poorly suited to a no-pointer run and resulting styles were not individually verified. |
| Text Tab/Shift-Tab/Enter/Shift-Enter | Enter and linked-node entry used. Matrix traversal and multiline sibling cases not certified. |
| New linked node ⌘arrows; nearest node ⌥arrows; nudge arrows/Shift | Not certified. |
| Copy/cut/paste ⌘C/⌘X/⌘V | Not certified in diagram. |
| Space-drag, scroll, pinch, ⌘scroll, ⌥drag, resize modifiers, turning modifiers, no-snap drag | Not run: mouse/touch gestures forbidden in this assignment. |
| Finish multipoint line Enter/Esc/double-click | Not run; no multipoint line-drawing journey. |
| Esc clear selection / close | Used repeatedly, including return to the source note. |

## Interruption and AI

- Old chat restored four turns; a new chat retained two turns and a reply continued while the panel was closed.
- Stop followed by keyboard Try again reproduced the focus bug twice across reload. “Try another reply” shares code but is not an additional confirmed failure.
- Provider override and model saved correctly; four By job selectors were disabled under ORE_AI. No per-job provider mutation was possible or expected in this setup.
- Two single-Key-point Digs ended with the required explanation. No unnecessary AI request was made for their checking stage.
- Canonical note recovery was verified after an injected failure and reload. No claim about native process crashes or disk durability beyond the provided bridge is made.
