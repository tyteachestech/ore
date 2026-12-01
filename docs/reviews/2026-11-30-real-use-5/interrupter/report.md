# Interrupter — four interrupted Mac days

I used the supplied release build in WebKit across Nov 30–Dec 3, 2026, moving forward at 08:00 local before each reload. These were compressed visits through opening Home, reviewing, reading, adding, and closing: interrupted answers and AI grading, notes, submitted and unsubmitted renames, import responses, drawings, and the end screen; failed commands; delayed responses; and two windows editing the same scratch library. I found **three new issues and one narrower recurrence of F1014**, each reproduced twice. I read the preceding four rounds and known findings first. I did not test the phone, native process termination or file watching, a missed day, a full daily-goal/bonus lap, every CLI command, or a genuinely minute-long importer shutdown. Physical source-folder deletion was skipped because the allowed library tools expose archive rather than folder deletion, while direct filesystem writes to the library were prohibited. Only my output folder was written directly; the library changed through the app and its CLI bridge. No product files were changed. The owned browser context is closed.

## Findings

### 1. An open highlight note loses newly typed text on reload

**S1 · Mac · New · 2/2, on Days 1 and 2.** This cost 85 newly typed characters across two interruptions, with no recovery message. This is the largest repeated writing loss across the days.

1. From a fresh page, open the seed Testing Effect source. In this run it was later renamed to “Retrieval practice after interruptions.”
2. Open Collected → Highlights and the highlight beginning “Retrieval practice is the act of pulling information out of memory…”
3. Type a note, keeping the highlight popup open. The first trial entered `D1 retrieval means pulling the answer from` (42 characters). The second typed `D2 a half-typed reflection is still my work` (43 characters) over a previously saved note, using real key events.
4. Reload before closing the popup. Open the same source and highlight again.

**Expected:** Recover the draft as with a source note or review answer, or explain where it can be recovered. **Actual:** The first trial returned an empty note. The second returned the old saved note. Neither new text appeared in the annotation journal or reopened popup. No injected error was needed.

A separate failed-save control behaved better: closing the popup while `annotate` failed retained the draft, and reopening allowed it to be saved. The gap is interruption **before** the first save attempt.

Evidence: [before reload](d2-highlight-before-reload.png), [after reload](d2-highlight-lost-repeat.png), corresponding `.txt` snapshots, [log](log.md), `day1-highlight-save.cjs`, and the saved annotation journal captured in `day1-files.json`/`day2-files.json`.

Suspected code: `apps/desktop/src/Reader.tsx:2035` saves on popup close; `:2043` relies on React unmount cleanup; `:2048` and `:4364` preserve typing on visibility changes/as typed only for `PHONE`. A full Mac page reload does not run the component's ordinary unmount save. Related to the phone interruption class in F76, but this run establishes a Mac gap, not a phone regression.

### 2. A newly saved drawing loses a failed later edit after reopening

**S1 · Mac · F1014 recurrence · 2/2 on newly created drawings, Day 4.** Two boxes were lost in two separate drawings despite a locally retained draft. An already reopened drawing passed the same recovery control.

1. From a fresh page, open a source's Source note and insert a new drawing. Use normal randomness; do not leave the cart-ending `Math.random = () => 0.1` override active while drawing.
2. Draw one box. Wait for the actual successful `diagram --set` response, so the drawing is saved and linked in the note.
3. Without closing and reopening this drawing, set `window.__ORE_FAIL = { diagram: "Disk temporarily unavailable" }`.
4. Draw a second box. Wait for “Not saved,” then another 500 ms so the local draft has landed.
5. Reload, reopen the source note, and open the new drawing.

**Expected:** Both boxes return, with the failed edit available to retry. **Actual:** Only the first box returns. The second box was present in the local recovery draft before reload, but recovery discarded it. The canonical drawing also contains only the first box. There is no explanation that recovery discarded a draft.

