# Home, Settings, skill overview and Sources

All nine findings reproduced on this checkout and were fixed in batch order. None required a change to a decision, persisted data, sync, sign-in, scheduling or a prompt. The edits are uncommitted. The runner's port change in `apps/desktop/scripts/sweep.ts` was left alone.

## Verification

I used the supplied WebKit connection and the `intl` libraries. Measurements below are CSS pixels in those pages. The screenshots are at 2×. I inspected light, dark and reduced motion for the affected views. The Mac page served the old build, so I injected the CSS or patched the relevant expressions in its served script in memory. The phone page served modules from the workspace. The scripts apply the trial there if needed. These checks exercise the views in WebKit. They do not verify a newly built Tauri app, a physical phone, VoiceOver or hardware keyboards.

The six new journeys below were **written and not run** as requested. Red and green for those cases refer to the standalone WebKit checks in this folder. The other three cases also have direct Bun red and green output for the rendered React components. I added tests without changing existing cases. I ran no e2e or bench command. All code paths below are relative to `apps/desktop/`.

- [`bun run typecheck`](typecheck.txt) and [`bun run lint`](lint.txt) passed. The [first typecheck](typecheck-first.txt) caught an incomplete fixture in my new Questions test. I supplied the typed fields and checked again.
- [`bun test --parallel=2`](tests.txt) **did not finish**. The log has 4,277 pass lines including the three new component cases, and six failure lines before the sandbox [blocked access to www.youtube.com](suite-block.txt) during `packages/core/test/courses.test.ts`. These counts are partial.
- Two Cloudflare worker setups timed out after Wrangler rejected Node 22.15.0, requiring at least 22.19.0 (lines 3023–3035 and 4853–4865). Two screenshot recognition tests failed with a missing `ocr.first` file and a macOS `sysctlbyname` error (3851–3890). Two `sync-watch.test.ts` tests timed out at 30 seconds (5518 and 5581). I could not establish the cause of the watch timeouts. No changes were made in these areas. No retries, skips or changes to the environment.

## Docked chat leaves Home usable [LOOKS-02]

**Fixed.** With the sidebar and dock both open, Home could have no room left after padding. `src/App.tsx` · `App` now tests the space the expanded sidebar and dock would leave, using the existing clamp and temporary fold. Measuring for the expanded state avoids repeatedly folding and unfolding. `src/home.css` · docked `.home-cols[data-beside]` drops the absent mole's inset and retains the 1040 cap. With the sidebar folded, `.home` clears the radio and the path has smaller inner margins.

**Test** · `e2e/journeys/home.ts` · “Home: docked chat leaves the question, Start review and source titles in the visible pane”. [home.cjs](home.cjs) checks both dock widths, peek, manual override, widening and switching to floating chat.

- [Red](LOOKS-02-red.txt) · At 720×480 with a 380 dock, Start review began at x 340 beyond the pane's right edge at 332. The columns and all six titles measured 0. Horizontal overflow was 119. At 1100×680 the saved 800 dock clamped to 652 and overflow was 21. An [intermediate check](radio-red.txt) caught the radio ending at x 68 over a heading starting at 40.
- [Green](LOOKS-02-green.txt) · At 720 the columns measure 244, Start review spans x 130–241.47 and each title has 90. At 1100 the columns measure 352. Overflow is 0 in both. The heading begins at 72. The sidebar returns on widening or undocking. [45 targeted tests passed](LOOKS-02-bun.txt).
- [720 before](LOOKS-02-before-light.png) · [after](LOOKS-02-after-light.png) · [1100 before](LOOKS-02-wide-before-dark.png) · [after](LOOKS-02-wide-after-dark.png) · [reduced motion](LOOKS-02-after-reduced.png).
- **Least certain** · With the widest saved dock at 720 the clamped dock leaves titles just 46 pixels and long words can wrap mid-word. [Compact layout](compact-wide-after-light.png). An explicit manual override can still squeeze the pane.

