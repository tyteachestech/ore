# Motion check · 30 December 2026 · `9898cc360`

**Keep six fixes.** Three lose a learner’s next action [MOTION-01, MOTION-02, MOTION-06]. Three affect visible feedback [MOTION-05, MOTION-07, MOTION-08]. Drop one rare cancellation case [MOTION-03]. The memory line belongs to [DAY-17]. No pitches.

Each command below ran from the repo root in a fresh WebKit context, once as printed and once replacing `light` with `dark`. **RED** means the script reached its assertion and exited 1. Counts are per device. I ran each device separately. Source paths start at `apps/desktop/src/` and journey names at `apps/desktop/e2e/journeys/`.

| ID | Verdict | Severity | Route | Reason | Command and result |
| --- | --- | --- | --- | --- | --- |
| MOTION-01 | Kept | S2 | Ships | On iPhone the second row archives correctly, but its delayed action closes Lecture 4 just after I open it. | `node codex-out/check-motion/swipe.cjs phone light` · 2/2 RED, Reader absent → present → absent. |
| MOTION-02 | Kept | S2 | Ships | Back exposes Sources while the tabs still ignore the tap. It happens leaving a source as well as Settings. | `node codex-out/check-motion/back.cjs phone light` · 2/2 RED, 6/6 live taps hit the app background and stayed on Today. |
| MOTION-03 | Dropped | S4 | Drop | The transparent viewer traps Back, but only a system preference switch during the closing slide reproduced it. I found no plausible monthly trigger or lost work. | `node codex-out/check-motion/figure.cjs phone light` and `node codex-out/check-motion/figure.cjs mac light` · each 2/2 RED mid-close, each 2/2 PASS with `early`. |
| MOTION-04 | Repeat of DAY-17 | — | — | Memory recovery after a miss is assigned to the daily-session check. | Skipped as requested. |
| MOTION-05 | Kept | S3 | Ships | Reduce Motion puts the chosen rating dot off screen while saving. The day and rating remain legible. | `node codex-out/check-motion/rate.cjs mac light` and `node codex-out/check-motion/rate.cjs phone light` · each 2/2 RED, y below −13,000 on a 56-unit line. |
| MOTION-06 | Kept | S2 | Ships | A press spanning the end of +1 loses its button. Collected stays shut on Mac, even with Reduce Motion. | `node codex-out/check-motion/collect.cjs mac light` · 2/2 RED, different buttons on down and up, zero clicks. |
| MOTION-07 | Kept | S3 | Ships | When the Mac sidebar hides, Source actions crosses the panel toggle and leaves the window. | `node codex-out/check-motion/tools.cjs mac light` · 2/2 RED, center x=1213 → 1317 → 1213 in a 1280 px window. |
| MOTION-08 | Kept | S3 | Ships | A late first-use gem covers the exercise’s skill on iPhone. On Mac it appears above the question without overlap or focus loss. | `node codex-out/check-motion/plan.cjs phone light` and `node codex-out/check-motion/plan.cjs mac light` · each 2/2 RED with the reply held, overlap 2/2 phone and 0/2 Mac. |

## iPhone navigation · `phone/PhoneApp.tsx`

### Archiving one row closes a different source [MOTION-01]

A quick tap on the stationary row above the swipe is enough. With `archive.cjs phone light 120` and its dark run the new presses landed 124 and 125 ms after release. I found the swiped source once in Archive and Undo restored it. With `120 still` Reader stayed open. [Light](swipe-light.png) · [Dark](swipe-dark.png) · [Archive and Undo](archive-phone-light-120.log)

`phone/row-swipe.ts:61–71` deliberately lets the row finish moving before it acts [`c8fb55ec9`]. The callback at `PhoneApp.tsx:259,1173` reaches `archive` at 1084–86, which clears **any** open ID. The comment and `phone-reader.ts:1057` require closing the source being archived. A newer choice deserves the same protection as after Finish [F537, F538].

Change only that clear to `setOpenId(current => current === item.id ? null : current)`, as at line 799. Always call `sources.archive(item)` once. Keep focus returning to Sources when archiving from Reader [F1199], silent Redo [D398], Restore and the shared Feed gesture [D387]. Preserve cancellation, re-grabbing and immediate reduced-motion commits in `native-interaction.test.ts:15–16`. The trial commits early with a copy of the row. The ID check avoids changing timing.

