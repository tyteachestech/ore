# Astra regression fixes on the seed library

All eight findings reproduced and are fixed in the worktree. No commits. I left the runner's port, existing test cases, decisions and findings log alone. New test cases are appended to the relevant test files. The paths below are relative to the repository root. Evidence links are relative to this report.

## Verification

[Typecheck](final-typecheck.txt) and [lint](final-lint.txt) passed. All eight new tests and the existing Undo guard passed in the [final run of `bun test --parallel=2`](final-test.txt). **The full suite did not finish.** The sandbox blocked access to `www.youtube.com` and terminated the command before Bun printed totals. The saved log contains 4,252 passes and five failures up to that point.

- Two Cloudflare setup checks timed out. Wrangler requires Node 22.19.0 or newer and reported 22.15.0.
- Two screenshot recognition checks failed. One lacked the expected `ocr.first` file and the macOS helper reported a failed `sysctlbyname` call on the other.
- One sync folder watch timed out after 30 seconds. The [initial run](initial-suite.txt) also logged a second watch timeout. The cause is unconfirmed.

I left those areas and all existing test cases unchanged. The second full run followed the question history correction described below.

I used the supplied WebKit connection, the Mac seed at 1280 × 800 and the touch phone seed at 390 × 844, with 2× screenshots. I tested light mode and dark mode with reduced motion. The narrow Add checks also used 375 and 320 points. I inspected the captures. The phone served Vite modules, so the page routes checked the changed code and added a script marker. On the Mac I routed the existing page to the working copy’s [built scripts](build.log). I tried and measured the header CSS on the served phone page before editing the stylesheet.

I used the local interaction and iOS checklists and Ore's design files. The Impeccable context download was blocked. I did not launch another browser, server, simulator, e2e suite or benchmark. Native keyboard behavior, VoiceOver, process eviction, physical edge swipes and device performance remain unverified. The UI probes used the provided test libraries only. No library format, sync, authentication, FSRS math or AI prompt changed.

## Saving a question preserves the next draft [PHONE-01] — fixed

The old editor's success and history callbacks told the surviving skill page to close whichever editor was open. The list now refreshes independently. Only a still-mounted field returns focus and closes itself. The Reader retains its draft identity check. This keeps Enter, blur and Escape behavior [D211] and history [D82].

- Files and functions — `apps/desktop/src/Questions.tsx` (`AskQuestion`, `QuestionsPanel`), `apps/desktop/src/skill/QuestionsView.tsx` (`QuestionsView`), `apps/desktop/test/question-note.test.tsx`.
- Test — “a saved question and its Undo and Redo refresh the list without closing a newer question”. [Red](PHONE-01-red.txt) expected 0 closes, received 1. [Green](PHONE-01-green.txt) 11 passed, 0 failed. The test also checks the three list refreshes and that only one question was submitted.
- The [initial full run](initial-suite.txt) also caught the existing Undo guard in `apps/desktop/test/undo-waits.test.ts`. The close logic put the history step beyond its 15-line check for `whileOut`. I moved history registration immediately after the protected write, before the UI callbacks. [Final question and Undo tests](PHONE-01-undo-green.txt) 12 passed, 0 failed. [Final Mac and phone screenshots](updated-asks.jpg) · [Phone light](phone-ask-light.log) · [Phone dark](phone-ask-dark.log).
- [Phone proof](PHONE-01-proof.txt) — one saved question, zero second rows, second field gone and empty on reopening. After the fix one saved question, zero second rows, second field still focused with the full draft. [Before](pine-question-light-after.png) · [Light](fixed-pine-question-light-after.png) · [Dark](fixed-pine-question-dark-after.png). The Mac also kept the draft after Escape and reopening while the first reply was held. [Light](mac-ask-saved-light.png) · [Dark](mac-ask-saved-dark.png) · [Writes and focus](mac-skill-dark.log).
- Least certain — the automated history check invokes the real callbacks directly. I did not test the native three-finger gesture.

## One paused Review [PHONE-02, PHONE-09, PHONE-10]

The same session stays mounted while the passage or its linked skill is in front. Its existing pause now also watches saved wording while it is covered. The phone remembers which exercise and destination the passage came from. These changes preserve the active session’s Later order and exclude reading time from review [D192, D60]. [Before and after on the phone](review-shots.jpg).

### Editing the checked exercise from its passage [PHONE-02] — fixed

A saved wording change was invisible to the session because the current turn had not changed. The existing store now reports successful exercise edits by ID. During the pause only an edit to the current exercise restarts its turn, and a changed prefetched exercise loses its old copy. Failed or unrelated edits leave the check intact.

