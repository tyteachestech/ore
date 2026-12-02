# Reader3 — five days with long sources

Used the supplied release Mac build in connected WebKit across **December 1–5, 2026**, moving forward with `setSystemTime` before each daily reload. Imported an authored **36,660-word EPUB**, a **40-page PDF**, a YouTube transcript, and the short Linked Notes EPUB fixture for folding/footnotes. Read selected passages across the long sources; highlighted, made Key points, edited notes, saved a question and my own answer, used Find, outline, way-back, passage tutor, Explain, Finish, and a source-note diagram. Reopened between days and finally closed and replaced the Mac page. Retested older skill-move Undo twice after another move and twice after reordering on each platform. **No new twice-reproduced product bugs; two UX misses.** These were compressed reading visits, not five continuously timed 10–60 minute sessions or cover-to-cover comprehension of the synthetic book. Video playback was unavailable in this bridge; native iOS gestures/lifecycle, phone AI, full daily-limit saturation and bonus laps were not verified. Phone reordering used **Move up**, since its drawer offers no drag control. Only this output folder was written directly; library changes went through the app.

## Findings

**None confirmed twice in the tested paths.** No crash, lost annotation, reverted later skill edit, or wrong saved rating was established. This is bounded coverage, not a claim that Ore has no remaining bugs.

The first diagram was invalidated by the supplied optional `Math.random = () => 0.1` cart-ending hook: diagram IDs also use randomness. After restoring varying randomness, I rebuilt the map through the UI and reopened it successfully. This was a harness artifact and is not a product finding. The mock dictionary's sample definition was also excluded from answer-quality assessment.

## UX misses

### 1. Older Undo on iPhone requires knowing to swipe away the newest notification

**Where:** the phone skill drawer after two changes. **Observed in all four successful older-Undo retests.** I expected tapping the visible stack to expose earlier actions. It did not. Swiping away the newest notification revealed the previous Undo; one additional swipe was needed each time. The operation itself then worked. This adds discovery and an extra gesture precisely when correcting an organizational mistake.

1. Open the drawer; hold AI, choose Move to → Life.
2. Hold Teaching, choose Move to → Craft.
3. Try to reach Undo for AI in the notification stack.
4. Swipe the newest notification away, then tap the older AI Undo.

**Suggested change:** make the visible stack expandable by touch, exposing the individual Undo actions. Keep swipe dismissal as an alternative; no permanent explanatory text is needed.

**Evidence:** [successful older action](phone-older-move-1.png), [repeat](phone-older-move-2.png), [touch procedure](phone-retest.cjs), and [friction log](log.md). The screenshots show the resulting older action, not a captured tap animation. `phone-older-notification-unavailable.png` is an intermediate view, not proof that Undo is impossible. **Implementation to inspect:** `apps/desktop/src/Toast.tsx:311` disables hover/focus fanning on phone; `apps/desktop/src/retro.css:221` hides older notifications' contents until fanned. Synthetic touch events establish this browser interaction, not native gesture recognition.

### 2. Explain is hard to discover while selecting an unfamiliar phrase

**Where:** Mac video transcript, “frustration barrier,” day 3. I expected the selection controls to offer an explanation near the note and highlight choices. I had to inspect the shortcut/right-click implementation to find **Explain**. With reader focus, Control–Command–D opened it and the contextual answer was useful. The interruption was discovery, not a failed AI answer or a broken shortcut. This was one observed learning moment, not a twice-reproduced bug.

**Suggested change:** expose a compact Explain action for eligible short selections, or reveal its shortcut in the selection controls. Keep it contextual to a word or short phrase.

**Evidence:** [resulting explanation](d3-explain.png), [selection interface on a different passage](d2-video-note.png), and [log](log.md). **Implementation to inspect:** `apps/desktop/src/Reader.tsx:2733` puts Explain in the right-click menu; `Reader.tsx:3037` handles its shortcut outside editable fields; the selection popup beginning around `Reader.tsx:4470` exposes annotation intents and a note. No claim that the longer passage in the second screenshot qualifies for Explain.

## Known rows and round 17 retest

**No known row was confirmed to have returned.** The older-move behavior reported as the F1033 family in round 17 held with the #669 fix. The current findings table records that fix separately without an assigned permanent number; this report does not invent one. F1114's immediate-close-after-Find symptom did not recur in the Mac PDF control. F739's forward-day handling also worked for the saved review dates. The original F1033 later-*rename* case and every other #667 change were not exhaustively retested.

| Older action | Later action | Mac | iPhone |
|---|---|---|---|
| AI: Ty Teaches Tech → Life | Teaching: Ty Teaches Tech → Craft | 2/2 pass | 2/2 pass |
| AI: Ty Teaches Tech → Life | Creativity before Creator Business | 2/2 pass, pointer drag | 2/2 pass, Move up |