## Separate short review and skill picker targets [LOOKS-07]

**Fixed.** `src/home.css` · removed the −12 px margin on `[data-beside] .home-acts .bare`. It had moved Choose skills over the preceding button.

**Test** · `e2e/journeys/home.ts` · “Home: the right edge of 2 minutes starts the short review”. [actions.cjs](actions.cjs) clicks 3 px inside the right edge at 940×680, including the state after meeting today's goal.

- [Red](LOOKS-07-red.txt) · Gap −6. The click hit Choose skills, showed Deselect all and opened zero reviews.
- [Green](LOOKS-07-green.txt) · Gap 6. The hit was 2 minutes, or Start review after meeting the goal. Both opened one review. [39 targeted tests passed](LOOKS-07-bun.txt).
- [Before](LOOKS-07-before-light.png) · [after](LOOKS-07-after-light.png) · [after the goal](LOOKS-07-met-after-dark.png) · [reduced motion](LOOKS-07-after-reduced.png).
- **Least certain** · The label now keeps its normal button padding when the row wraps. I checked the supplied labels and widths.

## Keep search and Close visible in Settings [LOOKS-06]

**Fixed.** `src/styles.css` · `.settings-side.searching`, `.settings-results` and the 779 px media rule. Search controls keep their rows. Only the results scroll. The narrow panel still caps at 50vh.

**Test** · `e2e/journeys/settings.ts` · “Settings: wrapping to the last match keeps search, Close and the active option in sight”. [settings.cjs](settings.cjs) checks 1280, 780, 779 and 720, ArrowUp and ArrowDown wrapping, focus, no matches, Escape and Enter.

- [Red](LOOKS-06-red.txt) · ArrowUp from the first match for “shortcut” kept focus but moved the field to y −5395 at 1280 and −5837.81 at 720. Close moved offscreen with it.
- [Green](LOOKS-06-green.txt) · Field y 124 and 52.19. The parent scrolled 0, the lists scrolled 5144 and 5511. Enter reached Keyboard shortcuts. [15 targeted tests passed](LOOKS-06-bun.txt).
- [720 before](LOOKS-06-720-before-light.png) · [after](LOOKS-06-720-after-light.png) · [1280 before](LOOKS-06-1280-before-dark.png) · [after](LOOKS-06-1280-after-dark.png) · [reduced motion](LOOKS-06-720-after-reduced.png).
- **Least certain** · I did not test system zoom. Phone Settings has its own search and was left alone.

## Explain the wait for the first question [LOOKS-15]

**Fixed.** `src/Home.tsx` · `Home` uses the existing `useLate` and `Working` for the uncovered wait after today is known and before the first question arrives. The delay is 300 ms plus the existing 350 ms deferral on iPhone. `src/home.css` · `.home-title.waits > .working` uses normal status typography within the space already reserved for the question.

**Test** · `test/home-question.test.tsx` · “Home explains a slow first question after today arrives, then clears the status”. [question.cjs](question.cjs) held the due read on both devices and checked cached room on Mac and failure on phone.

- [Red](LOOKS-15-red.txt) · Expected “Loading question…” and received undefined. No status during the held read.
- [Green](LOOKS-15-green.txt) · One status while held and none after release. Start review kept Mac focus. On a cold open the actions went from opacity 0 to 1. With 92 px saved they stayed at 1. A failed read on the phone fell back to Review. [43 targeted tests passed](LOOKS-15-bun.txt).
- [Mac before](LOOKS-15-mac-before-light.png) · [after](LOOKS-15-mac-after-light.png) · [phone before](LOOKS-15-phone-before-dark.png) · [after](LOOKS-15-phone-after-dark.png) · [reduced motion](LOOKS-15-phone-after-reduced.png).
- **Least certain** · These were controlled read delays. I did not exercise native Return handling on a slow real library.

## Show separate waits for Tries and Questions [LOOKS-16]

