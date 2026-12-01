# Thumbs friction log

Five phone days; dates Dec 1–5, 2026, 08:00 Pacific. Browser touch with keyboard viewport proxy; native keyboard and handles unverified.

- Day 1 · adding: Capture: invalid link returned a clear Mac retry fallback in 271 ms; no usable source. Network shim limitation.
- Day 1 · adding: Capture: file import returned to Home instead of opening the source as pasted text did; needed one extra source tap. Import duration excluded: readiness assumed a reader.
- Day 3 · read / highlight: Read: no Make exercise action in highlight popup, Collected, or source menu. Read Reader.tsx to confirm no manual prose-exercise route; screen should explain whether/how the marked passage reaches review.
- Day 3 · read / highlight: Read → Review: Review this source says nothing is due although the phone-created source has no exercises; initial result in 191 ms. Finish is being checked for its Mac handoff explanation.
- Day 4 · organising: Review: next-day repeat after Finish still says Nothing from this source is due right now; no exercise exists for it in saved files. This is an absent-exercises state, not a future due date.
- Day 5 · read / write: Write: injected storage refusal showed Notes not saved and Try again; draft remained. Measurement in timings.json.

## Additional observations reconciled with screenshots and files

- Day 1 · 6 Read / write: shrinking to 390×500 left roughly one visible line above the toolbar. Caret and toolbar stayed visible; this is the known browser keyboard proxy problem, not confirmed native keyboard obstruction. `d1-keyboard-note.png`.
- Day 2 · 6 Read / write: the same keyboard proxy compressed the source-note link picker and writing area; the picker remained tappable and inserted its link. `d2-link-keyboard.png`.
- Day 3 · 6 Read → 3 Review: Finish explicitly said “AI runs on your Mac for now: it drafts the exercises.” No handwritten prose-exercise route was found. This narrows the finding to Review this source’s empty-state message, not the intentional no-AI boundary.
- Day 4 · Organising: several late Undo attempts happened after the toast expired while the tester inspected output. Keyboard Undo restored the highlight, skill and retired exercise. No new F16 claim; native shake/three-finger Undo was unavailable.
- Day 5 · 6 Read / write: failed-save feedback took 1,869 ms and 1,356 ms from starting the typed sentence, including typing and autosave debounce. Retry recovered in 48 ms; a separate reload also retained the second draft.
- Day 5 · Capture: example.com queued with Reading shown, then a connection/Mac fallback; 385 ms is to queue/sheet-close, not to final refusal. Native networking is unavailable in this supplied shell.
- Day 5 · Capture: EPUB capture also returned to the list and needed a source tap, unlike pasted text; the file import did show Reading and a later Added/Undo toast. No missing-Undo finding.
- Day 5 · 6 Read / write: forced 844×390 rotation hid much of the note under the keyboard calculation; portrait restored it and saved words survived. Native app is portrait-locked; this browser-only result is not a device regression.
- Day 5 · Capture: sampled Add field was 12.24 px, with `--type: 0.765`, and focus kept viewport scale 1. Its visible field and two buttons were 44 pt tall. Same desktop-WebKit dynamic-type limitation as round 4, not a reproduced focus-zoom bug.

## Measured action intervals

These are completion intervals, not claims of silent feedback. The Day 2 and Day 4 opens exceeded one second, but initial blank duration was not instrumented. Every retained value is in `felt-slow.md`.
- Day 1 · measured: Open day 1: 730 ms.
- Day 1 · measured: Failed link to fallback: 271 ms.
- Day 1 · measured: Type source note: 383 ms.
- Day 1 · measured: Add temporary text: 450 ms.
- Day 2 · measured: Open day 2: 1327 ms.
- Day 2 · measured: Create skill: 121 ms.
- Day 2 · measured: Type skill note: 163 ms.
- Day 3 · measured: Open day 3: 675 ms.
- Day 3 · measured: Hold and drag across two paragraphs: 711 ms.
- Day 3 · measured: Review newly highlighted source: 191 ms.
- Day 4 · measured: Open day 4: 1336 ms.
- Day 4 · measured: Review phone source next day: 120 ms.
- Day 4 · measured: Swipe source left to archive: 435 ms.
- Day 4 · measured: Start review day 4: 379 ms.
- Day 4 · measured: Save edited exercise: 105 ms.
- Day 5 · measured: Open day 5: 681 ms.
- Day 5 · measured: Failed source note save to error: 1869 ms.
- Day 5 · measured: Second failed source note save: 1356 ms.
- Day 5 · measured: Reload navigation completes (not full note readiness): 189 ms.
- Day 5 · measured: Queue real link; Add sheet closes: 385 ms.
- Day 5 · measured: Queue EPUB; Add sheet closes: 232 ms.
- Day 5 · measured: Drag across a closed Notes fold: 705 ms.
