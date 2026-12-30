# State hunt · 30 December 2026 · 653fec9c3

## Coverage

I checked overlapping reads, writes and failures in the store, lists and Reader, Review sessions, drafts and Undo, and Home’s routes into reading, plans, due exercises and the rebuilt skill page. Birch and Maple independently covered the store and Reader, Ash and Pine covered Review, and Cedar and Elm covered Home and skills. I checked the code and ran every proof myself, including seeded changes in order, delays and failures. I compared settled results with fresh reads of scratch files, logs or draft storage, or with the saved state behind an injected command when isolating a screen. React tests used an in-process DOM. I skipped native builds, real devices, browsers, live AI, sync, the personal library, benchmarks and the full suite. “Both” means the Mac and iPhone share the affected path. Reproduction counts apply only to these test schedules.

## Findings

**9 S1, 16 S2 and 2 S3.** Each is a ship candidate with a failing regression test. None requires a layout pitch. S1 includes loss from the current saved record or recovery draft. Where older revisions remain in an append-only log, the proof shows loss from normal reading and Undo, without claiming that recovery from history is impossible.

Run one command at a time from the repo root with this helper. Each command below names a standalone script alongside the report. [Captured results](evidence.txt) include the assertions, saved values and exit codes. The failure exits are intentional. Unprefixed source paths start at `apps/desktop/src/`. `core/` and `cli/` mean `packages/core/src/` and `packages/cli/src/`.

```sh
state_probe() {
  local script="$1"
  shift
  ORE_LIBRARY="$PWD/codex-out/state/scratch" ORE_NO_ENRICH=1 ORE_DEVICE=state \
    BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 bun "codex-out/state/$script.ts" "$@"
}
```

### STATE-01 · Undoing an answer deletes a line you wrote earlier
**S1 · Both · Ship · Cedar and Elm**

`state_probe elm-answer` and `state_probe cedar-skill undo` reproduced 2/2. Start with a bullet under a heading. Answer a typed question with those same words, press That’s my answer, then Undo. The append correctly skips the existing bullet. Undo deletes it anyway, leaving only the heading. Undo should remove only what the answer added [D472]. This is separate from typing during Undo [F3226].

`skill/QuestionsView.tsx:132–145` registers a removal before the append finishes. `Notes.tsx:216–231,250–258` removes a matching line even when `core/notes.ts:36–38` inserted nothing. Await the append, record whether and where it inserted a line, and reverse only that unchanged insertion. Renew the record on Redo.

### STATE-02 · Undoing a use can erase a later reflection or plan
**S1 · Both · Ship · Cedar and Elm**

`state_probe elm-use` failed all three adverse cases. `state_probe cedar-uses newer` and `state_probe cedar-uses failure` independently failed 1/1 each. Save a use in Tries, record a later use or change the plan elsewhere, then Undo the first save. The newer work disappears and the intended use can remain. With a failure between the two Undo writes, retry leaves an earlier use marked done. Undo should leave later work alone and never undo an earlier use by accident.

`Forge.tsx:163–180,279–282` remembers the use time for Redo but sends untargeted Undo commands. `core/tries.ts:190–197` rewinds the latest state. Reverse the identified use in one locked operation, checking its time, status and plan. Retire the step as stale on mismatch. The ordinary plan edit guard [F2025] does not cover this path.

### STATE-03 · Undo can delete a previously saved highlight and its note
**S1 · Both · Ship · Birch and Maple**

`state_probe birch-reader-existing` failed both orderings. `state_probe maple-reader-create` failed 3/3 crossing cases and passed 3/3 controls. Another writer highlights a passage and adds a note before this Reader refreshes. Drag over the same passage or extend it, wait for the save, then Undo. The original and its note vanish. The same loss seen in [F626] recurs even after the reply. In the opposite order, a reread sees this Reader’s new highlight before its reply. Undo then goes missing, or a typed Key point appears twice for one saved ID.

`highlights.ts:318–335,354–358` infers ownership from the current list. Have `core/annotations.ts:148–172` and `cli/cmd-items.ts:418–436` return whether the command created, extended or reused a mark and its previous span and marks. Merge by saved ID and undo only this change.

### STATE-04 · Restoring a highlight replaces newer words and removes its Key point
**S1 · Both · Ship · Birch and Maple, plus my merge test**

`state_probe birch-reader-remove` and `state_probe maple-reader-remove` failed both stale cases. Edit a note and add a Key point elsewhere, then Remove and Undo in the older Reader. The deletion reply still contains both changes. Undo writes the older note and empty marks. In `state_probe reader-log`, remove while a note save merges two writers’ words. The message says “Both are kept.” Undo then loses the other writer’s words in 34/34 trials. Waiting for the merge first passed 30/30.

