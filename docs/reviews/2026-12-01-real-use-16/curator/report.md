# Curator — Exercises sheet and table cells, round 16

Used the supplied release Mac and iPhone builds in connected WebKit (Mac 1280×800, phone 390×844, both at 2×) across **December 1–4, 2026**, moving each page forward with `setSystemTime` before reloads. Covered source and skill Exercises sheets, question/answer edits, retirement, Undo/Redo, interruptions, a failed save, slow/failed reads, empty sources, long questions, skill strength, ordinary/empty/grouped/linked table cells, and later reviews. **Four repeatable findings: three new issues and F1076 recurring in the new sheet.** These were compressed maintenance and reading visits, not four full human study sessions; several ratings are rapid verification probes. The Mac and phone used their separate assigned libraries. Phone taps used touch; holds used dispatched touch-pointer events in the supplied mobile WebKit context, not a physical iPhone. Skipped Explain/rubric editing and real grading, native iOS keyboard/gestures, sync, full goals/bonus laps, missed days and new-limit saturation. No diagram occurred. The other #663 areas—Finder renames, Feed, Dig and toggles—were outside this tester’s assigned focus. Product files, services and other testers’ resources were not changed. [Chronological log](log.md).

## Findings

### 1. F1076 returns: the Exercises sheet loses a failed rewrite when Ore reopens

**S1 — lost user writing; Mac.** The last successfully saved exercise remains intact. Ordinary interrupted edits also disappear on **Mac and iPhone**.

1. From a fresh Mac page, open AI’s sidebar menu → **Edit exercises…**.
2. Open an exercise and replace its Question.
3. Set the documented hook: `window.__ORE_FAIL = { "card set": "Disk temporarily unavailable" }`.
4. Press Save. The failure is shown and the attempted wording remains in the fields.
5. Reload, return to AI → Edit exercises…, and open the same exercise.

**Actual:** the Question field contains the old saved wording. The attempted rewrite is gone, with no recovery option. The successful long question was still in the card file, so the failure did not corrupt that file. Separately, clicking/tapping the sheet’s background while editing immediately closes it and discards the replacement; a reload without trying Save does the same.

**Expected:** retain unfinished and failed edits by exercise, including across relaunch. Clear them after a successful save or deliberate Cancel/Esc. A background press should not silently destroy writing.

**Reproduced:** failed-save → reload **2/2 Mac**, on Days 3 and 4. Ordinary interruption **2/2 Mac** and **2/2 phone**, each covering one background dismissal and one reload. Phone save-failure injection was not attempted.

**Evidence:** [failed save](d3-failed-save.png), [lost after reload](d3-failed-draft-lost.png), [second failed save](d4-failed-save.png), [second loss](d4-failed-draft-lost.png); [Mac unfinished edit before reload](d1-draft-before-repeat.png), [after](d1-draft-lost-repeat.png); [phone before reload](phone-d2-draft-before.png), [after](phone-d2-draft-lost.png). Saved text: [card checks](card-checks.json), [phone overlay audit](phone-audit.json).

**Suspected code:** `apps/desktop/src/Exercises.tsx:22` holds the draft only in component state; `:68` always rebuilds it from the saved exercise; `:85` dismisses on background press. Review already has retained exercise drafts at `apps/desktop/src/Review.tsx:82`, `:705`, `:753`.

**Suggested fix:** share Review’s retained-draft behavior with the sheet, keyed by exercise and the wording it was edited from. Preserve explicit Cancel/Esc semantics and keep a failed attempted save available after reopening.

### 2. A phone hold on a table cell opens an empty menu

**S2 · iPhone build in mobile WebKit.** The new table action is unreachable through the tested touch-hold path.

1. Add [River field guide](inputs/river-table.md) through Add, by pasting its Markdown.
2. Open the source from a fresh/reloaded page. Do not select words or invoke a mouse context menu first.
3. Hold Alder’s **2.5 metres** cell for about 800 ms, then release.
4. Dismiss and repeat on Cedar’s **1.5 metres** cell; repeat after reloading the source.

**Actual:** a thin empty menu opens, approximately **8 px high**, with **zero menu items**. Neither Cover this column nor Make an exercise appears. Header cover buttons still work. A diagnostic `contextmenu` event on the same cell makes the expected actions appear; choosing them saves correct exercises that can be reviewed next day. That workaround is not a successful phone interaction.

