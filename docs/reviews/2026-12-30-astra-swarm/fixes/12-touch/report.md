# iPhone layout, large text and touch · intl

**13 reproduced and fixed, 0 skipped.** Changes are in the worktree. No commits. The runner’s port edit is unchanged. No library format, saved choice, scheduling, sync, sign-in or prompt changed.

## Evidence

I used the assigned WebKit connection, one context at a time, against the supplied Mac and iPhone pages. I tried CSS on the page, measured the controls and inspected before and after images locally. The served phone page also picked up source edits on a fresh load. To repeat the comparisons for Finish and the memory estimate, I removed the added rules from the page’s stylesheet in memory for the before frame. The Reader clearance check also passed on a fresh load with the worktree changes.

Measurements below are CSS pixels on the Mac and viewport points on the phone. Max text is 28/17. The pairs show before on the left, after on the right, light above dark. The selection comparison has separate rows for Added, large text and both together in dark. The [pairs folder](pairs/) includes 2× captures and enlarged 4× details. The [raw captures](1/) and named logs are local. Reduced motion was on for the layout comparisons. The Reader also ran with ordinary motion in light and reduced motion in dark.

All file names below are relative to `apps/desktop/`. Each row has a new test in `test/phone-layout.test.ts` except the contrast test in `test/readability.test.ts`. The Bun guards check the CSS and source contracts. WebKit supplies the actual layout, hit tests and contrast measurements. Each red link contains the full failing run and each green link the passing run.

## Finish shows the choice to discard an unsaved recall [LOOKS-01]

**Fixed.** `src/styles.css` · free-recall heading’s sibling `.quiz-foot` and its `.quiz-ghost` in `Finish`. The footer can wrap and the secondary action can grow. The other steps keep their original footer.

At 375 × 667 max after a forced save error, “Mark done without saving” began at x −97.7, then 51.7. Continue stayed at y 587. At ordinary size both actions stayed on one line, 44 high. [Measurements](finish.log) · [Finish](pairs/finish.png)

Test · *Free recall can wrap Mark done without saving above Continue on a narrow phone* · [Red, 0 pass and 1 fail](LOOKS-01-red.txt) → [Green, 1 pass and 0 fail](LOOKS-01-green.txt)

Least certain · I simulated the disk error and left the draft intact. I did not discard it or exercise a real disk failure.

## Rename fits Today and Sources [LOOKS-09]

**Fixed.** `src/home.css` · `.phone .home-source .row-rename` in `Home`. `src/styles.css` · `.phone-sources .phone-row-rename input`. Today accounts for the left inset. Sources no longer extends beyond the row’s right edge.

At 375 max, Today’s right edge moved from 498 to 341 and height from 40 to 44. Sources moved from 361 to 355 and 32 to 44. Both went from 1/3 to 3/3 taps. Both ended at 44 at ordinary size too. Escape restored the title and Enter saved a 100-character Japanese, Arabic and English title. [Today](pairs/today.png) · [Sources](pairs/sources.png) · [Today keys](rename-today.log) · [Sources keys](rename-sources.log)

Test · *Rename stays inside Today and Sources and the field itself takes a 44pt tap* · [Red, 0 pass and 1 fail](LOOKS-09-red.txt) → [Green, 1 pass and 0 fail](LOOKS-09-green.txt)

Least certain · An actual iOS input method and hardware keyboard were unavailable. I exercised Jump back in and the Sources list.

## Search and Close stay inside Reading and Questions [LOOKS-11]

**Fixed.** `src/styles.css` · `PhoneSheet` header with a closed `HeadSearch` in `SkillPage`. Reserve the grabber’s reach, prevent Search shrinking and cap the heading only at its available width. The 196 pt allowance includes three controls, gaps, padding and medium sheet insets.

At 320 max bold, Search grew from 20 to 44. Close ended at x 334.3 before, 298 after, inside x 312. At 375 Search went from 38.7 to 44. All three buttons measured 44 at 390 ordinary. The open field kept its 44 pt wrapper and focus, with the grabber hidden. Escape closed search. [Comparison](pairs/questions.png) · [Reading](1/Reading3201dark.png) · [Header probes](head.log)

