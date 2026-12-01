# Tinkerer — four-day Mac learning run

I used the supplied release-CSP Mac page and real CLI scratch library over November 30–December 3, moving the page clock forward before each day's reload. Settings came first, followed by retrieval practice, reading, two original EPUB imports, chapter recalls, prequestions, reader quizzes, selection explanations, Forge/tries, Dig, hints, second attempts and tutor help. Three repeatable issues came from the friction log: rejected try-plan edits disappear after reopening, an unchecked Dig idea is falsely labelled missed, and Light reading makes Finish hard to read. I used one WebKit context and one page, with 2× screenshots at 720×480, 1024×640, 1280×800 and 1728×1117. This is not an exhaustive native-shell or every-shortcut certification: the supplied AI override disables provider/per-job changes; menu-bar, global-shortcut, login and audible-output effects cannot be verified in the browser bridge. No product files were changed.

## Findings

### 1. Failed try-plan edits disappear when the app reopens

**S2 · Mac · 2/2, on days 2 and 3.** Cost: two lost sentences and one reconstruction of the plan. The failed save is visible, but its editable words are retained only until reload. Previously saved data is not erased.

1. From a fresh page, open Learning → Forge → Add something to try. Set a plan and a When; save. The run's plan is “Close the source and explain its main idea aloud before rereading.”
2. Open that try. Set `window.__ORE_FAIL = {try: "Tinkerer simulated plan write failure"}` through the supplied test hook.
3. Type a new sentence in **If**, then press Enter. The error appears and the new words remain in the field.
4. Reload, which also clears the injected failure. Open Learning → Forge → the same try again.
5. The new sentence is gone. The field contains its old saved value, or is empty if it had no saved value.

**Expected:** preserve the rejected edit on the device across reopening, expose it for recovery, and distinguish it from the saved plan. **Actual:** reopening silently discards it. On day 2 the lost line was “If I am interrupted, I will record one sentence before leaving.” On day 3 the lost replacement was “If the meeting starts, I will dictate the key sentence before I leave.”

Evidence: [first failure](d2-try-failed.png), [first reopen](d2-try-reloaded.png), [repeat failure](d3-try-failed-repeat.png), [repeat reopen](d3-try-reloaded-repeat.png). Canonical annotations retained only the successfully saved “If interrupted, I will save one sentence.” in both cases. Suspected cause: `apps/desktop/src/Forge.tsx:445` stores `planDrafts` in an in-memory Map; lines 448 and 459 recover/update it without persistent storage. F504 covers failed edits surviving Back within the same app process; this extends the case to reload/relaunch, rather than asserting that its Back guard regressed.

### 2. Dig says a correctly recalled sole idea “Didn’t come” without checking it

**S2 · Mac · 2/2 controlled repeats, days 3 and 4.** Cost: false feedback on the learner's recall, plus opening a source to investigate an idea they had already remembered.

1. From a fresh page of the supplied seed library, open Teaching. Set its goal to “Explain the delayed testing benefit to a beginner” if it is not already set.
2. Keep its one original eligible key point, “after one week the tested group remembered roughly 50% more.” Do not add a second key point to this skill.
3. Click **Dig**. Enter “After one week the tested group remembered roughly 50% more. This is the delayed benefit of retrieval rather than rereading.”
4. Click **Done**. Hover the sole stone in “The ideas of this skill.”
5. Its tooltip and accessible button name say **Didn’t come: after one week the tested group remembered roughly 50% more**.

**Expected:** either check the idea or show a neutral, unchecked result. **Actual:** the app labels an explicitly recalled idea as missed. No AI request runs for this case; this is not a judgment about model quality. Both dated recalls remain in Teaching's note and `skills/teaching/digs.json`, with no `state` on the idea and an immediate `done_at`.

Evidence: [tooltip with the recalled text behind it](d3-dig-false-miss.png), [next-day repeat](d4-dig-false-miss.png), [first canonical snapshot](d3-dig-false-miss.json), [repeat canonical snapshot](d4-dig-false-miss.json). Suspected cause: `packages/core/src/digs.ts:44` requires two ideas for checking; `:124` immediately finishes smaller Digs. `apps/desktop/src/Dig.tsx:202`–204 renders an absent state as `missed`. Digs with two or more ideas did call real AI and distinguish recalled and prompted ideas.

### 3. Light reading makes the Finish label almost disappear