**Expected:** the hold identifies its cell and presents the relevant actions, or the phone supplies an equally discoverable touch control.

**Reproduced:** **3/3** observations, two different cells on Day 1 and another after a fresh reload on Day 3. Holds used `pointerdown(pointerType: 'touch')`, an 800 ms wait and `pointerup`; this establishes the browser touch-pointer path, not native iOS selection behavior.

**Evidence:** [first empty cell menu](phone-d1-cell-menu.png), [second cell](phone-d1-cell-empty-repeat.png), [fresh reload](phone-d3-empty-cell-fresh.png). Driver: `hold` in [phone-d1.cjs](phone-d1.cjs), [fresh repeat](phone-d3-table.cjs). [Column cover still works](phone-d1-covered.png).

**Suspected code:** `apps/desktop/src/Reader.tsx:454` returns no actions when `at.current` is unset; `:475` sets it only on `contextmenu`. The touch-pointer hold opens Radix’s menu without that event. The table’s `WithMenu` at `:470` also does not enable the shared `hold` path described in `Menu.tsx:95`.

**Suggested fix:** identify the cell at touch-down/hold as well as right-click, and use Ore’s shared phone hold behavior. Guard a fresh touch hold with no preceding mouse event, including a second cell and a reload.

### 3. A grouped table value offers an exercise it cannot make

**S2 · Mac.** The action fails with CLI syntax instead of a learner-facing next step.

1. Add the supplied River field guide and open it from a fresh page.
2. In **Grouped observations**, find February’s **18 cubic metres per second**. Its blank Site cell continues North reach, as the paragraph above explicitly explains.
3. Right-click the value → **Make an exercise of this cell**.
4. Reopen the source and repeat.

**Actual:** `Couldn’t make the exercise: missing --row <the row’s name>`. The menu presented an actionable choice but there is no field to supply that flag or clarify the row. No malformed exercise was saved. On phone, a diagnostic mouse-menu event reaches a plainer row/column refusal; native touch is blocked by finding 2.

**Expected:** either obtain an unambiguous row label before creating the exercise, or explain the limitation before promising the action. The table’s ordinary blank measurement cell correctly remains blank when its column is covered.

**Reproduced:** **2/2 Mac**, Days 1 and 2, including reopening. One phone diagnostic observation is supporting evidence only.

**Evidence:** [first refusal](d1-grouped-cell-failure.png), [reopened repeat](d2-grouped-cell-failure.png), [phone diagnostic refusal](phone-d3-grouped-error.png); [source input](inputs/river-table.md).

**Suspected code:** `apps/desktop/src/Reader.tsx:443` reads only the physical first cell as the row name; `:457` offers Make solely because the target value is nonempty. `packages/cli/src/cmd-study.ts:118` rejects the empty row before core’s more readable validation at `packages/core/src/cell.ts:18`.

**Suggested fix:** ask for a meaningful row label when one is missing, keeping enough context to distinguish February from January. At minimum, replace the raw CLI refusal with actionable wording; do not silently infer an ambiguous group label.

### 4. Opening a slow Exercises sheet looks broken; a failed read has no retry

**S3 · Mac.** The overlay blocks the page while giving no sign that it is working.

1. From a fresh page, open the AI skill.
2. Set `window.__ORE_SLOW = { cards: 1800 }`.
3. Open AI’s menu → **Edit exercises…**. Inspect it after 1.1 seconds.
4. Close, reset the hook and repeat. For the error variant, use `window.__ORE_FAIL = { cards: "Disk temporarily unavailable" }` and then clear the failure while the sheet remains open.

**Actual:** the slow read shows a thin blank panel: no heading, loading status or close control. Rows become usable at **2,251 / 2,254 ms**, including the deliberately injected 1,800 ms delay and screenshot overhead. The failed-read variant shows the error but has **zero buttons** and no Try again. Recovery requires closing and reopening the sheet.

**Expected:** an opening status while the list loads and an in-place Retry after a failed read, with an obvious dismissal control.

**Reproduced:** slow read **2/2**, failed read **2/2**. These are controlled state checks, not claims that normal reads took two seconds; normal source/skill sheet openings measured 222/347 ms.

