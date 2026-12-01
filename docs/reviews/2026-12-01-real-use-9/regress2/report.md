# regress2 — round 9 findings

I used the big scratch library through three successive mornings, December 1–3, on Mac and then through the same three days on the separate iPhone copy. I reviewed, edited exercises, wrote and interrupted skill/source/highlight notes, imported two small multilingual Markdown sources, finished reading, waited for real Codex drafting and grading, followed tutor citations, and reopened the results. Four neighboring failures reproduced twice; the original fixed paths sampled below generally held. These were compressed regression visits, not three complete 10-minute learning sessions. I did not test a missed day, goal/bonus laps, exhaustion of the new-exercise limit, native iOS keyboard or termination, actual sync, video timestamp seeking, diagrams, or every editor's concurrent-write behavior. The externally corrupted-doc scenario could not be reproduced through the app; this run permits no direct library writes. No implementation files were changed.

Primary record: [friction log](log.md). Measurements: [action timings](timings.jsonl), [Mac review/session delta](audit.json), [phone IndexedDB review/session files](phone-audit.json). Screenshot links below are relative to this folder. The checked-out source was `5c86a032c36f9f7c12af33f7ffc8f68b1fcebe6f`; I used the already-served release builds, without rebuilding them. I did not independently identify the bundle's commit.

## Findings

### 1. Warm-up writing disappears when Ore reopens

**S1 · Mac · neighbor of F1067 · 2/2 on two days.** This loses unfinished writing in the skill editor immediately beside the now-persistent Dig and Forge drafts. The two attempts lost 116 and 83 characters. It was the most repeatable interruption cost across days.

From a fresh Mac page:

1. Open Learning in the sidebar. Use a skill whose main note is still empty.
2. Press **Start** beside the invitation to recall what you know. The panel is **Warm up from memory**.
3. Type a paragraph, for example: “My second warm-up: explain retrieval before looking, then compare it to the source.”
4. Press Esc and reopen Start: the paragraph is still there.
5. Reload the page, return to the skill if necessary, and reopen Start.

**Happened:** the field is empty, with no recovery offered. **Expected:** interrupted writing returns just as the neighboring Dig/Forge drafts do. A temporary close already preserves it, making the different relaunch behavior hard to predict. This is unfinished text, not a previously saved skill note.

Evidence: [before](d1-warmup-before.png), [after reload](d1-warmup-after.png), [second day](d2-warmup-lost-repeat.png).

Suspected cause: `apps/desktop/src/SkillPage.tsx:912`, the module-level `recallDrafts` Map, read at line 921 and updated at 924. It lasts only as long as the page's JavaScript process.

**Suggested fix:** retain this draft by skill with the same durable draft mechanism and expiry used for Dig/Forge. Clear it only after successful Save as first draft or explicit discard.

### 2. A quick second-window correction is still overwritten by an open highlight note

**S1 · Mac · incomplete coverage of F-new-note-over-newer · 2/2.** The newer saved correction disappears from the current note without a conflict notice. Older revisions remain in the annotation journal, so this is active-note loss rather than destruction of every recoverable copy.

From a fresh Mac page:

1. Import [retrieval.md](inputs/retrieval.md). Open its Arabic-titled source and highlight “Feedback identifies the difference between what you recalled and what the source supports.” Save a note on that highlight.
2. Open the same source in a second Mac page using the same bridge/library, within the same browser context.
3. In page A, open the saved highlight's note and type a new unfinished thought.
4. In page B, open that highlight, replace its note with a correction, and close the popup to save. Wait for the save to finish.
5. Within ten seconds, close A's popup without refreshing A. Reopen the note.

**Happened:** A's text alone is saved over B's correction; no “both are kept” notice. **Expected:** retain the correction and A's thought, or ask which to keep, regardless of whether a screen refresh happened first.

The first correction became annotation revision 4, then A replaced it with revision 5, 514 ms later. The second correction became revision 6, then A replaced it with revision 7, 466 ms later. Read-only evidence is in `items/2026/retrieval-2026-01M8VQTGS6CPA4KT69F9H2KZQH/annotations.tys-mac.jsonl`, highlight `01M8VQTVN0PA093EV2398FBEGZ`. The highlight was subsequently removed during the citation check; these journal revisions remain.

