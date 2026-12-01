# Pocket5 — five days with only the phone

Used one retained iPhone-build page and context in the supplied WebKit, **December 1–5, 2026**, 390×844, touch, dark, 2× screenshots. Completed the **whole available due queue each day: 12 ratings across five sessions**, including one Explain checked manually. Added two pasted sources; read, highlighted, wrote notes, finished and reopened them; exercised two-source Select actions (Mark done, To read, filing, Archive, Restore and Undo); renamed/reordered collections and moved a skill between them with Undo. Day 4 ran offline after the app loaded; Day 5 returned online and briefly repeated a collection change offline. **No new product defect met the twice-reproduced threshold. Two recurring UX costs are below.** These were compressed interaction sessions, not five ten-minute human learning sessions. Native share/keyboard/notch/home-bar/selection handles, physical gestures, OS interruption and iCloud sync are not certified. No existing course or diagram was in this seed; a playlist explicitly queued for the Mac, so course lesson navigation was blocked by the phone-only setup. [Friction log](log.md) · [All measurements](felt-slow.md) · [Saved-data reconciliation](reconciliation.json).

## Findings

**None confirmed.** No demonstrated data loss, crash, incorrect saved rating or new daily-loop failure reproduced twice. This is not a claim that the entire phone product is bug-free. In particular, the browser cannot establish native keyboard and safe-area correctness, and the phone cannot replenish this review queue with AI exercises while the Mac remains unavailable.

## UX misses

### 1. Each successful bulk action makes me pick the same sources again

**Where:** Sources → Select, two sources picked. Observed repeatedly on Days 2, 3 and 4, including offline; **at least 3/3 action sequences** cleared the selection. I wanted to file two sources and then change their reading status, or archive and restore the same pair.

**What happened:** filing, Mark done and Archive each closed Select mode. For another action on the same pair I needed **three extra taps**: Select and the two rows. The writes and their Undo actions worked. This is an intentional implementation choice, not a regression of F1111, which concerns a *failed* action losing the pick. I did not inject a failed bulk write.

**Expected:** the pair remains selected while I organize it, until I explicitly finish selecting; sources leaving the current view may naturally leave the pick. **Suggested change:** keep the selection after successful filing and reading-status changes; offer a clear Done/Cancel selection action. Retain the existing behavior for sources that leave the view if keeping them would be confusing.

**Evidence:** [two picked](d2-selected.png), [Mark done](d2-bulk-done.png), [Archive](d2-bulk-archive.png), [restored offline](d4-offline-restored.png). Code confirms the choice: `apps/desktop/src/phone/PhoneApp.tsx:1013` says the pick ends when acted on; `:1018` clears it before the write.

### 2. Undo for a collection change is hidden behind the drawer where I made it

**Where:** open menu → long-press a collection heading → Rename. **2/2 across Days 3 and 5**, with a reload/day change between them. Collection movement and skill movement use the same toast path.

**What happened:** the rename saved, but its Undo was behind the open drawer. On Day 5, the Undo button's center was at approximately **266×802 pt**; the hit-test found the Habits drawer row covering it. Closing the drawer revealed Undo, and tapping it restored the name in **56 ms**. To inspect the result in the drawer required opening it again: **two extra navigation taps** around Undo. The first attempt spent its toast lifetime trying to reach the covered control; that automation timeout is not counted as app latency.

**Expected:** a reversible change made inside the drawer has a discoverable way to undo there. **Suggested change:** show the drawer's own change feedback in a reserved area of the drawer, or provide an Undo action in its menu. Do not simply raise every toast above the drawer: that would restore the obstruction fixed by **F979**.

**Evidence:** [first renamed drawer](d3-collection-renamed.png), [repeat](d5-collection-undo-hidden.png), `collections.cjs`. `apps/desktop/src/styles.css:3594–3595` deliberately puts toasts below the drawer. **F979 has not regressed**; this is the usability cost of its current solution. Once reached, Undo, collection reorder Undo, and moving Storytelling & Writing to Life and back all worked.

## Phone-only boundaries and capture substitutions