**Fixed.** `src/skill/SkillHome.tsx` · `Trying` and `Asking` each show the existing `Working` after 300 ms only while their own data is missing without an error. `src/skill/skill-home.css` · `.sh > [data-waiting]` reserves one line before the label appears. The read order and the overview's existing gate are unchanged.

**Test** · `test/skill-home.test.tsx` · “Tries and Questions show their own delayed waits until each loads or fails”. [sections.cjs](sections.cjs) holds and releases the two reads on Learning.

- [Red](LOOKS-16-red.txt) · Expected “Loading tries…” and “Loading questions…” but got an empty list of statuses.
- [Green](LOOKS-16-green.txt) · Status count goes 0 → 2 → 1 → 0. The Questions section stays at 448 on Mac and offset 758 on iPhone as the labels appear. Empty actions, loaded questions and failed reads remain distinct. [28 targeted tests passed](LOOKS-16-bun.txt).
- [Mac before](LOOKS-16-mac-before-light.png) · [after](LOOKS-16-mac-after-light.png) · [phone before](LOOKS-16-phone-before-asks-dark.png) · [after](LOOKS-16-phone-after-asks-dark.png) · [reduced motion](LOOKS-16-phone-after-reduced.png).
- **Least certain** · A full plan or invitation can be taller than the status line. On phone, Questions moved to offset 787 once the actual invitation appeared.

## Offer Ask once on a skill with no open questions [LOOKS-20]

**Fixed.** `src/skill/SkillHome.tsx` · `Asking` omits `Head.onNew` exactly when the empty invitation is shown. Using the filtered questions covers a skill with only completed questions. The header action remains during loading, errors and populated states. The Questions heading still opens the list.

**Test** · `test/skill-home.test.tsx` · “Questions offers Ask once, including when every question is done”. [ask.cjs](ask.cjs) and [phone-ask.cjs](phone-ask.cjs) check the Habits overview and what opens.

- [Red](LOOKS-20-red.txt) · Expected length 1, received 2. Both platforms exposed two Ask buttons with tab indexes [0, 0]. The first version of my new unit probe missed the DOM label property. The corrected probe reads the attribute and reproduced both buttons before the fix.
- [Green](LOOKS-20-green.txt) · One accessible Ask action and one tab stop [0] on both. Mac focuses New question. The phone opens Questions. [33 targeted tests passed](LOOKS-20-bun.txt). The final fixture also covers a populated skill.
- [Mac before](LOOKS-20-mac-before-light.png) · [after](LOOKS-20-mac-after-light.png) · [phone before](LOOKS-20-phone-before-dark.png) · [after](LOOKS-20-phone-after-dark.png) · [reduced motion](LOOKS-20-mac-after-reduced.png).
- **Remaining issue outside this finding** · An extra [phone focus assertion](ask-phone-after.txt) failed. The phone's Questions sheet takes focus from New question and closes the field. Another tap on Ask inside the sheet restores it. I captured the same sequence [before](ask-focus-before.txt) and [after](ask-focus-after.txt) and left that separate screen alone. Native phone focus remains unverified.

## Keep headings still when Recall appears [LOOKS-19]

**Fixed.** `src/skill/skill-home.css` · `.sh-part:has(> span) b` keeps the 64 px used by Recall reserved on Mac for headings with that action. The phone retains its in-flow next label.

**Test** · `e2e/journeys/skill-note.ts` · “skill overview: showing Recall leaves the next row of headings still”. [recall.cjs](recall.cjs) substituted a six-heading note response in memory, then hovered and used the keyboard.

