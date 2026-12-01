# regress4 — round 11, December 1–3 simulated days

## Coverage

I used the Mac release build in WebKit and the 390 × 844 touch-enabled phone build across three consecutive simulated days, reviewing before returning to reading, a saved try, source notes and diagrams. A fourth Mac return completed the diagram-name keyboard check without committing a rating. I replayed F1103–F1111 and concentrated on nearby answer notation, concurrent diagram changes, retrying refused batch changes, interrupted navigation and multipart playback. Four grouped failures below reproduced twice: two saved-diagram losses, incorrect positive answer suggestions, and loss of Undo after merging. I read the required agreements, daily-session document, known findings through F1111 and prior-round reports before testing. This was compressed regression use, not three full 10–60-minute learning sessions. Native app lifecycle, native iPhone text-selection handles, sync, missed days, goal/bonus laps, new-exercise limits, phone multipart playback, and tutor/reader AI workflows were not certified. No tracked repository files changed; all artifacts are in this folder, and library changes went through the app.

## Findings

### 1. F1107 neighbour: resizing a shape discards its colour saved in another window

**S1 — Mac. Reproduced 2/2.** Saved diagram content is overwritten, while the app explicitly says it was preserved. This is an incomplete F1107 fix; the original independent-additions case passes.

1. From a fresh Mac page, open **The Testing Effect: Why Retrieval Beats Rereading** and its Source note. Insert a diagram using `/diagram`, then Type a map: `Recall -> Feedback` and `Feedback -> Memory`. Save and close it.
2. Open that same saved diagram in two pages/windows, A and B, using the same library. Both must start from the same revision.
3. In A, select Recall, open Style, set its stroke to red (`#e03131`), and wait for the automatic save to finish.
4. In B, resize Recall using its bottom-right handle. Wait for its automatic save and the merge notification.
5. Reopen the saved diagram. Repeat from both windows with blue (`#1971c2`) and another resize.

**Happened:** Recall became wider, but the saved red/blue stroke reverted to the default. The file contained red before the first resize and no `strokeColor` afterward; widths changed 160 → 214. The second run changed 214 → 270 and again removed the saved blue. Both showed “This diagram changed elsewhere while it was open here. Both sets of changes are kept.”

**Expected:** Preserve independent changes to the same shape: its new size and its saved colour. If two edits genuinely conflict, disclose that conflict instead of claiming both survived.

**Evidence:** [first](d2-color-resize-1.png), [repeat](d2-color-resize-2.png), [saved shape values](concurrent-properties.json). These screenshots show the default-colour resized shape and the preservation claim; the JSON records the prior colours.

**Suspected cause:** `apps/desktop/src/draw/model.ts:1407–1416`: `merge3` selects a whole locally changed shape over the remote shape, rather than merging independently changed properties. `apps/desktop/src/Diagram.tsx:146–153` then announces preservation unconditionally.

**Suggested fix:** Merge independent properties against the common base, preserving both colour and geometry. For competing changes to the same property, retain recoverable alternatives or show a conflict choice before claiming success.

### 2. F1107 neighbour: renaming a diagram leaves the other window saving into an unlinked file

**S1 — Mac. Reproduced 2/2.** The second window's work is still on disk, but disappears from the drawing the note opens; it is not recoverable through that note's normal diagram control.

1. From a fresh page, open a source note with a saved diagram named `concurrent-map`. Open that diagram in a second page/window before either edits it.
2. In A, rename the diagram to `concurrent-renamed-1` with Enter and wait for the rename to finish.
3. In B, still showing the old name, select Recall and move it right. Wait for its automatic save.
4. Close and reopen the diagram from the source note. Inspect the linked drawing, then the diagram files read-only.
5. Repeat with both windows opening `concurrent-renamed-1`, renaming in A to `concurrent-renamed-2`, then moving Recall in B.

**Happened:** B claimed both sets of changes were kept. Its move saved into a recreated old-name file. The source note linked only the new-name file, where Recall had not moved. On both runs the visible linked drawing retained x=0; the unlinked file held x=20. There were two old-name orphan files after the repeats.

**Expected:** B's edit should follow the rename and remain reachable from the source note, or saving should stop with an actionable explanation that the drawing moved.

**Evidence:** [first](d2-rename-conflict-1.png), [repeat](d2-rename-conflict-2.png), [reopened linked drawing](d2-final-linked-map.png), [file/link audit](rename-files.json). The audit was captured before the final Day 4 keyboard tests renamed the linked diagram again.

