# iPhone exercises, plans, Review and notes

All eight findings reproduced on the seed or with the checker's standalone script. All eight are fixed in the worktree. No commits, existing test edits, decision changes, new dependencies, storage changes, sync, sign-in, scheduling or AI changes. I left the runner's port alone.

Paths in the finding notes are relative to `apps/desktop/`. The numbered proof logs show the checker before and after. The red and green logs are Bun test output, with green totals including the related files in that run. Each before and after comparison below is measured.

## Draft exercise deletion [PARITY-05] · fixed

`src/Exercises.tsx` → `Exercises.actions` uses the current row state from `cards` and Review's Delete exercise confirmation on iPhone. The live and Mac actions still retire directly. The same `retire` closure handles the write and Undo.

`test/exercise-menu.test.ts` → “Edit exercises asks before deleting a phone draft and retires live or Mac rows directly”. [Red](PARITY-05-red.txt) received one removed draft instead of an empty list. [Green](PARITY-05-green.txt) passed 24/24. [Before](PARITY-05-proof.txt) one tap retired the draft. [After](PARITY-05-after.txt) it opened confirmation with zero writes. WebKit kept two rows on Escape, showed one after confirmation, then restored both in order on Undo with the original draft state. [Light](light-05-confirm.png) · [Dark](dark-05-confirm.png) · [Mac](mac-light-exercises.png)

Least certain about a concurrent external edit while a menu is already open. No live sync was used.

## Hold on an exercise [PARITY-25] · fixed

`src/Exercises.tsx` → the non-editing row in `Exercises` opts into `WithMenu`'s existing hold handling. Apply the draft confirmation first.

`test/exercise-menu.test.ts` → “an exercise row uses the phone hold menu and keeps tap to edit”. [Red](PARITY-25-red.txt) found no hold prop. [Green](PARITY-25-green.txt) passed 14/14, including drag, cancellation and tap tests. At the standard 500 ms threshold with 1 pt movement, [before](PARITY-25-proof.txt) only the control opened, [after](PARITY-25-after.txt) both rows opened. In WebKit the lift made no selection and a separate tap opened two edit fields. [Light](light-25-hold.png) · [Dark](dark-25-hold.png)

Least certain about physical finger movement and UIKit's handling of the lift. The hold used synthetic touches.

## Remove a typed plan [PARITY-06] · fixed

`src/Menu.tsx` → `askFirst` takes an optional condition, defaulting to the previous behavior. `src/skill/TriesView.tsx` → `tryActions` for overview and list, and `One.actions` for detail, pass the plan's point flag. A passage still has its mark to return to. The detail leaves only on success. The locked removal and its inverse are unchanged.

`test/try-remove.test.ts` → “Remove from a try's row asks first only for a standalone phone plan” and the matching detail case. [Red](PARITY-06-red.txt) both removed the plan immediately. [Green](PARITY-06-green.txt) passed 60/60 including failed saves, passage and Mac paths, and preservation of other marks. The mounted detail went from [one write, no confirmation](PARITY-06-proof.txt) to [zero writes, confirmation open](PARITY-06-after.txt). WebKit dismissed the row menu, confirmed in the detail and restored the plan and When with Undo. [Row](light-06-row.png) · [Detail](light-06-detail.png) · [Dark](dark-06-detail.png)

Least certain about concurrent edits by another device. The core tests cover older marks and stale lists.

## Open in source and Back [PARITY-02] · fixed

`src/phone/PhoneApp.tsx` → `LibraryApp`'s review state, `backFromSource`, Review and Reader screen stack, `onOpenSource`, `onReview` and covered-list guards. `src/Review.tsx` → `Session` leaves the paused iPhone view visible behind the Reader during the swipe. Its screen is inert and its existing pause logic stops the clock and keys. The Reader does not offer a second Review while the first is paused.