- [Red](LOOKS-19-red.txt) · The next heading moved from y 596.34 to 614.34, a shift of 18.
- [Green](LOOKS-19-green.txt) · The next heading stayed at 596.34. Hover and ArrowRight shift 0. The full accessible name remained, the answer stayed hidden until opening, and Escape returned focus. [28 targeted tests passed](LOOKS-19-bun.txt).
- [Before at rest](LOOKS-19-before-light-rest.png) · [before hover](LOOKS-19-before-light-hover.png) · [after at rest](LOOKS-19-after-light-rest.png) · [after hover](LOOKS-19-after-light-hover.png) · [dark](LOOKS-19-after-dark-hover.png) · [reduced motion](LOOKS-19-after-reduced-hover.png).
- **Least certain** · Long headings wrap sooner and can reach the existing two-line limit sooner. I used a fixture to make that wrap reproducible.

## Keep reading progress visible under bare icons on Mac [LAYOUTS-03]

**Fixed.** `src/retro.css` · Mac list rows with `.thumb-at:has(.thumb.none)` now show the existing `.thumb-line` as a flat 2 px line. The fill has a 1 px minimum and the wrapper's square corners keep that first pixel visible. Saved positions, thresholds, pictures, Feed posts and phone styles are unchanged.

**Test** · `e2e/journeys/lists.ts` · “All sources: a bare icon shows even the first 2% read”. [positions.cjs](positions.cjs) scrolled three actual sources, returned to All sources, then tested the threshold and a mixed list. [The original title lookup](positions-original-titles.txt) did not match this copy of `intl`, so I used the German, Arabic and English sources present here.

- [Red](LAYOUTS-03-red.txt) · Fractions 0.649, 0.240 and 0.880 were saved but the three lines had display none.
- [Green](LAYOUTS-03-green.txt) · All three lines are visible with 56 px rows and a 28 px icon column. At 1.9% there is no line. At 2% the first pixel shows. In a mixed 96 px column the picture's 7 px overlay remains unchanged. [73 targeted tests passed](LAYOUTS-03-bun.txt).
- [Before](LAYOUTS-03-before-light.png) · [after](LAYOUTS-03-after-light.png) · [2% in dark](LAYOUTS-03-after-two-dark.png) · [reduced motion](LAYOUTS-03-after-two-reduced.png) · [mixed](LAYOUTS-03-after-mixed.png).
- **Least certain** · The mixed picture was supplied in memory. WebKit reported ResizeObserver notifications while resizing the reader both before and after. The list measurements and saved fractions were stable.

## Name and show pinned sources on iPhone [LAYOUTS-04]

**Fixed.** `src/phone/PhoneApp.tsx` · `SwipeRow` uses `item.pinned_at` for the existing Pin icon and accessible “Pinned” label before the secondary text. `src/Filling.tsx` · `FillingLine` accepts the same mark as children when a source is filling. `src/styles.css` · `.phone-sources .phone-pin` sizes and aligns it. There is no new action or stored state.

**Test** · `e2e/journeys/phone-lists.ts` · “phone: Sources names a pin on its row through Unpin and Undo”. [pins.cjs](pins.cjs) pinned three initially unpinned sources through their menus. [pin-extra.cjs](pin-extra.cjs) checks failure, reorder, loading and a long author at larger text.

- [Red](LAYOUTS-04-red.txt) · The menus said Unpin for three rows. Zero showed a mark.
- [Green](LAYOUTS-04-green.txt) · Three of three marked. Three controls unmarked. All 14 row heights stayed at their original 60 or 81 px. The accessible name separates “Pinned” from “1 min”. Unpin removed the mark and Undo restored it. A [failed pin](pin-extra.txt) left no mark. [58 targeted tests passed](LAYOUTS-04-bun.txt).
- [Before](LAYOUTS-04-before-light.png) · [after](LAYOUTS-04-after-light.png) · [large Select](LAYOUTS-04-after-select-dark.png) · [reduced motion](LAYOUTS-04-after-reduced.png) · [loading](LAYOUTS-04-loading-dark.png) · [long author](LAYOUTS-04-long.png).
- **Least certain** · WebKit's accessibility tree and emulated touch were checked. Native VoiceOver pronunciation, touch on a device and sync between devices were outside this run.
