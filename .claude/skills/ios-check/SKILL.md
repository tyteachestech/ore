---
name: ios-check
description: Run before calling any change to the iPhone app (apps/phone, apps/desktop/src/phone, or a screen the phone shows) done, and when asked to audit or debug the iPhone app. Uses every screen on a regular iPhone and checks it against Apple's HIG and the iPhone rules below.
---

# iOS check

The interaction check is for the Mac. This one checks that the phone app behaves like Apple's own
apps (Books, Notes, Mail), so Tyler never finds an "obvious" iOS bug. The rules are below;
the rest of this file is how to run them and the detail behind them.


## Rules
Copy what Apple's own apps do (Books, Notes, Mail) and check against Apple's Human Interface Guidelines; Tyler should never have to ask for basic iOS behavior.
- Native gestures: swipe from the left edge goes back on every pushed screen; pull, tap and long-press act as they do in Apple's apps.
- One tap per action: a selection offers its actions at once (as Books shows its highlight colours), never a button that opens another button.
- Fits a regular iPhone (390 to 430 pt wide, no foldables): nothing wider than the screen, popovers included (they portal outside the phone screens, so style them under `.phone`); inputs 16px so iOS never zooms; nothing hidden under the keyboard (`--keyboard`) or the home indicator (safe areas).
- A change that worked says nothing (Tyler 2026-12-01, D398): no toast with Undo, as in Mail and Notes; the shake and the three-finger swipe take it back, so every change still goes on the history through `notify`, which keeps it quiet on the iPhone. A menu row that deletes what can't be found again asks first (`askFirst`, Menu.tsx); archive doesn't. Toasts are for failures, long steps and a way on (Show).
- Check it at 390 pt with touch (Playwright `hasTouch`) and in the iOS simulator before calling it done.

## Run it

1. **Where:** the iOS simulator (iPhone 18 Pro, a regular iPhone; never the foldable) for the real
   web view, keyboard and gestures. `bun apps/phone/scripts/sim.ts start --lib <scratch copy>` builds and
   installs it, then `sim.ts tap/swipe/drag/longpress/type/tree/shot` plays real touches through XCUITest
   and saves a screenshot after each (`apps/phone/sim-driver`; no idb needed). For an outside tester,
   hand Codex `docs/reviews/2026-11-12-codex-phone/prompt.md` (`codex exec - < prompt.md`).
   For quick loops, Chromium at 390×844 with `hasTouch` and the mock (`apps/phone/README.md`).
   Build from a copy of the library, never `~/Ore`. Don't install on Tyler's phone mid-audit.
2. **Data:** real-length and junk: an empty library, a 200-character title, a source with no
   text, 50 highlights, a long answer in Review.
3. **Walk every screen and flow:** launch, Today, Sources, a source (read, select, highlight each
   type, note, collected list, search it), Review (answer, rate, finish, go again), back from each.
4. **Check each row below** on every screen. Screenshot every failure; write it down as
   screen, what you did, what happened, what Apple's apps do.
5. **Fix the clear ones.** Bring the judgment calls to Tyler as a short list with a recommendation each.

## Checklist

**Navigation**
- Every pushed screen has a back button at the top left and a swipe from the left edge goes back, the screen underneath showing as it moves.
- Tabs keep their scroll and state when you switch away and back; reopening a source returns to where you were.
- Esc-only or keyboard-only ways out don't count: every layer has a visible close or a swipe down.

**Touch**
- Every tap target is at least 44×44 pt; neighbours don't steal taps.
- Nothing depends on hover: a ⋯ shown on hover must be always visible or replaced by long-press (iOS context menu).
- Pressed state on tap (`:active`), no sticky hover colours after a tap, no grey tap flash, no 300 ms delay.
- Long-press on UI chrome doesn't select its text or pop the link/image callout; long-press on reading text does select.
- Pinch doesn't zoom the UI.

**Layout**
- Nothing wider than the screen at 390 pt, popovers and menus included (they portal outside the phone screens: style them under `.phone`).
- Safe areas: nothing under the status bar / Dynamic Island or the home indicator; fixed bars pad with `env(safe-area-inset-*)`.
- Long text truncates or wraps; no element overlaps another (pills over body text, popups over bars).
- Body text 17 pt-ish and readable, a source's own text 20 pt at about 35 letters a line (D310); nothing under 11 pt.

**Keyboard**
- Fields are 16 px or larger, so iOS never zooms.
- The focused field and its buttons stay above the keyboard (`--keyboard`); the page doesn't jump.
- Return does the expected thing (newline in a long answer, submit in search); tapping outside or swiping back dismisses the keyboard.

**Sheets, popovers, menus**
- Bottom sheets for lists and options, the iOS way: above the keyboard, close on tap outside and swipe down. One that opens at half height floats 8 pt inset on glass and goes full width and opaque when pulled to full height (iOS 26, D-new-phone-inset-sheets); `PhoneSheet` in `phone/PhoneSheet.tsx` does both.
- One layer at a time: opening one closes the other.

**Motion** (D331)
- A screen he opens slides in from the right and Back or the edge swipe slides it out (`Screen` in `PhoneApp.tsx`); a new pushed screen is a `Screen` with a `Back`, never a bare full-screen div.
- A bottom sheet rises from the foot and a tap outside lets it down (`.sheet`, `letDown` in `phone/sheet.ts`); a new sheet uses both.
- Nothing just appears where iOS would move it, and nothing moves under Reduce Motion.
- Haptics (D332): four moments tick (`phone/haptics.ts`) and no others. A new one needs the Apple app that ticks there, named in the decision.

**Scroll**
- Momentum and rubber band on the content, not on the whole page (fixed bars never bounce away).
- Every scrolling page gives at both ends, a page shorter than the screen too (D331): a new scroller under `.phone` never carries `overscroll-behavior: none`, and iOS only bounces one that has somewhere to go.
- No scroll trapped in a nested scroller; no horizontal page scroll.

**Text selection**
- Native handles work across lines; the highlight actions appear at once after a selection (one tap per action).
- The iOS Copy bar never covers our controls.

**State and interruptions**
- Background and return, lock and unlock, relaunch: you come back where you were, edits kept.
- Rotation: the layout holds or the app stays portrait (say which).
- Light and dark mode both work.

**Feedback**
- Every tap shows its result at once; errors say what to do next; empty states say how to fill them.
- Desktop-only hints (key hints, ⌘ shortcuts, "right-click") never show on the phone.
