# Finding the way on iPhone

All seven reproduced on this checkout and were fixed in batch order. No commits. The runner's change to `apps/desktop/scripts/sweep.ts` is untouched. No existing tests, library formats, sync, scheduling, prompts, decisions or findings logs changed.

## Final checks

- [Typecheck](typecheck.txt) and [lint](lint.txt) both exited 0. `git diff --check` was clean.
- The [full run](tests.txt) of `bun test --parallel=2` was interrupted. Its partial log contains 4,281 passes, including all seven new cases, and five failures. There is no final test summary. The tool ended the process with `Network access to "www.youtube.com" was blocked: domain is not on the allowlist for the current sandbox mode.` The last lines were in `packages/core/test/courses.test.ts`, just before the saved YouTube lesson case.
- Both Cloudflare runtime setups failed because Wrangler requires Node ≥22.19.0 and found 22.15.0 (log lines 2870–2883 and 4694–4706). Two screenshot OCR tests failed, one with no expected first-band file and one reporting `sysctlbyname for kern.hv_vmm_present failed` (3874–3920). The sync watcher timed out after 30 s (5779). Its cause is unverified. These paths are outside the batch. No retries, skips or changes to those tests.

## Verification

- Each test name below starts with the bracketed ID. The cases live in `apps/desktop/test/phone-navigation.test.ts` and the corresponding numbered branch in `apps/desktop/test/fixtures/phone-navigation.tsx`. The fixture mounts the phone shell in isolation, like the existing native interaction tests. It substitutes the library and the Reader, skill and Add bodies. The WebKit checks below exercised the actual controls.
- The red and green links contain the output of `bun test apps/desktop/test/phone-navigation.test.ts -t PHONE-XX` with the corresponding ID. Each went from one failing test to one passing test. The [last focused run](24-tests.txt) includes all seven together. [General interface checks](general-tests.txt) passed 33 tests.
- Used the supplied WebKit connection and seed. Phone captures are 390 × 844 with touch. The dark captures also use reduced motion. [Script injection](inject.cjs) substitutes the edited modules in the served page. The missing-link check also injects the CSS rule. The Mac uses its supplied bridge at 1280 × 800 and 2× with the date key injected into the served bundle. I inspected shots in both themes. No server, browser, simulator, e2e runner or bench was launched. No new journey. Native VoiceOver, hardware keyboard and physical iPhone gestures remain unverified.

## [PHONE-07] Fixed — keep input in the Reader

A skill stayed reachable behind the Reader. In `apps/desktop/src/phone/PhoneApp.tsx`, `LibraryApp` now passes the same coverage condition to `Screen` and the skill's shortcut guard. The skill's own Tries pages remain interactive. Its sheets still hide while covered.

- Test “the Reader takes focus and shortcuts away from the skill until Back” — [red](PHONE-07-red.txt) `false !== true` for the blocked prop, [green](PHONE-07-green.txt) 1 pass. [Related tests](07-17-tests.txt) passed 61 tests across seven files.
- [Before](PHONE-07-proof.txt), Shift+Tab entered the skill, 21 buttons were exposed and “Hidden editor check” was written and read back. [After](07-light.log), zero buttons, zero hidden writes, same source open. [Back and N](17-swipe.log) returned to the visible note. [Before shot](covered-before.png) · [Light](covered-light.png) · [Dark](covered-dark.png).
- Least certain about VoiceOver traversal on hardware. WebKit measured role exposure, focus and the actual saved note.

## [PHONE-17] Fixed — return to the note that held the link

In `apps/desktop/src/phone/PhoneApp.tsx`, `LibraryApp.openLink` validates a skill before leaving the note and defers an unresolved link until confirmation while the origin is current. `skillBack` restores each prior skill with its Note subpage and direct-entry state. The skill `Screen` and `Back` take the same in-screen step. Unrelated skill changes clear the note history. Existing source returns and the deleted-skill guard remain. In `apps/desktop/src/styles.css`, the note keyboard bar's inset keeps the new missing-link error visible.