- Files and functions — `packages/cli/src/answers.ts` (`touches`), `apps/desktop/src/review-session.ts` (`ReviewSession.aside`, used by the existing pause effect in `Review.tsx`), `apps/desktop/test/review-session.test.ts`.
- Test — “a wording saved in the passage while paused reopens only that exercise and drops a stale prefetch”. [Red](PHONE-02-red.txt) expected a turn greater than 2, received 2. [Green](PHONE-02-green.txt) 89 passed, 0 failed across the two session and phone test files.
- [Proof](PHONE-02-proof.txt) — Review showed the old answer and accepted Hard, taking the history from 8 to 9. Now the same exercise returns without ratings, and checking again shows the correction. [Before](alder-edit-light-after-back.png) · [Back](fixed-alder-edit-light-after-back.png) · [Rechecked](fixed-alder-edit-light-rechecked.png) · [Dark](fixed-alder-edit-dark-rechecked.png) · [Mac, both themes](mac-pause-review.jpg). The check also verified that the Review DOM node survived.
- Least certain — the live edit used a Fact. The session test covers prefetch and Later, but I did not edit a remixed Explain exercise in the passage.

### Opening a linked skill from the passage note [PHONE-09] — fixed

Clearing the source ID for a skill link used to uncover Review. The note’s existing return link now keeps the pause active. The keyed Review screen moves underneath that linked skill and stays inert.

- Files and functions — `apps/desktop/src/phone/PhoneApp.tsx` (`LibraryApp` pause condition, keyed `Screen` placement and `SkillPage` coverage), `apps/desktop/test/phone-review.test.ts`.
- Test — “a skill linked from the passage's note keeps Review paused until Back”. [Red](PHONE-09-red.txt) expected true, received false. [Green](PHONE-09-green.txt) 89 passed, 0 failed.
- [Proof](PHONE-09-proof.txt) — center hit was Review with Learning underneath. The center now hits Learning, and Back goes through the note, passage and checked exercise to Today after leaving Review. [Before](alder-skill-light-linked.png) · [Light](fixed-alder-skill-light-linked.png) · [Dark](fixed-alder-skill-dark-linked.png) · [Back to note](fixed-alder-skill-dark-back-note.png) · [Stack and saved place](skill-dark.log).
- Least certain — I tested one direct note-to-skill link. A chain through additional skill links was outside this batch.

### Reloading with the passage open [PHONE-10] — fixed

The saved place held the open source and review choice without their order. The optional pause is now saved with the passage in device-local storage, including the source beneath Review, if any, and the checked exercise ID. The existing queue can reopen on that ID if still due. Older places without a pause still open normally [D73].

- Files and functions — `apps/desktop/src/Review.tsx` (`Session` passes the exercise ID with Open in source), `apps/desktop/src/phone/PhoneApp.tsx` (`Place`, `LibraryApp` initial state, place save, `onOpenSource` and the shared pause condition), `apps/desktop/test/phone-review.test.ts`.
- Test — “relaunch on a passage restores the pause, its exercise and the source underneath Review”. [Red](PHONE-10-red.txt) missing pause and first exercise. [Green](PHONE-10-green.txt) 89 passed, 0 failed. Includes a launch from a source, a launch without one and a place without a pause.
- [Proof](PHONE-10-proof.txt) — reload showed Review, then leaving it showed Reader. Now reload shows Reader, Back shows the same checked exercise, and leaving it shows Today. [Before](alder-reload-light-returned.png) · [Light](fixed-alder-reload-light-returned.png) · [Dark](fixed-alder-reload-dark-returned.png) · [Checked exercise](fixed-alder-reload-dark-resumed.png) · [Full return path](reload-dark.log).
- Least certain — WebKit reload tests the saved place. It does not simulate native process eviction. Relaunch uses Ore’s existing fresh queue and kept answer, without persisting the running session’s Later order.

## Contents and formatted headings [PHONE-11] — fixed

The part label included the editor's HTML while the rendered heading contained only its visible words. The shared text comparison now removes paired underline, highlight and supported text-colour marks. Quoted and folded headings keep their existing treatment. Note files are untouched.

- Files and functions — `apps/desktop/src/skill/Margin.tsx` (`plain`, used for Contents labels and by `headingsOf`), `apps/desktop/test/skill-contents.test.ts`.
- Test — “Contents names and reaches underlined, highlighted and coloured headings by their visible words”. [Red](PHONE-11-red.txt) got literal HTML in all three labels. [Green](PHONE-11-green.txt) 10 passed, 0 failed.
- [Proof](PHONE-11-proof.txt) — underlined and highlighted headings stayed at y = 1607.25 and 3134.5 after tapping. They landed at 116.25 and 115.5 after the fix, with the bold control at 115.75. [Light](contents-light.log) · [Dark](contents-dark.log) · [Phone before and after](contents-shots.jpg). On the Mac, a long note supplied by the mock reply hook landed at 210.75 and 210.5. [Mac screenshots](mac-verification.jpg).
- Least certain — arbitrary hand-written HTML can differ from the editor’s marks. The change is limited to its supported paired tags and leaves a plain literal span alone.