Test · *Reading and Questions leave three whole buttons below the grabber before search opens* · [Red, 0 pass and 1 fail](LOOKS-11-red.txt) → [Green, 1 pass and 0 fail](LOOKS-11-green.txt)

Least certain · The closed header uses 24 more points of vertical space, including at ordinary size, to separate the controls from the grabber. Escape left focus on the sheet in the touch mock. I did not verify external-keyboard focus return.

## Skill overview honors Larger Text and Bold Text [LOOKS-03]

**Fixed.** `vite.config.ts` · `dynamicType.transform` includes `src/skill/skill-home.css` on phone only. In that stylesheet `SkillHome` uses proportional lead line height and lets the actions wrap when needed. The lead and try buttons can grow.

At 375 max bold Reading changed from 18/600 to 29.65/700 and source and question titles from 16/500 to 26.35/700. At 390 ordinary the same labels stayed 18 and 16. Start review and 2 minutes fit side by side at 375 max and split at 320. I used the actual transform in the page and checked a sample active try with a 44 pt I used it button. [Shelf](pairs/overview.png) · [Lead](pairs/lead.png) · [Try](1/skills-final-320dark.png) · [Measurements](skills-final.log)

Test · *Skill overview uses the phone type transform and makes room for scaled actions* · [Red, 0 pass and 1 fail](LOOKS-03-red.txt) → [Green, 1 pass and 0 fail](LOOKS-03-green.txt)

Least certain · WebKit reported a ResizeObserver warning on viewport changes, as in the checker’s run. No persistent overflow was visible. A long word in the lead can break at 320 max.

## Skill history stays visible beside or below progress counts [LOOKS-05]

**Fixed.** `src/skill/skill-home.css` · `ShownCounts` and `ShownLine` in `.skill-page.pocket`. Removed the no-wrap override and allowed a long count label to balance over two lines. Kept the two-column count grid to preserve the ordinary layout.

With four sample counts at 375 max, the 116 × 24 graph moved from x 373.7–489.7 to 20–136. At 390 ordinary its position stayed 254–370 with all four counts. With the actual two counts the graph also fit at 320 and 375 max bold. Tapping Explained opened its meaning. [Comparison](pairs/progress375.png) · [Four counts](progress-final.log) · [Two counts](skills-final.log)

Test · *Skill history can move below the counts and long count labels can wrap* · [Red, 0 pass and 1 fail](LOOKS-05-red.txt) → [Green, 1 pass and 0 fail](LOOKS-05-green.txt)

Least certain · Four counts and a two-date history were supplied in memory. Counts with many more digits may need more vertical space.

## Review shows the whole expanded memory estimate [LOOKS-04]

**Fixed.** `src/styles.css` · `.review-head`, `.review-moment` and `.moment-why` when `MomentChip` is expanded. The chip can grow around the words and the controls stay at the top. At narrow widths the text can move below the line.

At 375 max, text at y −10.3–70.3 was cut by a chip at 8–52. It now occupies 11.3–91.8 inside 8–95. Undo, More and Close stayed at y 8 with a longer label. [Comparison](pairs/duration.png) · [320](1/final-dark-320.png) · [390 ordinary](1/final-light-390.png) · [Positions](review-light.log)

Test · *The expanded memory estimate grows with its header and keeps Undo at the top* · [Red, 0 pass and 1 fail](LOOKS-04-red.txt) → [Green, 1 pass and 0 fail](LOOKS-04-green.txt)

Least certain · “11 months” was a width trial substituted in the page. At 320 max the expanded estimate uses more vertical space until it closes.

## Added clears both the highlight bar and the selected word [PHONE-14]

**Fixed.** Paired with [PHONE-15]. `src/styles.css` · `.toasts` above the active Reader selection. `src/Reader.tsx` · `ReaderView` selection clearance in `useLayoutEffect`. Use the highest visible toast or the bar for the existing bounded scroll after lift. The drag guard and reduced-motion behavior remain in place.

