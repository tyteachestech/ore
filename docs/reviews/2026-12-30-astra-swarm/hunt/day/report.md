# A week on the Mac

## 1. Coverage

I walked Dec 30–Jan 5 on master `653fec9c3`, in the assigned Mac WebKit session at 1280×800, 2×, in light and dark. I used the page clock, a full seeded library, live AI, six active days including one interrupted before a rating, and one skipped day. I followed Home through review, reading, adding, highlighting, asking the mole, Finish, skill notes, Ten minutes, planning and reporting real use. I interrupted writes, used Back and Undo, tried a second writer in the same context and checked receipts against files. Six helpers independently traced three parts of the flow. I checked every finding below against WebKit, the saved files or an isolated run of the underlying code. I skipped native shell behavior, iPhone, actual VoiceOver speech, performance benchmarking, edits to the app and layout trials. This is a simulation with controlled answers and clock advances. The [day-by-day log](week.md) includes press counts, time, number checks and limits.

## 2. Findings

All findings are **Mac · ship with a failing regression test** under the swarm rules. No pitch or app change. Mac is the tested platform, including for shared code. Paths are relative to `apps/desktop/src/` unless prefixed with `packages/`. “Both” means independent agreement within the named pair. Home and Review were Alder and Cedar, reading was Larch and Willow, practice was Elm and Fir. “Only” identifies a single helper. I found the additional overlay behavior in [DAY-12] during the walk.

**Four S1, eighteen S2 and two S3.** Three S1s concern Undo [DAY-01–03]. The fourth submits a quiz answer from a different field [DAY-04]. The six isolated checks cover [DAY-10, DAY-14, DAY-17, DAY-18, DAY-20, DAY-21]. I also reproduced [DAY-14] in WebKit.

**Evidence.** From the repo root, `node codex-out/day/check.cjs` rechecks the [captured failures](check.log) without touching the app. A failing exit is expected. [DAY-13] and [DAY-22] have their own browser assertions and screenshots. The linked browser scripts show the exact actions for the original states. Use the steps on equivalent fresh items, as those scripts changed the assigned test library and depend on the day's state. The separate [logic checks](logic.ts) run against current code, with two [red](logic-1.log) [runs](logic-2.log). To run those alone in a fresh scratch library, use

```sh
ORE_NO_ENRICH=1 ORE_LIBRARY="$PWD/codex-out/day/run-$RANDOM-$RANDOM" bun codex-out/day/logic.ts
```

### [DAY-01] Undoing a tutor quotation deletes my own saved note · S1

**2/2, light and dark · Willow only.** Select words in a real reply, delay the next `notes` answer, press Into note, then let new reads run normally. Close the tutor, type a line in the source note, wait for it on disk, release the first answer and press Undo on Added to your note. Both the sentence and quotation were in `notes.md`. One Undo emptied the file. It should remove just the quotation. [Script](quote.cjs) · [light before](both.png) and [after](lost.png) · [dark before](both-night.png) and [after](lost-night.png) · [first file](proof-1798656123948.json) · [second file](proof-1798656183927.json)

`Tutor.tsx:455–464` takes the earlier read as the Undo target. The later append includes the intervening edit, so the base still matches and `packages/core/src/notes.ts:155–179` replaces everything. Return the actual pre-append text from inside the append lock and use that for Undo.

### [DAY-02] Undoing a use can overwrite a newer plan or an earlier reflection · S1

**Two distinct failures, 1/1 each · Elm only for the other writer, Fir only for retry.** Both use the same two unguarded Undo writes.

- Save how it went in Tries. From another page edit I’ll, Return, confirm the new plan on disk, then ⌘Z in the first page. “Ask for an estimate in words before revealing the duration” reverted to the old plan. Undo should preserve the newer edit or report a conflict. The problem fixed for plan edits [F2025] recurs through a use. [Script](writers.cjs) · [four revisions](writers.json)
- With an earlier reflection on file, save another, fail only the second `tried` call during ⌘Z, clear the fault, then ⌘Z and ⇧⌘Z. Three uses became two. The newest reflection replaced the earlier one at its old timestamp. The original survives only in earlier revisions. Undo followed by Redo should restore both dates and texts. [Script](retry.cjs) · [five states](retry.json)

`Forge.tsx:163–179` retains the use timestamp for Redo but undoes whichever use is last, twice. `history.ts:117–124` retries both operations after partial success. `packages/core/src/tries.ts:190–196,210–212` moves the last use into done and then reuses that date. Remove the identified use in one locked operation, checking its timestamp and any plan being restored. Reject a changed target. No format change needed.

