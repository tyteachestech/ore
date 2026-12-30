# Drafts, attempts, Undo and typing on the iPhone

All seven findings reproduced on the seed library and are fixed in this worktree. All 16 new regression cases passed. Typecheck and lint passed. The full suite stopped before completion and logged five failures outside this batch. None were skipped. The runner's port change in `apps/desktop/scripts/sweep.ts` is separate. No commit, library format change, sync change, scheduling change, prompt change or decision edit.

Paths below start in `apps/desktop/`. Every test listed is new. Existing test cases are untouched. Each green log includes the nearby tests run with that change. Screenshots are local. Each iPhone comparison groups the original result first, then the fix in light and in dark with Reduce Motion. Full resolution shots are in [proof](proof/), [light](light/) and [dark](dark/). Counts and field values below are observations. Artificial waits control the order of events and say nothing about device speed.

## Review remembers Hint and More [PHONE-05] — fixed

The active answer now keeps how much help was shown, even before the first word. Its exercise version, cue source, age and latest rating determine whether the help still belongs. An old draft with no cue opens as before. Editing, confidence, a second try and Later retain the cue. Rating clears it without discarding newer words from another window. The existing rating suggestion and the learner's choice are unchanged.

- `src/review-drafts.ts` — `AnswerDraft`, `reviewDrafts.newest`, `open`, `hint`, `keep`, `clear`.
- `src/Review.tsx` — `Session` opens the draft, handles Hint and More by button and shortcut, and keeps the cue when bringing back an earlier answer.
- `test/review-drafts.test.ts` — “Hint and More stay with an unfinished attempt, even before typing, through confidence, retry and Later”, “a hint leaves newer quiz words alone and does not follow them into a new attempt”, “a later rating or changed hint source retires the cue without renewing the words”.
- [Red](PHONE-05-red.txt) — 7 passed, 2 failed with `review.hint is not a function`. The subsequent history test found cue level 1 after a later rating, 9 passed and 1 failed. [Green](PHONE-05-green.txt) — 123 passed, 0 failed across 5 files.
- [Before](PHONE-05-proof.log) — the same correct answer suggested Hard with 1 cue uninterrupted, Good with 0 cues after reload. [Light](PHONE-05-light.log) and [dark](PHONE-05-dark.log) — Hard with 1 cue both ways. [Phone comparison](PHONE-05.jpg) · [Mac after More and reload with an empty answer](mac-hint.jpg).
- Least certain about simultaneous input in separate native quick quiz and main windows. The tests share storage across windows and cover newer text and later ratings.

## A successful Recall save retires its own draft [PHONE-06] — fixed

`src/PartRecall.tsx` — `PartRecall.compare` and `keepMarks` capture the submitted revision. `compared` checks the skill, part index, heading, timestamp and raw words before removing it, even when the sheet has already closed. Only the UI update needs a live view. A failed command leaves the draft alone. The stored draft is still plain text.

- `test/part-recall-drafts.test.tsx` — “closing Recall while comparing clears only the submitted draft on success” for saved, failed and retyped answers.
- [Red](PHONE-06-red.txt) — 2 passed, 1 failed. Expected an empty field, received `"  Practice retrieval. "`. [Green](PHONE-06-green.txt) — 15 passed, 0 failed across 4 files.
- [Before](PHONE-06-proof.log) — ordinary save reopened blank. Closing during the delayed save showed the completed answer and allowed the same words to be saved under a second ID. [Light](PHONE-06-light.log) and [dark](PHONE-06-dark.log) — both fields reopened empty, and the saved attempts remained. [Phone comparison](PHONE-06.jpg). The Mac comparison used a held result and also reopened empty.
- Least certain about native process suspension. The revision guard distinguishes identical retyping by timestamp. Identical text written in the same millisecond has no separate revision in this store.

## A delayed Ten minutes start leaves Questions alone [PHONE-04] — fixed

`src/skill/recall-run.tsx` — `useSkillRecall` invalidates a pending start when the destination changes, another run starts or the view unmounts. `startTen` checks after reading history, before planning, notifying or calling `fresh`. The current destination comes from `PhoneSkillPage` in `src/SkillPage.tsx` and `SkillDesk` in `src/skill/SkillDesk.tsx`. Already running sessions still use the existing Reader return path.

