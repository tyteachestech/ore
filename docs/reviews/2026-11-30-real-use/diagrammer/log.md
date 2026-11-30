# Diagrammer friction log

Days: Nov 30 to Dec 3, 2026, starting 08:00 local; real timers continue.
- Day 1 | Harness | The optional fixed Math.random cart hook also fixes diagram element IDs; discarded the first malformed test drawing and opened a fresh page without that init script to restore native randomness. Excluded from findings.
- Day 2 | 6 Read / notes | Copied the source diagram block into Learning. Paste showed Empty diagram: click to draw instead of the saved map (161 ms including 150 ms observation). Source still has its drawing.
- Day 2 | 6 Read / notes | Repeat in Teaching: the same copied diagram is empty again; saved Markdown points to a relative file not present beside either destination note. 2/2 destinations.
- Day 2 | 6 Read / diagram | Copying the 208-box practice map within its editor took 6,604 ms to paste; Undo took 22 ms and Redo 57 ms. Checking a repeat before filing.
- Day 2 | 6 Read / diagram | Repeat after closing and reopening: pasting the 208-box map took 12,882 ms; the duplicated labels appeared afterwards. 2/2 slow pastes. Undo restored the original.
- Day 3 | 2 Open | Phone Home usable after 1,292 ms; no precise first-feedback measurement, so not a blank-wait finding.
- Day 3 | 6 Read / phone notes | Assigned phone seed contains no .excalidraw files or diagram links, and the phone offers no /diagram creation (D235). Cannot view, pinch or pan the Mac drawings in this independent copy; no sync claim or product defect.
- Day 4 | 6 Read / returning to a diagram | Day 4 AI skill note opens as Empty diagram after creating and naming agent-choices on Day 3. Disk has diagrams/diagram-1.excalidraw, while the note links agent-choices.excalidraw. Checking the source drawing and a fresh reproduction.
- Day 4 | 6 Read / notes | Fresh repeat on Day 4: name a new drawing fresh-rename-a, draw, Done. Note links fresh-rename-a.excalidraw; the saved drawing is diagram-2.excalidraw. Same failure as both Day 3 drawings, with no failure/slow hook.
- Day 4 | 3 Review | Explain grading showed Checking your answer; completion measured 12030 ms including the inspection gap.
- Day 4 | 6 Read / tutor | Asked tutor to inspect saved diagram by name; waited 25941 ms with Reading your sources shown.

- Day 4 | 6 Read / notes | Diagnosing the two empty-diagram paths required reading note links and drawing filenames. The screen should distinguish a missing linked file from an intentionally empty drawing; “click to draw” concealed the saved-file mismatch.
- Day 4 | 6 Read / deliberate save failure | Injected “Simulated disk full”: Not saved and Retry appeared, Done kept the drawing open, and clearing the fault plus Retry preserved the edit. Recovery time unmetered; a passing recovery check, not a defect.

Coverage notes: Day 1 had no confirmed learner friction after the harness correction. Day 2 created a comparison matrix and the large practice map; Day 3 created source and skill diagrams before the separate phone visit; Day 4 discovered the named drawings were unreachable. The phone copy never received the Mac drawings. Automation locator timeouts, the initial fixed-randomness corruption, and tool orchestration pauses are excluded from findings and learner time. A single slow Home transition after the large-paste checks was not confirmed twice and is not a finding.
