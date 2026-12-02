# Quiet iPhone — five days

Used the supplied iPhone build in connected WebKit at **390×844, touch, dark, 2×**, on **December 2–6, 2026**, advancing only with `setSystemTime` before reloads. Read/recalled the testing-effect and agents material, added two short authored sources, organized sources and skills, rated one exercise each day, used Later, and tested all five requested delete confirmations. **Two new findings, one UX miss; no lost saved content found.** F1195 passed twice. These were compressed visits, not five full 10–60 minute sessions. Skipped Mac, real AI, native shake/swipe recognition, simulator, VoiceOver speech, goal/bonus-lap saturation, missed-day behavior and new-exercise-limit saturation. Long presses use the repository's synthetic touch-event approach; taps use Playwright touch. The same page retained the five-day library. Live feed access failed, so Unfollow used an explicitly authored feed response. See [log](log.md), [action checks](checks.jsonl), [saved-record reconciliation](reconciliation.json), and [changed records](final-changed-records.json).

## Findings

### 1. Archiving the source being read leaves focus nowhere useful

**S2 · iPhone · 2/2, days 2 and 4, across a reload.** This affects returning to the library and undoing a mistaken archive. Saved content remains intact.

From a fresh page:

1. Open a source from Sources. This run used the added **My retrieval routine**; its initial title was Quiet practice.
2. Open **Source actions**, then tap **Archive**.
3. Inspect focus after the sheet and reader close.
4. Press **⌘Z** to simulate the undo gesture. Inspect focus again.
5. Reload, reopen the restored source, and repeat.

**Happened:** Archive returned to Sources/Today with `document.activeElement.tagName === "BODY"`. Undo restored the source in the list, but focus remained BODY. Neither outcome focused a named control. The second run checked after a 400 ms settling interval, then again after undo. A touch user can tap a row; keyboard and assistive navigation have no deliberate landing point. This is an observed DOM-focus defect, not a claim about actual VoiceOver speech.

**Expected:** hand focus to a stable named control, such as **Open menu**, when removing the focused reader. Undo should retain that valid landing point or focus the restored source row.

**Evidence:** [first undo](d2-archive-undo.png), [repeat](d4-archive-undo-focus-repeat.png), `archive` and `archive focus repeat` records in [checks.jsonl](checks.jsonl). Screenshots show the restored list; the JSON records establish focus. The saved source is restored, with its body and status intact, in [final-changed-records.json](final-changed-records.json).

**Suspected code:** `apps/desktop/src/phone/PhoneApp.tsx:1006` closes the reader with `setOpenId(null)` without focus handoff. The nearby add-undo path at `:970–978` already implements the handoff for F1195.

**Suggested fix:** reuse the focused-reader handoff for Archive, preserving the list's stable control when the reader closes. Guard Archive → Undo with a phone focus check, alongside the existing add-undo check.

This is a neighboring path, **not an F1195 recurrence**: undoing an add correctly focused Open menu in both tests.

### 2. Redo brings routine success toasts back

**S3 · iPhone · rating Redo 2/2 on days 1 and 2; also observed after source rename, pin, move and archive, and skill move/rename/archive.** The writes and history work. The problem is repeated notification noise contrary to the supplied quiet-change requirement.

From a fresh page:

1. Start review, reveal/check an answer, and tap a rating such as **Good**.
2. Observe that the original rating produces no toast.
3. Press **⌘Z**. The permitted **Undone: Rating** toast appears and the rated exercise returns.
4. Press **⇧⌘Z**. A **Rating** success toast appears over the next exercise.
5. Repeat in another session/day. Alternatively, rename a source, undo, then redo it.

**Happened:** Redo always took the ordinary success message through the toast renderer. Examples include **Rating**, **Later**, **Renamed to “My retrieval routine”**, **Pinned “My retrieval routine”**, and **Moved “My retrieval routine” to Done**. No toast had an Undo or Redo button. No wrong tap or blocked review button was observed.

