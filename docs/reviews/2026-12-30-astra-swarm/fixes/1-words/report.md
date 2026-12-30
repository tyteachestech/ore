# Reader, Tutor and Finish fixes

All seven assigned findings reproduced on the big library. All seven are fixed in this worktree. No commits, changes to existing test cases, or changes to the runner's port. No decision, stored file format, sync, sign-in, scheduling or prompt changed.

## Evidence

The links below are local. Code paths starting with `src/`, `test/` or `e2e/` are under `apps/desktop/`. Green counts include related tests, so the groups overlap. All counts are measured. None of the fixes changes performance or motion.

I used the supplied WebKit, app pages and libraries. The Mac proofs used the old page first, then [a script](after.cjs) served the changed JavaScript from a separate [build](build.log) into that page. [The checks](verify.cjs) observed requests and read back the library. Tutor and drafting responses were controlled for the comparisons. The counts below measure requests. No inference about later catch-up or AI quality follows from them.

I reviewed the [before images](before.jpg) and the updated [Reader](reader.jpg), [Tutor](tutor.jpg), [Finish and Show](finish.jpg) and [iPhone](phone.jpg) sheets. Each updated sheet runs left to right through light, dark and light with reduced motion. Mac used 1280 × 800 and iPhone used 390 × 844 with touch, both at 2×. I saw no horizontal overflow. [The phone check](phone.cjs) used the supplied phone page with the mock Tauri bridge. It exercised touch and keyboard Undo. Native shake, swipe and assistive technology remain unverified. I ran no journeys or benchmarks.

## Keep the learner's line when undoing a quotation [DAY-01]

**Fixed.** `packages/core/src/notes.ts` returns the prior text from inside `appendNote`'s lock. `packages/cli/src/answers.ts` derives `AppendedNote` from that return type. In `src/Tutor.tsx`, `useTutorChat.quote` uses the pair returned by each successful append, including Redo. Undo still sends the pair via stdin with the base check. A duplicate supplies no removable edit.

**Proof.** [Before](DAY-01-proof.log), the editor and disk had the learner's line and the quote. Undo left [zero lines](ask-light-lost.png). [After](DAY-01-08-after.log), with the append held while the open editor saved the line, Undo retained one personal line, Redo restored the quote and the next Undo retained that line again. [Disk before](ask-light-proof-1800712804528.json) · [disk after](fixed-ask-light-2-proof-1800885605408.json) · [Reader, row 1](reader.jpg).

**Test.** `packages/core/test/notes.test.ts` adds “Undo a tutor quote keeps the line saved before the append, also after Redo”. [Red](DAY-01-red.txt) expected “My control.” and got undefined. [Green](DAY-01-green.txt) passed 189 tests in 8 files.

**Least certain.** The browser sequence covers the open editor and a competing save before append. A simultaneous external editor writing after append relies on the existing merge checks.

## Undo the visible resize first [DAY-03]

**Fixed.** `src/highlights.ts` handles the visible resize in `highlights.resize`, preserves a moved stand-in in `pendingEdits`, and registers the history step before resolving the ID. It holds Undo on the ordered write and uses `spanStep` to move just the edge. `src/Reader.tsx` keeps the DOM range and popup in sync in `dropEdge` and `moveBetween`. A failed save only rolls back the still-current move.

**Proof.** With the annotation reply held, [before](resize-light-1-resize.json) both Undo and Redo showed revision 4 with one paragraph and no note. [After](fixed-resize-light-4-resize.json) Undo showed revision 4 with two paragraphs and the note. Redo showed revision 5 with one paragraph and the same note. [Before log](DAY-03-proof.log) · [after log](DAY-03-latest.log) · [Reader, rows 2 and 3](reader.jpg).

**Tests.** `test/highlights.test.ts` adds “Undo during a resize waits for the edge, keeps the note and redoes just the edge” and “two quick edge moves wait for the real id and a failed second move restores the first”. [Red](DAY-03-red.txt) failed twice because the module had no resize operation yet. The browser proof above shows the original ordering failure. [Green](DAY-03-green.txt) passed 170 tests in 6 files.

**Least certain.** The delayed Undo proof used the keyboard. I exercised pointer dragging for the Tutor check below. I did not combine the delay with native phone gestures.

## Let the focused editor handle its keys [DAY-04]