Evidence: [saved replacement](d2-conflict-lost-saved.png), [repeat](d2-conflict-repeat.png), [passing refresh control](d2-conflict-full-absence.png). Interaction fragments: [first](conflict2.cjs), [repeat and control](conflict3.cjs).

**Boundary:** after an 11-second absence plus a focus event, the original fix held: both versions were retained. Headless WebKit's `bringToFront` did not change `document.hasFocus()`, so the passing control used explicit blur/focus events. The two failures prove the unrefreshed concurrent-write path, not native iCloud behavior. A short absence is also below the app's explicit 10-second refresh threshold.

Suspected cause: `apps/desktop/src/Reader.tsx:2073–2088` compares against the cached annotation. `apps/desktop/src/App.tsx:438` skips refresh after absences shorter than ten seconds. The save does not establish that the cached note is still the newest stored revision.

**Suggested fix:** include the note revision/base text with the save and resolve conflicts against current storage under the core's write lock. A focus refresh should not be the condition that protects a correction.

### 3. Wrong variable names still suggest Good for an equation

**S2 · Mac and iPhone · neighbor of F1073/F1063 · 2/2 independent equations on Mac, plus 1/1 phone.** The app endorses a meaningfully wrong answer. This is the local matcher, not an AI judgment.

From a fresh page:

1. Start review. Reveal a due Fact, open **Edit exercise**, and set its question to ask for rectangle area. Set its answer to `area = width * height`.
2. Save, reopen the review so the question is unanswered, and type `area = width * weight`.
3. Choose **Think so** and check the answer.
4. Repeat with answer `total = x + y` and typed response `total = x + z`.

**Happened:** both responses suggest **Good** as the primary rating. The phone accepts the first mismatch too, without AI. **Expected:** changing a variable must not count as the same formula. The learner can still override the rating; no wrong Good was automatically recorded.

Controls: `v = x + y * z` for `v = (x + y) * z` and `if (!ready) run();` for `if (ready) run();` were rejected. Thus F1073's original bracket/negation examples hold; identifier changes remain a gap.

Evidence: [rectangle mismatch](d3-wrong-variable-accepted.png), [second equation](d3-wrong-variable-repeat.png), [phone](phone-d2-wrong-variable.png), [grouping rejected](d3-grouping-rejected.png), [negation rejected](d3-negation-rejected.png).

Suspected cause: `apps/desktop/src/fact-check.ts:16` still applies `close()` in strict formula/code mode, while lines 44–49 allow one or two character edits. Matching operators does not protect variable names.

**Suggested fix:** compare identifiers exactly for formula/code answers, allowing only deliberate equivalent formatting such as whitespace and multiplication glyphs. Keep prose typo forgiveness separate.

Test cleanup: restored the original exercise wording and deliberately rated Again. The audit records the test response and Again; it does not contain a false Good. The test exercise was `01M8RCVGV8W5GMG0S1W7XX7BBP`.

### 4. Search still changes the reading order of mixed Arabic/Hebrew titles

**S3 · Mac and iPhone · neighbor of F-new-rtl-title · 2/2 languages on Mac, Hebrew confirmed on phone.** The text is intact, but the source's language and English suffix swap their visual order between the reader and search, costing recognition when returning to reading.

From a fresh page:

1. Import [retrieval.md](inputs/retrieval.md), titled `التعلم بالتذكر — Retrieval 2026`.
2. Open it: the reader title correctly starts from the right.
3. Open ⌘K on Mac, or Search on phone, and search for `Retrieval 2026`.
4. Repeat with [hebrew.md](inputs/hebrew.md), titled `למידה וזיכרון — Recall 2026`.

**Happened:** the search title inherits left-to-right direction and puts the English suffix on the right, unlike the reader. `.palette-title` computed `direction: ltr; unicode-bidi: normal`. **Expected:** the title text should derive its base direction from its first strong letter wherever the learner identifies the source.

Evidence: [Arabic reader](d2-math-rtl.png), [Arabic search](d2-rtl-palette.png), [Hebrew search](d3-hebrew-palette.png), [phone search](phone-d3-hebrew-palette.png).

