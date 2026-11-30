# Switcher friction log

Compressed three-day Mac learner journey. Native OS behavior and forced AI provider are setup limitations.

- Day 1: Step 6 / AI setup: wanted to compare providers; Claude/ChatGPT and all By job menus are disabled by ORE_AI=codex. Model nevertheless shows Sonnet. Cannot exercise switching through this app.
- Day 1: Step 6 / Read: tutor answer wait 9513 ms; Reading your sources shown.
- Day 1: Step 6 / Read: changed the displayed model to Haiku while tutor waited. skills.yaml stores models.codex: haiku despite the menu listing Claude models; first confirmation.
- Day 1: Step 6 / Read: next tutor reply failed after 5868 ms because the offered Haiku model is unsupported by Codex. Error points back to Settings, whose menu offered the wrong provider models.
- Day 1: Step 6 / Read: repeat after reload with another offered model, Opus, saved models.codex: opus and failed. No Codex default or Codex model is offered, so error instruction cannot be followed normally.
- Day 1: Recovery limitation: after two UI-only failures, used supplied __ORE_EDIT on settings READ only to show effective ai=codex, picked Codex default through the app, then removed hook. No direct library edit. Normal UI had no usable model option after reload.
- Day 2: Step 1 / Cue: while breakfast plan saved with 2 s delay, re-entered field and typed walking the dog. Older completion replaced the new unsaved words; had to type again.
- Day 2: Step 1 / Cue: repeated after reload with ordinary typing during a 2500 ms save; my evening walk was replaced by lunch (2/2).
- Day 2: Step 3 / Review: AI retry 13048 ms including injected 3000 ms; Checking your answer shown. Cmd+, did not open Settings during review.
- Day 2: Step 6 / Read: tutor retry 17048 ms including injected 2000 ms, with visible waiting text.
- Day 3: Step 3 / Review: real grading took 15362 ms; Checking your answer shown. Both rubric points matched; could choose my own rating.

## Timing ledger and reconciliation

- Day 2: Step 2 / Open or Step 6 / Read/settings — Tutor retry to response incl injected 2000 ms: 17048 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 3: Step 3 / Review — Explain Check to real feedback, no delay injection: 15362 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 2: Step 3 / Review — Explain retry to feedback incl injected 3000 ms: 13048 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 2 / Open or Step 6 / Read/settings — Tutor follow-up with UI-selected Haiku: 5868 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 2 / Open or Step 6 / Read/settings — Tutor with UI-selected Opus after reload: 4403 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 3: Step 2 / Open or Step 6 / Read/settings — Day 3 Not yet to due exercise: 847 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 3: Step 2 / Open or Step 6 / Read/settings — Day 3 Good to end screen: 829 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 2 / Open or Step 6 / Read/settings — Open Home: 466 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 2 / Open or Step 6 / Read/settings — Open Home: 361 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 3: Step 2 / Open or Step 6 / Read/settings — Day 3 Home reload: 346 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 2 / Open or Step 6 / Read/settings — Open Home: 344 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 2: Step 2 / Open or Step 6 / Read/settings — Day 2 Home reload: 328 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 2 / Open or Step 6 / Read/settings — Reminder 8 AM save: 325 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 2 / Open or Step 6 / Read/settings — Save daily plan Enter: 324 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 2 / Open or Step 6 / Read/settings — Reload saved settings: 304 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 2 / Open or Step 6 / Read/settings — Open Testing Effect reading: 252 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 3 / Review — Rate second exercise: 243 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 2: Step 2 / Open or Step 6 / Read/settings — Day 2 rate hypercorrection: 240 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 2 / Open or Step 6 / Read/settings — Set goal 5 minutes: 214 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 3 / Review — Rate Good to next exercise: 204 ms to stated endpoint; no claim of silent initial feedback from this endpoint alone.
- Day 1: Step 6 / Read — first successful tutor response took 20,488 ms in the canonical tutor log; the 9,513 ms UI probe used the wrong Stop label and is rejected.
- Day 3: Step 5 / Close — “Goal met. I supervised.” with 0 whole minutes needed a code/decision check to understand. D60 deliberately counts a cleared eligible queue as met; no finding. “Caught up; today counts” would have explained why.
- Day 2: Settings — one automation-speed Escape immediately after clicking the shortcut recorder closed Settings before its scheduled focus arrived; after visible focus, Esc cancelled recording correctly. Not twice established at learner speed, excluded.