### Back leaves visible tabs inactive [MOTION-02]

On all six Settings taps the departing screen began at x=362–369, well past the tab’s right edge at x=224–226. From a source, `reader-back.cjs phone light` and dark also needed a second tap. With `still` the first tap worked. This puts the problem on an everyday reading path. [Light](back-light.png) · [Dark](back-dark.png) · [Reader control](reader-back-phone-light.log)

`Screen.leave` at 105–122 holds the close until the animation finishes. At 1314–15 and 1361 the underlying shell stays inert. The slide [D331, F402, `cd7eb1be8`, `phone-lists.ts:876`] and hiding covered controls [`c3f4f52c5`] are intentional. Swallowing a press on a fully exposed tab conflicts with [D461].

For a committed, unlocked Back directly to the tabs, hand input and focus to the destination when the slide starts. Keep the departing screen as an inaccessible visual layer that still shields covered pixels. Commit the close once, so a late callback cannot clear a new source or reopened Settings. The trial’s manual removal of `inert` alone leaves that risk. Keep the 300 ms token slide, immediate Reduce Motion, note settlement before Undo [F1096], VoiceOver focus [F399], Search restoration and nested Back. Leave cancellable drags, refused exits and the sync lock protected.

## Mac Reader · Collected and the toolbar

### A click disappears as +1 ends [MOTION-06]

With no timer interception, `quick-collect.cjs mac light 1690` lost a 105 ms click at the same coordinates. So did `mac dark 1690 still` and both `1690 compact` runs with a 491 px Reader pane forced by page CSS. A press starting earlier at `1300` opened Key points once. Checking a mark just made is an ordinary follow-up. [Light](collect-light.png) · [Dark](collect-dark.png) · [Compact](quick-collect-mac-dark-1690-compact.log) · [Earlier click](quick-collect-mac-light-1300.log)

`Collected.tsx:95–99,136,158` clears the feedback after 1,760 ms and changes the button’s React key. The phone already protects the tap target [F3105, `c4a6e0e8d`, `phone-notes.ts:1272`]. Give each Mac button a stable key and restart only its inner feedback. Move the pop styling at `styles.css:2766` to that content as needed. The combined count has text alone. Delaying removal until mouseup, as in the trial, leaves keyboard focus vulnerable.

Test one native click and retained focus across expiry in both layouts. Preserve filtered versus all marks, accessible counts, repeat increments, the flight target, quiet plain highlights, Undo and the phone’s existing behavior [D64, D65.5, D240].

### Source actions travels with the text [MOTION-07]

At the old center, hit testing found Hide the source at 0 ms and Finish at 33 and 75 ms. `live-tools.cjs mac light` and dark confirmed the excursion without pausing. I saw the overlap on each collapse. I did not activate Finish. [Light](tools-light.png) · [Dark](tools-dark.png) · [Live slide](live-tools-mac-light.log)

`morph.ts:6–11,126–127` gives the right-aligned toolbar the text’s center displacement [`ee634ad7e`]. The Home clipping guard [F3237, `app.ts:795`] checks another surface. Apply the toolbar’s own old minus new **right edge** around `flushSync`, keeping the center delta for text. The trial’s zero displacement works for the left sidebar only. Opening notes moves the control from x=1213 to 859 [right-panel control](live-tools-mac-light-right.log), and its inset changes from 46 to 12 px [`Reader.tsx:4654`, `styles.css:110,1457`].

Keep the panel toggle fixed, the notes and tutor moves, narrow toolbar fitting, slide interruption and immediate key and reduced-motion paths [D461]. Check the hit target during motion as well as after layout.

## Shared Review

### The rating dot disappears under Reduce Motion [MOTION-05]

`quick-rate.cjs phone light` and dark showed invalid geometry even without a delay. The [light](quick-rate-phone-light.log) and [dark](quick-rate-phone-dark.log) controls removed the line 14 and 13 ms after it became busy, before the next frame callback. I would expect a visible miss on ratings that span a frame. The held shots show that state, with no claim about typical save latency [F163]. With [a forced failure](quick-rate-phone-light-fail.log), the idle dot returned at y=40, radius 5. [Mac light](rate-mac-light.png) · [Mac dark](rate-mac-dark.png) · [Phone light](rate-phone-light.png) · [Phone dark](rate-phone-dark.png)