### [DAY-03] Undoing a highlight resize removes the note instead · S1

**1/1 with a delayed reply · both reading helpers.** Focus the second of two paragraphs, ⇧↑, H, enter a note and save it. On the first paragraph press H again to shorten the highlight. While the `annotate` answer is delayed, Esc and ⌘Z, then release it. “Undone: Highlight note saved” appeared. The shortened range remained and the saved note disappeared. ⇧⌘Z did not recover it. Expected both paragraphs and the original note [F481 recurrence, D82]. [Script](resize.cjs) · [annotation revisions](resize.json)

`Reader.tsx:2900–2908` changes the range before awaiting the write and registers its Undo only afterward. Register the range change immediately, holding its Undo on that write and dropping the step if it fails.

### [DAY-04] Deleting a line in the tutor records “no idea” in Finish · S1

**1/1 · Willow only.** In Finish choose Skip to questions, type a real quiz answer, ⌘J, type a question in Message the tutor, then ⌘⌫ in that field. The question stayed there. The answer behind the tutor disappeared and `doc.md` recorded `after: no idea`. The edit should affect only the focused field. The overlay is related to [F2568], here reopened deliberately. [Script](keys.cjs) · [focus](typing.png) · [after](typing-after.png) · [saved source](finish.json)

`Finish.tsx:465–478,298–313` accepts the window shortcut even from the tutor and submits the quiz. Ignore events already handled or originating in the tutor and other independent overlays. Keep quiz shortcuts when the quiz owns the keys.

### [DAY-05] Leaving “Source finished” skips drafting and lets Undo remove a Key point · S2

**2/2 exits, one with a previous Key point · Larch only.** Mark a Key point, Finish → Just mark done, wait for “New exercises tomorrow”, press ⌘0 then ⌘Z. The file remained done. Undo demoted the Key point to a plain highlight. Zero drafting requests followed the committed status. The failed-recall bypass also stayed done after Home and Undo. A normal Done started drafting and offered Undo. Same wrong-target outcome as [F482], after navigation. [Script](leave.cjs) · [commands and mark](leave.json)

`Finish.tsx:375–383` commits status, but `:329–352` starts drafting and calls `App.tsx:2480–2490` for Undo only on a later exit. Home unmounts that panel via `App.tsx:769–774,1265–1267`. Record the successful finish exactly once when committed and ensure all exits run the remaining work even if the panel goes away.

### [DAY-06] Finishing one interrupted check-in counts two real uses · S2

**1/1 interrupted, 0/1 uninterrupted · both practice helpers.** Answer Yes, I used it. Fill both questions, choose Start review before saving, Esc, open the same skill’s Tries and save the restored words once. A single demo advanced to “Used again”. The file has a blank use at 13:00:25 UTC plus a second with words at 13:00:29. The uninterrupted check-in attached the words to its one use [D481]. [Script](debrief.cjs) · [before leaving](interrupt.png) · [resumed](resumed.png) · [two entries](double.png) · [file](debrief.json)

`ReviewCheckIn.tsx:123–143` saves first, then amends. `Forge.tsx:377–380` keeps only draft text by try. `skill/TriesView.tsx:81–89,124` resumes through `Forge.tsx:280` as a new use. Retain the saved use timestamp with these drafts, validate it and amend that use on resumption.

### [DAY-07] Back turns a two-minute review into a new full review · S2

**2/2 short, 0/1 full · both Home helpers and Larch.** After two days with no ratings, choose 2 minutes → No idea → Open in source → Back to Review. First return asked “Did it come up?” The second returned to an unanswered exercise, with two session starts. Good after 129,741 ms still advanced to exercise 2. Back should preserve the revealed answer and rating controls, bypass check-in and keep the two-minute stop [D365]. [First](short.cjs) · [check-in](back-VVGD.png) · [second](short2.cjs) · [commands](short2.json) · [normal control](full.cjs)

`App.tsx:945–948` rebuilds review state without `short`. `Review.tsx:1451–1458` now wraps the session in a check-in and remounts it. Clear only `paused` when returning.

### [DAY-08] The mole gets different words from the highlighted passage · S2

**Two routes, 1/1 each · Willow only for the starter, Larch only for resizing.** Check the actual request, independent of reply quality [D380].