**Suspected cause:** `packages/core/src/diagrams.ts:85` correctly rejects the stale revision. However, `apps/desktop/src/Diagram.tsx:144–150` interprets the missing old-name scene as a reason to write the local scene there again. Its existing `linked.current` state prevents linking that recreated file at lines 159–165.

**Suggested fix:** Distinguish a renamed/deleted existing drawing from a new drawing. Follow a stable diagram identity or stop the stale save with a recoverable rename conflict; do not silently recreate an unlinked file and report that both edits survived.

### 3. F1105 incomplete: the answer matcher still rewards different units, formulas and code

**S2 — Mac and iPhone. Each listed failure reproduced 2/2 on the tested device.** The original five F1105 spellings no longer received a positive local match, but nearby wrong answers did. This was the most recurrent learning interruption: the highlighted rating contradicted the answer immediately above it.

1. From a fresh page, start review on a **Fact** exercise. Reveal its answer, choose Edit exercise, and save one of the question/answer pairs below. On iPhone, Edit exercise is under Exercise actions.
2. Leave review and restart it so the edited Fact is the question on screen.
3. Enter the differing answer below, choose Sure, and Check answer.
4. Observe the suggested rating alongside the saved answer. Repeat without accepting the incorrect suggestion. Restore the original question and answer through Edit exercise afterward.

| Question/context | Saved answer | Typed answer | Observed suggestion and repetition |
| --- | --- | --- | --- |
| Exact notation; case-sensitive unit | `5 kW` | `5 KW` | Mac Good, 2/2 |
| Exact notation; seconds versus siemens | `5 s` | `5 S` | Mac Hard, 2/2; phone Hard, 2/2 |
| Exact chemical notation; cobalt versus carbon monoxide | `Co` | `CO` | Mac Good, 2/2; phone Hard, 2/2 |
| Exact chemical notation; ion versus neutral atom | `Na+` | `Na` | Mac Good then Hard, 2/2; phone Hard, 2/2 |
| Exact code identifier, supplied in backticks | `foo_bar` | `foo bar` | Mac Good, 2/2; phone Hard, 2/2 |
| “What is the ordered pair?” | `-5, 3` | `5, -3` | Phone Good, 2/2; this particular pair was not independently replayed on Mac |

**Happened:** These differences were accepted locally. Hard in the repeated-edit sequence reflects an already-used second try, not a correct rejection: the shared rating logic treats a local match on a second try as Hard. The clean phone ordered-pair exercise suggested Good twice. No incorrect suggested rating was committed; the six completed daily ratings used restored original exercises.

**Expected:** Never positively match a different identifier, charge, chemical symbol, case-sensitive unit or placement of a negative sign. A learner can still choose their own rating when equivalence is uncertain.

**Evidence:** [Mac cobalt](d1-cobalt-wrong.png), [repeat](d1-cobalt-repeat.png); [Mac code](d1-code-underscore.png), [repeat](d1-code-underscore-repeat.png); [unit](d1-seconds-siemens.png), [repeat](d1-seconds-siemens-repeat.png); [kilowatt](d1-kilowatt-wrong.png), [repeat](d1-kw-repeat.png); [ion](d1-ion-charge.png), [repeat](d1-ion-repeat.png). Phone examples: [cobalt](phone-d1-cobalt.png), [repeat](phone-d1-cobalt-repeat.png); [code](phone-d1-code.png), [repeat](phone-d1-code-repeat.png); [unit](phone-d1-unit.png), [repeat](phone-d1-unit-repeat.png); [ion](phone-d1-ion.png), [repeat](phone-d1-ion-repeat.png); [ordered pair](phone-d3-sign-position.png), [repeat](phone-d3-sign-position-repeat.png). Compact results: [Mac](answer-checks.json), [phone](phone-answer-checks.json); the later ordered-pair trials are in [log.md](log.md).

**Suspected cause:** `apps/desktop/src/fact-check.ts:22` counts negative numbers without associating each sign with its value; line 26 protects only two-letter units starting m/M; lines 35, 49 and 52 miss chemical charge/case and remove underscores even from code. `apps/desktop/src/Review.tsx:524` converts these local matches into positive suggestions.

**Suggested fix:** Compare signed numeric tokens in position, preserve the case and charge of technical notation, and compare code identifiers without dropping underscores. Keep ordinary prose tolerance separate so this does not remove the existing support for answers in the learner's own words.