**Expected:** redoing a routine change remains quiet, just as the initial change does. Keep the expressly allowed undo acknowledgement, failures, progress and added-content exceptions. This reading follows D398 and the run's explicit “None of these should show a toast”; if Redo acknowledgement is intended as another exception, that should be made explicit.

**Evidence:** [rating, first day](d1-rating-redone.png), [rating, second day](d2-rating-redo-repeat.png), [rename](d1-rename-redo-toast.png), [move](d2-move-redo.png), [skill move](d2-skill-move-redo.png). The review logs show one effective rating after each undo/redo pair, not duplicate reviews.

**Suspected code:** `apps/desktop/src/Toast.tsx:157` calls `again()` with `kind: "info"`; this bypasses the phone quiet classification at `:112–118`.

**Suggested fix:** carry the step's notification policy into Redo and silence routine successes on iPhone, removing/replacing the prior Undone message without a new success toast. Preserve the existing exceptions.

## UX misses

### Removing a question takes leaving the place where I found it

**Where:** day 3, the source's **Collected → Questions**, “Does this hold for kids?” I expected the question's long press to offer its actions. Holding it exposed no menu; tapping opened an answer field with Save/Answered choices. I inspected the question-menu implementation to find the working route through the **Learning** skill page, then held its question row and deleted it there. This is one discovery incident, not a twice-reproduced deletion failure.

**Suggested change:** offer the same question actions from its Collected row, including the existing ask-first deletion. The learner should not need to know which second screen owns a question's menu. Evidence is the day-3 log and [working skill-side confirmation](d3-question-confirm.png); `apps/desktop/src/SkillPage.tsx:822` contains the existing guarded action.

## Known rows seen again

No known fixed row was confirmed to have returned. **F1195 passes 2/2**, on days 1 and 5: undoing a just-added source closes the reader and focuses the button named **Open menu**. Redo restores the source. Evidence: [day 1](d1-add-undo-focus.png), [day 5](d5-add-undo-focus-repeat.png). F1131's old Undo-button interception was not observed: the new toasts contain no such buttons.

## What passed

- Initial source rename, pin, Move to Done and archive were quiet and reversible; restored content survived reload.
- Skill move to Life, rename to Practical AI and archive were reversible; the final `skills.yaml` retains Practical AI in Life, unarchived.
- Later returned the postponed exercise on Undo and advanced again on Redo; it did not create a review record. The day-1 postponed question returned on day 2.
- Rating undo restored the checked answer; Review retained its accessible name and focus. Redo left only one effective rating.
- Delete collection asked first; Undo restored Craft and its skill memberships.
- Delete question asked first; Undo restored the same saved question.
- Delete draft exercise asked first; Undo restored “Which two variables does FSRS track per card?”
- A highlight's bin became **Remove it and its note**; Undo restored the passage and exact note, “Check myself next week before rereading.”
- Unfollow asked first; Undo restored the authored feed subscription in `feeds.yaml`.
- Settings explains shake, three-finger swipe left and swipe right for redo. [Screenshot](d1-undo-settings.png).
- Three consecutive undos formed a compact stack; no control obstruction was observed. All three redos restored the intended changes. [Screenshot](d5-three-undos.png).
- Injected rename failure displayed an error, retained the typed title for retry, and saved after retry; Undo restored the old title. [Screenshot](d5-rename-write-failure.png).
- Confirmation screenshots taken immediately after the tap caught their slide-in animation. A fresh-page settled check placed **Delete “Craft”** at y=788–832, fully within the 844 pt viewport, with a 44 pt row. No clipping finding. [Settled screenshot](d5-collection-confirm-settled.png), [bounds](confirmation-check.json).

## Saved days, ratings and endings

Read the page's IndexedDB file overlay and combined it with its served seed in memory; no whole-library dump was written. Disk seed files alone would not include phone changes. `d1-audit.json` through `d5-audit.json` retain the phone's review/session logs. [reconciliation.json](reconciliation.json) excludes undone ratings by their recorded target timestamp. Dates below are Pacific dates; log timestamps are UTC.