- Highlight a sentence, ⌘J, click Explain this simply. Zero selected arguments, zero quoted messages, one pending quotation after sending. The line visible above the field should travel once with this question. `Tutor.tsx:727–741,940–943` gates selection on typed input. Send and consume it for reading starters while preserving unsent draft text. [Script](ask.cjs) · [before](selected.png) · [after](asked.png)
- Highlight “The simplest version”, drag to include the entire sentence ending “complexity should be earned.”, then ⌘J and type a question. The file and Reader held the full sentence. The chip and request contained the original three words. `Reader.tsx:982–988,2900–2906` publishes on ID changes only. Publish when the selected text changes too. [Script](drag.cjs) · [screen](drag.png) · [sent words](drag.json)

### [DAY-09] Not yet is followed by the same question minutes later · S2

**1/1 · both practice helpers · [F2301] returned.** In a skill with an eligible plan, start Ten minutes. Before Your try, press ⌘R, start Review, choose Not yet, Esc from the first exercise, then Skip to Your try. Both screens asked about the same plan that morning. The pending step should skip to Recap [D456]. [Script](again.cjs) · [same plan](again.json) · [second question](asked-twice.png)

`skill/recall-run.tsx:108–115,132–137,170–177` freezes eligibility before Review marks the plan asked. Recheck at entry to the step, including the setting. Leave an answer already in progress alone.

### [DAY-10] A retry six minutes after a miss earns a six-month comparison · S2

**2/2 fresh libraries · both Home helpers.** Run the logic check “split retry”. Enter a written explanation in January. In August miss it, end the session, then pass the owed retry six minutes later in another session. The receipt paired “first words” with “just read it”. The skill correctly had no pair. A genuine recall a week later got no comparison because the retry consumed the 28-day slot [D483].

`packages/core/src/sessions.ts:243–245,283–285` uses the first answer in this session. For the comparison only, intersect that set with the eligible first answers across the full history, as in `packages/core/src/study.ts:368`.

### [DAY-11] Finish says a skipped recall was saved · S2

**1/1 forced save failure · both reading helpers.** Type a unique Free recall, fail `recall` with “disk full”, Continue, then Mark done without saving. “Your recall, saved to the source note” appeared despite an empty `notes.md` and no such recall in `doc.md`. Omit the claim. This was the whole source, distinct from the chapter case [F2533]. [Script](finish.cjs) · [receipt](unsaved.png) · [file evidence](finish.json)

`Finish.tsx:281–290,375–383,708–710` tests nonempty input at the end even after bypass. Make the receipt depend on the successful save of that recall.

### [DAY-12] Home’s three-question preview covers Review and lists exercises I just passed · S2

**Overlay 2/2, stale list 1/1 · overlay observed by lead, stale list found by both Home helpers.** Hover Learning or Teaching, click a preview question and keep the pointer still. All three remained in Review and covered the plan field on exit. Moving the pointer cleared them. In Learning I passed all three previewed exercises. On returning Home the list still showed 3/3, with future dates in the logs. Reload changed all three [D154]. [Over Review](hover.png) · [over the plan](under.png) · [stale and fresh IDs](fan.json) · [script](fan.cjs)

`Home.tsx:680–706,711–718` keeps the floating preview open on selection and never resets the requested flag while mounted. Close on launch, invalidate the preview after Review and discard late responses from the previous visit.
### [DAY-13] Choosing a different section brings back the old guided session · S2

**1/1 · both practice helpers.** With Retrieval and Counterexamples both untried, start Ten minutes in AI. It opens Retrieval. Press Reading → Recall → Counterexamples. Step 1 of the old run appeared, still on Retrieval. It took Esc to see Counterexamples. That selection should have opened immediately, with Esc returning to the note [D441, D442]. [Script](switch.cjs) · [after choosing Counterexamples](wrong-part.png)

`skill/SkillDesk.tsx:210,304–308` hides the run while Reading. `skill/recall-run.tsx:79–80,153,198` clears the stored copy but the mounted `ten` still wins over the chosen `partAt`. On an explicit new start, reset the live guided session and reading phase in `fresh()`, keeping the draft.

### [DAY-14] Two sections called Examples share a score and the second never gets a turn · S2

**1/1 in WebKit, 2/2 in the logic check · both practice helpers.** In Teaching, make two Examples headings. Write about predictions under one and counterexamples under the other. Recall just the first, leave the skill and reopen Recall. Both rows said “1 line came · Jan 3”. Only the prediction was in the one saved comparison. Run “both headings offered” for the same structure. Guided practice picked section 0 on all six visits, including after the skip. The untouched section should have no score and should go next [D442]. [Setup](recap.cjs) · [compare](names.cjs) · [both scores](names.png) · [rows](names.json)

