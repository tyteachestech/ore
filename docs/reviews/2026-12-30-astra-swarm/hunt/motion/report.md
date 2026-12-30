# Motion and small delight · 30 December 2026

## 1. Coverage

I checked the seed in the supplied WebKit apps at `653fec9c3`, Mac 1280×800 and touch iPhone 390×844, in light and dark at 2×. I started with eight days of changes, particularly the pane work [#985], memory line [#986] and real-use feedback [#987]. Prior sweeps covered steady screens and Reduce Motion. I concentrated on the next press during a transition, changing the preference mid-move, and saves that return after the learner moves on. I tried ten common actions from the daily loop, plus picture zoom, archiving, first use, a settled plan, longer recall and source completion. Those frequencies are estimates from the loop, without personal usage data. I skipped native hardware, haptics, audio quality, live AI, real imports, large libraries and frame-rate benchmarks. All trials ran only in the page. No source changes or new hero pitches.

## 2. Findings

**Eight fixes.** I would start with the two iPhone actions that lose the learner's next choice. Five findings came from both independent passes in a pair. I verified all eight myself.

| Independent passes | Both found | Only the first found | Only the second found |
| --- | --- | --- | --- |
| A and B · navigation, lists and panes | [MOTION-02] | [MOTION-01] | [MOTION-07] |
| C and D · capture, Reader and completion | [MOTION-03] | — | [MOTION-06] |
| E and F · practice, progress and check-in | [MOTION-04], [MOTION-05], [MOTION-08] | — | — |

**How to read the evidence.** Each image compares six frames left to right. The app is above, the page trial below. Read the links before the explanations for a blind comparison. Each link has corresponding full-resolution `-base.png` and `-trial.png` strips beside it. I inspected both themes. The shots are event samples or stated animation positions. They do not measure frame rate. Durations below are code values or test inputs.

| ID | Six-frame pairs | Trial script |
| --- | --- | --- |
| MOTION-01 | iPhone [light](swipe-light.png) · [dark](swipe-dark.png) | [swipe.cjs](swipe.cjs) |
| MOTION-02 | iPhone [light](back-light.png) · [dark](back-dark.png) | [back.cjs](back.cjs) |
| MOTION-03 | iPhone [light](figure-phone-light.png) · [dark](figure-phone-dark.png) · Mac [light](figure-mac-light.png) · [dark](figure-mac-dark.png) | [figure.cjs](figure.cjs) |
| MOTION-04 | Mac [light](memory-light.png) · [dark](memory-dark.png) | [memory.cjs](memory.cjs) · [steps.ts](steps.ts) |
| MOTION-05 | iPhone [light](rate-phone-light.png) · [dark](rate-phone-dark.png) · Mac [light](rate-mac-light.png) · [dark](rate-mac-dark.png) | [rate.cjs](rate.cjs) |
| MOTION-06 | Mac [light](collect-light.png) · [dark](collect-dark.png) | [collect.cjs](collect.cjs) |
| MOTION-07 | Mac [light](tools-light.png) · [dark](tools-dark.png) | [tools.cjs](tools.cjs) |
| MOTION-08 | iPhone [light](plan-phone-light.png) · [dark](plan-phone-dark.png) · Mac [light](plan-mac-light.png) · [dark](plan-mac-dark.png) | [plan.cjs](plan.cjs) |

Run each command separately from the repo root against the assigned seed. The browser baseline exits 1 with RED for a reproduced bug. The Bun check throws on a drop. Append `trial` to run its in-page comparison. Use `dark` in place of `light` for the other theme. For a new strip, run with `base frames` then `trial frames` after the theme. The shared [connection](web.cjs) uses the assigned ports 1860–1863 and closes its isolated context. [Frame assembly](frames.cjs) uses the actual WebKit pixels. The scripts in this folder are test instruments. The smaller source fixes below avoid their DOM and timer hooks. All source paths below are relative to `apps/desktop/src/`.

### [MOTION-01] Archiving one source closes the next one you open

**S2 · iPhone · Ships with a regression test · A only**

`node codex-out/motion/swipe.cjs phone light`

1. Open Sources. Swipe the second row left from x=320 to 80. Release, then tap the first row, Lecture 4, which has stayed in place.
2. Reader appears, then drops back to Sources. The second source is archived. The first should remain open. The split between frames 3 and 5 is visible in both themes.

**Proof.** Three of three fresh runs without shots showed Reader absent → present → absent. The trial kept it open three of three. Both theme captures agreed. The swipe uses the project's synthetic touch-event pattern and the following tap uses WebKit touch input.

**Cause.** `phone/row-swipe.ts:61–71` postpones the committed action by 200 ms when motion is on. `phone/PhoneApp.tsx:258,1170,1081–1084` then clears the open source unconditionally, overwriting the newer choice at line 953.

**Job and smallest fix.** Keep a frequent list action from reversing the next navigation [D331]. Only close the archived item, e.g. `setOpenId(current => current === item.id ? null : current)`. The trial tested the other side of this race by committing on release and letting an inert copy finish the existing `--t-3` / `--ease-out` slide. The ID guard is narrower. Keep Archive from the open source, Undo, canceled swipes and immediate Reduce Motion behavior working.

### [MOTION-02] Back reveals Sources before it accepts a tap

**S2 · iPhone · Ships with a regression test · A and B**

`node codex-out/motion/back.cjs phone light`

1. From Today open Settings, wait for it to settle, tap Back, then tap the exposed Sources tab during the return.
2. The tab is clear of Settings, yet Today stays selected. One tap should switch to Sources.

**Proof.** Three of three unpaused taps hit `.phone-app`. At the tap, Settings began at x=362–369 and the entire tab ended at x=224–226. Sources opened three of three in the trial. For the strips I paused the existing animations at 0, 40, 80 and 145 ms, tapped, then captured the response and settled state. Look at the bold tab in frames 5–6.

**Cause.** `phone/PhoneApp.tsx:105–122` defers the close callback to `going.finished`. Lines 1308–1309 and 1355 keep the revealed shell inert until then.

**Job and smallest fix.** Preserve the direction of a frequent Back action [D331] while letting the exposed destination answer. For a committed, unconditional exit such as Settings, release the shell as the exit starts and make the outgoing view inert. Keep the existing `--t-4` / `--ease-out` translation. The trial released the shell on that exit. Keep covered content protected during a cancellable drag or a close the app may refuse, and ensure only one Back commits.

### [MOTION-03] A closed picture can keep catching every tap

**S2 · Both · Ships with a regression test · C and D**

`node codex-out/motion/figure.cjs phone light` and `node codex-out/motion/figure.cjs mac light`

1. Open Building Effective Agents, center its picture, open it fully and dismiss it. Switch on Reduce Motion after the closing transform has begun, while it is still running.
2. The page looks restored. Back now hits the transparent picture viewer. Reader should own that press. On Mac, Escape is a separate way out.

**Proof.** Two of two on each platform, one per theme. The original image still had inline visibility hidden, the overlay owned the Back point and pressing there left Reader open. All four trials restored the image and Back worked. This is a narrow trigger with a large cost. Switching the preference **before** dismissal on the phone passed in a separate check. The original early-open case [F103] and slow second tap [F896] have different triggers.

**Cause.** `Reader.tsx:275–290,386` checks for a missing transition only on the first closing frame. `phone/FigureView.tsx:31–37,62,144` also waits for the transform's end and ignores more dismissals once leaving. `styles.css:962,966,2872–2874` cancels the transition. No end event follows.

**Job and smallest fix.** Return control to the text when an occasional zoom ends [D143, D461]. In both views complete dismissal once on cancellation of the closing image transform, and handle no running transform. Guard on leaving and the current image. The trial routes cancellation through existing cleanup. Keep the normal `--t-4` / `--ease-in-out` return, instant reduced exit and normal zoom gestures.

### [MOTION-04] Remembering for longer can draw a loss

**S2 · Both in history, Mac in the full Review banner · Ships with a regression test · E and F**

`bun codex-out/motion/steps.ts` and `node codex-out/motion/memory.cjs mac light`

1. Use an exercise remembered across 90 days, then missed, recalled a day later and recalled again after three days. The script supplies that history to Review, reveals the rating controls and presses Hard with a simulated save reply.
2. “Held 3 days” appears beside a new point **below** the one-day recall and even below the miss. A recall should rise out of the dip without erasing the last successful height [D479].

**Proof.** Both Mac captures showed the last SVG y increasing from 13.40 to 18.62, a 5.22 px drop. The trial ends at 13.40 in both. The source calculation falls from 0.53 to 0.2691 with the eight-step history used by both platforms and the four-step banner. The two-step iPhone banner omits the miss and rises from 0.2165 to 0.2691 in this case. I checked the shared history math headlessly and the full banner in Mac WebKit.

**Cause.** `memory.ts:40–45` adds a height floor only to the first success after a miss. `Timeline.tsx:17–28,56` and `Review.tsx:1008` draw different slices of the same history.

**Job and smallest fix.** Mark a real recovery without inventing a new best. While a successful step still has `held < best`, retain the recovery floor `0.45 * heightOf(s.best, steps) + 0.08` in the maximum. This also works if the visible slice has lost the miss. [steps.ts](steps.ts) tests the floor and the page trial corrects the last curve, fill and point for this fixture. Keep the existing `--t-moment` climb, `--t-3` landing and `--ease-out`, with no wait or motion under Reduce Motion. No change to ratings, labels, FSRS or the historical best.

### [MOTION-05] Reduce Motion makes the selected rating dot disappear

**S2 · Both · Ships with a regression test · E and F**

`node codex-out/motion/rate.cjs mac light` and `node codex-out/motion/rate.cjs phone light`

1. Turn on Reduce Motion. Start Review, choose No idea, then Again. Hold the reply so the saving state is observable. The Mac uses a held mock reply and the phone delays its seed response.
2. The day label stays but the selected dot vanishes during the save. It should stand still at the selected day.

**Proof.** Two of two per platform, one per theme. The 56-unit SVG had a dot with y below −11,000 and radius over 23 in all four captures. These values vary with page uptime. All four trials showed the dot at y=50, radius 3, through the same pending state.

**Cause.** `Review.tsx:607–609` sets the selection even when skipping motion. `DayLine.tsx:127–131,145,153–155` stores a positive landing time but draws at time zero. Negative progress goes into a cubic expression.

**Job and smallest fix.** Confirm a frequent rating at once [D185, D467]. Draw the static endpoint for a landed rating when still, suppress the wave and clamp animated elapsed time at zero. The trial sets only the reduced dot's final geometry. Keep the existing normal landing, skip the animation wait when reduced and restore the unlanded dot on a failed save.

### [MOTION-06] Clicking the Key point count as +1 ends can do nothing

**S2 · Mac · Ships with a regression test · D only**

`node codex-out/motion/collect.cjs mac light`

1. Open The Testing Effect with the side panel shut. Select “Space the tests out, mix topics together”, choose Key point and close the popup. Highlight and annotation replies are simulated.
2. Press the blue count near the end of +1. Release on the same spot after +1 goes. Collected should open to Key points.

**Proof.** Two of two theme captures showed down on the original button, up on a different node, zero clicks and no panel. Both trials delivered one native click and opened Collected. This is the Mac counterpart of the phone problem [F3105]. The phone's stable key is already in place.

**Cause.** `Collected.tsx:95–99,158` clears the pop at 1,760 ms and changes the React key of the button itself. The single-count Mac branch also keys on the pop at line 136. I tested the separate-count layout.

**Job and smallest fix.** Keep a frequent follow-up press attached to its target [D461]. Give the button a stable key and restart only the inner feedback, as on the phone. Retain the `--t-4` / `--ease-out` treatment on the icon. The trial postpones only the remount while the button is already down. No click synthesis or delay to activation. Check focus, repeat increments and the single-count layout too.

### [MOTION-07] Hiding the sidebar sends Source actions off the right edge

**S3 · Mac · Ships with a regression test · B only**

`node codex-out/motion/tools.cjs mac light`

1. Open The Testing Effect, close its right panel, then hide the left sidebar. Follow the three-dot button while the text recenters.
2. The toolbar shifts right, crosses the fixed panel toggle and comes back. Its right anchor never changed. That edge should stay put.

**Proof.** Before and after, the center of Source actions was x=1213. At the start it was x=1317 on a 1280 px viewport. The old center hit Hide the source at 0 ms and Finish at 33 and 75 ms. Both theme samples reproduced it. Both trials held x=1213 and hit Source actions throughout. The six frames show before, 0, 33, 75, 130 and 300 ms on the existing animation. I measured the hit target and did not activate Finish. The earlier Home clipping fix [F3237] concerned a different control.

**Cause.** `morph.ts:6,11,126–127` applies the page center's displacement to the toolbar. `styles.css:110,1419` positions it from the right.

**Job and smallest fix.** Keep tools reachable during an occasional pane change [D461]. Use the old minus new right edge for the toolbar and the center delta for the text. The trial uses zero for this left-only change. Keep the `--t-4` / `--ease-out` page slide, the fixed panel toggle and instant key and reduced paths. A right panel can move the right edge, so permanently pinning the toolbar to the window would be wrong.

### [MOTION-08] A late first-use gem covers the next exercise's skill

**S2 · Both, visible overlap on iPhone · Ships with a regression test · E and F**

`node codex-out/motion/plan.cjs phone light` and `node codex-out/motion/plan.cjs mac light`

1. Start Review with a plan from an earlier day. Say “Yes, I used it”. While the save is held, go on with the still-enabled Not yet on iPhone or Escape on Mac. Release the reply after the exercise appears. The phone uses a day-shifted seed. Mac uses a simulated plan and reply.
2. The first-use celebration starts on top of the new task. On iPhone it covers “Learning”. On Mac it appears above the question without overlapping it. The save should stand and the first exercise should stay clear.

**Proof.** Two of two per platform, one per theme. The iPhone reward rectangle intersected the skill in both. All four trials kept the exercise clear. The Mac input retained focus. In the normal Mac control, saving before leaving showed the gem and moving on cleared it. The separate “Part of how you work now” moment intentionally carried through.

**Cause.** `ReviewCheckIn.tsx:63–65,72–75,123,164` clears an already visible first-use moment when leaving. A later reply in `Forge.tsx:169–172` still publishes it to the shared host in `TryMoment.tsx:16–19,30–39`. Its fixed position is in `styles.css:4842`.

**Job and smallest fix.** Keep a rare milestone tied to its plan [D478, D481]. Gate this check-in's first-use publication on that question still being active when the save returns. Preserve the save, Undo, the timely cut, its static reduced state and the intentional settled-plan path. The scoped visual trial hides the late gem in this isolated flow. Gate publication at the source so the sound and status also stay quiet. No added timer, blocking or new animation.

## 3. Leads

These have code paths worth checking but no demonstrated learner cost in this pass.

- C and D, also A — Check intermediate scroll positions under Reduce Motion for a later transcript seek and Finish evidence jumps at `Reader.tsx:1300–1315,1358,1929,2574`. Listen and Ask were the distinct cases in [F1575].
- C and D — Watch for ink or a flight to Collected after a rejected highlight at `Reader.tsx:2394–2401,2742–2746` and `Collected.tsx:103–124`.
- A and B — Dismiss Source actions while the sheet is still rising. Check for a discontinuity between `styles.css:4318–4321` and `phone/sheet.ts:18–30`.
- C only — Repeat Finish with a slow optional note write. Check whether the checkmark plays twice across `Finish.tsx:333–349,680–705`. The no-note path below played once.
- A only — Reverse the sidebar before its first slide finishes. Compare the visible edge before and after `morph.ts:70,150`.
- F only — Revisit an unchanged skill while statistics load and check for the ring replaying from empty at `SkillPage.tsx:422,458,466–472`.

## 4. What held

The ten everyday actions below are a sample from Ore's daily loop. [routine.cjs](routine.cjs) covers the Mac controls and ordinary Finish on both platforms. [quiet.cjs](quiet.cjs) checks title travel. The other controls are exercised by the finding scripts.

| Action | What held |
| --- | --- |
| 1. Open Add | The Mac button reached scale 0.96 while held and focus went to the paste field. |
| 2. Search by keyboard | ⌘K focused the search field with no running palette animation in the sample. |
| 3. Open a source | A Mac pointer open animated the heading. Reduce Motion and keyboard Forward produced zero title animations in the same check. |
| 4. Highlight | Dragging unmarked words opened the popup. The next mark could be chosen while feedback was still playing. |
| 5. Make a Key point | The count changed from one to two and +1 played. Its ending is the separate press issue [MOTION-06]. |
| 6. Start Review | The picker reached an exercise on both platforms. Leaving check-in did not wait on the held save. |
| 7. Show the answer | No idea exposed the rating line on both devices, including under Reduce Motion. |
| 8. Rate | Hard advanced to the next exercise with the previous result in the header. The line's height is the separate issue [MOTION-04]. |
| 9. Record use | `node codex-out/motion/plan.cjs mac light normal` showed the cut beside the reflection fields. With `habit` instead, the pick appeared with the exercise. Neither host took pointer input. |
| 10. Finish a source | On the long-title source, Finish → Skip → Done without an optional note produced one ring, one “Source finished” status and a return from Reader on both platforms. Mac status and drafting were simulated. |

### Rejected

More motion would make these actions harder to repeat or less truthful. I kept the existing hierarchy and rejected ten additions.

- Animating ⌘K or arrow-key selection would slow a repeated keyboard action [D185, D461].
- Scaling full-width source rows would move the text being scanned. Only the pressed row needs to light.
- Staggering results after every filter would make the next row a moving target.
- Giving the iPhone a second traveling title would duplicate its push from the right [D331, D467].
- Bouncing each sidebar or sheet would spend the spring on routine navigation [D185].
- Celebrating a plain highlight like a Key point would hide the difference between selecting and deciding what matters.
- Previewing the memory gain on Good would bias the learner's rating [D479].
- Awarding a gem for ordinary recall would confuse memory with real use [D478].
- Celebrating Not yet or prompting again would put pressure on an optional check-in [D481].
- Adding another source-finished celebration would repeat the existing confirmation [D106] and compete with the next choice.
