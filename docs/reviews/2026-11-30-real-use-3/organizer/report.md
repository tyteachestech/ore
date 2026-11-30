# Organizer: four days of library reorganization

Used the supplied release Mac app in WebKit over **November 30–December 3, 2026**, then its independent iPhone copy at 390×844 with touch. Created two skills and a collection; renamed, colored, selected an icon, moved and reordered skills; added fourteen authored workshop notes to the six-source seed; filed **twenty sources individually**, filed three together, moved one source between skills, pinned it, changed importance, archived/restored three, inspected all twelve skill pages, saved/reopened a skill note, and deleted a populated skill with both Keep and Archive choices. Tested immediate and mixed-history Undo/Redo, an older toast's out-of-order Undo, reload boundaries, and an injected failed rename. One short review each Mac morning included one real Explain grade. **Two S2 findings reproduced**, below. This is a compressed organizer simulation, not four full ten-minute learning sessions. Course assembly/reordering is explicitly deferred by D79.5. Skipped native iOS simulator/keyboard/shake, sync, missed days, full-goal/bonus laps, exhaustive queue order/new-exercise limits, and visual taste. All writes made by the tester are inside this folder; library changes went through the app. One owned context at a time; all closed, shared services left running.

[Chronological friction log](log.md) · [saved-data audit](audit.json) · [all timings](felt-slow.md) · [Mac final files](final-files.json) · [phone writes](phone-final-files.json)

## Findings, ordered by learner cost

### 1. Undoing one collection rename also undoes a later rename of another collection

**S2 · Mac · reproduced 2/2, with a reload before the second attempt.** The older toast silently removes another organizational change. No source body, exercise, or note was deleted; the overwritten data is the newer collection name.

1. From a fresh Mac page, have two collections containing skills. An untouched seed's **Ty Teaches Tech** and **Craft** can serve; this run used **Work Projects** and **Craft**, made in the earlier journey.
2. Use the first collection's actions → Rename. Rename **Work Projects** to **Workshop Projects** and press Enter.
3. Rename **Craft** to **Writing Craft**, then Enter.
4. While both toasts remain, hover the toast stack to expose them. Press **Undo on the older Work Projects toast**, not ⌘Z.
5. Inspect both sidebar headings and `skills.yaml`.

**Expected:** only Workshop Projects changes back to Work Projects; Writing Craft stays as named. The history contract explicitly says each toast undoes its own step (`history.ts:149`).

**Actual:** both revert: **Work Projects** and **Craft** are saved. The newer toast still says “Renamed collection Craft to Writing Craft,” while that name is already gone. Older Undo completed in **698 ms** and **499 ms**. The later name would need to be entered again; recovery time was not measured. Both repetitions left the original collection names in place.

**Screenshots:** [first](out-of-order-1.png), [repeat](out-of-order-2.png). **File evidence:** `out-of-order-1-before.yaml`, `out-of-order-1-after.yaml`, `out-of-order-2-before.yaml`, `out-of-order-2-after.yaml`. [Bounded reproduction script](out-of-order.cjs).

**Suspected cause:** `apps/desktop/src/list-actions.ts:253–263` saves and restores the whole sidebar layout for each rename; `:285` routes collection rename through that whole-layout operation. `apps/desktop/src/history.ts:151–156` allows a toast to take back an older step without taking back newer ones in history. Thus the older inverse writes the layout from before both renames. Related fixed rows F457/F635 concern stale reads or failed predecessor saves, not this successful out-of-order sequence. The phone shares the action implementation, but this exact failure was **not** reproduced on the phone.

### 2. Leave review ignores an interruption while the rating is saving

**S2 · Mac · two normal-speed occurrences on Days 2 and 3, plus one controlled repeat on Day 4.** Each required an extra Leave press. The rating was saved correctly; no duplicate or lost rating was found.

1. From a fresh Mac page, open Home → Start review, select the due skills, and pass the optional “Did you try it?” prompt with Not yet.
2. Answer an exercise and reveal/check its answer.
3. Press **Good**, then immediately **Leave review** while the rating is still being saved.
4. Wait for that save to finish. For a deterministic repeat, set the supplied hook `window.__ORE_SLOW = { review: 2000 }` before Good; clear it afterward.
5. Observe that the next exercise remains. Press Leave a second time to reach the ending.