Evidence, first valid trial: [two boxes, failed save](d4-drawing-failed-final.png), [one box after reopening](d4-drawing-recovered-final.png), `drawing-valid-first.json`. Repeat: [two boxes](d4-drawing-new-failed-repeat.png), [one box](d4-drawing-new-after-repeat.png), `drawing-repeat-first.json`, `diagram-new-storage-before.json`, and `day4-drawing-new-repeat.cjs`.

Cause supported by the saved data: `apps/desktop/src/Diagram.tsx:26` calculates a scene fingerprint while retaining top-level JSON property order. At `:95`, recovery compares that fingerprint with the saved draft's base; at `:101`, a mismatch discards the draft. [diagram-mark.json](diagram-mark.json) shows the draft base `222:-2093689649` versus the same saved scene read back as `222:-246466233`. Restoring the original property order produces the draft's original fingerprint. This is a serialization difference, not a genuine conflicting edit.

The reopened-drawing control recovered both boxes; `d4-drawing-lost-repeat.png` is misleadingly named and actually documents that **passing** control. Earlier Day 3 drawing trials are excluded because the forced cart-ending randomness generated duplicate shape IDs. Another early Day 4 trial is excluded because the first autosave had not completed. The two reported failures waited for a verified first save and used distinct shape IDs. The supplied release bundle includes the F1014 recovery code.

### 3. Moving a finished source back to To read crashes its view

**S1 · Mac · New · 2/2, Day 4.** Both attempts replaced the source with an error screen, interrupting the reading loop. The source itself survived.

1. From a fresh page, open a source with generated prequestions but no saved before-reading guesses. The source used here was the newly imported “Interruptions and retrieval,” ID `01M8S5FY023XKS18W5T72WJ2WV`.
2. Finish the source without answering those prequestions. Its status is now Done.
3. Open Source actions → **Move to To read**.
4. For a second fresh-page attempt, restore Done through the source status operation, reload, reopen, and repeat.

**Expected:** Return the source to To read and keep its reader usable. **Actual:** The status write succeeds, then the view becomes “This view hit a snag” with minified React error #310. Go home and reopen recovers it. The measured repeat reached the crash in **277 ms**. No fault or delay hook was active for this action.

Evidence: [first crash](d4-move-to-read-crash.png), [fresh-page repeat](d4-move-to-read-crash-repeat.png), `console-errors.log`, `day4-crash-repeat.cjs`, and `external-cli.jsonl` for the repeat's status reset.

Suspected cause: `apps/desktop/src/Reader.tsx:4772` returns early from Prequestions for a Done source without saved guesses, before `useRef` calls at `:4790` and `:4811`. Changing status makes those additional React hooks execute, changing their count.

### 4. Home's Try again gives no sign that a retry is running

**S2 · Mac · New · 2/2, Days 3 and 4.** Two retries consumed about 11 seconds with the old failure still displayed and no acknowledgment that another attempt was underway.

1. On a fresh page, arrange for `today` to fail during Home load: `window.__ORE_FAIL = { today: "Library temporarily unavailable" }` before initial calls. The scripts use an init script and session storage to retain this setup across reload.
2. Once the Today error and Try again appear, clear that failure and set `window.__ORE_SLOW = { today: 5000 }`.
3. Press **Try again** and watch the Today section.

**Expected:** Acknowledge the press promptly and show retry progress within one second. **Actual:** The same error and enabled Try again button remain. Samples at **107, 1,100, and 4,103 ms** showed no changed text, disabled state, or busy state. Home eventually recovered after **5,440 ms** and **5,621 ms**. These are deliberately delayed responses, not a claim about ordinary Home speed.

Evidence: [Day 3 waiting](d3-today-retry-wait.png), [Day 4 waiting](d4-today-retry-silent.png), [timed samples](today-retry-samples.json), `day3-start.cjs`, `day4-start.cjs`.

Suspected code: `apps/desktop/src/Home.tsx:151` refresh updates data/error when the reply arrives without a pending state; the retry button at `:420` remains enabled and unchanged.