`test/phone-review.test.ts` → “Open in source pauses the same phone Review through linked sources and Back restores its launch destination”. [Red](PARITY-02-red.txt) the Review was missing under the Reader. [Green](PARITY-02-green.txt) passed 101/101 including Later, reading time and short-session tests. [Before](PARITY-02-proof.txt) one session ended and Later was forgotten. [After](PARITY-02-after.txt) zero ended and B resumed with Later intact. WebKit Back restored the checked answer and Undo brought A back. From a Review started in the Reader, a note and an edge swipe returned to the same Review DOM node. Leaving Review then returned to the launch source. [Passage](light-02-passage.png) · [Back](dark-02-resumed.png) · [Swipes](swipe.jpg)

Least certain about native interruptions. This keeps a live session, with the existing relaunch behavior and no changes to persisted state. I verified the original Reader as the destination on exit. Its earlier search or link history can still be cleared by opening a new source.

## Explained after Review [PARITY-17] · fixed

`src/phone/PhoneApp.tsx` → `LibraryApp`'s exit effect beside `endReview` and Review's `onLogged`. The effect follows an actual transition out of Review, waits on the store's existing reviews write barrier and wakes mounted screens. Outside-session Undo and Redo wake them too. Pausing on a passage and Keep going do neither.

`test/phone-review.test.ts` → “the phone refreshes an open skill after a swipe and its pending rating, and after Undo or Redo”. [Red](PARITY-17-red.txt) zero refreshes after the pending save. [Green](PARITY-17-green.txt) passed 103/103. With two saved explanations, the mounted hook went from [one displayed after one read](PARITY-17-proof.txt) to [two displayed after two reads](PARITY-17-after.txt). In WebKit on 18 January 2027, Teaching went from 0 to 1 after Good and showed Explained 1 without reopening. [Light](light-17-saved.png) · [Dark](dark-17-saved.png)

Least certain about a save exceeding the store's existing 10-second hung-write limit. The delayed-write test uses a controlled promise.

## Outdent in notes [PARITY-04] · fixed

`src/editor/notion.ts` → `unnest` and `notionKeys` share the depth check and lift. Shift-Tab still consumes a top-level no-op. `src/editor/kbbar.ts` → `barState` and `barAction` query and execute the same command. `src/editor/KeyboardBar.tsx` → `KeyboardBar` filters Outdent when it would do nothing.

`test/kbbar-outdent.test.ts` → seven “phone Outdent lifts one level only” cases. [Red](PARITY-04-red.txt) the top-level items returned a destructive transaction and the toolbar lacked a separate availability flag. [Green](PARITY-04-green.txt) passed 148/148 including quotes, toggles, later paragraphs, caret, Undo, Shift-Tab and note round trips. [Before](PARITY-04-proof.txt) all three top-level markers were stripped. [After](PARITY-04-after.txt) all three stayed and the nested control lifted one level. WebKit showed no Outdent on the checked row and one on its nested control. [Top level](light-04-Keep.png) · [Nested](dark-04-Child.png)

Least certain about the physical keyboard and the native keyboard's accessory area. The test dispatches real editor transactions.

## Contents in a skill note [PARITY-16] · fixed

`src/skill/Margin.tsx` → `headingsOf` excludes quotations and retains an empty slot for a folded heading. `src/SkillPage.tsx` → `PhoneSkillPage`'s `parts`, `spy`, scroll listener, `headings`, `openNote` and `toPart`, plus shared `RecallMarks`. The label uses plain words. Tracking, navigation and Recall match depth and words in order. The overview waits for the requested heading. Stored Markdown and Recall keys are untouched.