`highlights.ts:149–180,235–238,390–395` snapshots the displayed row and replays it without the note comparison in `cli/cmd-items.ts:464–479`. Keep the deletion reply with the prior live status. Restore that revision’s contents, refuse a newer conflicting change and show the result. The earlier fixes for ordering and merged notes [F633, F1090] leave this path open.

### STATE-05 · Deleting a skill-note section crashes the skill page
**S1 · Both · Ship · Elm only**

`state_probe elm-marks` failed 1/1 in the real React component with synthetic heading geometry. Delete the first of two headed sections. The remaining recall button still has index 1 when the new text contains only part 0. Rendering throws `TypeError` reading `parts[i].heading`. The remaining section should keep a working Recall button. The exception occurred during React rendering. Native process behavior was outside the test.

`SkillPage.tsx:572–618` uses positions from the previous parts until the next measurement. Both `SkillPage.tsx:296` and `skill/SkillDesk.tsx:344` mount it. Associate measurements with the parts they describe and skip unmatched positions until remeasured.

### STATE-06 · An older save erases newer typing in an open highlight
**S1 · Mac · Ship · Birch and Maple flagged the overlap. Maple supplied the draft proof**

`state_probe maple-reader-draft` lost 3/3 drafts for a note, question and plan. Close the popup with “A”, reopen while that save is pending, add “plus new thought”, let the old save finish, then reload with the popup open. Reopening recovers only “A”. All three controls with the first save already finished recovered the extra words. This reopens the loss in [F1040] through a late reply.

`Reader.tsx:2505–2511,5001–5007` keeps typing before submission. `highlights.ts:223–251` clears it when the previous submission lands. `reader-source.ts:72–76` then has nothing to recover. Compare the draft revision before clearing and rebase newer words onto the saved note. The phone has an additional visibility save, so I limited the reload claim to Mac.

### STATE-07 · A second Review window erases a newer Quick Quiz answer
**S1 · Mac · Ship · Both found loss, each through a different action**

- Pine only. `state_probe pine-drafts windows` lost 5/5 newer answers. Rate in the main window and type different words in the quiz 1, 43, 119, 215 or 298 ms later on the simulated clock. The main window’s delayed deletion removes the pending newer answer [F2976]. `review-drafts.ts:51–54` and `util.ts:139–146,177–180` let an absent row win unconditionally. Order a rating clear against the specific draft it saw, keeping the protection against replaying an older write.
- Ash only. `state_probe ash-drafts` lost 6/6 saved answers. Leave the main field empty, type in the quiz, deliver the storage event, then change only How sure are you? in the main window. Reload finds a blank answer. Rating alone kept the newer words 6/6. `Review.tsx:786–788,964` calls `review-drafts.ts:45–47` with the stale field. Update confidence only if the draft still matches the displayed answer.

### STATE-08 · Saving a piece of an answer discards the next draft
**S1 · Both · Ship · Cedar only**

`state_probe cedar-skill draft` failed 1/1. Add a piece, switch away and back to the question while saving, then type the next piece. The first save completes. The new words remain visible, but the persisted drafts are empty and reopening loses them. `skill/QuestionsView.tsx:88` remounts the editor. `Questions.tsx:53–61,165–185` deletes by question ID alone. Clear only the submitted draft revision, even across editor mounts.

### STATE-09 · A failed skill save replaces a correction with the older text
**S1 · Both · Ship · Cedar and Elm for plans, Cedar only for goals**

`state_probe elm-add` and `state_probe cedar-skill add` failed 2/2. Correct a new plan while Add is pending, reject the save, then reopen Add. The correction disappears. `Forge.tsx:524–540` writes the submitted text back into draft storage. `state_probe cedar-skill goal` failed 1/1. Submit a goal, reopen it, edit again, then reject the first save. Even the active field reverts. `SkillPage.tsx:500–517` resets it on failure. Restore the submitted text only if the field has had no intervening edit, including a deliberate clear.

### STATE-10 · A second keypress after a failed Undo can duplicate or remove a rating
**S2 · Both · Ship · Ash and Pine for Undo, Pine only for Redo**

Rate A Good, Undo and immediately Redo while the Undo write fails. `state_probe pine failed-redo` wrote Good twice while Review counted one, 5/5. Rate A and B, Undo twice and fail B’s Undo. `state_probe pine failed-undo` and `state_probe ash-review failed` disagreed 5/5 and 6/6. Only B remains rated on disk, Review counts two and A is missing from the queue. The duplicate-rating symptom [F1219] recurs on a rejected write. A failed Undo should restore its history step before another command chooses a target.

