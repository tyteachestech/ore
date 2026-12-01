# Skiller — four days on Mac skill pages

I used the supplied Mac release page and scratch library across November 30–December 3, 2026, moving the clock forward before reloads. I created four skills (including a long name and Japanese), set icons/colours/importance, wrote four notes, drew and reopened two diagrams, filed sources through a picker, drag, multi-selection and Add, reviewed on each day, used Forge and Dig, renamed a skill during review, deleted/restored a skill with exercises, reordered skills/collections, moved a source out of a skill, and exercised failed/slow `skills`, `card` and `diagram` writes. Three findings reproduced twice. These were short skill-centred visits, not four complete ten-minute reviews. I skipped iPhone, native shell behaviour, missed-day/goal/bonus-lap coverage, exhaustive AI Dig questioning (these skills had fewer than two Key points), and skill merging; deletion/Undo supplied that lifecycle check. Writes were confined to the requested artifact folder and app-driven changes in the assigned scratch library; no project source files or live library were changed. The checkout inspected was `9ef4df654b27c9436acd00f89981b0febd181f04`; that identifies inspected source, not independently verified build provenance.

## Findings

### 1. Interrupted Dig and Forge writing disappears after reopening the app

**S1 — Mac — loss of unfinished text, not of already saved notes or plans.** Dig reproduced **2/2**; Forge reflection **2/2**. This cost the most learning work across days: I had to reconstruct what I had just explained or learned from trying it.

**Dig, from a fresh page:**

1. Open Learning. If necessary, click “What could you show you can do?”, enter a goal and press Enter.
2. Open **Dig** and write an explanation in **What you remember** without pressing Done.
3. Close it with Esc or its Close button. Reopen Dig: the same text is present.
4. Reload the app page, reopen that skill and Dig.

**Forge, from a fresh page:**

1. Open a skill → **Forge** → **Add something to try**. Fill When and I’ll, then Enter.
2. Open the try → **I did it**. Write in **How did it go?** without pressing Again.
3. Esc and reopen I did it: the reflection remains.
4. Reload the app, reopen the skill → Forge → try → I did it.

**Expected:** An interrupted attempt remains recoverable across reopening, consistent with the same-page retention and the daily-session rule that leaving loses nothing. If persistence is intentionally unavailable, say so before discarding the work.

**Actual:** Both fields become empty without warning or recovery. Day 1’s 110-character Dig was gone on day 2; an immediate reload repeated it. Day 2’s unfinished reflection was gone on day 3; a second immediate reload repeated it. The saved Forge plan and completed, dated Dig notes remained intact.

**Screenshots:** [Dig before reload](d2-dig-draft-before.png), [Dig lost](d2-dig-draft-lost.png), [next-day Dig](d2-return-dig.png), [Forge before reload](d3-forge-draft-before.png), [Forge lost](d3-forge-draft-lost.png).

**Suspected cause:** `apps/desktop/src/Dig.tsx:33` and `:42` keep drafts in a module-local Map; `apps/desktop/src/Forge.tsx:181`, `:186` and `:211` do the same for reflections. These maps survive a closed panel but not a page reload. F1041 covered failed saves of Forge’s **plan fields**, which are a different path; this finding concerns the reflection and Dig fields.

### 2. Returning from review shows yesterday’s skill progress until the skill is reopened

**S2 — Mac — 2/2 on two skills.** The skill page contradicts the result of the learning session and hides a newly earned explanation.

1. From a fresh page, open a skill with reviewed exercises. Note its gem breakdown and depth.
2. Start review with ⌘R, choose that skill, and rate an exercise so its memory strength changes. In this run: Retrieval Practice’s “Explain why rereading creates an illusion of competence”, then Systems Thinking’s “Name the five workflow patterns”.
3. Leave review and press Done on its end screen. Open the still-open skill’s gem breakdown.
4. Go Home, reopen the skill, and open the breakdown again.

**Expected:** The skill page immediately reflects the saved rating, including “You can now explain”.

**Actual:** Retrieval Practice stayed at **0 cut / 1 nearly cut / 1 missed / 1 rough / 4 new, 14 days deep**, even after the end screen awarded a gem. Navigating away and back changed it to **1 cut / 1 missed / 1 rough / 4 new, 35 days deep**, and the Explain question appeared under “You can now explain”. Systems Thinking stayed at **1 nearly cut + 1 rough, 5 days deep**; reopening changed it to **2 nearly cut, 13 days deep**. Its total cut count correctly stayed zero. The response capture shows no fresh `stats` request between the rating and the stale display.