| Day | Effective review | Saved active time | Next due | Session receipt |
|---|---|---:|---|---|
| Dec 2 | Agent versus workflow — Good | 16.163 s | Dec 20 | 1 review, 1 kept, 1 rescued |
| Dec 3 | Hypercorrection — Good | 36.862 s | Dec 9 | 1 review, 1 kept, 1 rescued |
| Dec 4 | Five workflow patterns — Again | 11.165 s | Dec 5 | 1 review, 0 kept |
| Dec 5 | Testing-effect percentage — Good | 49.408 s | Dec 23 | 1 review, 1 kept, 1 rescued |
| Dec 6 | Five workflow patterns — Good | 11.403 s | Dec 9 | 1 review, 1 kept |

All five receipts agree with the effective rating counts. The missed workflow exercise was due Dec 5 and appeared again on Dec 6. No future-due item was identified as incorrectly returned. This is a record consistency check, not an independent rerun of FSRS math or a complete queue-order audit.

Review time counts the rated exercise's active clock, capped at three minutes (`review-session.ts:18`, `:711`; `packages/core/src/sessions.ts:249`). Every tested day was below one minute. Day 1's ending exposed **Under a minute today**, matching its log; the other ending screenshots were captured during their animation, so they are not evidence of a fully settled numeral on every day. No goal or bonus-lap claim is made. All days had reviews; missed-day and daily-limit boundaries were not exercised.

## Where the minutes went

The visits included inspection and automation pauses. I did not keep a continuous category stopwatch, so unmeasured reading/organization time is explicitly missing rather than estimated. The review column is the app's saved clock, not total wall time in Review. “Action intervals” are the sum of sampled timings, including navigation/automation overhead; they are not all waiting or lost learning time.

| Day | Review, saved minutes | Reading / organizing | Adding | Sampled action intervals | Lost |
|---|---:|---|---|---:|---|
| 1 | 0.269 | Short retrieval source; rename, time not measured | One source, 146 ms to reader | 1.531 s, includes abandoned launch | Redo distractions; duration not measured |
| 2 | 0.614 | Source and skill organization; time not measured | None | 0.865 s | Archive focus loss and Redo distractions; duration not measured |
| 3 | 0.186 | Read testing-effect material; note/question cleanup; time not measured | One highlight note | 0.311 s | Question-delete discovery detour; duration not measured |
| 4 | 0.823 | Source/archive recheck; time not measured | Feed fixture, 155 ms | 1.718 s, includes 1 s observation pause | Live-feed attempt failed; actual network duration not isolated |
| 5 | 0.190 | Recall, consecutive undo, write-failure recovery; time not measured | One source, 473 ms to reader | 1.052 s | Redo distractions; duration not measured |

## Felt slow

All measured intervals, slowest first, are in [felt-slow.md](felt-slow.md). The largest genuine completed-action samples were day-2 reload **547 ms**, day-5 add **473 ms**, day-5 reload **472 ms**, and opening the review picker **365 ms**. The **1,057 ms** feed sample includes a deliberate 1,000 ms observation pause and must not be reported as app latency. Later's **114 ms** also includes a 100 ms observation pause. No twice-reproduced unexplained multi-second stall was established. Timing coverage is sampled and does not certify every press's response within 100 ms.

## Harness and cleanup caveat

All direct file writes stayed in `codex-out/quiet-phone`; no application code, findings registry, other tester folder, live library or installed app was changed. The five-day context and the final confirmation-check context were closed. An initial driver was mistakenly started with closed stdin; it remains idle with an extra context because the sandbox denied terminating its client process (**PID 84012**, websocket client port **58874**, not the WebKit server). No test loop runs in it. This exceeded the requested one-context budget, and should be cleaned up by the harness owner. The later active journey used one page throughout. The supplied servers were neither started nor stopped.