## Known rows seen again

- **F1014:** Confirmed twice, specifically for failed edits made during a new drawing's first editing session after its initial successful save. See finding 2. An existing drawing reopened before editing recovered correctly.
- A simultaneous success/error toast resembling **F616** appeared once during a failed highlight-note save (`d1-highlight-failure.txt`). It was not confirmed twice here, so it is not an additional confirmed finding.
- The known open rows specified in the prompt were not reported again. Related F76 is identified above only to distinguish the Mac case from its phone fix.

## Saved ratings, dates, and end counts

The audit reads canonical review journals and session receipts. There were **nine new rating records, one undone, eight effective ratings**. All **56 captured Today responses** with time data matched the corresponding saved review time after undo and the per-answer cap. The four completed-session receipts matched their effective rating counts. [reconciliation.json](reconciliation.json) contains the calculation inputs and results; `reconcile.py` reproduces it.

| Day | Effective ratings | Saved review credit | Final observed due count | New today |
|---|---:|---:|---:|---:|
| Nov 30 | 2 | 78,230 ms | 3 | 1, already present in seed |
| Dec 1 | 4 | 84,937 ms | 3 | 0 |
| Dec 2 | 1 | 13,104 ms | 7 | 1 |
| Dec 3 | 1 | 14,787 ms | 10 | 0 |

Day 2's four ratings are two explicit actions in each of two windows, not one press saved twice. Each second rating's prior state matches the first rating's resulting state. On Day 3, the rapid double Good plus reload saved exactly once. On Day 4, Undo removed Good from the effective history; Hard produced a Dec 8 due date instead of the undone Good's Dec 11 date.

The exercises rated here had future due dates and were excluded from later captured due queues in **19 comparisons** ([due-checks.json](due-checks.json)). This checks the affected exercises; it is not an independent reconstruction of every seeded due item. Day 1's two exercises ended due Dec 13 and Dec 15; Day 2's ended Dec 7 and Dec 19; Day 3's new exercise ended Dec 4. New-day counts reset, but I did not exhaust the daily new-exercise limit.

The end receipts contain 1, 2, 2, and 1 reviews respectively. Day 1 and Day 4 settled end screens were captured; Day 2 captures include animation. I verified receipt counts and saved time, not every animated ring frame or bonus lap. A reload-interrupted session can have a saved rating without a completed end receipt; I did not label that data loss.

## Where the minutes went

Review credit below is saved app time, not a stopwatch total for the whole test. Reading and adding were not continuously timed; fabricating their totals would hide this limitation. Waiting can overlap review credit and is not added to it. Only measured actions are summed below; injected delays are test conditions.

| Day | Review | Reading | Adding | Measured longer waits | Lost work / interruption cost |
|---|---|---|---|---|---|
| 1 | 1:18.230 | Source and highlight notes; total not recorded | None | 10.850 s real grade; 5.881 s delayed rating/Leave; 1.174 s answer resume | 42 typed characters; interrupted AI check needed Check again |
| 2 | 1:24.937 across two windows | Notes and rename; total not recorded | One complete 433-character source; failure returned in 0.360 s; successful import duration not recorded | 5 s note and rename delays; 20 s import-response delay interrupted by reload, not a measured completed wait | 43 typed characters; unsubmitted rename discarded |
| 3 | 0:13.104 | Drawing, external note edit, search, finish recall; total not recorded | None | 5.440 s silent Home retry; 5.436 s drawing save; other 5 s hooks not timed to completion | No additional confirmed lost content; drawing trial invalidated by test randomness |
| 4 | 0:14.787 after Undo | Drawing recovery, finishing, metadata; total not recorded | None | 5.621 s silent Home retry; 5.421 s exercise retry | Two boxes lost; two crashes requiring Go home/reopen |

## Felt slow

Every valid measured action follows, slowest first. Durations use `performance.now()` around the action. These are completion times, not all first-response times. Long hooks shown without a measured completion in the previous table are not normal performance benchmarks. Failed locator probes and screenshot-only sleeps are excluded.