A tap at (149,744) hit Added before and Key point after. The message now ends 12 pt above the bar. Moving the message alone hid the selected word at y 672.2. With the scroll adjustment the word moved to 615.2, clear of the message at 657–708. The audio inset trial retained 152 pt. [Bar](pairs/selection.png) · [Intermediate overlap](light-clearance-trial.png) · [Final](dark-clearance-final.png) · [Tap](mark-toast-final.log) · [Clearance](final-dark.log)

Test · *Reader leaves the selection and its actions clear of the toast stack, including with audio* · [Red, 0 pass and 1 fail](PHONE-14-red.txt) → [Green, 1 pass and 0 fail](PHONE-14-green.txt)

Least certain · The audio check set the existing 76 pt audio inset. Native selection handles, active playback and multiple simultaneous banners were not exercised.

## The end of Key point selects Key point [PHONE-15]

**Fixed.** Paired with [PHONE-14]. `src/styles.css` · `ReaderView`’s `.touch-highlight` bar, buttons and SVGs. Allocate space from each label’s width, keep icons whole and limit the four labels to the available row.

At 390 max, Key point ended at 197.12 beyond the button’s 194. A tap at x 196 selected Question. The new label ends at 203.80 inside 209.5, with the icon restored from 0 to 20. Both x 196 and the new end hit Key point. Label starts, centers and ends hit their own buttons at 320, 390 and 430 with Bold Text. [Bar](pairs/selection.png) · [Selected](light-final-mark-large-tap.png) · [320](sel-320.log) · [390](sel-390.log) · [430](sel-430.log)

Test · *Highlight actions keep their icons and fit their labels on small phones* · [Red, 0 pass and 1 fail](PHONE-15-red.txt) → [Green, 1 pass and 0 fail](PHONE-15-green.txt)

Least certain · The fit limit is based on these four labels in Geist Bold. At 320 the maximum is 11.18 pt. At 390 ordinary the labels are still 13 pt.

## Long answers can scroll clear of the keyboard [PHONE-08]

**Fixed.** `src/styles.css` · `.phone-sheet-layer[data-large] .phone-sheet` in `PhoneSheet`. The measured keyboard inset goes on the large sheet’s bottom margin, outside its existing bottom transition. The overlay and medium sheet stay put.

At 390 × 844 max, Compare ended at 654.1 behind a keyboard starting at 514. It now ends at 416.1. That’s my answer went from 673.9 to 337.9 with 508 visible. Both fields kept focus. Compare also fit at ordinary size. Reading search stayed focused with a simulated 285 pt keyboard, the large sheet ended at y 382 and the scrim at 667. Two downward pulls shrank and closed the sheet. [Recall](pairs/recall.png) · [Questions](pairs/answer.png) · [Reading](skills-final.log)

Test · *A large phone sheet gives Recall and Questions the keyboard inset without shrinking the scrim* · [Red, 0 pass and 1 fail](PHONE-08-red.txt) → [Green, 1 pass and 0 fail](PHONE-08-green.txt)

Least certain · The keyboard was simulated through visualViewport. Native caret movement and iOS panning remain unverified. The assigned library has no Piano skill, so I used Habits for the same Questions flow.

## Add your first source fits its fill [LOOKS-08]

**Fixed.** `src/styles.css` · `EmptyStart`’s `.phone .empty-start .pill-btn.home-go`. Keep the 52 pt minimum and allow vertical growth for wrapping on both empty screens.

At 375 max, the lettering extended 10.2 pt past both edges of a 52 pt fill. It now has 7.3 pt clearance in 86 pt on both screens. At 390 ordinary it stayed 52. A tap opened Add. [Today](pairs/firstToday.png) · [Sources](pairs/firstSources.png) · [Measurements](first.log)

Test · *Add your first source keeps its 52pt minimum and can fit a second line* · [Red, 0 pass and 1 fail](LOOKS-08-red.txt) → [Green, 1 pass and 0 fail](LOOKS-08-green.txt)

Least certain · The empty library was simulated by serving only its skills in the page. I did not complete an import from the empty state.

## Review passage arrows have full touch targets [LOOKS-12]

**Fixed.** `src/styles.css` · `.phone .review-quotes button` and the adjacent `figcaption` in `Review`. Enlarge both arrows and keep the extended Open in source target below them.