**Expected:** an interruption should end the session once its pending rating is saved, or clearly communicate why leaving is unavailable. The visible Leave button should not silently discard the press.

**Actual:** the next exercise stays open. Day 2 remained there beyond five seconds; Day 3 remained after 1.5 seconds and the later inspection. In the controlled repeat, Good and Leave were pressed within **147 ms**, yet Exercise 2 remained after **3 seconds**. The second Leave reached the ending in **847 ms** on Day 2 and **867 ms** on Day 4.

**Screenshots:** [Day 2 still reviewing](d2-current.png), [Day 3](d3-immediate-leave.png), [controlled repeat](d4-leave-slow-repeat.png), [settled ending after the second press](d4-end-settled.png). [Bounded repeat script](leave-repeat.cjs). These test delays are not claims that normal rating writes take two seconds.

**Suspected cause:** `apps/desktop/src/Review.tsx:935` leaves the close button enabled and calls `s.finish()`. `apps/desktop/src/review-session.ts:473` returns immediately when busy and does not remember the request. F515 concerns a dropped rating, and F660 a quick-quiz receipt on closing; neither is this Leave-button path.

## Known rows seen come back

None confirmed in their original reproductions. Earlier reports and F982 onward, including the current unnumbered round-two rows, were checked. No excluded open row is reported as new. The course and reload-history limits below are deliberate behavior, not regressions.

## Where the minutes went

These are measured intervals, not reconstructed human session lengths. Review credit includes time spent using the test tools while the exercise was open. **Measured action intervals overlap adding and review; do not add columns.** Reading and whole-session organizing time were not continuously metered.

| Day | Review credit | Reading | Adding / organizing | Measured action intervals | Lost / recovery |
|---|---:|---|---|---:|---|
| Nov 30 | 21.202 s | Planning passages sampled; not separately timed | 14 notes; two skills; collection; icon/color; twenty individual filings; drags | 44.966 s total; 7.450 s of it Add completion | No confirmed lost change; initial drag helper correction was tester overhead |
| Dec 1 | 12.967 s | Twelve skill pages and skill note; unmeasured | Three-source filing/archive/restore, pin, source move/importance | 13.041 s | One extra Leave press; archive navigation effort unmeasured |
| Dec 2 | 43.801 s | Explain answer and skill note reopening; unmeasured | Delete Keep/Archive, restore, rename/importance, mixed history, failed save | 18.416 s, including 12.514 s grade observation | One extra Leave press; injected rename refusal recovered without losing saved name |
| Dec 3 | 19.972 s | Phone Agents passage and skill page; unmeasured | Course attempt; phone parity; two older-toast Undo checks | 2.954 s | Two later collection renames overwritten; one extra Leave in controlled slow-save repeat |

The real Explain request's bridge time was **11.954 s**, with “Checking your answer…” shown. The sixteen-second pause before the Day 4 ending screenshot let the cart animation finish; Done was available already, so that pause is not counted as a blocked learner wait.

## Daily saved-data checks

Every day's `skills.yaml` and every source's frontmatter are copied in `d1-final.json` through `d4-final.json`, parsed in [audit.json](audit.json). The final snapshot was refreshed after the out-of-order test. The seed's existing reviews are excluded from this run's rating totals.

| Date | Sources / exercises at snapshot | New recorded choice | Next due from the saved review | Credit | Session receipt |
|---|---:|---|---|---:|---|
| Nov 30 | 20 / 8 | Good, 50-percent comparison | Dec 15, 08:00:45 PST | 21,202 ms | 1 review, 1 kept, +18 days |
| Dec 1 | 20 / 12 | Good, hypercorrection | Dec 7, 08:00:42 PST | 12,967 ms | 1 review, 1 kept, +5 days |
| Dec 2 | 20 / 17 | Good, rereading Explain | Dec 20, 08:01:06 PST | 43,801 ms | 1 review, 1 kept, +22 days; Learning gem |
| Dec 3 | 20 / 17 | Good, agent versus workflow | Mar 3, 2027, 08:00:27 PST | 19,972 ms | 1 review, 1 kept, +25 days; Facilitation gem |

