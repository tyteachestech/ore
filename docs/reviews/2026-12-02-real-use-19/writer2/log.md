# Writer2 friction log

Five compressed note-writing days, December 2–6, 2026. Real timers; forward-only system dates. Clipboard events simulate app paste, not the OS clipboard.

- Day 1 · 3 Review · Checking my hypercorrection answer took 12.420 s; real AI returned rating controls. No wrong forced rating.
- Day 1 · 6 Read/write · Source and skill notes saved with headings, lists, callout, toggle and resolved bracket links. Source fold survived reload. No lost content after correcting an automation caret-placement mistake.
- Day 2 · 6 Read/write · Two equal Example toggles kept distinct folds overnight; source→skill and skill→source links and Linked from worked. Rich HTML notes saved. The first diagram attempt was contaminated by the forced-random test hook; excluded (see below).
- Day 2 · Harness correction · Forced cart-ending Math.random also made drawing IDs identical. Excluded that synthetic drawing result; the first restoration attempt was ineffective because init scripts applied to its iframe too. Rebuilt through the diagram UI on Day 3 using nonconstant random IDs; verified 12 unique saved elements. No product finding.
- Day 3 · 2 Open · Home reset to zero. Deliberately reading/writing only today; no review rated.
- Day 3 · 6 Read/write · Five separate typing groups undid and redid; long pasted block redid exactly. Immediate Home→reopen retained unfinished sentence. Injected note-save failure showed Try again; reload recovered the draft.
- Day 3 · Any time · ⌘K Follow subscribed to Simon Willison’s Weblog; Add as a source imported the linked coding article and opened it. Both showed active progress. Added a short linked note to the imported source.
- Day 4 · 6 Read/write · Whole skill note copied into Teaching with its drawing; reopened drawing retained Duplicate’s Undo. Added a follow-up sentence and left.
- Day 5 · 6 Read/write · Formatted paragraphs pasted inside one table cell left its neighbor intact. Two sentences written across a delayed notes response both survived leaving and reopening. Delay was injected (1,800 ms), not natural latency.
- Day 1 · 6 Phone comparison · Recreated the Mac’s Day-1 skill note through the phone editor; this is a separate seed, not sync. First phone launch took 1.234 s.
- Day 4 · 6 Phone read/write · Same headings, lists, rich emphasis, callouts and toggle read at 390 pt. Closed duplicate toggle survived reload; reciprocal backlinks worked. Keyboard Undo/Redo and reload mid-sentence preserved writing. No native iOS keyboard claim.
- Day 5 · 6 Phone comparison · On day 5 the same source and skill notes remain, links open with one tap, Back returns to the open skill note, and saved IndexedDB note text is readable Markdown. No phone reviews or AI calls were made.
- Day 5 · 6 Read/write · Mac relaunch from a source note lands on Home, 2/2 fresh-context trials. Words are retained, but resuming costs one extra source-opening press each time; phone returned directly to its open note. D28/D58 intentionally default to Home, so recorded as a UX tradeoff, not a regression.

- Days 1, 2, 4, 5 · 2 Open → 3 Review · Start review opened the same skill picker each morning: two Start presses per visit (8 total). This is the already-reported dayrunner round-10 UX cost, not a new issue.
- Day 5 · 6 Read/write · Checked App.tsx:179 and D28/D58 to understand the Mac returning Home after reload; the screen itself gives no explanation that the source note is retained. Reopening it confirms that it is. Suggested change belongs in the report as a navigation decision, not a broken-save claim.