`DayLine.tsx:124–155` subtracts the positive landing time from zero in the still path and sends negative progress through a cubic [`3b797b590`]. The dot should stay on the chosen day [D467, `brand.md:36`, `still.ts:1`]. In `RateLine` draw the landed endpoint immediately when still, y=50, radius 3, chosen x and no wave. Clamp elapsed time at zero for animated draws. Keep the idle and failed-save state, finger slide [F3053], normal 140 ms landing, immediate save, key and reduced-motion advance, Undo and the separate end screen. No rating or scheduling changes.

### A late first-use gem follows the learner into recall [MOTION-08]

A learner can record a use and skip the optional reflection while a save finishes. With `quick-plan.cjs phone light 350` and dark, the taps were 166 ms apart and the gem appeared 175–176 ms **after** the question. The [350 ms delay](quick-plan-phone-light-350.log) was injected. With [no delay](quick-plan-phone-light-0.log) the reflection opened first and Start review cleared the gem. I kept this at S3 because quickly skipping an optional write-up while saving is plausible over a month of check-ins, though its frequency is the least certain. The phone loses sight of “Learning” briefly, with no blocked answer. [Phone light](plan-phone-light.png) · [Phone dark](plan-phone-dark.png) · [Mac light](plan-mac-light.png) · [Mac dark](plan-mac-dark.png)

The shared host survives leaving a form by design [D481]. The check-in makes a precise exception [`ReviewCheckIn.tsx:64–66,122–124,165`, `9071656f7`]. It clears an existing first-use moment on leaving. A pending `writeUse` in `Forge.tsx:169–172` can publish it again through `TryMoment.tsx:16–19`. Check that this check-in is still active before publishing its first-use moment. Gate only that notification, including sound and status. The CSS trial hides pixels alone.

Keep the actual save, returned-state first-use check, Undo/Redo [F467, `review-edit.ts:315,347`], the timely gem with its skill color [F3294], still rendition and other writers. Preserve the settled-plan pick that intentionally carries into Review. The Mac [normal](plan-mac-light-normal.log) and [habit](plan-mac-dark-habit.log) controls ended with zero and one visible moments respectively. Do not disable leaving or wait for the write.

## Dropped after reproduction [MOTION-03]

Changing Reduce Motion after the closing transform began left the original image hidden and an invisible layer over Back. Switching **before** dismissal passed in both themes on both devices. The proven trigger requires changing the OS preference inside a 300 ms return. Mac Escape remains available. The phone may need a relaunch. I found no loss of saved work or ordinary monthly path. [Mac light](figure-mac-light.png) · [Mac dark](figure-mac-dark.png) · [Phone light](figure-phone-light.png) · [Phone dark](figure-phone-dark.png)

The system cancels the transform [`styles.css:999,1003,2784`]. `Reader.tsx:275–290,386` and `phone/FigureView.tsx:31–37,62,144` depend on its end. The first-frame fix [F103, `65f90735c`] and zoom tap guard [F3319, `2024b9399`] address different timing. A blanket cancellation handler could also catch an interrupted **opening**. If an ordinary trigger emerges, settle only the current closing image once, preserving pinch, drag, Escape, normal return and exercise Undo [D143, D166].

## Evidence and limits

I judged the supplied light and dark strips before reading the reasons, then captured and inspected the linked pairs on this checkout. Top is current behavior, bottom is an in-page illustration. Append `base frames` or `trial frames` to the table commands to regenerate them. The 20 captured baselines were RED and the 20 trials passed. The strips confirm the changed outcomes in both appearances. In particular, the lower first-use strip removes the whole reward, which would be wrong for an on-time save. Back and toolbar frames sample selected animation times. The trials illustrate outcomes only. I did not measure frame rate or patch the app.

I used the assigned seed and running WebKit connection, 1280×800 Mac and 390×844 touch iPhone at 2×. Scripts and matching logs are beside this report. The Home redesign [`2fa413a8c`] moved the picker to Choose skills. I updated the two Review scripts and excluded the old selector timeouts. No intervening commit fixed a reproduced failure. The swipe starts with synthetic touch events. Mac highlight, rating and plan replies were simulated. Monthly likelihood is judgment from the daily loop, with no personal usage logs or native-device testing. All proposed changes are presentation or interaction fixes and leave existing library files, sync and FSRS alone.