`test/skill-contents.test.ts` → “Contents and Recall skip quoted headings with the same name, retaining missing and repeated part positions” and “phone Contents waits for the chosen heading and tracks its part after a quotation”. [Red](PARITY-16-red.txt) a quoted duplicate consumed the real part and the wait ended early. [Green](PARITY-16-green.txt) passed 9/9. [Before](PARITY-16-proof.txt) the second row showed literal `**Second**` and jumped to Quoted heading. [After](PARITY-16-after.txt) both label and target were Second. With an identical quoted name, the chosen heading landed 116.4 CSS px from the top on iPhone and 210.9 on Mac. Both quotes were above the viewport. [Contents](light-16-contents.png) · [Landing](dark-16-landed.png) · [Mac](mac-dark-note.png)

Least certain about ambiguous identical headings if an earlier one is entirely missing from the editor. The shared matcher uses document order.

## Dismissing Explained [PARITY-18] · fixed

`src/Shown.tsx` → `ShownCounts` controls the open label and uses `useTapCloses` like Recall. Mac hints are unchanged. The regression assertion lives in a new headless test to leave the existing journey untouched.

`test/shown-dismiss.test.tsx` → “a tap dismissing Explained does not open Reading, and the next tap does”. [Red](PARITY-18-red.txt) the dismissal opened Reading once. [Green](PARITY-18-green.txt) passed 31/31. The mounted comparison went from [one unintended activation](PARITY-18-proof.txt) to [zero](PARITY-18-after.txt). In WebKit an inside tap stayed open, the outside tap only dismissed, the next tap opened Reading and Escape returned focus to the count. [Light](light-18-explained.png) · [Dark](dark-18-explained.png) · [Mac hint](mac-light-progress.png)

Least certain about VoiceOver activation. The headless test mounts the trigger without the portal. The checker and WebKit used the real portal. In the [initial grouped run](PARITY-18-initial-group.txt) loading React DOM before a document caused the end-screen input test to miss typing. I initialized the document before loading the new test's root fixture and verified both files together.

## Verification notes

- [Light phone](light.jpg), [dark phone with reduced motion](dark.jpg), [Mac in both](mac.jpg) and [swipe comparison](swipe.jpg) were inspected. The full PNGs are 2×. The phone was 390 × 844, Mac 1280 × 800. No horizontal page overflow was measured.
- Used the supplied WebKit connection and seed only. [Phone script](phone.cjs) adds a page script and exercises the updated Vite modules, verified from the served source. It adds a plan and note only inside fresh in-page library copies. [Mac script](mac.cjs) substitutes the [temporary build](mac-build.log)'s JavaScript for the pre-change script via Playwright routing, with a note reply fixture. No server or browser launched. No journeys, bench, native simulator, physical device, live sync or VoiceOver runs.
- [Light log](light.log) includes the initial wrong To read tab for Story Spine. [Corrected exercise run](light-exercise.log) used Done. [Dark log](dark.log) · [Undo](undo.log) · [Swipe](swipe.log) · [Mac](mac.log). The copied checker probes for Review and Contents were adjusted after the fix to handle the split screen branches, exit effect and heading argument. The original checker files were left alone.
- The changes reuse the existing action sheet, hold handler, Review session and note controls. No visual redesign, added element or animation. The Impeccable launcher could not reach its download host, so I used the local project and design files and inspected the rendered screens.

## Final checks

- [Typecheck](typecheck.txt) and [lint](lint.txt) both exited 0. `git diff --check` was clean.
- [Full test log](tests.txt) for `bun test --parallel=2` contains 4,149 passes, including all 16 new cases, and six failures. These are counts from the captured output. The runner reported that the sandbox blocked access to `www.youtube.com` and returned no final Bun summary or exit code.
- Both Cloudflare runtime setups timed out waiting a minute for Wrangler in `packages/cloud/test/library-worker.test.ts` and `worker.test.ts`. Two text recognition cases failed in `packages/core/test/intake.test.ts`. The first lacked the expected `ocr.first` file, and the second reported a failed `kern.hv_vmm_present` check and stopped reading the image. Two file watcher cases timed out after 30 seconds each in `packages/core/test/sync-watch.test.ts`. These are outside this batch. I left them unchanged and did not rerun the suite.
