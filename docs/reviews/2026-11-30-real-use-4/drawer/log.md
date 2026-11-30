# Drawer friction log

Dates: Day 1 Nov 30; Day 2 Dec 1; Day 3 Dec 2; Day 4 Dec 3, 2026. Compressed learner sessions. Read/diagram work is daily-session step 6. Only confirmed friction and setup limitations are listed; no Day 1 failure was recognized until the Day 2 reload.

- Day 2 | 6 Read | Return to yesterday’s source map | Empty diagram after reload; note still links diagram-1, saved 36-element file is retrieval-learning-map. Same mismatch in Learning skill note. Day 1 immediate reopen was cached, not persistence proof.
- Day 2 | 6 Read | Undo a label after closing and reopening its diagram | Twenty undo and redo steps worked inside the open drawing, but reopening clears history: Cmd-Z does nothing and Undo is disabled.
- Day 2 | 6 Read | Undo copied boxes after revisiting the note | Second close/reopen also clears Undo; copied Calibrate box cannot be undone. 2/2 reopen attempts.
- Day 2 | 6 Read | Recover the stranded map | Read disk to identify new filename; pasted an image-link through the note editor to reopen it. Screen offered only an empty drawing, with no recovery explanation.
- Day 3 | 6 Read | Close while a diagram save is delayed by 3 s | Done waits 6070 ms, with no Saving label/spinner in the header; newer box survives. Injected delay.
- Day 3 | 6 Read | Reopen app after diagram save failed | Unsent drawing A disappears after reload; original saved boxes survive. No recovered drawing draft.
- Day 3 | 6 Read | Repeat interrupted failed drawing | Unsent drawing B also lost after reload, 2/2; saved drawing unchanged.
- Day 3 | 6 Read | Close delayed drawing again | Done has no visible pending response for 3043 ms. 2/2 injected delays.
- Day 3 | 6 Read | Return to skill note | Note contains 17 KB of raw excalidraw/clipboard JSON where its diagram link was. Observed after Day 2 cross-note box paste; fresh source repeat did not reproduce, still investigating.
- Day 3 | 6 Read | Paste copied boxes into reopened skill drawing | Second ordinary Cmd-V also inserted serialized scene into the underlying skill note and replaced its diagram link. 2/2 skill-note pastes; source-note control did not leak.
- Day 4 | 6 Read | Name a new diagram, Done, switch Collected and back | Two fresh source diagrams reopened empty (2/2); notes link diagram-5/6 while files are source-return-1/2. Same stranded-drawing symptom as F990, inverse filename mismatch and a close/panel-switch trigger. Waiting after rename was a passing control.
- Day 4 | 6 Read | Find the ideas in a saved diagram | Cmd-K finds retrieval-learning-map by filename but neither Correct with evidence nor Refresh keeps me. Correct with evidence failed twice; both labels exist in the saved diagram. Collected lists key points/questions/highlights, not diagram blocks.
- Day 4 | 6 Read | View the Mac drawing on iPhone | Phone copy contains only original seed note and zero .excalidraw files. No synced Mac drawing to view/pan/clip-check; setup limit, not a product finding.

- Audit clarification | The early Day 1 skill snapshot had a temporary old link; it later settled. Only the Day 1 source link and two fresh Day 4 source reproductions remain persistently broken.
- Timing clarification | Explain’s 51 ms measured answer/rating controls, not completed grading. Its final 2,812 ms were measured separately with Checking shown; total wait was not recorded. Search observations include deliberate 900 ms settling and are not latency claims.