**S3 · Mac · reproduced on three sources across days 1, 3 and 4, including reload.** Cost: the action that starts the reading quiz looks disabled or unreadable.

1. Open Settings → Reading → Reading page → **Light**; close Settings.
2. Open an unfinished source. This run used The Testing Effect, Practice That Lasts Expanded, and Practice That Lasts.
3. Look at **Finish** at the top of the reader. Reload and reopen the source to repeat.

**Expected:** a legible action label on the light page. **Actual:** dark text (`rgb(23,24,27)`) on a dark key (`rgb(52,52,52)`), about 1.43:1 contrast. The button still works. It occurs at normal 17 px Charter as well as maximum 26 px Geist, so it is not a font-size preference issue.

Evidence: [day 1](d1-reader-large.png), [day 3](d3-light-reader.png), [day 4 after reload](d4-light-finish.png). Suspected cause: `apps/desktop/src/Reader.tsx:4086` uses `.note-toggle`; `apps/desktop/src/retro.css:297`–300 gives it the dark `--key` fill and `--text` foreground. The Light reader overrides `--text` but not `--key` in `apps/desktop/src/styles.css:934` onward.

## Known rows seen again

No confirmed regression of a previously fixed row. F504 is related to finding 1, but its exact Back-navigation case was not shown to regress. F275's preference changes remaining outside ⌘Z is an accepted decision, not a new finding. Known narrow-review scrolling was not re-reported as F14. Provider-model menu F1002, prequestion persistence F1010, and numbered chapter heading F1027 did not recur in their exercised paths. The known open/excluded cases in the prompt were not recast as new findings.

## What passed

- Goal minutes 5/60 and new-exercise limit 0/20 saved to `skills.yaml`; ⌘Z restored the prior library value.
- Weekdays-only, reminder endpoints/off, daily plan and remix settings saved and exposed Undo; fixed-choice controls do not offer invalid numeric input.
- Reader size limits 14/26 disabled further shrinking/growing; Charter/Geist, width, spacing and page preferences persisted after reload and applied in the reader.
- Skill importance changed the stored priority; `skills.yaml` documents P1/P2/P3 retention as .92/.88/.80. There is no separate numeric retention control in Settings.
- Codex model selection persisted under `models.codex`; the model menu listed Codex models under the supplied override. Provider and all four per-job selectors correctly disclosed that the override controls them.
- Skill-tag style, diagram style, sound/voice switches and sampled shortcut changes persisted in device storage. An unmodified letter was rejected as a shortcut with “Needs ⌘, ⌃ or ⌥.” Native execution and audible output were not verified.
- Prequestion guesses from two sources survived leaving/reopening and appeared as “Before reading you wrote” in their Finish quizzes.
- Two chapter recalls saved in source notes/frontmatter and obtained real AI feedback; a failed feedback call retained the recall and offered Retry.
- Two reader quizzes retained answers through failure and retry; real checks arrived, manual key points remained usable, and Done saved the source's finished state.
- Selection Explain supplied real contextual explanations; failure exposed Retry; delayed retry kept the dialog usable. “Learn this” created a question with research suggestions, while Key point kept the selection.
- Forge held a plan and two dated reflections across days; real coaching and an exercise were saved and visible on the try page.
- Digs with multiple ideas saved dated skill notes, obtained real questions/feedback and recovered from AI failure without losing recall text.
- Hint/More and the second attempt after a missed Fact worked on separate days; saved reviews recorded cues and retry metadata.
- Tutor help after misses returned real answers on two days; failure and a 30-second delay retained the learner's question and offered recovery.
- Two real exercise variants were reached through Review this source → Practise anyway after two successful original reviews. Their saved variants carry writer/checker stamps and use the original exercise's review schedule. A forced variant-grading failure retained the answer and allowed self-marking; retry with 30 s injected delay completed. Both variant encounters were on day 4, not on separate days.
- Ratings remained the learner's choice after AI grading; grading did not itself write a review rating.
- Settings panes, quiz and review-chat paths remained reachable by scrolling at the tested window sizes. This does not certify every overlay in every size.

## Where the work was saved

Paths below are relative to the own scratch library `codex-out/libs/tinkerer/`; snapshots linked below preserve them for this run. None of these activities adds review minutes until an exercise receives a rating.