Suspected cause: `apps/desktop/src/Palette.tsx:55`, title span without `dir="auto"`. The saved-chat title span at line 251 is another code-review candidate, not a reproduced finding.

**Suggested fix:** set automatic direction on the title text itself while retaining the surrounding row/control layout. Test mixed titles in both scripts in search as well as the reader.

## UX misses

- **Different promises for interrupted writing:** Warm up, Dig, and Forge look equally safe to leave, but only Warm up loses the text on relaunch. Expected one draft behavior. Fix finding 1 rather than adding a standing warning.
- **Uncertainty while finishing reading:** key-point preparation, answer checking, and exercise drafting each showed a working state, but measured waits were 21.482, 7.821, and 46.622 seconds. That is 75.925 seconds across successive finishing operations. Expected a clear handoff back to reading when the background part can safely continue. Review the existing wording at that handoff so the learner knows when leaving is safe; this run did not establish that leaving loses the operation. This is wait cost, not a new silent-wait bug.

## Fix replay ledger and known rows

Read the round 7/8 original reports and PR 652's table before these journeys. “Holds” below means the sampled path passed, not that every related editor, error, or device was certified.

| Row | Result in this run |
| --- | --- |
| F1067 — Dig and Forge drafts | Holds: Dig explanation, Forge's I'll/When fields, and I did it reflection survived reload. Warm-up neighbor fails (finding 1). |
| F1068 — skill strength after review | Holds in one observed Learning review: nearly-cut count changed 18 → 19 on return without leaving/reentering the skill. |
| F1069 — review one skill | Holds from Learning's sidebar menu: Review this skill opened a Learning-only selection. The ⌘K entry was not separately replayed. |
| F1070 — short-session ending | Holds on Mac and phone: <1 with a lit dot after a sub-minute review. Screenshots: d2-short-end.png and phone-d1-short-end.png. |
| F1071 — prequestion evidence | Partial: two newly drafted Markdown prequestion Explain exercises showed quotes; Open in source landed on the first one's evidence. Their files contain two and three passages. Original video timestamp seeking was not replayed. |
| F1072 — browser rotation | Holds twice: at 844×390 the phone's --keyboard stayed 0px, Review height was 390px, and Done was reachable. Native app behavior not claimed. |
| F1073 — formula grouping/negation | Original examples hold; changed-variable neighbor fails (finding 3). |
| F-new-edit-draft-lost | Holds: injected ENOSPC failed save; both edited fields returned after reload. |
| F-new-redo-before-held-undo | Holds: Save → Undo → Redo with a 1,500 ms held write ended on edited wording. |
| F-new-note-over-newer | Holds after refresh from a >10-second absence. Still overwrites on the unrefreshed path (finding 2). |
| F-new-broken-doc-silent | Not tested: creating malformed canonical frontmatter requires a direct library write, prohibited here. A simulated generic failure would not verify this parser-specific fix. |
| F-new-phone-add-draft | Holds after reload and a day change. Tested ordinary pasted text, not the original 183,027-character paste or OS termination. |
| F-new-unsaved-note-collected | Holds: Mac recovered the unfinished annotation; phone Key point notes showed the latest retained text in Collected on two separate days. |
| F-new-draft-retry-nonsense | Holds for both `{}` and `{answer: "not a drafting result"}`: failure and Try again remained, without a false drafted success. Real retry subsequently created two exercises. |
| F-new-raw-error-codes | Holds for ENOSPC in Edit exercise and Source note, and ETIMEDOUT during Finish. ENOTFOUND and every command were not exhaustively replayed. |
| F-new-markdown-inline-math | Holds on Mac and phone: inline math rendered, prices and inline code stayed literal. |
| F-new-rtl-title | Reader fix holds. Search neighbor fails (finding 4). |

Additional passes: F1064's source-note citation hid the floating tutor and opened the note; ⌘J restored the conversation. F1065's actual highlight-note citation, after removal of that highlight, stated “That highlight was removed, so there is nothing to open.” The saved citation was verified as `from: highlight`, not just a citation to the same source paragraph. Failed Source note writing also survived reload (F1013/F999 neighborhood).