| Day | Action | Duration | Context |
|---|---|---:|---|
| 1 | Explain retry | 10,850 ms | Real AI; checking feedback visible |
| 1 | Good then Leave | 5,881 ms | Injected 5 s review response delay |
| 4 | Home Try again | 5,621 ms | Injected 5 s today delay; silent |
| 3 | Home Try again | 5,440 ms | Injected 5 s today delay; silent |
| 3 | Drawing Done | 5,436 ms | Injected 5 s diagram delay; Saving visible; content trial excluded |
| 4 | Exercise drafting retry | 5,421 ms | Injected 5 s enrich response delay; CLI returned already enriched, not timed generation |
| 1 | Reload and resume answer | 1,174 ms | Answer retained |
| 1 | Start selected review topics | 829 ms | Review opened |
| 2 | Second window rates Hard | 541 ms | Includes a deliberate 500 ms observation |
| 1 | Reload end screen | 379 ms | Saved credit retained |
| 2 | Failed paste import | 360 ms | Text retained |
| 2 | First window rates Good | 316 ms | Saved |
| 4 | Retry unavailable exercise | 310 ms | Recovered |
| 4 | Move to To read | 277 ms | Crashed |
| 1 | Grade starts before reload | 48 ms | Checking appeared; not full grading duration |

## What passed

- A half-typed review answer survived reload; the real AI grade also preserved human-selected Good separately from AI's suggestion and recorded vendor/model/prompt provenance.
- Failed grade and rating retained the answer; grading offered manual marking and retry.
- Slow Good followed by Later advanced once; double Good and reload wrote one rating.
- Review Undo restored the checked answer and removed the undone rating from effective time/state.
- Immediate source-note reload and failed source-note save retained the draft; the earlier F1013 case did not recur.
- Failed highlight-note save retained its draft when the save had actually been attempted.
- Independent source-note additions from two windows survived in the canonical note and reopened editor.
- An external note edit through the library CLI appeared after away/back; the next UI write preserved it.
- A submitted slow rename survived reload once; two-window title/author edits preserved both fields.
- Failed skill rename retained typed text; delayed retry then Undo restored Learning in skills.yaml.
- Failed Add retained all 433 characters; Add then Enter plus reload during a delayed response produced one complete source.
- Delayed exercise loading showed “Getting your exercises”; failed loading offered a working retry.
- Search retained its query and showed searching during a delay; the failed search remained visible, though no retry button was offered.
- Finish recall survived closing/back navigation; one real checked answer was marked correctly; exercise failure named the failed work and offered retry.
- The final exercise retry was idempotent: it reported already enriched, and three drafted exercises existed.
- An already reopened drawing recovered its failed edit, distinguishing the new-drawing recurrence.
- All checked daily time totals, effective rating records, and completed-session counts reconciled with files.

## Evidence and limits

The release served `/assets/index-Byy4z3wl.js`; repository HEAD was `3384e2985efe3e10736f405721fc675678fa380a`. Screenshots are 1280×800 at scale factor 2. [log.md](log.md) is the chronological friction log, including explicit corrections of provisional observations. `bridge.jsonl`, `external-cli.jsonl`, `*-files.json`, scripts, and screenshot/text pairs are in this same folder. Hook failures happen before the bridge and therefore do not appear as network requests.

Faults covered `review`, `annotate`, `notes`, `add`, `enrich`, `grade`, `card`, `skills`, `today`, `search`, and `diagram`, one command at a time. Delays ranged from 5 to 20 seconds. The import experiment delayed the response after work could already be saved; it does not prove behavior if the importer itself is killed. A held drawing drag/reload was attempted, but its duplicate-ID setup invalidated a preservation conclusion. Uncommitted rename loss, interrupted grading's need to retry, and search's missing retry are logged observations without two-confirmed new findings. No claim is made that every requested interruption or failure path passed.
