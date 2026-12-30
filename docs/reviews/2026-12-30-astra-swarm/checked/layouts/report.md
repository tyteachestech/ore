# Layout checks · 30 December 2026

**Pitch the first plan [LAYOUTS-02] on [Mac](plan-m.png) and [iPhone](plan-p.png). Drop the proposed [iPhone reveal](reveal-limit.png) [LAYOUTS-01].** Both problems are real. The two missing Sources indicators can ship with regression tests. No application changes were made.

| ID | Verdict | Severity | Route | Reason | Command run and result |
| --- | --- | --- | --- | --- | --- |
| LAYOUTS-01 | Refuted as a pitch | S2 | **drop** | No idea hides the attempt. A restores it but fades the correction and pushes the source link offscreen at maximum text size. | `node $L/guard.cjs p partial` and `node $L/guard.cjs p blank` failed 2/2 each. Replacing `p` with `m` passed 2/2 each. `node $E/large.cjs p` put the answer bottom at 722 px in a body ending at 718 twice. |
| LAYOUTS-02 | Kept | S3 | **pitch** | Only the first plan needs the extra press. B gives the cue enough room to read while typing on either device. | `node $L/tries.cjs m --check` and `node $L/tries.cjs p --check` failed 2/2 each with zero fields. Without `--check`, both measured 2 + 5 lines becoming 1 + 1 twice. |
| LAYOUTS-03 | Kept | S3 | **ships** | Mac All sources hides saved reading positions on rows without pictures. | `node $L/sources.cjs m --check` and `node $E/fresh.cjs m` failed 2/2 each. All three lines had `display: none` at 23.9%, 64.9% and 88%. |
| LAYOUTS-04 | Kept | S3 | **ships** | The iPhone list gives the learner no way to distinguish pinned titles by sight. | `node $L/sources.cjs p --check` failed on row one twice. `node $L/sources.cjs p` found nine Unpin menus twice. The extended check found 0/14 marks and two unpinned controls twice. |

Run from the repo root with `D=codex-out/check-layouts`, then `L=$D/1` and `E=$D/extra/1`. Substitute `2` for the second run. Each command opened a fresh context and one page on the supplied WebKit connection, sequentially. [Exit codes](commands.log) record the original guards and trials. A failed guard means an assertion on the current screen failed. Trial scripts can exit successfully after measuring the defect.

I judged the original pairs before reading the rationale, then inspected my own light and dark captures on [a2c05cbdd], including the three drafts after [25607aada] and master [671605ff2]. No intervening fix resolved these four cases. The seven JSON measurement files matched across runs. The Mac was 1280 × 800 and the iPhone 390 × 844, both at 2×. The extra checks used reduced motion. Trials changed only the page. Frequency and learning effects are judgments, not usage measurements.

## Skill overview and Tries [LAYOUTS-02]

**Pitch B on both devices.** [Mac comparison](plan-m.png) · [iPhone comparison](plan-p.png) · [full Mac](first-try-m.jpg) · [full iPhone](first-try-p.jpg)

When a learner presses **Plan something to try** in Learning, they still have to choose **Plan a try** or the separate add control. Then “I teach the first lesson on Monday” occupies five lines. Success means one activation focuses “I’ll” and they can read the action and cue together. This matters when starting a skill during the month. It costs a press and readability, with no lost work, so I lowered it from S2.