**Known-row recurrence:** finding 2 is a remaining path within F-new-note-over-newer's protection promise. Findings 1, 3, and 4 are neighboring gaps, not claims that the original fixed examples reverted. No other known-row recurrence was confirmed. Early screenshots named `d2-deleted-citation*` were an invalid equivalent: that answer cited original source text, which remains usable after a highlight is removed. They are explicitly excluded from findings.

The current registry still labels `F-new-skill-folder-moved` and `F-new-phone-import-blocks` open, although the run prompt broadly describes all twelve round-8 rows as fixed. I did not refile them. F1066 and F1074 are CI issues, outside the learner replay.

## Saved-state check

Dates below are local Pacific dates. Mac evidence comes from the real scratch library's append-only review/session files; phone evidence is its own IndexedDB file overlay, not the untouched server seed. Clock changes used setSystemTime, forward one day before reload. Real timers kept running.

| Device/day | Recorded ratings | New exercises first rated | Recorded review time | Session-end counts | Resulting due dates |
| --- | --- | --- | --- | --- | --- |
| Mac Dec 1 | 1 Good | 0 | 25,859 ms | 1 reviewed, 1 kept | Agent memory: Jan 16, 2027, 08:02:03 |
| Mac Dec 2 | 1 Good | 0 | 245 ms | 1 reviewed, 1 kept | Learning Fact: Dec 14, 08:00:38 |
| Mac Dec 3 | 1 Again, 1 Good | 1 | 47,452 ms | Two endings: 1/0 kept, then 1/1 kept | Again: Dec 4, 08:01:36; new Explain: Dec 5, 08:03:00 |
| iPhone Dec 1 | 1 Good | 0 | 10,681 ms | 1 reviewed, 1 kept | Agent memory: Jan 16, 2027, 08:00:41 |
| iPhone Dec 2 | 1 Again | 0 | 25,958 ms | 1 reviewed, 0 kept | Dec 3, 08:01:42 |
| iPhone Dec 3 | 1 Good | 0 | 438 ms | 1 reviewed, 1 kept | Different AI Fact: Jan 16, 2027, 08:00:16 |

No duplicate ratings or failed-save ratings were present in these deltas. Empty phone session records did not add ratings or time. The Day 2 phone Again was not yet due at Day 3's 08:00 start; its due time was 08:01:42, so a different initial question was not a scheduling failure. These records confirm the day advanced; they do not exhaustively validate FSRS mathematics or the daily new-item cap.

The first newly drafted prequestion exercise was `01M8VRBVRSF2AWH6EYWWZ3548D`; its sibling ended `48E`. Drafting completed on December 2; the sampled first rating was on December 3. The graded review recorded Codex, gpt-6.2-sol, grade@4, AI suggestion 4 and the chosen rating 3 separately. The learner's Good was preserved.

The ending's <1 display agrees with every sampled day's saved review total. Review time is counted from saved ratings, with each contribution capped at three minutes (`packages/core/src/study.ts`, activeMs); reading and unfinished responses do not add daily review minutes. Automation makes the 245/438/969 ms contributions unnaturally short. They are useful for the sub-minute regression, not evidence of a person's learning speed.

## Where the minutes went

Reading/composition time was not continuously instrumented; it cannot honestly be reconstructed from controller pauses. Review below is Ore's recorded time, not wall-clock session length. Waiting can overlap review and must not be added as if these were disjoint totals.

| Day | Review, Mac / phone | Reading | Adding | Waiting measured | Lost work |
| --- | --- | --- | --- | --- | --- |
| 1 | 0.431 / 0.178 min | Dig, Forge, warm-up, note writing; duration unmetered | Phone paste 0.547 s | Mac review opening 1.346 s; phone launch 1.080 s; deliberately held edit write 1.500 s | 116-character warm-up paragraph; reconstruction time unmetered |
| 2 | 0.004 / 0.433 min | Retrieval source, notes, Finish, tutor; duration unmetered | Mac Markdown 0.813 s; phone file-import duration unmetered | Finish operations 75.925 s; one tutor answer 14.233 s; another ≤14.956 s | 83-character warm-up; two newer note corrections replaced in current view |
| 3 | 0.791 / 0.007 min | Evidence checks, source-note recovery, source search; duration unmetered | Mac Hebrew Markdown 0.838 s; phone Hebrew import unmetered | Real Explain grading 11.876 s; last tutor query unmetered | No further writing loss observed; wrong-answer judgments and search-order confusion |