**Evidence:** [slow first](d2-sheet-blank-1.png), [slow repeat](d2-sheet-blank-2.png), [error first](d4-read-error-1.png), [error repeat](d4-read-error-2.png). Scripts: [slow reads](d2-skill.cjs), [failed reads](d4.cjs).

**Suspected code:** `apps/desktop/src/Exercises.tsx:28` reads on mount/library change; `:88–91` renders only error text or `null` while loading.

**Suggested fix:** show a short opening state after the normal delay threshold and provide Retry and Close in the error state. Retry should reissue the same scoped read without leaving the source or skill.

## UX misses

- **Which source does this exercise belong to?** The AI sheet has **59 rows** on both devices, several with identical question titles, but no source names or way to narrow the list. I expected to identify the passage I meant before changing its exercise. Add compact source attribution or source grouping within the skill sheet; a search/filter would help a larger list. Observed on both devices and on reopening. [Mac](d2-skill-sheet.png), [phone](phone-d2-skill-sheet.png).
- **The phone skill’s actions are somewhere else.** From the skill page I had to return to Today, open the drawer, hold AI and choose Edit exercises—**four actions**. I read `PhoneApp.tsx` to discover that route; the skill page did not disclose it. Put the existing skill actions behind a menu on that page. Used the route on Days 2 and 4.
- **The sheet gives neither orientation nor an exit.** Empty sheets say only “No exercises yet”; there is no visible title, Done/Close, or explanation of how exercises appear. On phone I had to guess that tapping the background dismisses it. Add a sheet title/close control, and explain the next step only in the empty state, including that AI drafting runs on the Mac. Seen in empty source and populated skill sheets on both devices. [Mac empty](d1-no-exercises.png), [phone empty](phone-d1-empty.png).

## Known rows seen come back

**F1076** recurs in the new Exercises sheet, finding 1. Its existing Review editor fix was not retested or claimed broken. F1163’s new source/skill entry points and saved edit/retire behavior worked; F1162’s ordinary Mac cell menu worked. The phone touch failure is a neighboring path, not evidence that the Mac right-click fix reverted. No other known row is claimed as a regression.

## Saved files, dates and counts

[Mac review/session audit](audit.json), [phone IndexedDB audit](phone-audit.json), [Mac card checks](card-checks.json), [Mac strength responses](skill-stats.json), [phone strength readings](phone-stats.json).

| Day | Mac ratings / new / credited review | Phone ratings / new / credited review | Saved session results |
| --- | --- | --- | --- |
| Dec 1 | 2 / 1 / 35,436 ms | 1 / 0 / 466 ms | Mac: one miss, then one kept (+2 days); phone: one miss |
| Dec 2 | 2 / 2 / 53,539 ms | 3 / 3 / 16,945 ms | Both table reviews: 2 kept, +5 days; phone’s separate edited-source review: 1 kept, +2 days |
| Dec 3 | 1 / 0 / 503 ms | 1 / 0 / 428 ms | Both: 1 kept, 1 rescued, +24 days, Teaching cut |
| Dec 4 | 1 / 0 / 296 ms | 1 / 0 / 453 ms | Both: 1 kept, 1 rescued, +11 days |

The table exercises were created on Dec 1, reviewed as New on Dec 2, and scheduled to Dec 5 on both devices. The Mac edited source exercise was rated Dec 1 and scheduled to Dec 3; the phone counterpart was rated Dec 2 and scheduled to Dec 4. Due timestamps are retained in the audits. Editing and retiring/restoring did not themselves add ratings. A file may still say `state: draft` after its first rating: effective live state is derived from the review log, as specified. No daily new-limit exhaustion claim is made.

The Mac’s **2,084-character** question survived save, reopen and another answer edit. Phone’s long question also survived, with the final wording present in its IndexedDB card. The source question and both table answers match their saved cards. Retiring the maintained skill exercise changed **23 → 22 cut gems**, Undo restored **23**, on **both devices**; ready/win-back stayed **16 / 7**. Mac stats responses show live exercises **51 → 50 → 51**, consistent with the retirement and restore.