`ten-minutes.ts:13–19`, `skill/RecallMenu.tsx:15–22,71` and `skill/SkillDesk.tsx:344` match by heading alone. For repeated names match the saved lines to a unique part. Leave ambiguous results unassigned. Keep name matching for unique headings and the existing file format.

### [DAY-15] A saved comparison is missing until I leave the skill · S2

**2/2 · Fir only.** Recall Retrieval in AI or the first Examples in Teaching. Compare, wait for the result, Esc and open Recall. Neither menu showed a result. Home → skill → Recall revealed it. The files `skills/{ai,teaching}/part-recalls.json` already held 2/2 and 1/1 lines. The unique Retrieval heading isolates this from [DAY-14]. The just-finished comparison should be visible on the first return. [AI run](recall.cjs) · [Teaching run](names.cjs) · [menu before and after](names.json) · [AI after reopening](show-B.png)

`skill/RecallMenu.tsx:15–22` reloads on skill or library changes. `PartRecall.tsx:100–105,120–124` updates the comparison screen alone and `packages/cli/src/answers.ts:159–165` omits this write. Refresh the shared list on a successful comparison, including one marked by hand.

### [DAY-16] The recap still claims a use after Undo · S2

**1/1 · both practice helpers.** In Teaching add a plan, start Ten minutes, Skip to Your try, Save with the optional fields empty, then ⌘Z on Recap. “Undone” and “Logged a use of your try” appeared together. The saved use count fell from 1 to 0. Recap should remove that line. [Script](recap.cjs) · [screen](recap.png) · [two revisions](recap.json)

`skill/recall-run.tsx:183–186` sets `run.tried` only on save and `PartRecall.tsx:392` displays it. Clear or restore it when that use is undone or redone in the same run.

### [DAY-17] A second Good after a miss drops the memory line below the miss · S2

**2/2 · both Home helpers.** Run “recovery line” in the logic checks. On days 1, 61, 126, 127 and 129 rate Good, Good, Again, Good, Good. The last four heights on a 0–1 scale were 1, 0.45, 0.53 and 0.2691. That second success displays as a larger fall than the miss. A successful recall should preserve the recovery [D479].

`memory.ts:43–44` gives only the first success after the miss a lift. `Timeline.tsx:18,55` and `Review.tsx:1008` use shortened histories. Carry at least the preceding height through subsequent successes, computing recovery before trimming the display. Leave the reviews and FSRS alone.

### [DAY-18] An overnight retry adds a day to “Held” · S2

**2/2 · Alder only.** Run “gap after midnight retry”. Miss Jan 1 at 23:55, pass the retry Jan 2 at 00:05, then pass Jan 3 at 09:00. Review says “Held 2 days”. The last exposure was one calendar day ago.

`memory.ts:24–27` groups the two nearby answers under the first timestamp, then measures the next gap from it. `moment.ts:38` prints that gap. Keep the miss for the step but measure the next gap from its last exposure, `was.day.at(-1).ts`.

### [DAY-19] The rating preview says today when the saved date is tomorrow · S2

**1/1 crossing midnight, 0/28 other saved ratings · Alder only.** Start at 23:59 Jan 4. Advance 120 seconds, press No idea, hover Again, then choose it. The forecast made before midnight was for Jan 5 at 23:59 local, now labeled “today”. The rating at 00:01 Jan 5 scheduled Jan 6 at 00:01. The end screen used tomorrow. This compares the scheduled dates [D467]. A separate retry can still come up today. [Script](night.cjs) · [preview](night.png) · [actual dates with offset](night.json) · [end](night-end.png)

`Review.tsx:281,930` and `review-session.ts:400–401` refresh Today on a day change but pass the original `history.next` to `DayLine.tsx:109`. Refresh the open and prefetched forecasts on rollover without clearing the answer. Hide a stale forecast until it is current.

### [DAY-20] A second quick retry can count as proof of explaining · S2

**2/2 synthetic histories · Alder only.** Run “two retries within six hours”. Give the same Explain exercise Again at 23:50, Good at 23:57 and Good at 00:04. The skill records 1 Explained, expected 0. All answers are within 14 minutes of the miss [D480]. This checks the history reader directly. I did not see a single normal queue offer two retries after a pass.

`packages/core/src/then-now.ts:17–22` replaces the previous miss with the first retry before testing the next date. `packages/core/src/today.ts:60–65` counts that answer. Track the last miss per exercise separately from the last answer for the six-hour exclusion.