For each repetition, reload to a fresh view with the initial memberships/order restored through UI; move AI; perform the later change; expose the older AI notification (hover on Mac, swipe newest away on phone); Undo AI. **Expected and observed:** AI returns to Ty Teaches Tech; Teaching stays in Craft or Creativity stays before Creator Business. Phone tests remained in one page/IndexedDB journey, reloading between repetitions.

Evidence: [Mac move 1](mac-older-move-1.png), [move 2](mac-older-move-2.png), [drag 1](mac-older-drag-1.png), [drag 2](mac-older-drag-2.png), [phone move 1](phone-older-move-1.png), [move 2](phone-older-move-2.png), [order 1](phone-older-order-1.png), [order 2](phone-older-order-2.png), [saved-layout checks](layout-checks.json). Corresponding `*-before-*.yaml` and `*-after-*.yaml` files retain the compact layouts. Some Mac before snapshots preceded a later write settling; the first still shows Teaching's old collection. Final snapshots and visible results establish that the later change survives. Across-collection YAML array order is normalized by Mac Undo; that is not the visible within-collection order.

## Saved work and daily accounting

[Daily checkpoints](audit-d5.json), [session/original reconciliation](reconciliation.json), and [visible reading positions](positions.jsonl) record the underlying evidence. Earlier checkpoints are `audit-d1.json` through `audit-d4.json`. They are observations during each visit, not complete histories of every background job.

| Day, local | Saved rating | Credited review time | Saved next due, local | Session receipt |
|---|---|---:|---|---|
| Dec 1 | Again, seed Fact | 15.321 s | Dec 2, 08:00:33 | 1 review, 0 kept |
| Dec 2 | Hard, seed Explain | 46.120 s | Dec 6, 08:01:08 | 1 review, 1 kept, 1 rescued, +3 depth days |
| Dec 3 | None; deliberately reading-only | 0 | Prior schedules retained | No session end |
| Dec 4 | Again, seed exercise | 0.396 s | Dec 5, 08:00:17 | 1 review, 0 kept |
| Dec 5 | Hard, new video Explain | 55.264 s | Dec 6, 08:01:26 | 1 review, 1 kept, +1 depth day |

The Dec 4 review was an instrumented quick control, not realistic answer dwell. Four ratings total contributed **117.101 seconds** across the five dates. `packages/core/src/study.ts:145` sums each saved review's `elapsed_ms` with a cap; the day's ring uses that credit, not time spent reading. All four days with ratings remain under one minute individually, consistent with the end screens. Screenshots: [day 1](d1-review-end-settled.png), [day 2](d2-review-end.png), [day 4](d4-review-end.png), [day 5](d5-review-end.png). The missed review day created no rating. These checks validate the touched records and receipts, not every due exercise or an independent replay of FSRS math. Only one newly drafted exercise was rated on day 5; the daily new-exercise ceiling was not reached.

- The book's original Key point and revised note survived: “Treat explanations as testable guesses. Write down what each result would mean before checking.” The saved question and own answer also remained available.
- PDF note survived through day 5: “PDF: compare the observation with the proposed cause.” [Reopened note](d5-pdf-note-open.png).
- Video note survived an injected `annotate` refusal, reload, and retry with the revised text intact. [Failure](d3-note-save-failed.png), [recovery](d3-note-recovered.png). One deliberate recovery control; no product failure rate inferred.
- Tutor retained the selected passage/context and a concrete bulb-versus-outlet example with three citations. It answered while its panel was closed and notified that a reply was ready. The checked answer was not plainly misleading.
- Finish saved video recall, four question attempts and application notes. The source is `done`, finished Dec 4 at 08:01:55.962. Five exercises derived from prequestions/notes were created at 08:02:59, in addition to two earlier exercises. The day 5 new Explain referred to the learner's editing-practice application.
- The rebuilt “Testing explanations” source-note diagram retained three nodes and three links when reopened with unique IDs. [Saved map](d5-map-valid.png), [reopened](d5-map-valid-reopen.png). Earlier fixed-random map screenshots are excluded.
- Both imported EPUB/PDF originals match their input bytes. Synthetic inputs are under `inputs/`; the PDF exercises plain long text, not difficult scans, mathematics or layout.
- Visual location, rather than absolute scroll offset, stayed stable: video 09:19/09:47 paragraphs within 1 px across days; book chapter 9 exactly at y=172/434; final book paragraph at y=290 before and after a new page; PDF late match within 1–2 px. Changing layout above a passage can change `scrollTop` without losing the place. [New-page book](d5-book-new-page.png), [PDF after immediate reload](d3-pdf-late-reopen.png).

## What passed

