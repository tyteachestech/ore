# Dayrunner friction log

- Day 1 · 3 Review: Start review needed two presses: Home then the skill picker. Picker to usable exercise took 1371 ms; a loading state appeared.
- Day 1 · 3 Review: Typed nonmatching Fact waited 9231 ms at the grade command with Reading your answer shown; first Fact grader took 12291 ms. Short-answer retry did not apply to these long seed answers. Later moved one exercise without a rating; the Again miss returned among subsequent exercises.
- Day 3 · 2 Settings: Goal changed from 10 to 5 and new allowance from 10 to 5; Home immediately showed 0 of 5. AI clearly says Set to codex by ORE_AI; all By job controls are disabled. Per-job save cannot be exercised without changing the supplied override, which is outside this run. Default model GPT-6.2-Sol saved and reopened.
- Day 3 · 3 Review: The reduced five-new allowance held across 29 ratings: exactly five first ratings; no sixth new exercise entered. A wrong short Fact took 7630 ms to check; its exact correction took 43 ms. Extra repeated presses in the driver were the explicit miss-rating confirmation, not lost app input.
- Day 6 · 6 Read: Two simulated minutes in Open in source were excluded: returning and studying for 60 seconds saved only 60844 ms for that exercise.
- Day 7 · 3 Review: A correct paraphrase, Memory retention for Retention, was called Not a match. One more try after an injected ETIMEDOUT grading failure. No unavailable-check error or retry was shown; screenshot d7-fact-grade-failed-1.png.
- Day 7 · 3 Review: Fresh-page repetition in Practise anyway, after the first exercise was rated and its answer draft cleared: Memory retention again became Not a match when grade failed with ETIMEDOUT (2/2 independent checks; 39 ms first, repeated timing in timings.json). No rating was forced.
- Day 7 · 3 Review: With the failure hook removed, the real grader accepted Retention of learned information (AI rating 4); Check to answer took 8293 ms. I chose Good. The failure therefore affects feedback, not the saved rating policy.

## Further friction and measured waits, reconciled by day

- Day 1 · 3 Review: Fact grading command (mock performance timer), 12291 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 1 · 3 Review: Fact grading command (mock performance timer), 9231 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 1 · 2 Open: Picker to exercise, 1371 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 2 · 2 Open: Starting the same all-skills review still took two presses: Start review, then Start review in the picker. No selection change was needed.
- Day 2 · 3 Review: Explain grading command (mock performance timer), 7632 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 2 · 2 Open: Mac start review, 1431 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 2 · 2 Open: Phone open, 1167 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 3 · 2 Open: Starting the same all-skills review still took two presses: Start review, then Start review in the picker. No selection change was needed.
- Day 3 · 3 Review: Check card, 7630 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 3 · 2 Open: Phone day 3 open, 1089 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 4 · 2 Open: Starting the same all-skills review still took two presses: Start review, then Start review in the picker. No selection change was needed.
- Day 4 · 2 Open: Mac start review, 1450 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 5 · 2 Open: Starting the same all-skills review still took two presses: Start review, then Start review in the picker. No selection change was needed.
- Day 5 · 2 Open: Mac start review, 1454 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 6 · 2 Open: Starting the same all-skills review still took two presses: Start review, then Start review in the picker. No selection change was needed.
- Day 6 · 2 Open: Mac start review, 1448 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 7 · 2 Open: Starting the same all-skills review still took two presses: Start review, then Start review in the picker. No selection change was needed.
- Day 7 · 3 Review: Check card, 8293 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 7 · 2 Open: Mac start review, 1436 ms to its measured endpoint. Loading/checking feedback was present where observed; this is a wait record, not a proven silent-input defect.
- Day 2 · 3 Review: First real Explain check took 7632 ms at the grade command; its checking state was shown. Feedback remained adjustable before rating.
- Day 4 · 3 Review: Injected ENOSPC interrupted the rating save; the checked exercise remained available. Clearing the hook and pressing Good saved exactly one rating.
- Day 7 · 2 Settings: Fresh-page return still showed codex forced by ORE_AI and the saved gpt-6.2-sol model; By job remained disabled.

## Harness notes

The shared context made phone clock changes affect the Mac page on days 2 and 3. This caused within-day read-clock reversals; no Mac rating timestamp reversed. This violates the intended strictly forward page clock procedure and limits the run. Both timestamp and observed request order are used in reconciliation, so a later-written rating with an earlier page time is not falsely counted in an earlier Home response. Dates still advanced December 1–7, and every saved rating belongs to its intended day. Driver mistakes (wrong role/selectors, a truncated terminal input, sampling stats before they arrived, and waiting for a second confirmation without pressing it) are not product findings or learner wait measurements.