B wins in both themes. It keeps the question and the two labels visible, removes the second invitation and gives Add priority. The cue grew from 77 to 558 px on Mac and 90 to 350 px on iPhone. [A hides the labels after typing and C competes with Start review](orig-try.jpg). The [form guidance, chapter 11](../../docs/guidebooks/ux-ui-design/UX%20and%20UI%20Design.md#L2673) supports one column. [Cue and action research](../../docs/research/2026-12-14-trying-and-feedback.md) supports the pair. Whether anyone acts on more plans remains unknown.

**Cause and smallest change.** In `apps/desktop/src/skill/SkillHome.tsx:128–144`, the heading and the empty action both call `onTries` [21137ad5e]. `TriesView.tsx:33,51–73` starts with the form closed. `styles.css:1972` uses a three-column grid, so the column flex direction in `skill/skill.css:140` has no effect [ca1792b2f]. Pass a one-use first-plan request through `skill/SkillDesk.tsx:379,406` and `SkillPage.tsx:273,332`, like Ask. Open the existing `AddTry` once on the empty Tries page. Scope the single column, persistent labels, centered width and quieter Mac writing action to this state.

**Keep the other paths.** The heading still browses [D497, F3222]. Preserve loading, retry [PARITY-13], “Pick what to try next”, existing plans, Back and normal re-entry. A refresh, Undo or an incoming plan must never trigger a new form. Keep optional When, per-skill drafts, one submission on Enter or Add, and existing Undo [D322, `Forge.tsx:324–335,567–610`]. Extend `e2e/journeys/forge.ts:130` and `phone-review.ts:758`.

**Tests that could change the call.** The trial forwarded the first press to the real form with a scripted click. It proves the layout, not native keyboard activation. `node $D/extra/focus.cjs m` and the phone run with `p` retained both fields through a forced save failure, Esc and reopening [Mac](extra/focus-m.log) · [iPhone](extra/focus-p.log). Tab reached When, then left the form on both current and B. Esc in B focused the Tries navigation region. Return focus to a visible control when the form closes. The injected resize produced a ResizeObserver warning before settling.

`node $L/edge.cjs p`, `node $E/compare-plan.cjs p` and `node $E/keyboard.cjs p` confirmed a cost for a long cue. With 480 px available, the current Add stays visible. B’s Add ends at 520. [Revealing Add by 40 px](keyboard-compare.jpg) kept the question and both complete fields in view in both runs. Include Add when bringing the focused cue into view if they fit together. The normal example fits without scrolling. Keep 44 pt controls and scaling labels. Test the actual keyboard and full keyboard access before shipping. The 364 px obstruction was simulated.

**Starred checks for B.** Recall before answer and feedback with why are n/a for a plan. One step to doing passes in the trial. Returning freely passes because the plan is voluntary. Progress legibility and game elements are n/a. One next step, purpose, content first and alignment pass in the [paired screens](plan-p.png) with the reach condition above. The two labeled fields share an edge and Add is the sole primary. There is no change to recall, reflection, rewards, scheduling or motion.

## Sources on Mac and iPhone

### Mac reading position [LAYOUTS-03]

[Three rows before and after](mac-lines.png) · [fresh run 1](extra/1/fresh.log) · [fresh run 2](extra/2/fresh.log) · [measurements](1/m-sources.json)

A learner comparing unfinished sources would otherwise open each to see where they stopped. The extra runs excluded incoming places in the page and started with all three local positions absent. Opening, scrolling and returning with Esc populated all three. No reading data was lost.

**Cause and smallest change.** `App.tsx:2029–55` emits `ThumbLine` from `ore.pos` at 2%. `retro.css:446–448` hides it because the adjacent words supposedly give the position [2fa413a8c]. That is true of the phone’s time-left line [`Home.tsx:100–103`]. The Mac rows show author and kind or a match. Restore a flat 2 px track under the bare icon only for Mac source rows [D326, D447, D450]. All ten rows stayed 56 px. A separate column shortened titles.

**Break test.** `node $E/progress.cjs m` showed that copying A literally clips the entire 0.55 px fill at 2% under the wrapper’s 6 px corners. [Magnified 2× captures](extra/starts.png) show A above and a square wrapper with a minimum 1 px fill below. Apply that guard only to the bare wrapper and its existing fill. [Mixed list](edge-mixed.jpg) · [measurements](extra/1/progress.log). Keep 28 px bare and 96 px mixed alignment, real pictures, Done and lesson exclusions, no bar at 1.9% or for missing positions. Extend `e2e/journeys/lists.ts:1740` with a visibility assertion and check pixels at 2%. Leave phone rows [F2844], other thumbnail users, synced places [D468], Back and Undo untouched.

### iPhone pinned titles [LAYOUTS-04]

[Current and B](first-sources-p.jpg) · [large text with Select](accessible-pin.jpg) · [menu and Undo checks](extra/pin-p.log) · [accessible names](extra/pin-space.log)

The hunt counted seven pins. Here, the first 14 separate row IDs offered Unpin and the next two offered Pin to top. A learner who keeps several readings at the top has to hold a row to learn its state. `node $D/extra/pin.cjs p` and `node $D/extra/pin-space.cjs p` followed an unpinned row through Pin, Unpin and two Undos. Order and menus recovered. The real row never gained a named mark.

**Cause and smallest change.** `phone/PhoneApp.tsx:299–325` omits the state in `SwipeRow` even though its menu at line 1403 reads `item.pinned_at` [431510bd5]. The older no-mark choice [D74] was superseded by a named pin [D450, D454, 4c8a9b14b]. Reuse Today’s Pin [D496, `Home.tsx:557`, e745cf7b5] before the secondary text, as in B, driven directly by that timestamp. Use a 14 px CSS box and an actual space. The browser’s accessible name otherwise joined “Pinned1 min”. B kept all nine original heights and title wraps. A beside the skills added 21 px to two rows.

**Keep** the mark visible with a long author or absent byline, a match or loading status, two skills and Select. Never fabricate a pin for a course group or old file with no timestamp. No new action, tint, success toast [D398] or Reader change [PARITY-26]. Extend `e2e/journeys/phone-lists.ts:216,1108` to check marker and accessible name against the menu after pin, unpin, failure, reorder, sync and Undo [F492]. Keep swipe, hold, rename and the whole row’s tap target.

## Why the iPhone reveal pitch stops here [LAYOUTS-01]

[Attempts and corrections](first-compare.jpg) · [maximum text before and A](reveal-limit.png) · [run 1](extra/1/large.log) · [run 2](extra/2/large.log)

**Drop A as submitted.** The comparison failure matters during daily recall. In both themes at normal size I preferred A. `node $L/fact.cjs p partial`, then `blank` and `long`, showed “No idea” for all six current reveals. A restored both written attempts, moved the blank correction up 82 px, kept four ratings at y=728 and opened the source in all six trials. The guard saw no rating write. B narrows the correction and C reverses the comparison.

The counterexample is a learner using Ore’s maximum text size [`phone/dynamic-type.ts:44`]. With the hunt’s own long sentence and the full 390 × 844 viewport, the correction ended at 622 px before and 722 px in A. The last line faded into the footer. Open in source moved from y=660 to 760, outside the 718 px reading area, while ratings remained available. [Scrolling recovers it](large-natural.jpg). This adds a step to read the feedback before rating, even with the keyboard gone. I would reopen the pitch when the correction stays legible before rating in both themes.

**Keep the evidence for a revision.** `Review.tsx:464–468,588,948–951,1191–1199` ties comparison to the Mac-only answer bar [c3f4f52c5]. Mac already requires this comparison [D426, F1447, F1491]. The phone retains inline controls [D414], with the same answer hierarchy [D446]. Separate full Fact comparison from control placement. Reuse optional `skippedFact` for display only, tolerate older checked sessions without it [F1183], and keep the submitted answer empty, Guess [D463], the hint, second attempt, source and explicit rating. Preserve quick quiz, Explain, ordinary Check [D458] and Undo returning a reveal unanswered [`review-session.ts:836–839`]. Port `e2e/journeys/review-answer.ts:87` to phone and remove the dependence on visible “No idea” when choosing a rating in `phone-review.ts:346`.

All measurements are from the supplied WebKit apps. I did not test native VoiceOver, physical or software keyboards, live cross-device sync, successful plan submission or learning over a month. I checked decisions, findings, tests and `git log -S` for `skippedFact`, `Plan something to try`, `.thumb-at:has(.thumb.none)` and `aria-label="Pinned"`. The earlier checked reports cover adjacent behavior, including the failed Tries read [PARITY-13] and the Reader menu [PARITY-26]. None duplicates these four problems.