### [DAY-21] Home promises an archived skill’s exercise tomorrow indefinitely · S2

**2/2 fresh libraries · both Home helpers.** Run “archived drafts promised”. Make one unseen exercise filed only under Learning, then archive that skill. On each of the next three days Today returned 0 due and 1 waiting, which Home renders as “1 new exercise starts tomorrow.” Unarchiving made 1 due. An exercise excluded from daily review should be absent from this promise [D173].

`packages/core/src/today.ts:284` counts all unseen exercises other than retired ones while `packages/core/src/study.ts:241` excludes archived-only skills. `Home.tsx:793,797–803` turns the difference into a date. Apply the same archive check to the unseen count.

### [DAY-22] Show after adding a source opens a note with no sign of the source · S2

**2/2, light and dark · both reading helpers.** From AI’s Note, continue reading Context windows. ⌘N, paste a uniquely titled text into the same skill, Return, Show. Both times I landed on Note with zero copies of the new title visible. One extra click on Reading found it. Show should reveal the saved source [D109, D472]. [First script](note.cjs) · [added](add-A.png) and [Show](show-A.png) · [second script](add.cjs) · [added](add-B.png) and [Show](show-B.png)

`App.tsx:568–575` sets status, place, skill and cursor. `skill/SkillDesk.tsx:60–61,350–351` keeps the Note tab. On Show, explicitly select Reading and the added item, clearing any filter hiding it. Keep the current reading place when Show is left alone.

### [DAY-23] The end screen announces both zero and under a minute · S3

**1/1 · Cedar only · accessibility recurrence of [F1070].** Rate one answer in under a minute, Esc, then inspect the end header. WebKit exposes an image named “0 of 10 minutes today” and a heading “<1 of 10 min”. The visible text and Home both show under one minute. There should be one consistent account. I checked the accessibility tree, without listening to VoiceOver. [Script](less.cjs) · [tree](less.json) · [screen](under.png)

`EndScreen.tsx:196–210` uses whole minutes for the ring at line 206 and `minutesText` for the heading. Hide the redundant ring label with `label={null}` as on Home.

### [DAY-24] I have to log another use to see what I wrote last time · S3

**3/3 on Jan 3, 4 and 5 · Fir only · partial recurrence of [F2771].** After the rest period, Review asked “Did it come up?” for the AI plan. It omitted “I could recall the control case, but not the details of the second project.” Ten minutes showed that line on the same plan. In Review I had to choose Yes, I used it, which already commits another use, to get that context [D465, D481]. [Jan 3](back-VVGD.png) · [Jan 4 comparison](again.json) · [Ten minutes](asked-twice.png) · [Jan 5](day7.cjs) · [file](normal-use.json)

`ReviewCheckIn.tsx:157–165,123–143` mounts the previous reflection only after saving. Reuse the last nonblank reflection from `Forge.tsx:452,466` when asking, keeping the existing choices and their behavior.

## 3. Leads

- Learning showed 44 and had 44 assignments in the final queue. Across the same 159 IDs, two later file reads counted [47](numbers.log) and [51](counts.log). Seven files have an extra Learning tag in the [second check](counts.ts). A simultaneous file snapshot would distinguish later edits from a stale read.
- Esc is ignored during Compare in `PartRecall.tsx:171`. Check whether a slow comparison still leaves a usable way back with the draft intact in both guided and direct recall.
- Review’s Yes issued two unfiltered reads of tries before the questions appeared [`ReviewCheckIn.tsx:127–130`](../../apps/desktop/src/ReviewCheckIn.tsx#L127). Check whether both reads are needed for Undo before removing one. No timing claim.

## 4. What held

- Two Returns reached the first exercise. Good → Undo → Good preserved the written answer and recorded my rating once.
- In full Review, Back returned to the same answer and rating controls. The 137 simulated seconds reading the source were excluded from the 35,355 ms logged.
- The interrupted draft was available after the skipped day. There was no charge for the unrated visit.
- All six visited days’ active totals, eight nonempty session summaries and 29 saved ratings reconciled with the files. The one forecast discrepancy is [DAY-19].
- The final 159 exercises were 149 due plus 10 unseen. All 14 picker counts matched the captured queue and 13 matched the later files. Learning is a lead above. The 62-minute estimate and five Continue reading estimates checked out.
- Finishing Context windows normally saved the recall and produced four new exercise files for the source.
- An uninterrupted Yes followed by both answers added one dated use and saved the next plan. The duplicate required leaving and resuming [DAY-06].
