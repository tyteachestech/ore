# Breaker — three interrupted learning days

Used the supplied Mac release page in shared WebKit at 1280×800, with 2× screenshots, over November 30–December 2. Covered review, reading, highlights and their notes, source notes, typed Key points, pasted/file imports, partial batch failure, three real tutor replies and one real Explain grade. Injected one failed or delayed command at a time; checked duplicate presses, Undo during writes, pane closure, library refresh during typing, and reload during failed/pending saves. **Two new findings: lost source-note drafts after reload (S1), and an ignored request to leave Review during saving (S2). Two known behaviors also appeared again.** These were compressed sessions with five effective ratings, not three full ten-minute study sessions. Read prior-round coverage and relevant findings, including F982 onward. Skipped iPhone, native macOS Quit, real disk exhaustion, broad AI-quality judging, missed days, full-goal/bonus-lap testing and visual taste. Day 1 attempted an import but did not complete it; the retained-text recovery was completed on Day 2. [Friction log](log.md) · [file/receipt audit](audit.json) · [all recorded waits](felt-slow.md).

## Findings

### 1. A failed source-note draft disappears after reopening the app

**S1 · Mac browser reload · 2/2 failed-save trials.** Two sentences, 58 and 59 characters, disappeared. Previously saved writing remained intact.

1. From a fresh page using the supplied bridge, open **The Testing Effect: Why Retrieval Beats Rereading** and **Source note**.
2. Set `window.__ORE_FAIL = { notes: "Disk is full" }` after the note loads.
3. Add a sentence to the note. Wait for **Notes not saved: Disk is full**. The new sentence is still visible.
4. Reload the page while the failure remains active. Reload clears the injected hook, so subsequent note reads/saves can work again.
5. Open Home → the same source → Source note.

**Expected:** retain a recoverable draft through reopening, or provide a clear recovery route before the writing disappears. A transient failed save should not leave the editor's only copy in page memory.

**Actual:** the source note reopens at its old saved contents. The new sentence is absent from the editor and `notes.md`; there is no draft-recovery message. Both trials used only `__ORE_FAIL`, without a hold or artificial response delay. The original note lines and three earlier successful additions remain whole. This is lost unsaved writing, not corruption of already saved data.

**Evidence:** first [before reload](d3-failed-note-before-reload.png) / [after reload](d3-failed-note-after-reload.png); repeat [before](d3-failed-note-before-reload-repeat.png) / [after](d3-failed-note-after-reload-repeat.png). [Audit](audit.json), `note.lostDrafts`, names both sentences and checks their absence. The canonical path is `items/2026/the-testing-effect-why-retrieval-beats-rereading-01M8Q3QV15G3N5HQHAF30SR6Q6/notes.md`, preserved in [final-files.json](final-files.json).

**Suspected cause:** `apps/desktop/src/Notes.tsx:51` keeps failed drafts in an ordinary in-memory `Map`; `:162` populates it, and `:257` reads it on reopening an editor within the same page. It cannot survive a new page. In contrast, `apps/desktop/src/Reader.tsx:797` uses persistent `kept(...)` storage for failed highlight-note drafts; that recovery worked across reload in this run.

**Related cases and limits:** F803 fixes native Quit failing to flush the last typing; this is a failed-write recovery case, and native Quit was not tested. F-new-note-save-retry concerns retrying without leaving the editor, not persistence across reload. Two additional trials reloaded while `__ORE_HOLD = {notes:["manual"]}` held a save before dispatch; those also lost 46- and 44-character sentences. That hook lives in the page and is destroyed on reload, so those trials alone do not establish native CLI behavior. The two failure-only trials above are the basis of this finding.

### 2. Leave review silently ignores a press while a rating saves

**S2 · Mac · 2/2 on two different exercises.** Saving completes correctly, but the learner cannot leave with the press they already made.

1. From Home, start a review and answer an exercise. Reveal/check the answer so the rating buttons appear.
2. Set `window.__ORE_SLOW = { review: 3000 }`.
3. Click **Good**, then immediately click the × button labelled **Leave review**.
4. Wait for the rating response.

**Expected:** acknowledge the request to leave and finish after the pending rating is safe. If leaving cannot happen yet, say so and explain the next step.

**Actual:** the × accepts a click but gives no explanation or queued exit. After about three seconds, the next exercise opens. The first trial still had no ending after a 12-second observation; the repeat captured the next exercise at **3,642 ms**, including a 3.4-second observation interval. A second Leave press after saving is required. The rating buttons dim during saving; there is no explicit Saving message. Both ratings appear exactly once in the review log.

**Evidence:** [first ignored exit](d3-leave-ignored.png), [repeat during saving](d3-leave-during-save-repeat.png), [repeat next exercise](d3-leave-ignored-repeat.png), [bridge receipts](bridge.jsonl). The two exercises were the Explain exercise about rereading and the Fact exercise distinguishing agents from workflows.