## Felt slow

Every captured action/wait is listed below, slowest first. Action timings use monotonic performance.now around the interaction plus its completion condition. Real AI durations marked “bridge” come from the page's performance log. They measure different boundaries and should not be compared as pure rendering speed. All sampled long AI waits showed working feedback. This run did not establish a repeatable >1-second blank wait or a press with no acknowledgment inside 100 ms; completion time alone cannot establish that.

| Duration | Day/device/action | Qualification |
| --- | --- | --- |
| 46,622 ms | D2 Mac, real exercise drafting | Bridge; Drafting exercises visible |
| 21,482 ms | D2 Mac, prepare key points | Bridge; working state visible |
| ≤14,956 ms | D2 Mac, tutor source-note answer | Upper bound between controller observations; Reading your sources visible |
| 14,233 ms | D2 Mac, another tutor answer | Bridge; working state visible |
| 11,876 ms | D3 Mac, real Explain grading | Bridge; checking state visible |
| 7,821 ms | D2 Mac, Finish answer check | Bridge; checking state visible |
| 4,042 ms | D1 Mac, Save → Undo → Redo observation | Includes injected 1,500 ms write delay and deliberate 2,200 ms settling wait; not natural latency |
| 1,346 ms | D1 Mac, Start review → usable question | Loading feedback; automation overhead included |
| 1,080 ms | D1 phone, launch → Start review available | Includes navigation |
| 838 ms | D3 Mac, Hebrew Markdown import | Title visible |
| 813 ms | D2 Mac, Arabic Markdown import | Title visible |
| 547 ms | D1 phone, pasted source import | Import completed |
| 332 ms | D1 Mac, Good → next exercise | Action completion |
| 185 ms | D2 Mac, malformed drafting retry | Includes deliberate 150 ms settling wait |
| 172 ms | D3 Mac, wrong-variable check 2 | Includes deliberate 130 ms settling wait |
| 171 ms | D3 Mac, wrong-variable check 1 | Includes deliberate 130 ms settling wait |
| 168 ms | D3 Mac, grouping check | Includes deliberate 130 ms settling wait |
| 166 ms | D3 Mac, negation check | Includes deliberate 130 ms settling wait |
| 156 ms | D1 phone, review picker → question | Action completion |
| 115 ms | D1 Mac, Home Start → picker | Action completion |
| 80 ms | D2 Mac, source-note citation | Note opened and tutor hid |
| 57 ms | D1 Mac, failed exercise save | Plain-language error shown |
| 51 ms | D3 Mac, answer reveal/rating controls | Raw timing label wrongly says real grading; this is NOT the AI duration |
| 48 ms | D2 phone, wrong-variable check | Local matcher, no AI |

Selector mistakes and controller timeouts are excluded, including waiting for “Next” when the screen said “Next question.” The deliberate 11-second absence in the conflict control is also not an app wait. No time total includes those pauses.

## What passed

- Interrupted Dig, Forge add, and Forge reflection drafts returned after reload.
- Failed exercise and source-note saves explained a full disk and retained writing through reload.
- Save/Undo/Redo respected order while a write was delayed.
- A refreshed highlight-note conflict retained both versions.
- Unfinished phone Add text survived reload and a day change.
- Retained phone Key point notes appeared in Collected on both checks.
- Invalid drafting replies kept Try again; a real retry produced evidence-bearing exercises.
- Source-note citations opened the note and put the floating tutor away.
- A citation to an actually removed highlight explained why it could not open.
- Original formula grouping and negation mismatches were rejected.
- New Markdown prequestion exercises displayed evidence and opened the cited passage.
- Inline math and literal prices/code survived Markdown import on Mac and phone.
- Reader titles derived direction correctly for the multilingual samples.
- Skill-specific review and the sampled immediate strength refresh worked.
- Sub-minute endings showed progress; two phone rotations kept Done reachable.
- Recorded review dates, ratings, AI provenance, and short-day end counts matched the sampled actions.