### 4. F1108/F1017 neighbour: a successful concurrent merge erases Undo for the change just made

**S2 — Mac. Reproduced 2/2.** Original Duplicate → Done → reopen → Undo passes. This is the adjacent merge path, not a recurrence of that exact duplicate path.

1. From a fresh Mac page, open a saved source-note diagram in A and B.
2. In A add a box and let it save. In B add an ellipse while still editing the earlier revision.
3. Wait for B's merge notification. Both shapes appear.
4. Press ⌘Z in B, or inspect Undo. Repeat with another independently added box and ellipse after reopening both windows on the current revision.

**Happened:** Undo was disabled and ⌘Z did nothing. Both runs retained the unwanted local ellipse: non-text shape counts were 5 → 7 and 7 → 9, unchanged by ⌘Z. The learner must manually find and delete their change even though it was just made in this session.

**Expected:** Undo B's latest addition while keeping A's saved box. A successful merge should not silently remove the learner's ability to reverse their own action.

**Evidence:** [first](d2-concurrent-add-1.png), [repeat](d2-concurrent-add-2.png), [scene counts and Undo state](concurrent-adds.json). The intermediate A snapshots in that JSON precede the 1-second save debounce; final merged/after-Undo counts are the authoritative observations.

**Suspected cause:** `apps/desktop/src/Diagram.tsx:151–152,335` remounts the drawing editor after merging. `apps/desktop/src/draw/Editor.tsx:195–196` restores history only if the complete drawing still matches, so the remote addition invalidates all local Undo steps.

**Suggested fix:** Rebase the local undoable change onto the merged drawing, keeping remote changes intact when the learner undoes. At minimum, preserve an explicit recoverable local action instead of silently clearing all history.

## UX misses

- **Review, numeric equivalents on both devices:** `1,000` and `1e3` for `1000` reached manual rating without a positive suggestion. This is safe and consistent with strict matching, but asks the learner to resolve ordinary numeric equivalence. Consider recognizing unambiguous numeric formats when the exercise tests value rather than notation. Each format was tried once per device; this is an optional UX improvement, not a reproduced correctness finding.
- **Diagram conflict notification:** The learner cannot tell which edits were kept or recover the missing edit from “Both sets of changes are kept.” This is part of findings 1–2, not an additional bug. Show an accurate result and provide a recoverable conflicting version when preservation is incomplete.

## Known rows and round-10 verdicts

| Row | Observed result |
| --- | --- |
| F1103 | Held twice on Mac live feed posts: fresh selection → Esc returned Not saved, and leaving eventually removed both preview directories. Held twice on phone using a two-post CORS-enabled fixture; phone selection was driven with browser mouse selection plus hardware Escape, not native touch handles. Phone preview deletion was not audited in IndexedDB before closing the context. |
| F1104 / F1099 | Mac Forge and saved-try reloads restored the intended page. Phone Forge and try reloads held; its saved try also returned on the next simulated day. Mac OS quit/relaunch was not tested. |
| F1105 | Original sign/operator/ms cases did not falsely suggest a positive rating. The broader defect remains for the neighbouring forms in finding 3; do not assign an F-new name to this known answer-matching family. |
| F1106 | Held 2/2 on Mac with `grade: ETIMEDOUT`: showed the answer for self-rating, without a suggested rating or spending a second try. Phone has no AI grader in this setup. |
| F1107 | Separate additions survived 2/2; separate-node movement and deletion plus label editing also survived the controlled checks. Same-shape colour/size and filename-rename neighbours failed, findings 1–2. |
| F1108 / F1017 | Duplicate → Done → reopen → Undo held 2/2 with native randomness. Undo after a concurrent merge failed 2/2, finding 4. |
| F1109 | Name cancellation → R and Escape held 2/2. Committed name → wait for save/focus → R and Escape held 2/2 on the Day 4 return (203/173 ms to Box selection). Immediate keys while a rename is still pending were not certified. |
| F1110 | Mac two-file audiobook naturally reached 0:24 / 0:24 twice. Play returned to 0:00 / 0:24 and resumed twice, in 65/81 ms. Phone multipart playback was not tested; its seed lacked this attachment and it cannot add the Mac attachment here. |
| F1111 | Failed Mark done retained all three Mac picks twice and both phone picks twice. Clearing the phone failure and retrying succeeded; Undo restored both sources. |

The phone exposes diagram viewing rather than Mac diagram editing (D235), so concurrent editor, duplicate and name-field checks were Mac-only. No other excluded/open row was reported as new.

