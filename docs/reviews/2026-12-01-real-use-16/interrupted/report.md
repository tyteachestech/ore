# Interrupted — four days of starting and leaving

Used the supplied Mac release page and separate iPhone build in WebKit over **December 1–4, 2026**, with forward-only `setSystemTime` changes and real timers. Covered unfinished Dig explanations and real follow-up questions, Forge reflections, review before rating, skill-note typing, delayed imports, tutor replies interrupted by reload, and skill toggles renamed, reordered and given duplicate titles. **Three repeated findings**, with the inaccessible Dig answers the largest loss. These were compressed visits, not four full-length learning sessions; Day 3 deliberately had no review. Skipped native app termination, native iOS keyboard behavior, cross-device sync, bonus laps, new-exercise-limit saturation, and diagrams (none encountered). The phone has no tutor or AI follow-up questions, so its equivalent checks used Dig writing and the visible non-AI behavior. Did not test the other round-16 assignments: Finder rename, Feed removal, Exercises sheets or table menus. Source checkout: `8b45e30ca22f5d845afe9463fde41e570ebd8594`. [Friction log](log.md).

## Findings

### 1. F1167 returns after 24 hours: unfinished Dig answers become unreachable

**S1 · Mac · 2/2 Digs after more than 24 hours; 0 failures in the same-day/next-morning controls.** Two submitted answers and two unfinished answers, **293 characters**, became inaccessible through the app. Starting the second Dig also replaced the first Dig's only retained answer draft; its canonical record still contains no answers. The second remains in local storage but has no recovery route on screen.

From a fresh page of the supplied seed:

1. Open Learning and set a goal, for example “Explain retrieval practice to a beginner and use it in a workshop.”
2. In *The Testing Effect*, mark two more passages as Key points. The seed has only one; this run added the sentences beginning “Effortful retrieval…” and “Space the tests out…”.
3. Open Learning → Dig, give a brief explanation that leaves something out, and press Done. Wait for the two real follow-up questions.
4. Answer the first, press Answer, and type part of the second. Reload without pressing Dig's Close/Esc.
5. Return the next morning: pressing Dig resumes the second question correctly. Leave by reload again.
6. Return the following evening, more than 24 hours after the Dig began. Press Dig.

**Actual:** a blank initial explanation replaces the interrupted questions, with no indication that previous answers exist. First Dig: began Dec 1 at 18:01, resumed Dec 1 at 21:00 and Dec 2 at 08:00, blank Dec 2 at 21:00. Second: began Dec 2 at 21:00, resumed Dec 3 before 14:00, blank Dec 3 at 23:30. The first Dig's follow-ups are absent from its saved `digs.json`, and the next Dig replaces its per-skill local draft.

**Expected:** preserve and expose unfinished answers after an ordinary next-day interruption. If an old Dig should not automatically resume for learning reasons, offer the previous work explicitly; do not make it unreachable and then replace its only copy.

**Evidence:** [first answer draft before expiry](dig-local-d2.json), [same-day resume](d1-dig-resumed.png), [next-morning resume](d2-dig-resumed.png), [first blank return](d2-dig-expired.png), [second before interruption](d2-second-dig-before.png), [second blank return](d3-dig-expired-2.png), [final local drafts](mac-final-local.json), [canonical Dig records](audit-d4-end.json). Dig IDs: `01M8T7S8QQ8E58Z7GEJJKXEFCC` and `01M8X4CDKCRG870HYRSEPY7F8D`.

**Suspected code:** `apps/desktop/src/Dig.tsx:73` refuses a Dig older than `86_400_000` ms based on its creation time, although `:39` retains answers for 30 days. `:87` stores one answer draft per skill, so a new Dig replaces the older one. No 24-hour cutoff is stated on screen.

**Suggested fix:** resume an unfinished Dig while its retained draft exists, or provide a recoverable previous attempt when starting fresh. Store unfinished answers by Dig ID and do not overwrite one attempt with another.

### 2. Returning mid-rating loses the completed Check step

**S3 · Mac and iPhone · 2/2 checked Facts per platform, on Days 2 and 4.** All typed words and confidence survived; the learner had to check the same answer again before rating. No duplicate rating was written.