**Suspected cause:** `apps/desktop/src/review-session.ts:473` immediately returns from `finish()` when `busy` is true. `apps/desktop/src/Review.tsx:939` leaves the close control enabled and calls that method. This differs from the already-fixed stored-receipt problem in F660: the ratings and eventual receipt here are correct. F651 is a prior inconclusive exit failure with no proven save in flight; this run supplies a deterministic busy-write path.

## Known rows observed again

### F616: failed highlight writes leave success and error messages together

**S2 · Mac · twice for new highlights, twice for highlight-note edits.** The saved state rolls back or the draft is retained correctly, but the screen contradicts itself.

1. Open the Testing Effect source from a fresh page.
2. Set `window.__ORE_FAIL = { highlight: "ENOSPC: no space left on device" }`.
3. Select a previously unhighlighted passage. The temporary highlight is removed.
4. Observe **Highlighted** beside the disk error. No retry button is offered; the passage must be selected again after recovery.
5. For the note variant, clear the hook, make/open a saved highlight, set the failure on `annotate`, type a note, and press Escape.

Expected: a failed write replaces the success confirmation. Actual: **Highlight note saved** remains beside **ENOSPC… Your note is kept: open the highlight to save it again.** Reopening does preserve and retry the highlight note, including across reload.

Screenshots: [first highlight failure](d1-highlight-failure.png), [raw error](d1-highlight-failure-raw.png), [repeat](d3-highlight-failure-repeat.png), [first note failure](d1-highlight-note-failure.png), [repeat note failure](d3-highlight-note-failure-repeat.png). Current `apps/desktop/src/highlights.ts:193–204` posts the note success before awaiting the write, then adds the error. Its create path similarly forgets the undo step on failure without replacing the success toast. F616's shared `change()` behavior is fixed; these highlight paths still expose the same user-facing contradiction.

### F-new-note-save-retry: the supplied release still has no retry action

**S2 · Mac · 2/2 before the reload-loss tests.** Open the source note, fail `notes`, type a sentence, and wait for autosave. The only message is **Notes not saved: …**, with no Try again or explanation that leaving/reopening can retry. Clearing the failure and closing/reopening the pane saves the retained text. [First](d1-note-failure.png) · [Repeat](d2-note-failure-repeat.png).

**Build caveat:** the current source contains the #644 retry callback at `apps/desktop/src/Notes.tsx:164–166`; the served build did not expose it. Treat this as verification that the behavior remains in the tested release, not proof that the current source fix regressed. The loaded bundle was `index-Dus2OeQ1.js` ([build record](build.json)); the inspected checkout was `92137862ec55cb56139a77163dd8f53254eb56f0`. I did not rebuild or replace the supplied app.

No excluded open visual/phone row was promoted to a finding.

## Saved files and daily accounting

[Baseline](baseline-files.json), [Day 1](day1-files.json), [Day 2](day2-files.json), [Day 3/final](final-files.json), [raw bridge responses](bridge.jsonl), and [audit script](audit.cjs) support these checks. The audit excludes withdrawn ratings and caps each rating's review credit at three minutes, following `packages/core/src/study.ts:142–145`.

| Day | Effective ratings | Saved review time | Last Today result | Ending checked |
|---|---:|---:|---|---|
| Nov 30 | 1 | 77,491 ms | Same time; 4 due; 1 new today from seed | 1 whole minute; 1 memory kept; +18 days |
| Dec 1 | 1, after Undo/Redo | 39,418 ms | Same time; 5 due; 0 new today | 0 whole minutes; 1 kept; +5 days |
| Dec 2 | 3 across two sessions | 117,345 ms | Same time; 9 due; 1 new today | Final session: 1 whole minute today, 1 kept, +2 days; earlier session receipt: 2 kept, +46 days |

Day 3's first screenshot, despite its `d3-end-settled` filename, caught the gem animation before its numeric ending; it is **not** evidence for settled numbers. A later ordinary review produced the [fully settled final ending](d3-final-ending.png), also recorded as an [accessibility snapshot](d3-final-ending.txt). Session rows count that session; the ring counts the whole day. Their scopes agree with the saved receipts.

- All **six successful rating writes**, including the rating later withdrawn, match a canonical review record and its returned next-due timestamp. One Undo leaves **five effective ratings**. The duplicate key during a slow rating did not create a second rating.
- The four previously reviewed exercises' next due dates are December 15, 7, 20 and 21. The new FSRS exercise reviewed on Day 3 is due December 4. Seven checks against later fetched queues found the already-rated exercises absent while still scheduled in the future.
- Day 1's `new_today:1` comes from the supplied seed's review at `2026-11-30T20:53:30.216Z`, later than the first simulated morning. It is not an introduction by this tester. Days 2 and 3 show 0 and 1 new introductions respectively. The ten-new-per-day limit was not saturated, so no claim of full limit enforcement is made.
- The real grade suggested Easy (`ai_rating:4`); the saved human choice is Good (`rating:3`), with `codex / gpt-6.2-sol / grade@4` provenance.
- Original source-note lines remain byte-for-byte present. Failed saves left a complete old file, not a partial file. All three successfully added sentences, including the refresh-during-typing sentence, are present; the failed-reload drafts are absent.
- Three authored sources were imported through Add across Days 2–3; the partial-batch source from Day 2 was archived by Undo. Both failed batch entries stayed out. Successful sources retained their complete authored text. No direct library writes were made.
- Reading, note work and tutor waits did not add to the observed daily review totals. The file arithmetic is verified; test-driver deliberation while an exercise was open is part of its elapsed time, so these totals are not a measure of uninterrupted human thinking.