**Screenshots:** [first stale page](d4-stale-strength.png), [first refreshed page](d4-strength-refreshed.png), [second stale page](d4-systems-stale.png), [second refreshed page](d4-systems-refreshed.png). [Captured counters](counts.jsonl) and [canonical rating audit](final-audit.json) support the differences. The Explain rating’s saved stability became **23.9930422 days**, supporting the newly cut gem.

**Suspected cause:** `apps/desktop/src/SkillPage.tsx:394` rereads stats on `useLibraryChanges`; `apps/desktop/src/ore.ts:48–57` wakes screens for retiring/restoring an exercise, but omits ordinary review ratings. This is an uncovered sibling of **F250**, whose fixed reproduction concerned retiring an exercise, not rating it. I did not reproduce F250’s original retirement sequence.

### 3. A skill has no visible way to start its own review

**S2 — Mac — confirmed on Learning and Systems Thinking, with Retrieval Practice also observed.** This repeatedly diverted a skill-centred session into the general picker and unrelated material.

1. Open a skill that has exercises due from a fresh page.
2. Inspect its header, gem breakdown and sidebar actions for Review.
3. Use ⌘R instead, and start with the default selection.

**Expected:** A visible entry starts that skill’s review, as the skill-header entry in **D59** specifies. The general ⌘R picker can still behave as **D80** specifies.

**Actual:** The header has its name, goal, importance and gems, but no Review action. The sidebar menu has no Review either. “Start” beside “What do you already know?” opens a writing warm-up, not exercise review. ⌘R opens the general picker. On day 3, starting from Systems Thinking first asked about a story-writing try, then served a retrieval-practice question. Reviewing only the current skill required **⌘R → Deselect all → select the skill → Start review**. I read the code/decisions to establish the intended entry; the page should expose that action itself. This is not a complaint that ⌘R fails to obey D80, or that each gem should open exercises: D90 explicitly defers that latter feature.

**Screenshots:** [Learning at 900 px](d1-learning-900.png), [Learning at 1600 px](d1-learning-1600.png), [Systems Thinking](d3-systems-no-review.png), [general picker from that skill](d3-systems-general-picker.png).

**Suspected locations:** `apps/desktop/src/SkillPage.tsx:220–237` draws the header without a review callback; `apps/desktop/src/App.tsx:904` opens the general picker without the current skill. D59 is at `docs/DECISIONS.md:124`.

## Known rows seen come back

No exact fixed reproduction was confirmed as regressed. Finding 2 is related to F250’s stale skill-strength problem, but through a normal rating rather than retirement. Finding 1 extends the persistence problem addressed by F1041 to different fields. The requested excluded open rows were not reported. Diagram persistence/retry fixes and deleting a skill with an open note worked on the paths exercised here.

## What passed

- Four ⌘K-created skills, including Japanese and the long name, persisted with their chosen icons, colours and notes.
- Source filing worked through a skill picker, drag to the sidebar, multi-selection’s Skills menu, and Add from the Japanese skill.
- Removing Testing Effect from Learning removed its assignment from the source and its exercises; it remained under Teaching, Retrieval Practice and Visual Reasoning. The refreshed skill/Home counts agreed with that change.
- Skill and collection drag order survived reload: Visual Reasoning before Retrieval Practice; Craft before Ty Teaches Tech.
- Learning renamed to Learning Science during a review via ⌘K; resuming review retained the exercise and showed the new name. The edit command leaves review, so resuming required reopening it.
- Deleting Retrieval Practice and ⌘Z restored the skill, its source assignments, note and diagram.
- The two saved diagrams retained labelled boxes, labelled arrows and copies after five consecutive Undo/Redo steps and reopening. Final files contain 12 and 14 elements with distinct IDs.
- A failed skill-importance write reported the failure and restored Focus; a subsequent Normal change saved.
- A failed exercise edit retained the typed question and showed its error; retry with an injected delay saved it.
- A failed diagram write showed Not saved and Retry; retry saved it. Done during a delayed save waited for completion, and the added boxes survived reopening.
- Completed Dig explanations were dated in skill notes. With fewer than two Key points, they finished without falsely marking unchecked ideas as missed.
- Forge’s saved plan survived all four days; two completed reflections saved. Only unfinished reflections were lost.
- Real Fact and Explain grading returned usable feedback. The Explain marked both relevant points; my Good, with Codex/model/prompt provenance, was recorded.
- The day clock reached the CLI: all five new rating timestamps and next due dates reflect the correct simulated days. No backward move was used.
- Skill pages remained usable at 900 and 1600 px. The long title wrapped; no learning content was found clipped on the inspected views.

## Saved-file and daily checks

[Day 4 audit](day4-audit.json) contains all new ratings by local day; [final audit](final-audit.json) lists compact source assignments, exercise assignments, rating transitions and diagram integrity. Seed ratings without this run’s elapsed-time field are excluded from the new-rating totals.

