# Organizer friction log

Four consecutive simulated days, November 30–December 3, 2026. Organization follows the short review and its end screen; the daily-session document calls this “Any time,” not a separate numbered learning step. Bulk “completed” times mean saved writes settled, not that the list was blocked for that whole interval.

- Day 1 — Any time, after 5. Close — Organize — D1 Archive 50 completed in 5529 ms; selection 50 → 0.
- Day 1 — Any time, after 5. Close — Organize — D1 Undo archive 50 completed in 6629 ms; selection 0 → 0.
- Day 1 — Any time, after 5. Close — Organize — D1 Redo archive 50 completed in 6582 ms; selection 0 → 0.
- Day 1 — Any time, after 5. Close — Organize — D1 Restore 50 completed in 5939 ms; selection 50 → 0.
- Day 1 — Any time, after 5. Close — Organize — D1 Undo restore 50 completed in 5328 ms; selection 0 → 0.
- Day 1 — Any time, after 5. Close — Organize — D1 Redo restore 50 completed in 5817 ms; selection 0 → 0.
- Day 1 — Any time, after 5. Close — Organize — No sort control, bulk Pin/Importance/Rename, or permanent Delete source appeared in the list/menu. Read App.tsx and D74/D79 to distinguish unsupported actions from broken controls; the archive is the provided removal path.
- Day 2 — Any time, after 5. Close — Organize — D2 Redo one importance completed in 1082 ms; selection 0 → 0.
- Day 2 — Any time, after 5. Close — Organize — D2 One unpin completed in 1071 ms; selection 0 → 0.
- Day 2 — Any time, after 5. Close — Organize — D2 File 50 Learning completed in 11319 ms; selection 50 → 0.
- Day 2 — Any time, after 5. Close — Organize — D2 Undo file 50 Learning completed in 11857 ms; selection 0 → 0.
- Day 2 — Any time, after 5. Close — Organize — D2 Redo file 50 Learning completed in 10811 ms; selection 0 → 0.
- Day 2 — Any time, after 5. Close — Organize — D2 File 50 Teaching completed in 11838 ms; selection 50 → 0.
- Day 2 — Any time, after 5. Close — Organize — D2 Undo file 50 Teaching completed in 12861 ms; selection 0 → 0.
- Day 2 — Any time, after 5. Close — Organize — D2 Redo file 50 Teaching completed in 11379 ms; selection 0 → 0.
- Day 2 — Any time, after 5. Close — Organize — Filing the same fifty under a second skill required selecting all fifty again (2 selection presses plus Skills). The first filing cleared the pick.
- Day 2 — Any time, after 5. Close — Organize — D2 Move 50 Done completed in 10723 ms; selection 50 → 0.
- Day 2 — Any time, after 5. Close — Organize — D2 Undo move 50 Done completed in 10425 ms; selection 0 → 0.
- Day 2 — Any time, after 5. Close — Organize — D2 Redo move 50 Done completed in 10812 ms; selection 0 → 0.
- Day 2 — Any time, after 5. Close — Organize — Undo unpin 1 failed: saved pinned_at without milliseconds rejected by pin --at. The row remained unpinned; app-created pin/undo passed.
- Day 2 — Any time, after 5. Close — Organize — Undo unpin 2 failed: saved pinned_at without milliseconds rejected by pin --at. The row remained unpinned; app-created pin/undo passed.
- Day 3 — Any time, after 5. Close — Organize — Older move toast Undo 1: later collection rename expected Life Shelf 1, saved Daily Life 1.
- Day 3 — Any time, after 5. Close — Organize — Older move toast Undo 2: later collection rename expected Life Shelf 2, saved Daily Life 1.
- Day 3 — Any time, after 5. Close — Organize — drag The complete guide to the subjunctive (with examples, pitfalls, and a worked case study from a real project) onto AI: 1021 ms, skills spanish → spanish. Pointer hit ai.
- Day 3 — Any time, after 5. Close — Organize — drag A beginner's guide to worked examples onto AI: 1002 ms, skills learning → learning. Pointer hit ai.
- Day 3 — 6. Read — Course introduction transcript opened, but the embedded video said the app player could not start and offered YouTube. Browser-shell limitation not yet separated from a product failure.
- Day 3 — Any time, after 5. Close — Organize — D3 File course Workshop completed in 3516 ms; selection 0 → 0.
- Day 3 — Any time, after 5. Close — Organize — D3 Undo course filing completed in 3296 ms; selection 0 → 0.
- Day 3 — Any time, after 5. Close — Organize — D3 Redo course filing completed in 3106 ms; selection 0 → 0.
- Day 4 — Any time, after 5. Close — Organize — D4 Archive 50 fails on 21 completed in 8938 ms; selection 50 → 0.
- Day 4 — Any time, after 5. Close — Organize — D4 Archive 50 after failed write completed in 11210 ms; selection 50 → 0.
- Day 4 — Any time, after 5. Close — Organize — D4 Undo archive 50 for queue check completed in 12437 ms; selection 0 → 0.
- Day 4 — Any time, after 5. Close — Organize — Archived fifty sources to reduce what comes back. All 22 eligible exercises from them stayed in the 171-entry review queue before, during and after Archive. Read items.ts:386 to learn this is intentional; Archive should say that its exercises keep reviewing.
- Day 4 — Any time, after 5. Close — Organize — The same subjunctive source filed under AI in 991 ms when title search reduced the list to one row. Undo/Redo passed. Long-list drag failure is specific to the scrolled list, not permission to file it.
- Day 4 — Any time, after 5. Close — Organize — D4 Remove Learning from 50 completed in 11947 ms; selection 50 → 0.
- Day 4 — Any time, after 5. Close — Organize — D4 Undo remove Learning 50 completed in 11255 ms; selection 0 → 0.
- Day 4 — Any time, after 5. Close — Organize — D4 Redo remove Learning 50 completed in 11922 ms; selection 0 → 0.
- Day 4 — Any time, after 5. Close — Organize — D4 Restore Learning assignments completed in 12792 ms; selection 0 → 0.

- Day 1 — Any time, after 5. Close — Archiving fifty moved list scrollTop from 3223 to 6; Undo returned it to 3544, not the prior 3223. Restore also moved 3223 to 6. See bulk.jsonl for intermediate positions.
- Day 2 — Any time, after 5. Close — Moving fifty to Done moved scrollTop 3221 to 6; Undo returned to 3542. Filing under either skill kept scroll near 3221–3223 but cleared all fifty selections.
- Day 4 — Any time, after 5. Close — Removing Learning from fifty moved scrollTop 3221 to 6; Undo returned to 3542. Restoring all assignments was verified against pre-action files.
- Day 3 — Any time, after 5. Close — Creating Workshop took 1,037 ms to the observed completion; this interval was recorded in timings.jsonl.
- Day 3 — 6. Read, adding material — Dropping the Markdown file through the supplied shell event took 1,094 ms until the source appeared. Native Finder drag delivery was not tested.
- Day 3 — 6. Read, adding material — The course showed “Reading the course…”; the request-to-final-lesson creation span was at least 36.545 s. Exact UI completion time was not captured.