**Fixed.** `src/Finish.tsx` checks the event target in `Finish.onKey` and ignores handled or composing events, Tutor events and fields outside Finish. The quiz answer still owns its own shortcut.

**Proof.** [Before](DAY-04-proof.log), ⌘⌫ in Tutor wrote one “no idea” answer. [Floating](DAY-04-after.log) and [docked](DAY-04-after-dock.log) chat both issued zero answer writes after the fix. The Tutor line cleared and the typed quiz answer remained. [Before](keys-light-typing-after.png) · [Tutor, rows 2 and 3](tutor.jpg).

**Test.** `test/finish.test.tsx` adds “Finish takes ⌘⌫ from its answer and leaves the tutor and other editors alone”. [Red](DAY-04-red.txt) got a `prequestion --after=no idea` write where none was expected. [Green](DAY-04-green.txt) passed 37 tests in 4 files.

**Least certain.** Composition events were simulated. I did not use a hardware input method.

## Give Finish one Undo step and one drafting request [DAY-05]

**Fixed.** In `src/Finish.tsx`, `markDone` registers the step before the status write and removes it on failure. Undo records the intent immediately and waits for that write before reversing it. `finishWork`, the cleanup effect, `finishNow` and `skipQuiz` share completion across Done, leaving and a late save. Drafting waits for feedback, checks Undo again and stays on the Mac. `src/App.tsx`'s Reader `onDone` handles closing the right source. In `src/Toast.tsx` and `src/util.ts`, `useToast.notify` and `Forget.show` let the existing step show its Undo offer when the panel closes.

**Proof.** [Before](leave-light-1-undo.json), leaving for Home made zero immediate drafting requests and Undo removed the Key point while the source stayed Done. [After](fixed-leave-light-4-undo.json), Home made one request and Undo restored Reading with the Key point intact at revision 2. [Before log](DAY-05-proof.log) · [after log](DAY-05-latest.log) · [Finish, rows 1 and 2](finish.jpg). On [iPhone](phone.log), the panel still described the handoff to the Mac. After Done and ⌘Z the same source appeared first in To read.

**Tests.** `test/finish-exit.test.tsx` uses the real Undo history. It covers “Finish owns Undo and drafts once on Home”, “… on Done”, “… on Home while saving”, “an undone or failed Finish leaves nothing to draft on exit”, “Undo during the status save still owns the finish after navigation” and “Redo can draft once if Undo stopped Finish while waiting for feedback”. [Red](DAY-05-red.txt) first found no Finished step. Two follow-up cases caught a draft after Undo and zero requests on Redo after feedback. [Green](DAY-05-green.txt) passed 90 tests in 9 files.

**Least certain.** The delayed feedback and write cases use controlled promises. An Undo before drafting suppresses the request. Undo after a request has started reverses the status and leaves that running request alone.

## Report only saved recall [DAY-11]

**Fixed.** `src/Finish.tsx` clears the current submission in `skipQuiz` when the learner deliberately bypasses saving it. The receipt then counts only what was kept. The normal `submitRecall` path still shows saved words if optional feedback fails.

**Proof.** Both runs forced a “disk full” error. The typed sentence was absent from both the note and the source. [Before](finish-light-bypass.json) the receipt still claimed it was saved alongside one highlight. [After](fixed-finish-light-2-bypass.json) it listed just the two highlights already on the second test source. [Before log](DAY-11-proof.log) · [after log](DAY-11-after.log) · [Finish, row 3](finish.jpg). The [phone receipt](phone.jpg) listed three highlights and two questions with no saved-recall line.

**Tests.** `test/finish-exit.test.tsx` adds “a recall left unsaved is absent from the Finish receipt, even over an earlier recall”, “Finish counts a recall saved on retry even if feedback fails” and “Finish with no recall or highlights omits the list”. [Red](DAY-11-red.txt) received “Your recall, saved to the source note” before “1 highlight”. The two controls passed. [Green](DAY-11-green.txt) passed 32 tests in 4 files.

**Least certain.** The phone's existing failure message briefly covers the center of Done. [A tap timed out](phone-toast.log) while it was present. [Waiting for it to clear](phone.log) allowed Done and Undo to complete. I left that separate overlap alone. The storage failure was injected, with no physical disk exhaustion.

## Send the selected words once [DAY-08]