| Day | Ratings | Saved review time | Due-date check |
|---|---:|---:|---|
| Nov 30 | 1 | 15.607 s | The 50% Fact rated Again became due Dec 1 at 08:03:20 local. |
| Dec 1 | 1 | 139.369 s | Hypercorrection Good became due Dec 7. Home showed 2 of 10 min. |
| Dec 2 | 1 | 6.981 s | The missed 50% Fact returned and Good moved it to Dec 5. |
| Dec 3 | 2 | 47.341 s | Rereading Explain Good moved to Dec 21; workflow patterns Good to Dec 11. Home showed <1 of 10 min. |

The review clock uses time on the exercise, capped at three minutes per answer (`review-session.ts:429–457`, `:671`). The day-2 total includes time spent inspecting/editing that exercise; it is not a claim of 139 seconds of uninterrupted learner concentration. The two live graded records name `codex`, `gpt-6.2-sol`, `grade@4` and the actual chosen rating 3. No new-exercise cap was reached; this run does not independently validate cap exhaustion or all FSRS arithmetic.

Final canonical assignments: Learning has 3 sources/4 exercises; Retrieval Practice 4/7; Visual Reasoning 2/6; Systems Thinking 1/2; Japanese 1/0. These source totals include the snippet backing the Forge try, which appears under Trying now rather than as an ordinary source row. Background real enrichment added assignments and exercises during the run, so a later count is not treated as an unexplained loss or duplication. Refreshed Retrieval Practice showed 1 cut, 2 growing, 4 new; its Home tile showed 1 cut. The **stale view before reopening**, not the stored rating, is the confirmed counter bug.

Early end screenshots were taken during animation and are not evidence of a settled minutes ring. End receipts named the missed/kept exercises and the new gem; day totals were reconciled through Home, captured Today responses and the rating files. No bonus lap or completed daily goal was reached.

## Where the minutes went

These are measured review credits and discrete waits, not a continuous wall-clock budget. Reading/writing, setup and diagnostic time were not continuously timed; those gaps are explicit rather than estimated. AI waits and save waits overlap review/adding and must not be added again as separate elapsed days.

| Day | Review credited | Reading / skill work | Adding | Waiting captured | Lost |
|---|---:|---|---|---|---|
| 1 | 0.260 min | Four skill notes, two diagrams, filing; duration not measured | Four skill creation actions: 1.610 s total; source Add acknowledged in 0.312 s | Largest recorded action 0.502 s; background enrichment not fully timed | Skill-specific review route required discovery; unfinished Dig later lost. |
| 2 | 2.323 min | Dig, rename, exercise edit, importance, delete/restore; duration not measured | Completed Dig save 0.817 s | Fact grade request 9.804 s; delayed exercise save 2.311 s | Dig draft lost twice; unfinished Forge reflection later lost. Retyping time not measured. |
| 3 | 0.116 min | Forge, Dig, diagram recovery, source move, ordering; duration not measured | Forge reflection saved in 0.827 s | Delayed drawing close 2.824 s | Forge reflection lost twice; current-skill review again needed manual filtering. |
| 4 | 0.789 min | Explain review, notes/diagrams reopened, counters checked; duration not measured | Completed Dig and second Forge reflection; duration not measured | Explain feedback 11.391 s | Two skill-progress displays needed leaving/reopening to become correct. |

## Felt slow

The longest real measured wait was Explain feedback, **11.391 s**; the Fact grader request was **9.804 s**. Both had waiting feedback. Injected delays are explicitly identified below. No broad performance claim is made from this small run on a shared Mac.

[Every recorded action interval, slowest first](felt-slow.md). These use `performance.now()` around the automation action/state check. Some short intervals measure acknowledgement/optimistic UI, not durable storage completion. The reported 237 ms “slow skill importance save” is such an acknowledgement and cannot represent a full 1,500 ms injected save.

## Harness limits and cleanup

- The optional `Math.random = () => 0.1` cart hook also made diagram IDs collide. I excluded those initial drawings, restored randomness, cleared/rebuilt both drawings through the UI and verified distinct IDs and labels in their saved files. This is a test-hook interaction, not a product finding. The initial screenshot filename was reused; the final audit is the valid persistence evidence.
- One 20.039 s wait used an incorrect completion selector. It is excluded as a UI latency measurement; the actual logged grade request was 9.804 s. Locator mistakes and confidence-selection troubleshooting are not reported as product bugs.
- The replay driver and task scripts are in this folder. The driver opens only the supplied WebKit connection, one context and one page; it starts no server or browser. All failure/slow hooks were cleared and the owned context closed at completion.
- No Git commit/push was made: this run explicitly allowed findings artifacts only. Project status remained clean.