- **Share:** the repo has the native extension at `apps/phone/share/ShareViewController.swift`; this browser does not expose the iOS system share sheet. I used **Add a source with a pasted link** as the link-capture stand-in and **Add with pasted Markdown** for text. I did not claim native share-extension delivery.
- **Courses:** the seed has no course metadata. Pasting a YouTube playlist showed **“Your Mac adds a playlist as a course, each video a lesson.”** It remained one queued link through Day 5. [Capture](d2-course-capture.png). No lessons were injected directly into the library. Course reading, bulk lesson actions and course Back navigation therefore remain untested.
- **AI:** an Explain showed **“Checking answers runs on your Mac for now. Mark what you got.”** Both key points could be checked, and my Good rating saved. Finish saved recall and explicitly said the Mac drafts exercises. Review this source on the offline-created source explained that it has no exercises yet and needs Mac drafting; it did not falsely say merely that none were due. [Explain](d1-manual-explain.png), [Finish](d1-finished.png), [no exercises](d5-no-exercises.png). Tutor and AI drafting were unavailable, as specified for this run.
- **Offline:** local review, paste, reading, double-touch highlight, highlight note, recall, Finish, bulk move/file/archive/restore and Undo worked. Collection reorder and Undo also worked in a brief second offline interval on Day 5. The app was loaded before `context.setOffline(true)`; this does not certify a browser cold launch offline.
- **Network return:** the offline URL reached a Mac fallback in **421 ms**. Its inline reason was **“Importing a module script failed”** because this browser needed a not-yet-loaded JavaScript asset while offline; native app assets are bundled, so no native defect is inferred. On reconnect, a controlled original HTML response was retried on reload. The first 40-word fixture was correctly refused as too short; an expanded original article then imported in **610 ms** from reload to the new row. This proves recovery of the queue with controlled content, not a public website or native-network integration. [Offline refusal](d4-offline-url.png), [recovered article](d5-reconnected-reader.png).
- **Diagrams:** no diagram was encountered in the supplied seed. No creation, save or drawing interaction is claimed.

## Known rows seen come back

**None confirmed.** F979's toast layering is still operating as intended and is discussed as a UX tradeoff above. F1036's no-exercise explanation held. F1070's sub-minute end label held on Days 3–5. F739's day advancement held: timestamps, due availability and daily minutes changed with the page clock. F16's late-Undo ambiguity is not refiled: immediate bulk Undo worked, and one expired toast occurred while the tester inspected results. The supplied open exclusions were not promoted to new findings.

## Saved days, due dates and endings

Browser writes were read from **IndexedDB**, whose entries are the phone's virtual Markdown/YAML files. The supplied `codex-out/libs/pocket5-phone` directory is the read-only seed, not the destination of writes. `d1-audit.json` through `d5-audit.json` keep only changed relevant files; `reconcile.py` compares them with the seed. `final-card-inbox-writes.json` covers the changed exercise files and remaining queued playlist. Nothing was written directly into the library.

| Day | Saved ratings / first reviews | Credited review | Receipt: kept / memory days | End-screen evidence |
|---|---:|---:|---:|---|
| Dec 1 | 5 / 1 | 120.468 s | 5 / 64 | 2 min, 5 kept, +2 months |
| Dec 2 | 2 / 2 | 12.320 s | 2 / 3 | Two kept reached the text output; screenshot caught entrance animation before number settled |
| Dec 3 | 3 / 0 | 17.498 s | 3 / 10 | <1 min, 3 kept, +10 days |
| Dec 4, offline | 1 / 0 | 7.783 s | 1 / 5 | <1 min; kept counter still animating in screenshot |
| Dec 5 | 1 / 0 | 0.383 s | 1 / 4 | <1 min, 1 kept; depth not shown in captured frame |

**Total: 158.452 seconds credited, 12 ratings, eight unique seeded exercises.** Each nonempty session receipt counts exactly its saved ratings and says `caught_up: true`. The full ring on these short endings is consistent with the app counting a caught-up day as met, not evidence that ten minutes elapsed. Days 2 and 4 do not have fully settled numeric screenshots, so their final *visual* receipts are not certified; saved receipts are checked. No bonus-lap or standing-backlog goal test was performed.

All 12 prior due dates are at or before the actual rating time, including three first reviews. The Day 5 08:00 empty queue was correct: the FSRS exercise was next due at **08:15:15**. Advancing forward to 08:45 exposed it; Good moved it to December 10. Day 3 used 08:15 and Day 4 08:30. No date moved backward. The three first reviews occupied one place on Day 1 and two on Day 2; the new-exercise limit was not saturated. No missed calendar day was simulated.

The goal credits `min(elapsed_ms, 180000)` for each rating (`packages/core/src/study.ts:142–145`); no row hit the cap. Reading and note work added no ratings or review credit. Some review time includes automation inspection, and the sub-second last review is a save-path check, not meaningful learning duration. One Day 3 helper mistakenly answered “Because” to the five-workflow-pattern question and deliberately submitted Hard before the tester noticed the wrong next question; that saved choice is **tester error**, not incorrect app grading. It is retained transparently in the audit rather than silently rewritten.

Final persistence checks:

- All **six original source bodies are byte-identical** to the seed. Building Effective Agents is now Reading because it was opened; its AI filing is restored. The lecture remains Inbox under Learning, unarchived. The two originally Done sources are Done again after the To read reversal.
- Pocket practice journal and Offline practice plan are Done, with their exact recall text and highlight notes retained. The Day 3 source-note sentence also survives. The editor shortcut placed that sentence before the existing Recall heading rather than at the intended end; this was a test-driver placement error, and the recall was not lost.
- The controlled reconnect article is Reading and contains the supplied original paragraphs/headings. There are **nine active sources**, eight original exercises, and no AI-generated exercise for the new sources.
- Both exercise files touched by filing are byte-identical to their seeds after Undo. All original source skill memberships were restored. Collection names and each skill's collection match the seed at the end; layout serialization reordered the YAML list, and Teaching retains `earned_peak: 2` after temporary filing. That retained peak is consistent with the app's nondecreasing skill-level rule, not undo data loss.
- The queued playlist remains available with its explicit Mac message. The successfully recovered article's queued link is gone.

## Where the minutes went

Reading, composition and organization were not continuously timed. **Unmeasured is not zero.** Waiting below is the sum of sampled action intervals, not a human time budget; it overlaps the other columns. Host `performance.now()` measured the actions. Nested wrapper samples and the playlist probe's fixed 1.2-second observation pause are retained in the raw record and excluded from meaningful speed conclusions.

| Day | Review credit | Reading / writing | Adding / organizing | Raw sampled action intervals | Lost / repeated effort |
|---|---:|---|---|---:|---|
| 1 | 2:00.468 | Practice journal, key point/note, recall | Paste → Finish | 1.069 s | One extra confidence choice after Check; no lost writing |
| 2 | 0:12.320 | Agents passage | Bulk Done/file/archive and reversals; playlist queue | 5.764 s | Three taps each time the same pair needed selecting again; expired toast during tester inspection excluded |
| 3 | 0:17.498 | Reopened highlight in Collected; source-note edit | Repeat bulk Done/Undo; collection rename | 2.082 s | Drawer hid Undo; recovery/selector debugging not metered as learner time |
| 4 | 0:07.783 | Offline source, highlight/note, recall | Offline paste; bulk actions, archive/restore, URL attempt | 3.843 s | Link deferred; cold module asset unavailable in browser |
| 5 | 0:00.383 | Recovered article and both saved notes | Network retry; To read/Undo; collection/skill moves and reversals | 4.034 s | Closing/reopening drawer adds two taps around collection Undo |

## Felt slow

[Every retained measurement, slowest first](felt-slow.md); [raw samples](timings.jsonl). Largest meaningful whole-operation endpoints were **610 ms** for reconnect/reload to imported row, **451 ms** for offline paste to the reader controls, and **421 ms** for offline URL to its fallback. Individual navigation taps reached **464 ms**, including Playwright's waiting for stable/available controls. These are completion/actionability measurements, **not proof of silence during the first 100 ms**. No twice-confirmed unacknowledged wait longer than one second was established. Screenshot time, failed selectors and long-press's intentional 600 ms are not app latency.

## Touch, keyboard and Back checks

Settled samples covered Sources, Select's toolbar, Archive, drawer, review question/end, reader, Collected and source note (`controls.jsonl`). Ordinary actions used touch taps; highlighting on Day 1 used a DOM text-range stand-in, whereas Day 4 used two real Playwright touch taps on a paragraph. Long presses used synthetic touch events. The supplied browser does not provide native selection handles or its keyboard.

No new reproducible missed touch or clipped field was established. Some visual boxes measured below 44 pt (Sections, Undo/Redo, Ask one); this alone is not an effective-target failure because of expanded hit areas and this desktop WebKit's text scaling. The sample named `Offline pasted reader` was taken during a slide and sees underlying Home controls; it is excluded from settled-control claims. **This is not an exhaustive 44 pt certification of every control.** Native notch/home-bar and keyboard clearance still need a physical device/simulator run. No viewport shrink is presented as proof of actual keyboard behavior.

Source → Note → Source → Back returned to the source list and retained writing. Reopening the pasted source showed its saved text and highlight note. A reload immediately after Back once restored the source while its departure animation was still running; the subsequent journey waited for the slide to finish. That single observation was not reproduced and is not filed as a defect.

## What passed

- Five complete available due queues; all chosen ratings and local dates persisted across forward-only days.
- Explain's no-AI fallback provided manual key-point marking and saved the selected rating.
- Two pasted sources retained their full text, headings, highlights, notes and recall after finishing/reopening.
- Offline review, paste, highlight, note, Finish and bulk organization wrote successfully.
- Two-source Mark done, To read, filing, Archive, Restore and Undo returned expected source state and memberships.
- Collection rename/reorder and skill movement reversed once Undo was reached outside the drawer.
- Reconnection retried a queued URL and imported the controlled article without duplicating it.
- Review this source correctly explained missing exercises and the Mac drafting requirement.
- The owned page/context closed; the runner exited. Shared WebKit and all servers remained running. No repo source, findings registry, other tester folder or live library was changed; no commit or push was made.