**Fixed.** `src/Reader.tsx`'s `ReaderView` publishes the normalized selection when the words or ID change, including a rollback. In `src/Tutor.tsx`, the starter button, pointer capture and `send` keep the selection through the click, use it once, and leave the typed draft and attachments for their own message. Other canned replies keep their previous behavior. The selection row in `docs/reviews/2026-12-29-notion-ai-parity.md` records the coverage.

**Proof.** [Before](DAY-08-starter-proof.log) the starter omitted `--selected` with one pending chip and zero attached quotes. [After](DAY-01-08-after.log) it sent “Only the first answer named the project.” with zero pending and one attached. A drag [previously sent 3 words](drag-dark-drag.json) and [now sends all 12](fixed-drag-light-2-drag.json), matching disk. [Tutor, row 1](tutor.jpg) · [Reader, row 4](reader.jpg).

**Tests.** `test/tutor-selection.test.tsx` adds “a reading starter takes the selected words once and leaves the typed draft and its files”. [Red](DAY-08-red.txt) found no selected text in the first message. [Green](DAY-08-green.txt) passed 68 tests in 6 files. I added “tutor: a reading starter sends the passage as resized, once” to `e2e/journeys/highlights.ts` and did not run it, as requested.

**Least certain.** The added journey combines drag and starter in one sequence. The browser proofs exercised the starter and a dragged selection sent with a typed question separately. They verified the outgoing text and rendered quote with a controlled reply.

## Reveal the source from Show [DAY-22]

**Fixed.** In `src/App.tsx`, `addSources.show` requests the returned ID and its status tab. The reveal effect waits for the row, clears filters that exclude it, expands a course or a capped list if needed, then focuses the list, scrolls the selected row into view and clears the request. `src/SkillPage.tsx` passes it on through `sources`. `src/skill/SkillDesk.tsx`'s view and layout effect open Reading over a remembered or already mounted Note. Ignoring Show keeps the Reader in place. The phone opens additions directly.

**Proof.** [Before](DAY-22-proof.log) Show returned to Note with zero visible matches. Reading had one. [After](DAY-22-latest.log) it opened Reading with one visible match. The list had focus and its active row had `aria-selected=true`, 410 CSS pixels from the top in the 800-pixel viewport. [Before](add-light-2-show.png) · [after, row 4](finish.jpg).

**Tests.** `test/show-added.test.tsx` adds “Show an addition opens Reading over the remembered Note once” and “… over the mounted Note once”. [Red](DAY-22-red.txt) got `note` for both expected `read` views. [Green](DAY-22-green.txt) passed 114 tests in 9 files with Bun's file isolation.

**Least certain.** The browser proof used one text source in a skill. The related tests cover import history, lists, filters and courses. I did not exercise every combination of those through Show. In an [earlier group without file isolation](DAY-22-nonisolated.log), the existing `test/add-keeps-draft.test.tsx` case “a skill made in the box and ↵ again at once: the add waits for the skill and goes in it” hit a null field at line 187 after overlapping React `act` warnings. That occurred before the new Show file ran. I did not establish the cause or change that test.

## Workspace checks

The separate desktop build succeeded with chunk size and dynamic import warnings. `git diff --check`, [`bun run typecheck`](typecheck.log) and [`bun run lint`](lint.log) passed. The [full run of `bun test --parallel=2`](suite.log) has **no final Bun summary**. The sandbox ended the process on a blocked request to `www.youtube.com` during the course tests. Its output contains 4,149 pass lines including every new test and six failures. I ran only the still-unreported files and cases separately.

| Run | Recorded result |
| --- | --- |
| [Interrupted full run](suite.log) | Two Cloudflare startup failures, two screenshot text recognition failures and two sync watch timeouts |
| [44 files absent from the log](remaining.txt) · [output](remaining.log) | 896 passed, one filesystem-dependent skip, zero failures |
| [Seven remaining course and watch cases](tail-cases.log) | Six passed, one more sync watch timeout |

**Seven failures outside this batch.** Wrangler reported it needs Node ≥22.19.0 and found 22.15.0 in `packages/cloud/test/{library-worker,worker}.test.ts`. In `packages/core/test/intake.test.ts`, one OCR case lacked its `ocr.first` marker and another was denied creation of `~/Library/Caches/ore/helpers`. In `packages/core/test/sync-watch.test.ts`, the three live watch cases each timed out at 30 seconds. The two path-only checks passed. The watch timeouts remain unexplained. The blocked video lesson case has no result. I left the unrelated tests, runtime and library format alone.