- All four rated exercises were due according to their saved `state_before`; every rating landed on the intended simulated date. Each subsequent Mac morning opened at zero minutes. No independent FSRS recomputation or exhaustive due-queue audit was performed.
- The grade proposed **Easy**, while **Good** is recorded, with `codex / gpt-6.2-sol / grade@4` provenance.
- Review credit follows `study.ts:142–145`: `min(elapsed_ms, 180000)` per rating. All four are below the cap. Settled Day 1 and Day 4 endings show zero whole minutes, one memory kept, and +18/+25 days respectively; Home uses `<1` for these sub-minute sessions. Day 2/3 screenshots were still in the entrance animation, so their final displayed receipts are not certified by those images; their saved receipts are checked above.
- Background AI increased exercise files from 8 to 17. No newly drafted exercise was rated; the daily new-exercise limit was not saturated. The initial seed already contains a Nov 30 rating later than the simulated morning, so it cannot serve as a pristine zero-history daily-limit fixture.
- All six original source bodies stayed byte-for-byte unchanged in each day's snapshot. Every day ended with twenty active source files and none archived.
- Delete Keep preserved twenty sources, seventeen exercises and the exact note. It removed the skill from twenty source and seventeen exercise frontmatters; Undo restored all those memberships. Delete Archive archived exactly eight exclusively filed sources; Undo restored them. `audit.json` contains each intermediate count.
- Sequential mixed-history undo/redo returned `skills.yaml` byte-for-byte to its prior state. The separate older-toast failure is not covered by that successful chronological sequence.

## Mac / iPhone comparison and limits

| Action repeated on phone | Result / difference |
|---|---|
| Create skill | Drawer → New skill opens the skill page. Saved and keyboard Undo/Redo worked; creation is a quiet history step, with no toast Undo button. Native shake was not exercised. |
| Rename skill | Tap heading, edit, Return. Toast Undo/Redo and reload persistence worked, as on Mac. |
| Choose color and icon | Same teal and blackboard choices, persisted in `skills.yaml`; keyboard Undo/Redo worked. |
| Skill importance | Phone uses a bottom sheet of checkboxes; Mac uses a menu. Focus persisted and toast Undo/Redo worked. |
| File a source | Phone Reader → Source actions → Skills adds a layer compared with the Mac list's direct skill picker. Source and both of its exercises gained the skill. |
| Source importance | Light saved as P3; quiet history step, exercised by keyboard. |
| Archive and restore | Archive left the reader. Undo/Redo worked. Archive → Select → source → Restore restored it; Undo/Redo worked again. |

The phone's IndexedDB overlays match exactly before/after reload. Final skill: `workshop-design`, **Workshop Craft**, P1, teal, `mc:black_board`. Agents retains `ai` plus `workshop-design`, P3, no archive marker; both associated exercises carry the same skills. [Final phone screen](phone-final-skill.png). The phone seed directory itself is not changed by these browser writes. No phone ratings or AI calls were made. Native sheet gestures, keyboard, home indicator, shake, collection dragging and sync were not certified.

**Unavailable course workflow:** three selected workshop sources offered no Make course action; searching “course” in the palette offered only Ask. [Selection menu](d4-course-actions.png), [palette](d4-course-palette.png). Reading D79.5 established that assembling existing sources into a course and reordering lessons are explicitly deferred. No course was manufactured through the filesystem or CLI. Thus that requested journey could not be completed through the app.

**Reload Undo limit:** prior-day ⌘Z/⇧⌘Z did nothing after reload, while saved names/tags persisted. `history.ts:56–57` intentionally keeps the undo stack only for the window. This is not classified as a new bug. The run exercised the requested reload boundary, not persistence of an undo stack the app does not promise.

## What passed