## What passed

- Each completed day on each device added exactly one chosen Good rating and one memory kept; original wording was restored before rating.
- Due dates advanced from the simulated dates, rather than the host's date: December 7, 18 and 11 for the three reviewed exercises on both devices.
- Mac real semantic answer checking completed with visible “Reading your answer” feedback in 7,359 ms and stored the Codex model/prompt provenance.
- Refused grading remained recoverable through self-rating; refused batch writes kept the selection ready to retry.
- Forge/try interruption recovery retained the saved plan in the checked routes.
- Cancelling a fresh feed highlight returned the preview to Not saved; Mac cleanup was verified after it completed.
- Independent diagram additions, separate-node edits, duplicate Undo and settled-name keyboard handoff worked in the checked cases.
- Multipart Mac audio showed the complete duration and restarted at the beginning after a natural end, twice.

## Saved-state and timing audit

[mac-audit.json](mac-audit.json) comes from this tester's Markdown/JSONL library files. [phone-audit.json](phone-audit.json) comes from a read-only IndexedDB transaction over the phone's canonical files; its on-disk seed does not contain in-page changes. The records below isolate ratings added by this run. The Mac seed also already contained a December 1 03:33 local historical rating without elapsed time; it is not counted as an action in this run. The records show:

| Day | Exercise | Mac recorded review time | Phone recorded review time | Next due, both devices | End receipt, both devices |
| --- | --- | ---: | ---: | --- | --- |
| Dec 1 | Hypercorrection | 334 ms | 561 ms | Dec 7 | 1 reviewed, 1 kept, 1 rescued, +5 days |
| Dec 2 | Delayed retrieval advantage | 7,147 ms | 21,348 ms | Dec 18 | 1 reviewed, 1 kept, 1 rescued, +19 days |
| Dec 3 | Five agent workflow patterns | 28,256 ms | 513 ms | Dec 11 | 1 reviewed, 1 kept, 0 rescued, +9 days |

The short end rings are consistent with less than one minute of committed review time. `apps/desktop/src/review-session.ts:426–453` excludes hidden/reader time, and lines 667–668 accumulate rated time with the per-exercise cap. Repeated edit/restart probes are not all counted as committed review time; do not confuse these values with the duration of the test run. The final Mac Day 4 return added no rating. No full missed-day, daily-new-limit or bonus-lap claim is made.

## Where the minutes went

The review column is recorded by Ore. Waiting is the sum of sampled action-to-result measurements, including successful checks and UI navigation; it overlaps review/reading and is **not** a separate additive wall-clock total. Whole-session reading, adding and lost-time timers were not captured, so they are explicitly unmeasured rather than estimated.

| Day/device | Review minutes recorded | Reading | Adding | Sampled waiting | Lost work/time |
| --- | ---: | --- | --- | ---: | --- |
| Dec 1 Mac | 0.0056 | Source note, Forge/try; unmeasured | No source import | 3.698 s | Repeated wrong positive suggestions; minutes unmeasured |
| Dec 1 phone | 0.0094 | Forge/try; unmeasured | No source import | 5.074 s | Same answer-matching interruptions; minutes unmeasured |
| Dec 2 Mac | 0.1191 | Diagram work and source list; unmeasured | Diagram additions; unmeasured | 0.683 s | 2 colour edits overwritten, 2 moves stranded, 2 Undo failures; minutes unmeasured |
| Dec 2 phone | 0.3558 | Saved try, source list, two feed previews; unmeasured | Fixture feed; total unmeasured | 0.142 s | No confirmed data loss; live feed unavailable in harness |
| Dec 3 Mac | 0.4709 | Feed posts and two full 24-second audio endings; other reading unmeasured | Recording import 1.323 s; multipart attachment 1.316 s to usable result; background completion not timed | 13.384 s | No confirmed loss |
| Dec 3 phone | 0.0086 | Not timed | None | 0.458 s | Two wrong ordered-pair suggestions; minutes unmeasured |
| Dec 4 Mac, follow-up only | 0 | Diagram-name replay; unmeasured | None | 0.376 s | No confirmed loss; no completed review |

## Felt slow

The slowest measured action was the real Mac answer check at **7.359 seconds**, with visible feedback. Recording import and multipart attachment took **1.323 / 1.316 seconds** to their usable result. Review entry and leaving after a rating took **910 / 938 ms**. Several phone local checks measured **372–397 ms**, including Playwright touch dispatch; these measurements alone do not prove an app-only delay or a 100 ms interval without feedback. I did not establish a repeated blank wait over one second.