`review-session.ts:216–233,363–374,847–849` releases held inputs before `history.ts:117–125` restores the failed step. Drain only after History settles the operation and prevent a mismatched step from writing directly to the log. `state_probe pine mixed` also diverged in 2/5 shuffled runs.

### STATE-11 · A rejected filing still changes which skills own a source
**S2 · Both · Ship · Birch and Maple, plus my file test**

`state_probe store-files` failed 12/12 filing trials. Start under X. Untick X, tick Y, reject the first save and accept the second. A fresh read shows only Y. Undo writes an empty list. It should have saved X and Y, then returned to X. `state_probe birch-actions filing` failed 8/8 of that order. `state_probe maple skills` failed 11/11 first-refused, second-saved cases with two additions. This extends [F1398] from what the list shows to what the file keeps.

`list-actions.ts:163–195` captures two whole lists from the optimistic row. When each queued tick runs, apply its single change to the last successful list and save that base for Undo, including the exercise and archived-skill information belonging to this write. `change.ts:129–135` already tracks a committed value.

### STATE-12 · Undo brings back an exercise already passed elsewhere
**S2 · Both · Ship · Ash and Pine**

`state_probe pine undo` failed 5/5 and `state_probe ash-review undo` failed 6/6. Rate A Good, pass B in Quick Quiz or another session, let Review refresh and confirm B has dropped out. Undo A. The queue shows A, B, C while a new read gives A, C. The external refresh [F173] worked until Undo. `review-session.ts:443–446,724,845` restores an old queue minus retirements only. Preserve intervening outside removals when restoring a snapshot, while retaining the exercise being undone and its valid retries.

### STATE-13 · Two misses across windows give an extra attempt
**S2 · Both · Ship · Ash and Pine**

`state_probe pine miss` failed 5/5 and `state_probe ash-review retry` failed 6/6. Mark A Again elsewhere, return to an untouched A, then mark it Again here. The first refresh left `relearn` false although disk said true. After two misses Review schedules a third turn while the fresh queue excludes A. The learner should get one retry [D21]. `review-session.ts:425–428,443–447` reduces the read to IDs, losing the retry flag used in `ore.ts:288–292`. Merge that flag for surviving entries while keeping session order and in-progress answers. Leave FSRS unchanged.

### STATE-14 · An older Undo or Redo changes the log behind the current Review
**S2 · Mac for the toast, both for reopening · Ship · Pine only**

- `state_probe pine toast` failed 5/5. Rate A, Undo and Redo it, rate B, then click A’s still-visible Undo. Only B is rated on disk. Review counts two. `state_probe pine toast-redo` failed 5/5 in reverse. Undo B then A and use B’s Redo. B remains on screen in the queue after being rated.
- `state_probe pine reopened` failed 5/5. Finish after rating A, Undo on Home, start Review again and Redo. The new session has A’s rating in the log, yet counts zero and still offers A. No write failure is needed.

`Toast.tsx:198–225` and `history.ts:160–178` allow targeting a specific step. `review-session.ts:759–763,865–874` falls back to changing only the log if the step targets another turn or session. `core/study.ts:87` can attribute an unnamed rating to the open session. Refuse an out-of-order action that cannot be applied safely, and reconcile the current queue and counters after a previous session’s step lands.

### STATE-15 · A delayed due list takes away the exercise Undo just restored
**S2 · Both · Ship · Pine only**

`state_probe pine delayed` failed 5/5. Rate A after revealing it without typing. Hold the reply to a due check made after rating, Undo A, then deliver that reply while the restored turn is untouched. A disappears again. The log is empty and A is first in a fresh queue. `Review.tsx:258–262` applies the answer to whatever turn is now showing. `review-session.ts:425–447` accepts it without checking intervening writes. Invalidate the read across a rating or inverse and repeat it if the session still needs reconciliation.

### STATE-16 · Undoing a retirement and a miss leaves a new exercise permanently live
**S2 · Both · Ship · Ash only**

`state_probe ash-review retire` failed 6/6. Miss a new exercise, retire its retry, then Undo retirement and Undo the miss. Review shows a draft and the log contains no ratings. Both the file and fresh queue say live. It should regain the original draft state. Returning to the exercise [F3208] works, but its saved state has changed.

`review-session.ts:974–986` restores the effective state from `cli/cmd-study.ts:30–37,190–198`. A first rating already makes the exercise effectively live through review history. Return the pre-retirement file state with the retire result and use it when restoring. No file format or scheduling change is needed.

### STATE-17 · Leaving during Undo reopens a Review you already closed
**S2 · Both · Ship · Ash only**