- Twenty individual source filings and their immediate Undo/Redo reached canonical frontmatter.
- Three-source batch filing, archive and restore, with Undo/Redo, kept the correct sources.
- Pinning, source importance and moving Agents between skills preserved its body and propagated tags to both exercises.
- New skills, collection creation/rename, icon/color, paced cross-collection dragging and within-collection reordering saved.
- All twelve skill pages opened; empty states and populated note/source/question/stat sections remained accessible.
- Skill note survived deletion, Undo and later-day reopening.
- Delete Keep and Archive honored the dialog's stated source/exercise consequences.
- Chronological mixed-history Undo/Redo across screens returned exact saved YAML.
- Failed skill rename displayed the injected error and kept the saved name.
- Four review ratings and receipts used the simulated dates and respected the human choice.
- Phone's tested organization changes and exercise tags survived reload.
- Owned browser contexts closed; no product file, shared findings row, real library or installed app was changed by this tester.

## Felt slow

Every captured action interval is listed below, slowest first, including fast controls for comparison. These use host `performance.now()` and include automation overhead; completion above 100 ms alone does not prove missing feedback. Some checks finish at the optimistic UI update; the file snapshots separately establish persistence. The grade observation includes a small tool gap. Selector timeouts, the terminal's long-input limit, deliberate screenshot settling pauses, and unmetered navigation are excluded.