## What passed

- Failed ratings retained the answer and left rating buttons available to retry; no rating saved under the failure hook.
- A second rating key during a delayed response produced one saved rating.
- Command-Z during a held rating waited, withdrew the intended rating, and Redo restored it with its session.
- Closing the note pane during a held write, then Undo, removed only the new sentence after the write was released.
- A library reread while typing and saving preserved the newer sentence, including its final clause.
- Failed highlight notes explained how to recover; the draft survived reload and saved when reopened.
- A failed typed Key point kept its text; double Enter during its slow retry produced one point, and Undo removed it.
- Failed Add retained the pasted source; Enter after recovery imported it in 799 ms.
- Both partial batch imports named the failed file, kept only that path in Add, and preserved the complete successful import; Undo worked for the first batch.
- Tutor failures retained the question and offered Try again; real retries completed on Days 1 and 2.
- AI grade failure offered manual key-point marking and retry, retaining the answer on both attempts.
- The real tutor and grade showed working states and returned usable results; no plainly misleading AI answer was found.
- Next-day credit reset, recorded dates advanced, and observed due dates and final daily totals matched files.

## Where the minutes went

These were short, scripted visits. Reading/writing and diagnosis were not continuously timed; unrecorded minutes are not estimated. Review is the app's saved credit. Waiting overlaps review and reading, so columns must not be added together. The failed/repeated interactions, rather than raw duration, were the main cost.

| Day | Review credit | Reading / writing | Adding | Measured waiting / actions | Lost or repeated effort |
|---|---:|---|---|---|---|
| 1 | 1.292 min | Testing Effect; delayed-recall highlight and note; source reflection. Minutes unrecorded | Failed paste: 0.324 s; recovery deferred to Day 2 | Tutor retry 18.541 s; delayed rating sequence 3.422 s; all recorded actions 22.818 s | Re-select failed highlight; close/reopen for note retry; driver selector error excluded |
| 2 | 0.657 min | Revisit source; practical reflection; held note Undo; mid-typing refresh. Minutes unrecorded | Successful paste retry 0.799 s; partial batch 0.893 s | Tutor retry 20.079 s; held rating/Undo observation 3.715 s; all recorded actions 27.814 s | Known note-save retry detour; no confirmed lost text that day |
| 3 | 1.956 min | Rereading explanation; failed-save/reload cases; Key point; feedback source. Minutes unrecorded | Partial batch 0.907 s | Grade retry 11.989 s; tutor 15.502 s; all recorded actions 35.662 s | Two ignored Leave presses; 117 characters lost in failure-only note trials, plus 90 in pre-dispatch hold trials; retyping/diagnosis time unrecorded |

## Felt slow

[Every recorded measurement, slowest first](felt-slow.md), with raw values in [timings.jsonl](timings.jsonl). The longest completion waits were:

1. Day 2 tutor retry — **20,079 ms**.
2. Day 1 tutor retry — **18,541 ms**.
3. Day 3 tutor — **15,502 ms**.
4. Day 3 Explain grade retry — **11,989 ms**.
5. Held rating/Undo observation — **3,715 ms**, including the injected three-second delay and observation interval.
6. Ignored Leave repeat — **3,642 ms**, including a 3.4-second observation interval.
7. Held Key point/double Enter — **3,499 ms**, including the observation interval.
8. Delayed rating/duplicate key — **3,422 ms**.

Timing uses Node `performance.now()` around the action and stated endpoint. Locator readiness, automation round trips and screenshots can be included. These completion times do not establish a silent first-paint delay. AI waits had visible working states. The unacknowledged Leave press is the confirmed no-answer interaction; the error and draft-loss findings are separate from latency. Fixed screenshot-settling sleeps and failed locator probes are not counted as measured product waits.

## Scope and cleanup

All direct writes were under `codex-out/breaker/`. Canonical library changes went through the supplied UI and CLI bridge only. One owned context and one page were used throughout; both were closed, and the driver exited. Supplied servers, the phone library, other testers, `~/Ore`, and `/Applications/Ore.app` were untouched. No product files, registry rows, commits or pushes were made. Browser reload is the tested lifecycle boundary; native Quit and a truly full disk require separate verification.