The buttons grew from 24 × 24 to 44 × 44. Next received 1/5 sampled taps before and 5/5 after. Previous received 5/5 after. Both changed the displayed passage. [Comparison](pairs/passages.png) · [Taps](ash-light.log)

Test · *Review passage arrows take 44pt taps clear of the Open in source target* · [Red, 0 pass and 1 fail](LOOKS-12-red.txt) → [Green, 1 pass and 0 fail](LOOKS-12-green.txt)

Least certain · The second matching passage was supplied from the same source in the page snapshot. I checked the passage changes, not navigation to a timed media offset.

## Long press reaches the feed name [LOOKS-17]

**Fixed.** `src/styles.css` · `.phone-feed section > h2[tabindex]` in `Feed`. Use the space above the caption for the hit area. `e2e/controls.ts` · `sweep` now includes this heading in the geometry check without requiring a short tap to act.

The target grew from 19 to 44. The name’s bottom changed from y 155 to 154. Holds 35 and 29.5 pt above it previously opened nothing. Both now opened Mute words and Unfollow. Escape closed the menu. [Appearance](pairs/feed.png) · [Hit area](pairs/touchfeed.png) · [Results](feed.log)

Test · *By feed gives the long-press heading a 44pt target in the space above its name* · [Red, 0 pass and 1 fail](LOOKS-17-red.txt) → [Green, 1 pass and 0 fail](LOOKS-17-green.txt)

Least certain · The feed was a local fixture. I did not fetch a feed, mute it or unfollow it. The e2e sweep was extended but not run.

## Empty review checkboxes meet contrast on Mac and iPhone [LOOKS-14]

**Fixed.** `src/styles.css` · `ReviewPick`’s `.pick-box` uses `--faint`. The checked state still overrides its border with transparent. `test/readability.test.ts` reuses the panel contrast check for both themes and devices.

Both devices measured 2.02 → 6.13 in light and 2.31 → 5.34 in dark against the picker surface. Space on Mac and a tap on iPhone checked the row and kept the border transparent. Select all selected nine. [Mac](pairs/tickmac.png) · [iPhone](pairs/tickphone.png) · [Mac readings](pick-mac.log) · [Phone readings](pick-phone.log)

Test · *An empty review picker box has 3:1 contrast on both themes and devices* · [Red, 0 pass and 1 fail](LOOKS-14-red.txt) → [Green, 1 pass and 0 fail](LOOKS-14-green.txt)

Least certain · The headless DOM drops fractional borders, so the unit test resolves the border token as ink on the actual panel. WebKit measured the real rendered border. Saved selection across launches was not tested.

## Checks and limits

- After the batch, Claude changed one line: the Reading and Questions header keeps its 14pt top at ordinary text size and grows to 38pt only with larger text.
- [Related tests](related.txt) passed, 365 tests across 32 files. The [first run](related-first.txt) caught a 16 pt corner outside the allowed sizes in the expanded estimate. I used the 14 pt step, inspected the revised images and left the token test intact.
- [Typecheck](typecheck.txt) and [lint](lint.txt) passed.
- **The workspace suite did not finish.** The sandbox stopped `bun test --parallel=2` when it blocked access to `www.youtube.com`. The [partial log](bun-test.txt) contains 4,287 passing results including all 13 new tests and five failures outside this batch. There is no final Bun summary.
  - The Cloudflare runtime setup timed out in `packages/cloud/test/library-worker.test.ts` and `packages/cloud/test/worker.test.ts`. Both reported Node 22.15.0 with Wrangler requiring at least 22.19.0.
  - Two screenshot recognition cases in `packages/core/test/intake.test.ts` failed. The first lacked the expected `ocr.first` file. The second reported a macOS `sysctlbyname` failure.
  - The burst-of-writes case in `packages/core/test/sync-watch.test.ts` timed out after 30 seconds. The cause is unconfirmed. I did not rerun, suppress or change these tests.
- I connected to the supplied browser and servers. I did not run e2e, benchmarks, a native simulator, a physical iPhone or VoiceOver. I adapted the supplied check scripts for this library and kept comparisons local. The Impeccable context download was unavailable, so I read the local product, design and skill files.