## A dismissed feed preview leaves saved reading available [PHONE-03] — fixed

The phone held the exclusive command queue during read-only feed discovery. The existing preview exception now covers both peek and feed find and neither sets shared stdin. Follow still runs in the queue with its own input [D107, D387]. Mac commands already run separately.

- Files and functions — `apps/desktop/src/phone/core.ts` (`run`, `addPreview`, `command`), `apps/desktop/test/phone-add.test.ts`.
- Test — “Add previews take neither the phone's command queue nor stdin, but Follow still takes both”. [Red](PHONE-03-red.txt) discovery took the queue and replaced “other command” with “mine”. [Green](PHONE-03-green.txt) 61 passed, 0 failed.
- [Proof](PHONE-03-proof.txt) — with the two intercepted feed requests held, the saved source started 0 show commands before release and 1 afterwards. Now 1 starts before release and the article is already visible. The ordinary article control stayed at 1. [Light](feed-light.log) · [Dark](feed-dark.log) · [Before and after](feed-shots.jpg).
- Least certain — discovery used a controlled network hold. I measured command starts and visible text, without estimating real site latency.

## Review reuses the dates returned with an exercise [WASTE-03] — fixed

Review registered the opening and prefetched exercises by object identity, but missed the fresh objects returned after edits and Bad version. Both handlers now use the same session loader, recording the request's starting day. Unregistered and stale forecasts still refresh. This does not change scheduling.

- Files and functions — `apps/desktop/src/Review.tsx` (`Session.setText` and `badVersion`), `apps/desktop/src/review-session.ts` (`ReviewSession.load`), `apps/desktop/test/review-session.test.ts`.
- Test — “an edit or the original after Bad version keeps the forecast from the command's starting day”. [Red](WASTE-03-red.txt) expected the next date, received undefined. [Green](WASTE-03-green.txt) 118 passed, 0 failed, including a reply crossing midnight.
- [Before](forecast-before.log) (the entries with trial false) · [After](forecast-after.log) · [CLI read counts](forecast-before.jsonl). These are measured command and read counts on a generated 960-source library. The replay compared histories and ran the actual handlers and forecast effect against recorded CLI replies.

| Interaction | Commands before → after | Files reread | Bytes reread | JSON parses on the extra read |
| --- | --- | --- | --- | --- |
| Same-day edit, 3 of 3 | 2 → 1 | 8 → 0 | 1,998,370 → 0 | 3,840 → 0 |
| Drop a bad version, 1 of 1 | 3 → 2 | 9 → 0 | 1,999,254 → 0 | 3,842 → 0 |

All three edits had dates immediately and still refreshed once on the next day. The live edit showed no missing date on either device. The next exercise still prefetched, separately from the edited ID. [Mac](review-forecasts.jpg) · [Phone](phone-forecasts.jpg) · [Mac events](mac-light-fixed.log) · [Phone events](phone-dark-fixed.log).

- Least certain — Bad version used recorded CLI replies through the handlers. Only the edit was repeated on both live screens. File and parse counts measure calls at the program boundary, not disk traffic or elapsed time.

## Follow clears the Add heading [LOOKS-10] — fixed

The equal end columns could be narrower than Follow. The header now reserves each button’s full text width and a 10-point gap, leaving the title centered when space permits and letting it wrap when necessary. No controls or motion changed.

- Files and selectors — `apps/desktop/src/styles.css` (`.add-link header`), `apps/desktop/test/dynamic-type.test.ts`, [WebKit geometry check](header.cjs).
- Test — “Add gives Follow its full width at large text and lets the heading wrap between the buttons”. [Red](LOOKS-10-red.txt) includes the overlap assertion and the old grid. [Green](LOOKS-10-green.txt) 27 passed, 0 failed and all 20 geometry checks passed.
- [Light before](before-Follow-320-max-0-light.png) · [Light after](source-Follow-320-max-0-light.png) · [Dark before](before-Follow-320-max-0-dark.png) · [Dark after](source-Follow-320-max-0-dark.png) · [Final size comparisons](header-source.jpg).

| Width and text | Measured gap before → after, pt |
| --- | --- |
| 320 maximum | −20.59 → 40.65 |
| 320 maximum, bold | −24.44 → 38.40 |
| 375 maximum, bold | 3.06 → 10.00 |
| 390 maximum | 14.41 → 14.41 |

The 320-point Add control retained 12.19 points of clearance. The 390-point title stayed centered at x = 195. Negative gaps indicate overlap.
- Least certain — WebKit used the app's largest type scale and Bold Text variable. The measurements exclude a native keyboard and safe areas on physical devices.