1. From a fresh page, start review and reach the testing-effect Fact, or the AI Fact “Name the five workflow patterns.”
2. Type its exact answer, choose Sure, press Check and wait for Again/Hard/Good/Easy.
3. Advance the simulated clock by a few hours with `setSystemTime`, then reload while the rating buttons are visible and return to review.
4. On Mac, press Start review and confirm its selection. The iPhone returns directly to Review.

**Actual:** the same answer is back in the editable field, but the completed check and rating buttons are gone. Another Check is required. The initial No idea/reveal interruption also reset, but the finding counts only the two typed-and-checked cases.

**Expected:** return to the rating step already reached, retaining the completed feedback with the draft until the learner rates or deliberately revises it.

**Evidence:** [Mac Day 2 before](d2-checked-before.png) / [return](d2-checked-return.png), [Mac Day 4 before](d4-checked-before.png) / [return](d4-checked-return.png), [phone Day 2 before](p2-checked-before.png) / [return](p2-checked-return.png), [phone Day 4 before](p4-checked-before.png) / [return](p4-checked-return.png). [Six actual ratings](reconciliation.json).

**Suspected code:** `apps/desktop/src/Review.tsx:74` retains text, confidence and elapsed time but not the checked phase/feedback; restoration at `:353–358` rebuilds the answer draft. The richer `Shown` type at `:67` is used for in-session restoration instead.

**Suggested fix:** retain the checked state alongside the exact question and answer. Invalidate it only when the question or answer changes. This run verified Facts; it does not claim a measured repeat AI-grading cost for Explain.

### 3. Moving a closed toggle past its namesake unfolds it

**S3 · Mac and iPhone · 2/2 controlled moves on each platform; an additional Mac exploratory move showed the same result.** The phone move used the attached-keyboard shortcut after tapping the title, not a native touch drag. Note text was preserved.

1. From a fresh page, open Learning → Your note. Paste/create two toggles with the same summary, such as “Before a meeting”, and different body text.
2. Close the first toggle and leave the second open. Reload and verify that the first is still closed: this part of F1171 now works.
3. Place the caret in the first toggle's summary. Press **Shift–Command–Down**, Ore's Move block down shortcut.
4. Inspect both toggles and reload again. Close the new first toggle and repeat the move for the second reproduction.

**Actual:** both toggles are open immediately after the move, and stay open after reload. Moving the closed toggle while it had a unique title preserved the fold. Renaming a closed toggle and restoring fixed duplicate-title folds also passed.

**Expected:** the fold should travel with the moved block, including when another block has the same title.

**Evidence:** [Mac before](d3-dup-move-before.png) / [after](d3-dup-move-after.png), [Mac repeat before](d3-dup-move-before-2.png) / [after](d3-dup-move-after-2.png), [phone before](p2-move-before.png) / [after](p2-move-after.png), [phone repeat](p2-move-after-2.png). [Final saved note](audit-d4-end.json) retains the bodies.

**Suspected code:** `apps/desktop/src/editor/NoteEditor.tsx:1147–1151` dispatches the block move; `editor/folds.ts:15–22` identifies a fold by title plus occurrence, and `:35–43` records the resulting DOM classes. This appears to lose the moved block's identity when same-title nodes are reconciled; that diagnosis is an inference, not a patched/tested cause.

**Suggested fix:** preserve the moved node's fold across the editor transaction instead of relying only on the post-move title/occurrence and DOM class. Guard the same-title move alongside the existing reload cases.

## UX misses