| Day | Action / checked result | ms |
|---|---|---:|
| 3 | Explain grading (includes tool gap) | 12,514 |
| 2 | Redo restore three | 964 |
| 2 | File three sources under Workshop Craft | 953 |
| 2 | Archive three sources | 952 |
| 2 | Restore three sources | 885 |
| 1 | Add workshop 9 | 879 |
| 1 | Add workshop 12 | 867 |
| 4 | Leave after slow rating settled | 867 |
| 1 | Undo add workshop 13 | 866 |
| 2 | Redo batch filing | 864 |
| 2 | Undo batch filing | 863 |
| 1 | Add workshop 2 | 849 |
| 1 | Add workshop 13 | 849 |
| 2 | Second Leave review | 847 |
| 1 | Undo new skill | 846 |
| 1 | Add workshop 3 | 846 |
| 1 | Redo new skill | 799 |
| 2 | Undo restore three | 795 |
| 1 | File Workshop 04: Show one worked example under Facilitation | 750 |
| 2 | Undo archive three sources | 733 |
| 2 | Redo archive three sources | 733 |
| 3 | Delete Facilitation keep sources | 727 |
| 1 | File Workshop 01: Define the learner outcome under Facilitation | 723 |
| 1 | File Workshop 05: Explain the first decision under Facilitation | 711 |
| 3 | Undo rename Facilitation | 703 |
| 4 | Older collection toast Undo 1 | 698 |
| 3 | Mixed history Meta+z | 687 |
| 1 | Undo add workshop 5 | 660 |
| 1 | File The Story Spine under Facilitation | 652 |
| 3 | Redo delete skill with exclusive sources archived | 632 |
| 1 | File Workshop 07: Compare two attempts under Facilitation | 622 |
| 1 | File Workshop 09: Name a useful cue under Facilitation | 618 |
| 1 | File Workshop 10: Plan a real use under Facilitation | 617 |
| 1 | Undo filing The Testing Effect: Why Retrieval Beats Rereading | 600 |
| 1 | File Workshop 06: Give a short practice task under Facilitation | 590 |
| 1 | File Notes on spaced repetition scheduling (FSRS) under Facilitation | 586 |
| 1 | File Workshop 03: Invite a prediction under Facilitation | 583 |
| 1 | File Workshop 08: Ask for a reason under Facilitation | 579 |
| 2 | Undo source importance Light | 566 |
| 1 | Undo add workshop 7 | 564 |
| 1 | File Workshop 02: Start with a concrete problem under Facilitation | 557 |
| 1 | File Workshop 13: Space the next practice under Facilitation | 553 |
| 1 | File Workshop 12: Give specific feedback under Facilitation | 551 |
| 1 | File Workshop 11: Notice a misconception under Facilitation | 551 |
| 2 | Redo source importance Light | 549 |
| 2 | Undo move Agents into Workshop Craft | 535 |
| 3 | Redo rename Facilitation | 523 |
| 2 | Redo move Agents into Workshop Craft | 510 |
| 4 | Older collection toast Undo 2 | 499 |
| 1 | Redo add workshop 10 | 464 |
| 1 | Undo add workshop 10 | 431 |
| 3 | Undo delete skill with exclusive sources archived | 423 |
| 1 | Undo add workshop 9 | 404 |
| 1 | Undo add workshop 11 | 403 |
| 3 | Mixed history Meta+z | 399 |
| 1 | Undo add workshop 1 | 397 |
| 3 | Undo skill importance Focus | 397 |
| 3 | Redo skill importance Focus | 397 |
| 1 | Redo filing Workshop 06: Give a short practice task | 394 |
| 1 | File Building Effective Agents under Facilitation | 393 |
| 2 | Redo remove Agents from AI | 379 |
| 1 | Add workshop 6 | 374 |
| 1 | File Lecture 4 the testing effect under Facilitation | 374 |
| 1 | Add workshop 1 | 373 |
| 1 | File The Testing Effect: Why Retrieval Beats Rereading under Facilitation | 373 |
| 2 | Redo pin Agents | 367 |
| 1 | Add workshop 4 | 366 |
| 3 | Mixed history Meta+Shift+z | 366 |
| 1 | Redo add workshop 3 | 363 |
| 3 | Mixed history Meta+Shift+z | 363 |
| 1 | Undo filing Workshop 04: Show one worked example | 356 |
| 1 | Add workshop 11 | 349 |
| 1 | Add workshop 14 | 343 |
| 1 | Add workshop 10 | 341 |
| 1 | Redo add workshop 1 | 339 |
| 1 | Add workshop 8 | 339 |
| 1 | Add workshop 7 | 338 |
| 1 | Add workshop 5 | 337 |
| 2 | Undo remove Agents from AI | 336 |
| 1 | Redo filing Workshop 09: Name a useful cue | 332 |
| 1 | Redo add workshop 7 | 331 |
| 1 | Redo new Workshops collection and Facilitation | 330 |
| 1 | Redo filing The Testing Effect: Why Retrieval Beats Rereading | 330 |
| 1 | Redo add workshop 13 | 328 |
| 1 | File A very long title about the neuroscience of habit formation and why cue-routine-reward loops are harder to break than to build under Facilitation | 328 |
| 1 | Redo successful skill drag | 317 |
| 1 | Create Workshop Design | 308 |
| 1 | Undo new Workshops collection and Facilitation | 299 |
| 1 | Undo add workshop 3 | 299 |
| 2 | Undo pin Agents | 299 |
| 1 | Undo add workshop 2 | 297 |
| 1 | Choose teal | 295 |
| 1 | Undo filing Workshop 11: Notice a misconception | 295 |
| 1 | Redo add workshop 9 | 289 |
| 1 | Undo filing workshop 14 | 289 |
| 1 | Undo filing Notes on spaced repetition scheduling (FSRS) | 287 |
| 3 | Reload next morning | 285 |
| 1 | Redo add workshop 5 | 282 |
| 1 | Redo filing Lecture 4 the testing effect | 271 |
| 1 | Undo successful skill drag | 268 |
| 1 | Undo rename Workshop Craft | 267 |
| 1 | Undo filing Workshop 07: Compare two attempts | 266 |
| 1 | Redo add workshop 2 | 265 |
| 1 | Undo add workshop 8 | 265 |
| 1 | Undo filing Workshop 05: Explain the first decision | 264 |
| 1 | Undo filing Workshop 09: Name a useful cue | 263 |
| 1 | Undo filing Workshop 06: Give a short practice task | 263 |
| 1 | Redo filing Workshop 04: Show one worked example | 263 |
| 1 | Redo rename Workshop Craft | 262 |
| 1 | Undo filing The Story Spine | 259 |
| 1 | Redo add workshop 11 | 258 |
| 1 | Undo filing Workshop 01: Define the learner outcome | 257 |
| 1 | Redo filing Workshop 05: Explain the first decision | 256 |
| 1 | Undo skill drag between collections | 241 |
| 1 | Undo collection rename | 238 |
| 1 | Undo add workshop 12 | 236 |
| 1 | Undo filing A very long title about the neuroscience of habit formation and why cue-routine-reward loops are harder to break than to build | 234 |
| 1 | Redo filing Workshop 01: Define the learner outcome | 234 |
| 1 | Undo black board icon | 233 |
| 1 | Undo filing Lecture 4 the testing effect | 233 |
| 1 | Redo filing Workshop 08: Ask for a reason | 233 |
| 1 | Redo filing Notes on spaced repetition scheduling (FSRS) | 233 |
| 1 | Redo filing The Story Spine | 233 |
| 1 | Redo reorder skills | 233 |
| 1 | Undo add workshop 4 | 232 |
| 1 | Undo add workshop 6 | 232 |
| 1 | Redo add workshop 6 | 232 |
| 1 | Undo add workshop 14 | 232 |
| 1 | Redo add workshop 14 | 232 |
| 1 | Redo filing A very long title about the neuroscience of habit formation and why cue-routine-reward loops are harder to break than to build | 232 |
| 1 | Redo filing Workshop 13: Space the next practice | 232 |
| 1 | Redo filing Workshop 12: Give specific feedback | 232 |
| 1 | Redo filing Workshop 11: Notice a misconception | 232 |
| 1 | Redo filing Workshop 03: Invite a prediction | 232 |
| 4 | Phone reload | 232 |
| 1 | Redo skill drag between collections | 231 |
| 1 | Redo add workshop 4 | 231 |
| 1 | Undo filing Workshop 10: Plan a real use | 231 |
| 1 | Redo filing Workshop 10: Plan a real use | 231 |
| 1 | Redo filing Workshop 02: Start with a concrete problem | 231 |
| 1 | Redo add workshop 8 | 230 |
| 1 | Undo filing Building Effective Agents | 230 |
| 1 | Undo filing Workshop 13: Space the next practice | 230 |
| 1 | Undo filing Workshop 02: Start with a concrete problem | 230 |
| 1 | Redo teal | 229 |
| 1 | Redo black board icon | 229 |
| 1 | Redo filing Building Effective Agents | 229 |
| 1 | Undo filing Workshop 08: Ask for a reason | 229 |
| 1 | Undo teal | 228 |
| 1 | Redo collection rename | 228 |
| 1 | Undo filing Workshop 12: Give specific feedback | 228 |
| 1 | Redo filing Workshop 07: Compare two attempts | 228 |
| 1 | Redo add workshop 12 | 227 |
| 1 | Undo filing Workshop 03: Invite a prediction | 227 |
| 1 | Redo filing workshop 14 | 225 |
| 1 | Undo reorder skills | 221 |
| 4 | Reload next morning | 217 |
| 1 | Drag Workshop Craft to Work Projects | 188 |
| 1 | Rate Good | 172 |
| 2 | Reload next morning | 150 |
| 4 | Phone create Workshop Design | 97 |
| 4 | Phone choose teal | 94 |
| 2 | Open skill Workshop Craft | 76 |
| 4 | Phone rename skill | 73 |
| 2 | Open skill Self-Regulation & Motivation | 68 |
| 2 | Open skill AI | 67 |
| 2 | Open skill Creator Business | 65 |
| 2 | Open skill Teaching | 65 |
| 2 | Open skill Focus & Attention | 60 |
| 2 | Open skill Storytelling & Writing | 59 |
| 4 | Phone source importance Light | 59 |
| 2 | Open skill Distributed Systems and Consensus Protocols for Very Large Clusters | 58 |
| 2 | Check hypercorrection answer | 55 |
| 2 | Open skill Facilitation | 54 |
| 2 | Open skill Habits | 51 |
| 2 | Open skill Learning | 49 |
| 4 | Phone file Agents into Workshop Craft | 48 |
| 2 | Open skill Creativity | 34 |
| 4 | Phone restore source | 31 |
| 4 | Phone archive source | 23 |
| 4 | Phone skill importance Focus | 16 |