Review credit is the sum of saved `elapsed_ms`, capped at three minutes per rated exercise (`packages/core/src/study.ts:142`); none of these ratings reached that cap. Driver pauses during active Review count, so these are accounting checks, not human productivity measurements. End screenshots were taken during their entrance animations: the receipts above are verified, but **final ring numerals and fully settled reward pixels are not certified**. The phone additionally wrote zero-review session receipts around its rated sessions; those did not inflate the saved rating totals and are not reported as learner harm.

## Where the minutes went

Measured portions only. “Unmetered” means no continuous timer was kept, not zero. Waiting overlaps adding/review; columns must not be summed.

| Day | Review credit, Mac / phone | Reading and maintenance | Adding | Waiting measured | Lost or avoidable work |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:35.436 / 0:00.466 | Source corrections; table reading; unmetered | 0.831 s Mac, 0.156 s phone | 0.860 s review entry; 0.222 s sheet; 0.215 s save; 0.435 s cell creation | Two Mac unfinished drafts and one phone draft lost; grouped-row refusal; phone empty menus |
| 2 | 0:53.539 / 0:16.945 | Table recall, skill maintenance, long phone question; unmetered | None | 0.347 s skill sheet; two injected slow-read trials 2.251/2.254 s | Another phone draft lost; repeated grouped refusal; finding a skill exercise among 59 rows |
| 3 | 0:00.503 / 0:00.428 | Long Mac question; interrupted save; phone table revisit; unmetered | None | Save failure latency not separately measured | Failed Mac rewrite lost; phone empty menu after fresh reload |
| 4 | 0:00.296 / 0:00.453 | Repeat failed save, read recovery, stats reconciliation; unmetered | None | Failed-read recovery not separately measured | Second failed rewrite lost; two close/reopen recovery cycles |

## Felt slow

All recorded action timings, slowest first. Most are usable completion timings, **not** measurements of first visual acknowledgement. They are not all bugs.

| Time | Action | Interpretation |
| --- | --- | --- |
| 2,254 ms | Mac D2 slow sheet, repeat | 1,800 ms injected; blank at 1.1 s; screenshot overhead included |
| 2,251 ms | Mac D2 slow sheet, first | Same controlled loading-state defect |
| 860 ms | Mac D1 confirm review selection → exercise usable | Review opened successfully |
| 831 ms | Mac D1 import River field guide → heading | Completed import |
| 435 ms | Mac D1 create depth exercise → success notice | Correct saved exercise |
| 347 ms | Mac D2 open skill Exercises → first row | Normal read |
| 222 ms | Mac D1 open source Exercises → row | Normal read |
| 215 ms | Mac D1 save question/answer → row | One-row sheet; save completed |
| 211 ms | Mac D1 Again → next exercise | Rating saved |
| 156 ms | Phone D1 add pasted River guide → heading | Completed import |
| 106 ms | Phone D1 Start review → picker | Picker appeared |
| 62 ms | Mac D2 press Save → another row available | Optimistic UI only; not a disk-save timing |
| 49 ms | Mac D2 check “Open” → ratings | Exact Fact answer |
| 46 ms | Mac D2 check “2.5 metres” → ratings | Exact Fact answer |

The Mac’s background prequestion message progressed to “taking longer than usual”; completion was not timed or assessed. Locator timeouts caused by my initially wrong role/name or by addressing a screen behind the active one are automation mistakes and are excluded from learner waits.

## What passed

- Source and skill Exercises entry points exist on Mac and phone.
- Saved question/answer edits, Undo/Redo and subsequent reopen preserve the intended wording on both devices.
- Source and skill retirement, Undo, Redo and restore update the sheet and saved/effective state on both devices.
- Review displays the edited source question and answer on both devices.
- Long questions save and can be reopened and edited again on both devices.
- Mac ordinary cell menus work without covering the column first.
- Cover/reveal works on both devices and leaves genuinely empty value cells blank.
- A linked cell produces its displayed answer (“Open”), with no link markup in the exercise.
- Table exercises saved on Dec 1 appear as New on Dec 2 and accept correct answers; phone creation required the diagnostic mouse-menu workaround.
- Skill cut-gem counts decrease on retirement and recover on Undo on both devices.
- Failed exercise saves leave the previous canonical text intact and show the write error, although the attempted draft is not retained.
- All test pages/contexts were closed and the driver exited. No server or extra browser was launched.