- `test/recall-start.test.tsx` — “Ten minutes waiting for history cannot take over after choosing” Questions, another recall, or leave.
- [Red](PHONE-04-red.txt) — 0 passed, 3 failed. Observed 1, 2 and 1 starts where 0, 1 and 0 were expected. [Green](PHONE-04-green.txt) — 63 passed, 0 failed across 6 files.
- [Before](PHONE-04-proof.log) — holding the history read for 4.1 seconds produced two sheets, four copies of the fragment and lost further typing. [Light](PHONE-04-light.log) and [dark](PHONE-04-dark.log) — one Questions sheet, New question still focused, “How do I teach retrieval?” still editable and no extra saves. [Phone comparison](PHONE-04.jpg). The Mac also kept Questions focused when the delayed response arrived.
- Least certain about the exact number of duplicate writes on a production device. Four was observed in the served phone build.

## Ask a question focuses the field on the first tap [PHONE-16] — fixed

`src/phone/PhoneSheet.tsx` — `PhoneSheet` captures the opener before child autofocus, focuses the panel only when it has no focused child, and returns focus after the panel leaves. This keeps the background inert, avoids returning focus during Strict Mode effect replay and retains the WebKit retry.

- `test/phone-sheet.test.tsx` — “phone sheet keeps the new question focused and returns focus to its opener” and “phone sheet takes focus without an autofocus field and returns focus to its opener”.
- [Red](PHONE-16-red.txt) — 1 passed, 1 failed. Focus landed on Questions instead of New question. The [keyboard proof](PHONE-16-key-proof.log) and [Strict Mode regression](PHONE-16-key-red.txt) also caught focus leaving the field during effect replay. [Keyboard green](PHONE-16-key-green.txt) · [Green](PHONE-16-green.txt) — 17 passed, 0 failed across 4 files.
- [Before](PHONE-16-proof.log) — 0 inputs after one tap. [Light](PHONE-16-light.log) and [dark](PHONE-16-dark.log) — 1 focused input. Escape and Close returned focus to the keyboard opener. Also checked Reading, Contents and Recall in [light](PHONE-16-key-light.log) and [dark](PHONE-16-key-dark.log). [First tap](PHONE-16.jpg) · [Other sheets](PHONE-16-more.jpg).
- Least certain about VoiceOver and the native keyboard. A shorter viewport simulated the keyboard.

## Undo and Redo update the Recall button and recap [PHONE-21] — fixed

The note write tells Recall when an append, Undo or Redo succeeds. Each addition belongs to one operation in one run. The button checks the attempt, and the recap lists the headings of the remaining additions. A failed write leaves both alone. The existing note merge stays in place.

- `src/Notes.tsx` — `MyNotes.append` and `useNotes.append` send the optional callback after the write.
- `src/skill/recall-run.tsx` — `useSkillRecall.recallOf` attaches that callback to the run and addition.
- `src/PartRecall.tsx` — `RecallRun`, `newRun`, `useHeld`, `PartRecall` including `addMine` and `addButton`, and `RecallRecap`. A history callback held across a trip to Reader updates the currently mounted view.
- `test/recall-undo.test.tsx` — “Recall follows its wording through a Reader trip, failed Undo, Undo and Redo, only in its own run”.
- [Red](PHONE-21-red.txt) — 0 passed, 1 failed. After Undo the button was still disabled, expected false and received true. [Green](PHONE-21-green.txt) — 62 passed, 0 failed across 7 isolated files. See the separate test ordering observation below.
- [Before](PHONE-21-proof.log) — Undo removed the words, left Add disabled and kept “Added your wording to Retrieval” in the recap. [Light](PHONE-21-light.log) and [dark](PHONE-21-dark.log) — Add available again and that recap line absent on both phone and Mac. [Phone comparison](PHONE-21.jpg).
- Least certain about simultaneous external edits. The regression models the Reader trip by unmounting and remounting. The existing note tests cover merges.

## Reopened Settings shows the goal restored by Undo [PHONE-22] — fixed

`src/phone/Settings.tsx` — `PhoneSettings` includes settled earlier steps in its ordered goal read. `src/util.ts` — `screens`, `stepLanded` and `useLibraryChanges` distinguish earlier steps from general refreshes for this subscriber. The default for other screens stays the same. A [trial with all refreshes](PHONE-22-broad-refresh.txt) let an older 10-minute read overwrite a local 20-minute choice in the existing test [PARITY-21].

