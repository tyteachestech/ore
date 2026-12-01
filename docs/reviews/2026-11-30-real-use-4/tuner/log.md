# Tuner friction log

Four consecutive simulated Mac days, November 30–December 3, 2026, America/Los_Angeles. Times below use performance.now(); foreground action times include input automation. Short action acknowledgements do not measure the eventual disk write or AI completion. Backend timings began during day 2. Passing checkpoints are retained to explain the journey; they are not findings.

- Day 1 | 3 Confirm review selection | 844 ms to ready (includes input automation)
- Day 1 | 3 Hint | 35 ms to ready (includes input automation)
- Day 1 | 3 Save exercise question and answer | 221 ms to ready (includes input automation)
- Day 1 | 3 Rate Again | 217 ms to ready (includes input automation)
- Day 1 | 6 Open AI skill | 92 ms to ready (includes input automation)
- Day 1 | 6 Change importance to Light | 53 ms to ready (includes input automation)
- Day 1 | Any time — skill curation | Typed note, deleted skill keeping sources, then Cmd+Z tried to undo Edited the note and failed with unknown skill ai; skill remained absent. Investigating whether pending note save reordered history.
- Day 1 | 6 Read — exercise curation | Source Collected and highlight menus expose no saved-exercise list or manual Fact/Explain creation; searched source menu too. Code inspection needed to learn that tutor supplies exercises and tables have a separate action. No independent retention control found; importance maps to retention.
- Day 2 | Any time — skill curation | Second independent reproduction: edited Teaching note, deleted Teaching keeping sources, Cmd+Z failed unknown skill teaching instead of restoring deletion.
- Day 2 | 6 Add workshop source | 1335 ms to ready (includes input automation)
- Day 2 | 6 Mark passage as Key point | 77 ms to ready (includes input automation)
- Day 2 | 6 Make table cell exercise | 529 ms to ready (includes input automation)
- Day 2 | 6 Request formula exercise (send acknowledged) | 21 ms to ready (includes input automation)
- Day 2 | 6 Make exercises | Table cell exercise saved in 529 ms. Formula and prose have no hand-edit form in Reader; used tutor with my question and answer. Formula exercise saved via Exercise button.
- Day 3 | 3 Save formula edit | 230 ms to ready (includes input automation)
- Day 3 | Any time — skill settings | Learning importance Light reduced its ready count to 33; Focus returned it to 43. Queue changed from Creator Business to Learning. No review records were written by importance changes.
- Day 4 | 3 Explain Check acknowledged | 44 ms to ready (includes input automation)
- Day 4 | 6 Save highlight exercise from reopened chat | 23 ms to ready (includes input automation)
- Day 4 | 3 Failed save | Injected card set failure left question text in the edit form and showed Disk temporarily unavailable; cleared hook and saved successfully. Temporary test wording was undone afterward.

- Day 2 | 3 Review — ask for a variant / Explain rewrite | Requested a replacement question and answer; received one sentence about exit tickets with no saved proposal. End-to-end time was not captured. This did not complete the curation task; not classified as a model-quality bug.
- Day 2 | 6 Read — make formula exercise | Tutor completion took 8,873 ms; a wait state was visible. Saved the supplied formula question and answer through the reply's Exercise button.
- Day 2 | 6 Read — make passage exercise | Tutor completion took 9,138 ms; a wait state was visible. Left the offered exercise in the saved chat and resumed it on day 4.
- Day 3 | 3 Review — ask for a clearer Explain variant | Waited 15,372 ms for Ask about this; received advice to compare two values of S, with no replacement proposal. Had to retain the existing Fact. No claim that this Codex answer is factually wrong.
- Day 3 | Any time — delete control | Deleted Piano from Home without an open edited note; Cmd+Z restored the skill and filing. This isolates the earlier blocked Undo to the open-note sequence.
- Day 3 → 4 | 5 Close / 2 Open — midnight | A rating at 23:59:48.781 PST and its undo at 00:01:00.184 PST were assigned to the correct days. The fourth morning started at zero review minutes.
- Day 4 | 3 Review — Explain grading | Check acknowledged in 44 ms; the real grade completed in 11,133 ms with Checking your answer shown. My Good rating, not the AI's Easy suggestion, was recorded.
- Day 4 | 6 Read — resume curation | Reopened the saved workshop chat and saved the prose exercise. Passage and formula Key points remained in Collected. Finding the tutor route had required reading code on day 1; the reader should make the supported create/edit route discoverable where the passage is selected.
- Day 4 | 5 Close — audit | Four undone ratings were excluded. All 51 captured Today responses agreed with raw review-log minutes. Final Focus mature-strength fields reconciled; historical new-exercise count could not be reconciled against a later inventory (9 shown, 12 later), so this is not reported as a bug.

The two blocked skill undos are the only new confirmed finding. Other friction above is retained as task experience, with incomplete or unsupported paths clearly identified. Harness locator/time-out mistakes and deliberate clock jumps are excluded from app waits. Complete measured action and command durations: [Felt slow](felt-slow.md).