- Test “Back retraces skill note links and a missing skill leaves the note open” — [red](PHONE-17-red.txt) `[null, null]` instead of `["trees", "note"]`, [green](PHONE-17-green.txt) 1 pass. Includes a second hop and an archived target. [Related tests](07-17-tests.txt).
- [Before](PHONE-17-proof.txt), both Back and a missing target left zero skill screens. [After Back](17-back-light.log) the original note stayed visible. [Swipe](17-swipe.log) returned with the typed “Compare Teaching” link intact. [Before shot](before/pine-skill-back-light-after.png) · [Light](fixed/pine-skill-back-light-after.png) · [Dark](fixed/pine-skill-back-dark-after.png).
- The missing link now leaves the note open with an explanation. The first trial's error [overlapped the toolbar by 24 px](PHONE-17-layout-red.txt). The final rule [cleared it by 13 px](PHONE-17-layout-green.txt). [Overlap](before/missing-with-toolbar.png) · [Light](fixed/pine-skill-missing-light-after.png) · [Dark](fixed/pine-skill-missing-dark-after.png).
- Least certain about an external deletion during a chain of links or a native preview still awaiting confirmation. Link history is in memory like the existing source history.

## [PHONE-13] Fixed — refresh the open skill on a new local day

In `apps/desktop/src/skill/SkillHome.tsx`, `useSkillOpening` now includes the existing `useDay()` value in its read key on Mac and iPhone. The covered-page and stale-read guards still apply.

- Test “a skill left open overnight offers the newly due question” — [red](PHONE-13-red.txt) `'Read' !== 'Why?'`, [green](PHONE-13-green.txt) 1 pass. [Related tests](13-tests.txt) passed 47 tests.
- The original [December 31 setup](PHONE-13-proof.txt) had zero due on this seed. After rating the due Teaching exercise in the phone page, I used its first measured next due day, January 15, 2027. Moving from January 14 to 15 changed the queue from zero to one. [Before](PHONE-13-proof-seed.txt), Keep reading stayed until reopening. [After](13-light.log), the still-open page and reopened page both show the same question, Start review and 2 minutes. [Before shot](before/elm-nextday-light-open.png) · [Light](fixed/elm-nextday-light-open.png) · [Dark](fixed/elm-nextday-dark-open.png).
- On Mac the day change took Teaching's opening request count from [one total](13-mac-before.log) to [two total](13-mac.log). [Light](fixed/mac-light.png) · [Dark](fixed/mac-dark.png). Least certain about a real overnight suspension. These checks advanced WebKit's clock and dispatched visibility events.

## [PHONE-18] Fixed — respect the list chosen during Add

In `apps/desktop/src/phone/PhoneApp.tsx`, the Sources segment tap in `LibraryApp` advances the existing destination counter on explicit changes only. A bulk move can still follow its rows and roll back. The import, feedback and Undo path is unchanged.

- Test “a late Add respects a switch to Done even after switching back” — [red](PHONE-18-red.txt) “the late import opened over Sources”, [green](PHONE-18-green.txt) 1 pass, including opening if the learner stayed put. [Related tests](18-tests.txt) passed 96 tests.
- With the list response held until Done was selected, [before](PHONE-18-proof.txt) “Interruption probe” opened over Done. [After](18-light.log) the open source ID stayed null and the Added message appeared. [Before shot](before/only-add-landed-light.png) · [Light](fixed/only-add-landed-light.png) · [Dark](fixed/only-add-landed-dark.png).
- Least certain about a simultaneous bulk write failure. The guard is limited to user taps and leaves programmatic switches alone.

## [PHONE-19] Fixed — restore Done and its own position