- Long EPUB and PDF import, late passage navigation, highlighting and note persistence.
- Find next match, outline navigation and the way-back chip remained responsive.
- Linked Notes front matter/Notes folding and footnote preview worked.
- A highlight-note write refusal displayed the reason and retained the draft across reload for retry.
- Selected-passage tutor, contextual Explain, saved question/own answer and Finish were usable.
- Finish produced new exercises; one was reviewed the following day with the chosen rating saved.
- Corrected source diagram saved and reopened with distinct elements.
- Mid-read reload and a true page close/reopen retained the visible passage.
- Older Undo preserved the later skill move on both platforms, twice each.
- Older Undo preserved Mac drag order and phone Move up order, twice each.

## Where the minutes went

These are **measured components**, not total session durations. Reading, discovery and recovery dwell were not continuously metered. AI waits during review overlap review credit; do not add the columns into a total. “Unmeasured” means unknown, not zero.

| Day | Review | Reading | Adding | Waiting, measured component | Lost / extra work |
|---|---:|---|---|---|---|
| 1 | 15.321 s | Book chapters 1/4/6 and PDF later passage; unmeasured | EPUB title 0.331 s; video command 4.989 s; PDF untimed | Tutor stored-turn span 17.997 s | No content loss; discovery dwell unmeasured |
| 2 | 46.120 s | Return to book, revise note, question/answer, video; unmeasured | No new import | Explain check observed by 27.764 s | No content loss; organization retest dwell unmeasured |
| 3 | 0 | Video Explain, folds/footnote, late PDF; unmeasured | Linked Notes 0.824 s | Explain observed by 11.169 s | One injected note retry; Explain discovery; recovery time unmeasured |
| 4 | 0.396 s | Finish video, book chapter 9, source note/map; unmeasured | No new import | Finish feedback observed by 27.692 s; Done 1.838 s | First diagram invalidated by harness, not learner data loss |
| 5 | 55.264 s | Book end, new-page return, PDF note/map verification; unmeasured | No new import | Grade command 9.148 s; page/open-to-book 1.291 s | Map rebuilt after harness correction; four phone swipes to reach older Undo |

## Felt slow

The largest observed interruptions were AI responses, with visible waiting feedback. I did not establish a new silent wait over one second. First visual acknowledgement was not continuously sampled for every action, so this is not a universal 100 ms responsiveness pass. The table below lists **every retained timing sample**, slowest first, including fast controls for context. AI observation intervals are upper bounds or stored-command spans as labeled; they must not be read as precise UI completion times. Timing used `performance.now()` around instrumented actions; explicitly marked command/stored timestamps are a separate evidence source.

| Day | Action | ms | Endpoint / qualification |
|---|---|---:|---|
| 2 | Explain review check | 27,764 | Observed by this interval; upper bound |
| 4 | Finish question feedback | 27,692 | Observed by this interval; upper bound |
| 1 | Passage tutor | 17,997 | Saved turn created-to-updated; UI completion not sampled |
| 3 | Explain phrase | 11,169 | Observed by this interval; upper bound |
| 5 | Explain review grade | 9,148 | CLI command duration |
| 1 | YouTube add | 4,989 | CLI command duration; Adding/Cancel shown |
| 4 | Finish video Done | 1,838 | Action-to-observed endpoint |
| 5 | Fresh page reopen book | 1,291 | Action-to-observed endpoint |
| 3 | Import linked-note EPUB control | 824 | Action-to-observed endpoint |
| 1 | Outline chapter 4 | 401 | Action-to-observed endpoint |
| 4 | Book outline chapter 9 | 363 | Action-to-observed endpoint |
| 5 | Book outline final chapter | 360 | Action-to-observed endpoint |
| 1 | Import 36660-word EPUB | 331 | Action-to-observed endpoint |
| 4 | Save source diagram | 114 | Invalid fixed-random diagram; excluded from pass evidence |
| 1 | Start review | 66 | Action-to-observed endpoint |
| 1 | Select passage | 59 | Action-to-observed endpoint |
| 5 | Rating controls available; NOT AI grade | 39 | Action-to-observed endpoint |
| 1 | Way-back chip | 33 | Action-to-observed endpoint |
| 1 | Rate Again | 26 | Action-to-observed endpoint |
| 1 | Find workshop 06 case 15 | 26 | Action-to-observed endpoint |
| 3 | PDF next distant Find match | 23 | Action-to-observed endpoint |
| 1 | PDF Find workshop 09 | 18 | Action-to-observed endpoint; log-only sample |

Raw samples: [timings.jsonl](timings.jsonl). Discovery and waiting context: [log.md](log.md). The 39 ms label in the raw file is corrected above and in the log; it does not measure grading. The earlier 7 ms follow-up observation similarly measures only a check performed after feedback was already present.