`state_probe ash-review close` failed 6/6. Undo on the end screen and leave while the rating removal or session reopen is delayed. After unmount and settlement the scratch session is open again with no end receipt. It should remain closed with the corrected history. `Review.tsx:822,1052` permits leaving. `review-session.ts:335–345,827,853–861` reopens without rechecking the owner. Skip reopening after leave and close that same session ID if reopening was already in flight.

### STATE-18 · An Explain check arriving during Redo loses its result
**S2 · Mac · Ship · Ash and Pine**

`state_probe pine grade` failed 5/5 and `state_probe ash-review grade` failed 6/6. Rate before the check returns, Undo, then Redo. Resolve the simulated check after Redo copies the arguments but before the replacement timestamp arrives. The grade targets the removed rating and the error is swallowed. The new rating has no `ai_rating`. The lost check [F2306] recurs in this interval.

`review-session.ts:736–752,762–763,878` holds the old timestamp while resubmitting. Buffer the result until the replacement save returns, then attach it once to that rating with its provenance. Keep the learner’s recorded rating intact [D21].

### STATE-19 · Failed list actions can leave a source pinned, Done or archived
**S2 · Both · Ship · Birch and Maple**

`state_probe maple pin`, `state_probe maple status` and `state_probe maple archive` each failed 8/8 double refusals. Pin then unpin, move to Done then back, or archive then restore before the first reply. Reject both. The first change remains visible with no Undo and no saved change. `state_probe birch-actions pin` and `state_probe birch-actions status` also failed 8/8 each when only the first failed and the second was undone, writing the rejected value to storage. Birch alone found rejected rename plus rejected archive restoring the refused title, 8/8 in `state_probe birch-actions archive`. Maple alone covered Archive followed by Restore.

`list-actions.ts:49,56–61,70–108` uses optimistic fields or entire rows as rollback values. `source-rows.ts:209–215` can skip a reread after initial failures. Base Undo on the last saved pin, status and finish time, as for importance [F635]. Reconcile the row after overlapping failures and move its current fields between lists.

### STATE-20 · Two failed edits leave the Reader showing a note or mark that never saved
**S2 · Both · Ship · Birch and Maple**

`state_probe birch-reader-edits` failed 8/8 each for double-refused marks and notes. A first refusal followed by saving and undoing the second edit also failed 8/8 each. Undo restores the refused mark or treats the note as an outside edit. `state_probe maple-reader-changes` failed 12/12 double-refused toggles and `state_probe reader-log` failed 41/41 on scratch annotation logs. `state_probe maple-reader-refused` lost recovery on reopening for all three fields after two refusals. The screen should reflect the last save, with refused typing still recoverable.

`highlights.ts:187–210,225–251` guards against an older failure clobbering a later edit [F636], but the later edit still uses the rejected value as its base. Resolve rollback, Undo and `--note-was` against the last successful value in write order, and keep the recovery base in `reader-source.ts:72–76` consistent.

### STATE-21 · Reader menus keep offering the wrong pin or reading action
**S2 · Both · Ship · Birch only**

`state_probe birch-reader-row` failed 4/4. In Reader, pin or move a finished source to To read. Reject that write, or save it and Undo. The list and fresh read agree. The open document still says pinned or reading, so the next action can repeat an unpin. The probe mirrors the two inline updates at `Reader.tsx:4235–4239,4391–4397` and runs the real list and document modules. `reader-source.ts:8,111` refreshes only selected fields. Route these actions through Reader’s existing local list adapter for rollback and include pin and status fields in its recheck.

### STATE-22 · Ten minutes can keep asking the same section and skip an untouched one
**S2 · Both · Ship · Cedar and Elm**

`state_probe cedar-sections` saved four recalls in a note with two equal headings and different lines. The picks were 0, 0, 0, 0. All three later picks skipped the untried section. `state_probe elm-ten` independently repeated the first part 1/1. An untouched part should go first [D442].

`ten-minutes.ts:11–19` and `skill/RecallMenu.tsx:15–23,71` key history by heading alone. `skill/recall-run.tsx:109–110` uses that choice. For repeated names, match the already saved lines to the corresponding section when unambiguous. Leave ambiguous results unassigned instead of crediting every namesake. Keep unique-heading behavior.

### STATE-23 · The Recall menu misses the result just saved
**S2 · Both · Ship · Cedar and Elm**

`state_probe cedar-skill recall` found one saved recall and zero in the mounted menu, 1/1. `state_probe elm-recall` showed “1 line came” after a two-line result, 1/1. The latest result should appear when returning to the note without leaving the skill. `skill/RecallMenu.tsx:15–23` listens for library changes. The successful `recall-part --text` writes in `PartRecall.tsx:100–104,120–123` issue no relevant invalidation through `cli/answers.ts:102–166`. Refresh this skill’s recall history when that write succeeds.