- `test/phone-settings.test.tsx` — “reopened phone Settings follows Undo and Redo of a goal set before it opened”.
- [Red](PHONE-22-red.txt) — 3 passed, 1 failed. Expected 10, received 5. [Green](PHONE-22-green.txt) — 56 passed, 0 failed across 8 files.
- [Before](PHONE-22-proof.log) — after changing 10 minutes to 5, leaving, returning and undoing, Settings showed 5 while Today and the saved value showed 10. [Light](PHONE-22-light.log) and [dark](PHONE-22-dark.log) — all showed 10 after Undo. The regression also verifies 5 after Redo. [Phone comparison](PHONE-22.jpg).
- Least certain about shake and three-finger gestures. WebKit exercised the app history with Command-Z.

## Confirming composed text keeps the editor open [PHONE-25] — fixed

`src/Settings.tsx` — `PlanField`, `src/Skills.tsx` — `SkillName`, and `src/Reader.tsx` — `ReaderView`’s highlight note field (`Grow`). Each key handler leaves Enter and Escape to the input method during composition or WebKit's final key code 229 and stops parent dismissal.

- `test/key-dispatch.test.ts` — “Settings”, “Skills” and “Reader” each run “leaves composing Enter and Escape in the field, including WebKit's final 229”.
- [Red](PHONE-25-red.txt) — 12 passed, 3 failed. Settings and Skills prevented the key, and Reader let it reach the parent. [Green](PHONE-25-green.txt) — 113 passed, 0 failed across 7 files.
- [Before](PHONE-25-proof.log) — composing Return blurred the daily cue and committed the skill name. The [highlight proof](PHONE-25-reader-proof.log) left 0 editors. [Light](PHONE-25-light.log) and [dark](PHONE-25-dark.log) — both fields kept focus and the input method retained the key. [Reader light](PHONE-25-reader-light.log) and [Reader dark](PHONE-25-reader-dark.log) — 1 editor stayed open. Ordinary Return still closed it on Mac. [Cue and name](PHONE-25.jpg) · [Highlight](PHONE-25-reader.jpg).
- Least certain about native candidate selection order. The tests dispatched composition events in WebKit. The seed library had Learning in place of the proof's Piano.

## Verification

Used the supplied WebKit connection and servers, one context at a time. The phone page at 390 × 844 loaded the source changes and an observation script. The Mac page at 1280 × 800 used [a local build of the changed scripts](mac-bundle.cjs) supplied to the page by [the Mac check](mac.cjs). Screenshots were taken at 2×. Reviewed both appearances with normal motion in light and reduced motion in dark. [Mac light](mac-light.jpg) · [Mac dark](mac-dark.jpg) · [Light log](PHONE-mac-light.log) · [Dark log](PHONE-mac-dark.log). The Mac check supplied a comparison response to exercise the waiting and completion paths without calling live AI. No native device, e2e journey or benchmark was run.

An extra [combined test run](PHONE-21-combined.txt) without file isolation showed 13 failures in `forge.test.tsx`. Loading only the two existing files `question-note.test.tsx` followed by `forge.test.tsx` [reproduced all 13](PHONE-21-order-control.txt) without the new regression file. Both pass with isolation. The exact cause of the shared-process failures is unresolved. No existing tests were changed to accommodate them.

### Final commands in order

1. [`bun run typecheck`](typecheck.txt) passed.
2. [`bun run lint`](lint.txt) passed.
3. [`bun test --parallel=2`](tests.txt) did not complete. The runner reported `Network access to "www.youtube.com" was blocked: domain is not on the allowlist for the current sandbox mode.` The captured log contains 4,259 passing lines including all 16 new cases, and five failures before the stop. These are partial counts. There was no final Bun summary.

| File | Observed failure |
| --- | --- |
| `packages/cloud/test/library-worker.test.ts` | Wrangler did not answer within a minute. |
| `packages/core/test/intake.test.ts` | The failed screenshot band check could not open `ocr.first`. The tall or wide screenshot check reported a macOS text recognition failure with `sysctlbyname for kern.hv_vmm_present failed`. |
| `packages/cloud/test/worker.test.ts` | Wrangler’s health check timed out after a minute. |
| `packages/core/test/sync-watch.test.ts` | The test for coalescing a burst of writes timed out after 30 seconds. |

No retries or test changes for those failures. The workspace suite remains unverified beyond the captured output.