- **Forge hides an interrupted reflection.** Mac 2/2 and phone 2/2: the app correctly returns to the try, but shows “I did it” instead of the half-written “How did it go?” field. One extra press recovers all the text. Expected the open reflection to return visibly. Initialize the reflection view from its retained draft, or label the action “Continue reflection”. Suspect `Forge.tsx:493` (`did` starts false), compared with draft restoration at `:187`. [Mac return](d3-forge-return.png), [phone return](p3-forge-return.png).
- **A reopened tutor starts at New chat, hiding the interrupted conversation.** Mac 2/2: Open tutor → Chats → the title, **three presses**, were needed to find the submitted question. The question was saved and retry was available. Expected the last chat or a clear continue action. Restore the last selected chat when reopening. The error about port 1768 came from the mock's aborted fetch during reload; it is a harness artifact, not an app finding. [First return](d1-tutor-return.png), [recovered chat](d1-tutor-recovered-error.png), [second recovery](d3-tutor-resume.png).
- **Dig's long wait says nothing about what is happening or what can be left safely.** Two real waits were **at least 71.084 s and 75.263 s**, measured from just after the Done press returned to the answer field becoming usable. The mole animation is visible, but no visible reading/waiting text, long-wait update or safe-to-leave guidance appears. Expected the same plain waiting guidance used by other AI surfaces. Reuse the long-wait behavior for Dig. Suspect `Dig.tsx:215–218`. [Wait](d1-dig-wait.png). This is not a claim of a completely blank or silent screen.
- **Dig resume is undisclosed on the skill page.** The same-day and next-morning controls required pressing the unchanged “Dig” button to discover it would resume. Expected “Continue Dig” while an unfinished attempt exists. This matters more after the blank return in finding 1, because the learner cannot distinguish safe interruption from expired work.

The one-key-point Dig ended without questions or an explanation once. It remains a single observation in the log, not a twice-confirmed finding. I read the code to learn that two Key points are required; the screen should have explained that result.

## Known rows seen come back

- **F1167**, beyond its new one-day resume window: finding 1. Its same-day and next-morning paths passed.
- **F1170 and F1171 reload paths passed.** Finding 3 concerns moving same-title toggles; it is not a claim that the original duplicate-title reload bug remains.
- **F1067, F1099/F1104 and F1146's draft retention held** on the sampled paths. Forge's hidden reflection and tutor's hidden chat are access costs, not claims that their words were deleted.
- **F1013/F999 recovery held:** a Mac skill-note write injected with `ENOSPC` retained its text, then saved after reload removed the injected failure.

## What passed

- Mac Dig resumed the submitted first answer and unfinished second answer on same-day and next-morning returns under 24 hours.
- Phone Dig explanations survived interruptions and saved once under the correct local date, without claiming AI feedback.
- Both devices reopened the correct Forge try and kept unfinished reflection text across days.
- Mid-typing Mac and phone skill notes survived reload; the failed Mac note save recovered and reached the canonical file.
- Unique fold rename, two equal titles with different fold states, and unique-title block movement passed; folds survived ordinary reload on both devices.
- Mac import interrupted during an 8-second delayed response produced one complete source, without duplicating it.
- Phone import interrupted during a synthetic 5-second web response resumed from Coming in/Reading and produced one complete source, still readable on Day 4.
- Both interrupted Mac tutor questions remained in saved chats; no source note or sent question was silently deleted in those cases.
- Three ratings per device were saved exactly once. All six saved due dates and stability values match ts-fsrs replay at retention 0.92; every session end's review count matches its actual rating count.
- Day 3 has zero ratings on both devices; no review or daily credit was invented for that missed-review day.

## Saved-day reconciliation

[Reconciliation](reconciliation.json) derives the Mac records from its assigned library and the phone records from its **IndexedDB overlay**, not its unchanged seed directory. The seed already contains a December 1 finishing review; it is excluded from this tester's work. Every tested exercise was already introduced, so no new-exercise allowance was consumed. Limit saturation was not tested.

| Local day | Mac ratings / credited review | Phone ratings / credited review | Saved result |
|---|---:|---:|---|
| Dec 1 | 1 / 23.501 s | 1 / 15.957 s | Again on testing-effect Fact; due Dec 2 at about 11:00 PST |
| Dec 2 | 1 / 180.000 s | 1 / 180.000 s | Good on same Fact; due Dec 5 at 23:00 Mac / 17:00 phone |
| Dec 3 | 0 / 0 | 0 / 0 | Reading/writing only; no review |
| Dec 4 | 1 / 180.000 s | 1 / 180.000 s | Good on workflow-pattern Fact; due Dec 14 at about 11:00 PST |