In `apps/desktop/src/phone/PhoneApp.tsx`, `Place` and `LibraryApp` save an optional local `part` for Sources and its Archive. Only `"done"` selects Done. Missing or invalid values select To read. The rereading flag `done` stays separate. `LibraryPage` uses the same segment-specific scroll keys as `Rows`. The old ambiguous shared offset is ignored.

- Test “Sources reopens Done at its own offset and defaults old places to To read” — [red](PHONE-19-red.txt) `'To read' !== 'Done'`, [green](PHONE-19-green.txt) 1 pass, including independent offsets 230 and 1,080 and an invalid value. [Related tests](19-tests.txt) passed 50 tests.
- [Unmodified seed](PHONE-19-proof.txt) reopened To read. With only two Done rows, I [repeated the seed rows in the in-page list response](resume.cjs) to measure scrolling. [Before](PHONE-19-proof-long.txt), 1,080 px returned to a different row in To read. [After](19-light.log), 1,080 px restored the same Done row at y=280 in both themes. [Starting row](before/oak-sources-before-light.png) · [Wrong list](before/oak-sources-resumed-light.png) · [Light](fixed/oak-sources-resumed-light.png) · [Dark](fixed/oak-sources-resumed-dark.png).
- Least certain about a long native list with pictures loading at different times. The lazy drawing and scroll restoration helpers are unchanged.

## [PHONE-20] Fixed — show incomplete skill results in Search

In `apps/desktop/src/phone/PhoneApp.tsx`, `LibraryApp` passes the skills read state and the existing waiting refresh to Search. In `apps/desktop/src/Palette.tsx`, `Palette` uses its existing status area for the wait or failure beside usable results. `retry` requests one list refresh and keeps focus and the query. Empty-query Recent ignores skill status.

- Test “Search keeps sources visible through a skills wait, failure and one retry” — [red](PHONE-20-red.txt) “Botany guide” without Loading skills, [green](PHONE-20-green.txt) 1 pass. The test counts one initial skills read and one retry, checks the disabled button until release and verifies exact-match ranking and focus. [Related tests](20-tests.txt) passed 132 tests.
- [Before](PHONE-20-proof.txt) the exact skill got “No matches” during both failure and wait. After [retry](20-failed-light.log) or [release](20-slow-dark.log), Self-Regulation & Motivation returned first. Searching for AI kept Building Effective Agents available throughout. [Before shot](before/search-failed-light.png) · [Failure](fixed/partial-failed-light.png) · [Wait](fixed/partial-waiting-dark.png) · [Light wait](fixed/search-waiting-light.png) · [Dark failure](fixed/search-failed-dark.png).
- Least certain about cached native previews. The mock starts cold. Skills already available continue to be passed through.

## [PHONE-24] Fixed — let the highlight handle keep the drag

In `apps/desktop/src/phone/drag.ts`, `Drag.accept` exposes the original Touch already passed by `trackDrag`. In `apps/desktop/src/phone/PhoneApp.tsx`, `Screen` declines edge navigation on either `.grab-edge` without stopping propagation to the Reader. No change to snapping, cancellation or hit geometry.

- Test “highlight handles keep their drags while either screen edge still navigates” — [red](PHONE-24-red.txt) “moving the start handle went Back”, [green](PHONE-24-green.txt) 1 pass. Also checks right-edge Note and left-edge Back away from handles. [Related tests](24-tests.txt) passed 59 tests.
- At x=24, the same 185 px drag [before](PHONE-24-proof.txt) translated the Reader 185 px and closed it. [After](24-light.log), zero translation, Reader open and the passage shortened from “Look at…” to “before finding…”. [Before shot](before/ash-grab-observed-light-during.png) · [Light](fixed/ash-grab-observed-light-after.png) · [Dark](fixed/ash-grab-observed-dark-after.png).
- Least certain about simultaneous native touch and pointer delivery. WebKit used pointer capture with mirrored touch events. The existing measured 34 px knob hit width is unchanged to avoid taking adjacent text or edge hits.