Every recorded action timing, including the subsecond controls, is listed slowest-first in [waits.md](waits.md). The early temperature and first ms/Ms measurements captured feedback rather than full completion and are identified in the log. All clocks used for action measurements were monotonic `performance.now()`; simulated calendar dates were moved only forward with `page.clock.setSystemTime`.

| ms | Measured action and result |
| ---: | --- |
| 7359 | Day 3 / Review: real answer check to rating — 7359 ms. |
| 1323 | Day 3 / Adding: short spoken recording import — 1323 ms. |
| 1316 | Day 3 / Adding: attach multipart audiobook — 1316 ms. |
| 938 | Day 1 / Review → Close: rate restored exercise Good and leave — 938 ms. |
| 910 | Day 1 / Review: chooser Start to question — 910 ms. |
| 819 | Day 3 / Read: open sqlite-utils post — 819 ms. |
| 813 | Day 3 / Adding: Follow to feed posts — 813 ms. |
| 808 | Day 3 / Read: F1103 cancel feed highlight trial 1 — 808 ms. |
| 800 | Day 3 / Read: F1103 cancel second post — 800 ms. |
| 397 | Phone Day 1 / Review: phone-d1-unit, "5 S" → Hard, 397 ms; answer shown |
| 394 | Phone Day 1 / Review: phone-d1-unit-repeat, "5 S" → Hard, 394 ms; answer shown |
| 385 | Phone Day 1 / Review: phone-d1-operators, "x * y" → , 385 ms; answer shown |
| 385 | Phone Day 1 / Review: phone-d1-cobalt-repeat, "CO" → Hard, 385 ms; answer shown |
| 383 | Phone Day 1 / Review: phone-d1-ion-repeat, "Na" → Hard, 383 ms; answer shown |
| 383 | Phone Day 1 / Review: phone-d1-fraction, "1/2" → , 383 ms; answer shown |
| 382 | Phone Day 1 / Review: phone-d1-cobalt, "CO" → Hard, 382 ms; answer shown |
| 380 | Phone Day 1 / Review: phone-d1-code, "foo bar" → Hard, 380 ms; answer shown |
| 380 | Phone Day 1 / Review: phone-d1-code-repeat, "foo bar" → Hard, 380 ms; answer shown |
| 380 | Phone Day 1 / Review: phone-d1-comma, "1,000" → , 380 ms; answer shown |
| 378 | Phone Day 3 / Review: phone-d3-sign-position-repeat, "5, -3" → Good, 378 ms; answer shown |
| 376 | Phone Day 1 / Review: phone-d1-milliseconds, "5 Ms" → , 376 ms; answer shown |
| 376 | Phone Day 1 / Review: phone-d1-ion, "Na" → Hard, 376 ms; answer shown |
| 372 | Phone Day 1 / Review: phone-d1-exponent, "1e3" → , 372 ms; answer shown |
| 366 | Day 2 / Read: F1111 failed batch trial 2 — 366 ms. |
| 261 | Day 2 / Read: F1111 failed batch trial 1 — 261 ms. |
| 229 | Day 1 / Review / d1-ion-repeat: "Na" → ["Hard"]; 229 ms; answer shown |
| 226 | Day 1 / Review / d1-seconds-siemens-repeat: "5 S" → ["Hard"]; 226 ms; answer shown |
| 203 | Day 4 / Read: F1109 Enter trial 1 to Box selection 203 ms; selected R |
| 173 | Day 4 / Read: F1109 Enter trial 2 to Box selection 173 ms; selected R |
| 158 | Day 1 / Read: reopen Forge after interruption — 158 ms. |
| 128 | Day 1 / Review / d1-seconds-siemens: "5 S" → ["Hard"]; 128 ms; answer shown |
| 127 | Day 1 / Review / d1-failed-grader: "Memory retention" → []; 127 ms; answer shown |
| 81 | Day 3 / Read: F1110 multipart natural ending 2 0:24 / 0:24; replay 0:00 / 0:24; 81 ms to playing; [] |
| 80 | Day 1 / Review / d1-modulo: "x / 2" → []; 80 ms; answer shown |
| 80 | Day 1 / Review / d1-number-exponent: "1e3" → []; 80 ms; answer shown |
| 77 | Day 1 / Review / d1-number-comma: "1,000" → []; 77 ms; answer shown |
| 70 | Day 1 / Review / d1-failed-grader-repeat: "Memory retention" → []; 70 ms; answer shown |
| 67 | Phone Day 1 / Review: phone-d1-restored, "High-confidence errors, once corrected, are remembered better than low-confidence ones." → Good, 67 ms; answer shown |
| 65 | Day 3 / Read: F1110 multipart natural ending 1 0:24 / 0:24; replay 0:00 / 0:24; 65 ms to playing; [] |
| 64 | Day 1 / Review / d1-operator-original: "x * y" → []; 64 ms; second try |
| 56 | Day 2 / Review / d2-retrieval-answer: "About 50% more than the rereading group." → ["Good"]; 56 ms; answer shown |
| 48 | Day 1 / Review / d1-fraction: "1/2" → []; 48 ms; answer shown |
| 46 | Phone Day 2 / Review: phone-d2-retrieval, "About 50% more than the rereading group." → Good, 46 ms; answer shown |
| 44 | Day 1 / Review / d1-cobalt-repeat: "CO" → ["Good"]; 44 ms; answer shown |
| 44 | Day 1 / Review / d1-code-underscore-repeat: "foo bar" → ["Good"]; 44 ms; answer shown |
| 44 | Day 1 / Review / d1-words-original: "mass / acceleration" → []; 44 ms; answer shown |
| 41 | Day 1 / Review / d1-kilowatt-wrong: "5 KW" → ["Good"]; 41 ms; answer shown |
| 41 | Day 1 / Review / d1-cobalt-wrong: "CO" → ["Good"]; 41 ms; answer shown |
| 41 | Phone Day 3 / Review: phone-d3-restored, "Prompt chaining, routing, parallelisation, orchestrator-workers, evaluator-optimiser." → Good, 41 ms; answer shown |
| 40 | Day 1 / Review / d1-kw-repeat: "5 KW" → ["Good"]; 40 ms; answer shown |
| 40 | Day 1 / Review / d1-code-underscore: "foo bar" → ["Good"]; 40 ms; answer shown |
| 40 | Day 1 / Review / d1-percent: "10" → ["Good"]; 40 ms; answer shown |
| 40 | Day 1 / Review / d1-minus-original: "5" → []; 40 ms; answer shown |
| 40 | Day 1 / Review / d1-restored-answer: "High-confidence errors, once corrected, are remembered better than low-confidence ones." → ["Good"]; 40 ms; answer shown |
| 40 | Phone Day 2 / Read: F1103 cancellation repeat — 40 ms. |
| 39 | Day 1 / Review / d1-ion-charge: "Na" → ["Good"]; 39 ms; answer shown |
| 39 | Phone Day 3 / Review: phone-d3-sign-position, "5, -3" → Good, 39 ms; answer shown |
| 36 | Day 1 / Review: -12 °C vs 12 °C — 36 ms. |
| 36 | Day 1 / Review / d1-unit-original: "5 Ms" → []; 36 ms; answer shown |
| 36 | Phone Day 2 / Read: F1111 refused batch repeat — 36 ms. |
| 34 | Phone Day 1 / Review: phone-d1-minus, "5" → , 34 ms; second try |
| 33 | Day 1 / Review / d1-unit-original-repeat: "5 Ms" → []; 33 ms; answer shown |
| 20 | Phone Day 2 / Read: F1103 Esc cancels fresh preview selection — 20 ms. |
| 5 | Day 1 / Review: 5 Ms for 5 ms rejected; original early helper timing was feedback only, not completion. |

## Harness exclusions and reproducibility

- The optional constant `Math.random` cart-ending hook caused duplicate diagram shape IDs. That initial drawing and its duplicate trial were discarded; all reported diagram failures used a fresh drawing with native randomness. The discarded diagram remains only in this scratch library.
- An early SVG `boundingBox()` selection hit the wrong node. That move claim is excluded. Controlled movement used the element's DOM rectangle; the two independent additions trials supply the Undo evidence.
- The live phone feed could not be fetched in this browser harness. Its visible failure/retry state was checked, then two original fixture posts were routed through the browser for the cancellation replay. No native-app network defect is inferred.
- Screenshots are at device scale factor 2. At most one browser context and two pages were used, and all owned pages/context and the finite driver were closed. Shared servers and the shared WebKit process were left running.
- Scripts in this folder are recorded journey helpers, some dependent on the interactive runner's earlier state. They are evidence, not a standalone replacement for the numbered fresh-page repro instructions.