**Clock caveat:** advancing system time while an answered review is still mounted makes its unload save carry elapsed time up to the draft's cap. Thus the three-minute credits on Days 2 and 4 include the artificial time jumps; they are not three minutes of observed thinking. Review credit is capped at 180,000 ms per rating (`review-session.ts`, `study.ts`). I do not report these synthetic elapsed values as an app timing bug.

Settled endings on Days 2 and 4 showed **3 min, one memory kept**, with **+3** and **+12 days of memory**, matching saved session summaries. Day 1 saved one miss and zero kept; its Mac screenshot was captured before all entrance animation settled, so it is not used to validate the numerical ring. [Mac Day 4](d4-end.png), [phone Day 4](p4-end.png).

The Dig records preserve the original explanations but no follow-up answers for the two interrupted attempts. Local draft evidence shows why the first became lost when replaced and the second remains technically stored but unreachable. The final Mac and phone notes retain all typed content. Phone imported article body contains both paragraphs and its heading; Mac Markdown import body retains the supplied input.

## Where the minutes went

This is a partial measured budget, not a stopwatch of the whole run. Saved review credit is shown separately from actual wait measurements. Reading and writing duration was not continuously timed; tooling, code inspection and report preparation are not learner time.

| Day | Review credit, Mac + phone | Reading / applying | Adding | Waiting / lost effort |
|---|---:|---|---|---|
| 1 | 39.458 s | Dig, Forge reflection, notes, tutor; unmetered | One try on each device | First Dig ≥71.084 s; hidden reflection/chat recovery; no Dig loss yet |
| 2 | 360 s, synthetic-clock affected | Resume Dig, fold and rename toggles, checked review | One source on each device; Mac press 24 ms, completion not continuously timed; phone response held 5 s | Second Dig ≥75.263 s; first 154 answer characters become inaccessible; extra Check on both devices |
| 3 | 0 | Repeat reflection/tutor recovery, same-title reorder, Dig return | None | Second 139 answer characters inaccessible; repeated re-folding and draft-recovery presses |
| 4 | 360 s, synthetic-clock affected | Failed-note recovery, checked review, phone Dig and imported reading | None | Extra Check on both devices; phone overnight draft recovered |

## Felt slow

[Every retained interval, slowest first](felt-slow.md), generated from [raw timings](timings.jsonl). The two dominant waits were Dig's real AI questions (≥75.263 s and ≥71.084 s). Phone launch to usable Start review took 1.124 s; Mac start-review confirmation to usable No idea took 823 ms. Most measured reload navigation responses were 69–308 ms, followed by a fixed 650 ms observation pause: **those are navigation timings, not full screen-ready latencies**. The first Mac rating interval deliberately includes a 400 ms observation wait. No twice-confirmed, wholly unacknowledged one-second wait was established.

## Limits and cleanup

- Library mutations came through the app; no repo code or shared findings file was changed. Output is confined to this folder.
- Phone taps used touch mode at 390×844, dark, 2× screenshots. Text editing and Move block used keyboard APIs, so native software-keyboard positioning and touch-only reorder are not certified.
- The phone's delayed article was a synthetic HTML response installed with `page.route` for a URL entered through Add. Its purpose was interruption/recovery, not live-site extraction quality. Mac delay used `__ORE_SLOW`; failed note used `__ORE_FAIL`.
- Two real Mac tutor requests were interrupted while pending. The mock turned aborted fetches into a bridge error, so this run does not claim native background completion behavior or judge the lost reply stream as an app bug.
- One main working context was used at a time, first Mac, then phone. A second Mac page was briefly used while Dig waited, then closed. The working pages/context and interactive runner were explicitly closed.
- **Setup cleanup limitation:** the first helper was accidentally started without an interactive terminal. Its stdin closed, leaving an idle WebKit connection that I could not terminate through that session. Process inspection was denied by the sandbox; an exact-script `pkill` failed because it could not get the process list. It performed only the initial Home read and no journey mutations. This residual connection is not claimed cleaned up; the initial setup also means the one-context limit was not perfectly maintained. No supplied browser/server was started or stopped.