| Activity | Where it appears in the app | Canonical evidence |
|---|---|---|
| Chapter recalls | Source note and chapter feedback | `items/2026/practice-that-lasts-expanded-01M8S5QJCT3FAW3KSMBMZ0JPWB/notes.md`; the adjacent `doc.md` has two `chapter_recalls` with dated text, feedback and AI stamps |
| Prequestions and reader quizzes | Before-reading question; its comparison in Finish | The source's `doc.md`, `prequestions[].before`, `.after`, `.check`, plus `recall`; the source note holds free recall |
| Explain → Learn this / Key point | Questions/research suggestions or the source's Collected points | Per-source `annotations.tys-mac.jsonl`; Spacing was kept on the expanded book, and its later annotation retained `looked_up: true` |
| Try and reflections | Learning → Forge → try plan, Uses and Exercise | `items/2026/close-the-source-and-explain-its-main-idea-aloud-before-rere-01M8S5DN76A64Q118MTEKENYSG/annotations.tys-mac.jsonl`; two dated `uses`, each with real coaching; generated exercise `cards/01M8S5G90J4WB429QX2EF6DA9P.md` |
| Dig | Skill note under a dated Dig heading; result stones | `skills/learning/notes.md`, `skills/learning/digs.json`, and the equivalent Teaching files |
| Variants | Review this source → Practise anyway; “Same idea as” after reveal | `cards/01M8S5G90J4WB429QX2EF6DA9P.variants.jsonl`; reviewed variants `01M8YAHETTGTPC989V0PQW16Z5` and `01M8YAJYBMJB1020W6K74YH51P`; both recorded against that original in `reviews/2026-12.tys-mac.jsonl` |
| Hints and second attempts | Current exercise | Review log fields `cued` and `retried`; the corrected answer and learner-selected rating are retained |
| Tutor after a miss | “Ask about this” chat on the exercise | `chats/ask-01M8QGTZJG069ZFDF97MFR0VPV.json` and `chats/ask-01M8QGTZJG069ZFDF97MFR0VPW.json`, including the real reply and AI stamp |

## Where the minutes went

Review totals below come from new canonical review records, with the app's `min(elapsed_ms, 180000)` cap per exercise (`packages/core/src/study.ts:142`). They are credited review time, not total time spent operating the test. Reading, settings, Dig, chapter recall and Forge are outside the review goal. Full reading/adding wall time was not separately instrumented; those totals are **not recorded**, rather than estimated. AI waits can overlap credited review time and each other, so the columns must not be added.

| Day | Review credited / ratings | Reading and applying (duration not recorded) | Adding (full duration not recorded) | Measured action waits >1 s, lower bound | Lost / detour (duration not recorded) |
|---|---|---|---|---|---|
| 1 · 2026-11-30 | 72.324 s / 2 | Testing Effect; prequestion, recall, quiz; settings | No source import | 11.986 s | No lost draft; initial Light label friction |
| 2 · 2026-12-01 | 240.360 s / 3 | Two books, chapter recall, Explain, Dig and try | Two EPUBs; first add ready in 819 ms | 109.961 s | One failed If sentence lost; Dig/chapter eligibility investigation |
| 3 · 2026-12-02 | 48.956 s / 2 | Chapter recall and feedback, Explain, Dig, settings | No new source import | 112.615 s | One failed If sentence lost; false Dig miss; Light label |
| 4 · 2026-12-03 | 297.158 s / 6 | Second quiz and try reflection; repeated Dig; variants | No new source import | 110.211 s | False Dig miss and Light label repeated |

Daily counts and end receipts are in `daily-evidence.json`. Day 1 ended with 2 ratings, 1 kept and 1 missed; day 2 with 3 ratings, 2 kept and 1 missed. Day 3 first ended caught up with new exercises off (8.570 s, one kept), then added one successful new concept review after raising the limit. The caught-up goal credit is intentional, not a claim of five elapsed minutes. Switching back to 20 new exercises reopened available work. Day 4 records both ordinary review and explicitly chosen early practice. Its six ratings total 297.158 s; the settled end ring said “4 minutes today,” correctly rounding down below the five-minute goal. The final two records identify distinct variants of the same original exercise. All four daily UI totals and all session review counts match the canonical records; see [verification](verification.json). No bonus lap was reached in this run.