### STATE-24 · The skill page opens an older reading than Home
**S2 · Both · Ship · Cedar and Elm**

`state_probe elm-read` failed 1/1. Open A then B, then advance in A on the other device. Home leads with A, while the skill page still offers B. `state_probe cedar-reading` wrote 30 uniquely timed moves to two scratch device files. The skill’s choice disagreed with the newest saved place 14/30 times. Both Home ordering modes matched 30/30. All sources were already in progress. Home’s earlier issue [F3014] stayed fixed.

`skill/Strip.tsx:11–12` compares opening times alone. Use `lastRead` from `ore.ts:336` for the in-progress choice and preserve the current fallback when no source is underway [D468, D472].

### STATE-25 · Home previews a question already completed in Review
**S2 · Mac · Ship · Elm only**

`state_probe elm-fan` failed 1/1. Focus a skill with A and B due, start Review, pass A and return to Home with B still due. The mounted Home received three Today reads across the visit and return, but only one preview read. Refocusing still listed A and B. Only B should appear. The probe drives the focus and return state with a simulated command response. The stale preview affected only what Home displayed in this test.

`App.tsx:926,940,2526` refreshes Home after Review. `Home.tsx:657–658,680–706` keeps the preview and requested flag for the tile’s entire lifetime. On return from Review, invalidate the old preview and ignore its outstanding response. Fetch once on the next visit’s first focus or hover [D154].

### STATE-26 · Finish can count a removed highlight or miss a restored one
**S3 · Mac · Ship · Birch and Maple**

`state_probe birch-reader-remove` observed 1 highlight at the save barrier and 0 after settlement, 1/1. `state_probe maple-reader-changes` observed 1 highlight and 1 question instead of 0 and 0 during removal, and the reverse during Undo, 2/2. Delay the annotation write, await `allSaved()`, read the counts, then release and reread. The wait should include both operations. This proves the premature read at module level. I did not measure how often the Mac command order exposes it on screen.

`highlights.ts:121–145,168–181,294–296,392` queues the status writes outside the set that `allSaved()` waits for. Track them at the shared annotation write, including Undo and Redo. `Reader.tsx:5286` supplies the wait to the one-time count at `Finish.tsx:397–404`.

### STATE-27 · Review still offers Undo after its history runs out
**S3 · Both · Ship · Ash only, verified with my limit test**

`state_probe ash-review limit` failed 3/3 trials with 51 ratings. Review a source, rate 51 exercises and Undo 50 times. One rating correctly remains on disk under the window’s 50-step limit [D82]. Review still offers Undo last rating. Pressing it leaves the request count at 50. With 50 ratings the button disappeared correctly 3/3 times.

`history.ts:7,129–133,160–161` evicts the first step and declines to run it. `review-session.ts:141–143,806–807` checks only its local stack. Have the button at `Review.tsx:1027–1029` check whether History can still take that specific rating. Keep the existing limit.

## Leads

- Cedar only. `state_probe cedar-skill unheaded` saved an answer but attempted no note append for plain prose without a heading, 1/1. `skill/QuestionsView.tsx:125–137,261–262` promises a note line. The destination when no eligible part exists is unspecified [D472].
- Pine only. `state_probe pine-drafts age` offered the oldest answer after two separate two-day breaks. Typing again dropped the newer one. Which earlier attempt should survive is unclear [D59].

## What held

- `state_probe store-files` matched the file before and after Undo in 80/80 seeded rename trials, including delayed full and targeted reads and refused saves.
- The same probe let a bounded `store.landed` wait finish while the write was pending and called its follower exactly once when the write landed [F2170].
- `state_probe home-plan` matched the fresh active plan’s words and click destination in 33/33 checks over one initial reply and 96 shuffled plan replies, including four refused edits.
- `state_probe cedar-reading` kept Home’s two reading orders aligned with all 30 newest saved moves, including moves received out of time order.
- `state_probe cedar-uses control` and the ordinary case in `state_probe elm-use` restored the original use and plan in 2/2 checks.
- `state_probe reader-log` preserved both writers’ text in 30/30 removals after the merge. The 23 toggle runs with at least one save succeeded before Undo.
- `state_probe maple-reader-draft` and `state_probe maple-reader-refused` recovered all three fields after ordered saves and all three after only the latest save failed.
- `state_probe ash-drafts` preserved a newer answer already seen by both stores in 6/6 rating-only checks.