The 50%-benefit Fact missed on day 1 was scheduled for December 1 and reviewed then; its Good moved it to December 3. The FSRS Fact and rereading Explain missed/struggled with on day 2 were due December 2 and still available on day 4; the day-3 session occurred before their saved time of day. No backward clock move, rating deletion or incorrect date was found. Seed history is excluded from the new-rating totals; the seed's existing first-seen count can therefore differ from this run's new reviews.

## Felt slow

The retained action-to-state timings and named AI request durations are listed below, slowest first. Request durations can overlap the user-facing waits. Injected 30-second waits are labelled. Their visible waiting/retry states worked; latency alone is not counted as a new bug. Early 67 ms and 34 ms measurements reached answer reveal/Saving, not completed AI; they are explicitly corrected in the log. Locator timeouts and tester reading/thinking time are excluded. Additional instrumented CLI-call timings are listed in the linked timing artifact; those are request durations, not independent user waits.

| Day | Wait | Action/state reached |
|---|---:|---|
| 4 | 50.369 s | Read — background enrichment request |
| 3 | 47.020 s | Read — chapter feedback retry with injected 30 s |
| 4 | 41.768 s | Review — variant retry including injected 30 s |
| 2 | 39.669 s | Review — real Explain retry with injected 30 s |
| 3 | 39.417 s | Read — Explain retry including injected 30 s |
| 2 | 39.189 s | Review — tutor retry with injected 30 s |
| 2 | 31.103 s | Apply — Dig save including injected 30 s |
| 4 | 30.597 s | Read — key-point generation request |
| 4 | 24.420 s | Read — reader quiz completed check (34 ms above was initial Saving feedback) |
| 4 | 23.193 s | Read — source recall feedback request |
| 4 | 13.947 s | Review — early-practice Explain grade call |
| 3 | 13.331 s | Apply — real Dig retry |
| 3 | 12.847 s | Review — real concept grading request (corrected answer-reveal measurement) |
| 1 | 11.986 s | Review — tutor after miss |
| 4 | 11.429 s | Review — second real variant check |
| 4 | 9.391 s | Review — real Explain grade |
| 4 | 9.256 s | Review — try-derived Explain grade call |
| 1 | 0.837 s | Review — confirm selected skills  |
| 2 | 0.819 s | Add — own three-chapter EPUB  |
| 1 | 0.292 s | Settings Minutes a day 5  |
| 1 | 0.283 s | Settings New exercises a day 0  |
| 1 | 0.282 s | Settings New exercises a day 20  |
| 1 | 0.266 s | Settings Minutes a day 60  |
| 1 | 0.241 s | Read — open Testing Effect at largest reader text  |
| 1 | 0.212 s | Read — quiz failure shown  |
| 2 | 0.053 s | Apply — add a try in Forge  |
| 1 | 0.040 s | Settings: Always shown  |
| 2 | 0.039 s | Review — wrong short Fact to second try |
| 4 | 0.036 s | Review — wrong Fact reaches second try, repeat  |
| 1 | 0.020 s | Settings: Icon only  |

[All retained request measurements](timings.md), including overlapping/background calls, are sorted separately. In particular, day-4 key-point generation took 30.597 s, source recall feedback 23.193 s, and background source enrichment 50.369 s; these overlap the quiz/reading work and are not additional sequential waits.

## Coverage limits and evidence

The run used consecutive days, not a missed-day scenario. The native Mac shell was represented by the supplied bridge, so no claim is made about real login registration, system-wide shortcut activation, notifications, voice playback or menu-bar visibility. The keyboard-shortcut pane was opened at all sizes; only tutor and quick-quiz bindings were changed, not every binding. All fixed-choice endpoints were exercised, but no DOM injection was used to force impossible values. AI per-job/provider changes were unavailable under `ORE_AI=codex`. Optional/background AI did not receive every failure permutation; the specifically tested failures are listed above.

The source files inspected for diagnosis are live workspace sources; their line numbers are pointers, not a claim that the concurrently maintained checkout exactly matches the served release. Reproduction rests on the observed served page and saved scratch-library files.

- [Friction log](log.md)
- [Review records and credited time](review-audit.json)
- [Daily UI responses, queues and end receipts](daily-evidence.json)
- [Bridge requests/responses](requests.jsonl)
- [Day 1 canonical snapshot](d1-final.json), [day 2](d2-final.json), [day 3](d3-final.json), [day 4](d4-final.json)
- [Persisted device preferences](d3-device-preferences.json)
- [Measured CLI calls, sorted by duration](timings.md)
