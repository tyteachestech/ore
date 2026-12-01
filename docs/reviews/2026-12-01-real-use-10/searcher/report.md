# Searcher — finding and sorting a library over four days

Used the supplied release Mac app and independent iPhone build on **December 1–4, 2026**, with forward-only 08:00 Pacific clocks (a final fresh Mac check at 10:00 on Day 4). The supplied “big” seed held **238 sources**; Mac ended with **258** after five original short texts, one course landing page and fourteen course lessons. Phone added one independent text. Covered global search, source filtering, titles including 200 characters/emoji/Arabic/Chinese/numbers, source-text/note/highlight/exercise/skill/command matches, rename/archive/delete search refresh, twenty-source Mac and ten-source phone changes, collection lifecycle, course rename/filing/archive, and Undo. **One S3 recovery finding, reproduced 3/3; no demonstrated data loss or daily-loop blocker.** These were compressed organization visits: the daily review was a single No idea → Again check, not a realistic ten-minute learning session. Earlier round reports and relevant findings through F1101 were reviewed. Skipped full-goal rewards, missed-day/new-exercise-limit saturation, AI grading/tutor quality, native iOS keyboard/simulator/sync, arbitrary course assembly, phone course import and diagrams (none encountered). Real background enrichment ran on Mac. No product files, live library, other tester folders or shared services were changed.

[Chronological friction log](log.md) · [all measured intervals](felt-slow.md) · [search ledger](searches.jsonl) · [source-change comparisons](audit.jsonl) · [phone saved writes](phone-audit.jsonl)

## Findings

### 1. A failed bulk change discards the selection needed to retry

**S3 · Mac · 3/3**: two attempts during Day 4 and one from a fresh context later that day. The everyday cost is reconstructing a selection after a temporary write failure. Data was preserved.

1. Open a fresh Mac page using the supplied bridge, and open **All sources**.
2. Command-click the first source, then Shift-click the twentieth to select twenty sources. The toolbar says **20 picked**.
3. Set the documented failure hook: `window.__ORE_FAIL = { status: "Disk temporarily unavailable" }`.
4. Press **Mark done**. Wait for the refusal.
5. Clear the hook. Try to repeat the same batch without selecting the sources again.

**Actual:** the twenty picks and action toolbar disappear. The rows return to their prior state, but the only feedback is **Disk temporarily unavailable**, with no retry action. Every tracked source field remained unchanged. Failure observations took **418, 420 and 215 ms**; these are controlled injected failures, not ordinary disk latency. The contiguous set takes two extra selection presses; individually picked sources would require rebuilding that set.

**Expected:** preserve or restore the selection when the write fails, so Mark done can be retried. State that nothing changed, or offer a retry that retains the target IDs.

**Screenshots:** [first refusal](d4-failed-bulk.png), [second refusal](d4-failed-bulk-repeat.png), [fresh selected set](d4-failure-fresh-before.png), [fresh refusal](d4-failure-fresh-after.png). [Fresh-page reproduction/check script](final-check.cjs). `audit.jsonl` records zero field differences for all three failures.

**Suspected code:** `apps/desktop/src/App.tsx:1701–1704` calls `unpick()` before starting the operation; `:1712` then runs the batch. The failure rollback restores source fields, but not the picked IDs. This is not F615's failed operation left on Undo history, nor F999's failed note-save case.

**Suggested fix:** retain the target IDs until the batch succeeds, or restore them on failure when the learner is still in the same list. Add a recovery test that fails a bulk write and retries directly with the original selection.

## UX misses

### Repeated filing makes me select the same sources again

**Where:** Mac Day 2 and phone Day 2, filing a set under Teaching and then marking it done. Successful filing clears the selection although the sources remain in the same list. On phone, each ten-source set costs **Select plus ten row taps** to reconstruct; on Mac, the contiguous twenty-source set costs two presses. Undo also leaves it unselected.

**Expected/change:** keep selection for actions that leave the rows in place, especially skill filing. Clear it when the rows leave the view or when I explicitly finish selecting. This is repeated friction already described in round 5 organizer; not filed as a new regression. The failure case above is narrower and loses the retry context even when no change succeeded.

### Collection changes hide their own Undo behind the phone drawer

**Where:** phone Day 3, long-press Craft → Delete collection; reproduced twice, with a third recovery control. The drawer stays open and covers the toast and Undo. Immediate touch recovery requires closing the drawer first. Closing it and tapping Undo worked; keyboard Undo also worked.

**Expected/change:** offer Undo inside the drawer for an action performed there, or expose it in a safe location that does not overlap its rows. Preserve F979's goal of preventing an unrelated toast from stealing a drawer tap.

**Evidence:** [first deletion](phone-d3-delete-collection.png), [repeat](phone-d3-delete-collection-repeat.png). `apps/desktop/src/styles.css:3594` deliberately puts toasts below the open drawer; `:3183` draws the drawer above them. This is a consequence of the existing F979 fix, **not a recurrence of F979's toast obstructing navigation**, and not the inconclusive late-Archive-Undo case F16. Long presses were simulated touch events following the repository harness; native finger delivery was not certified.

### Finding an ordering rule or archived result still requires outside knowledge

**Where:** Mac lists and search. I looked in Row details, filters and row menus for alphabetical/oldest sorting, then read D110 to learn the fixed last-touched order, with pinned sources first. D79.5 also deliberately excludes manual lesson reordering and moving sources into/out of courses. Those requested operations therefore could not be exercised.

Searching the renamed numeric source after archiving it returned only Ask your library; restoring it made it findable again. This follows the documented archive policy and repeats round 3 searcher's observation. **Suggested change:** offer an archive-search route when a global query has no active matches. For sorting, a short menu label identifying the current order would remove the need to read code; adding alternative orders needs an owner decision, not a bug fix.

## Known rows seen come back

No exact fixed finding was confirmed to recur. F1008's phone text-result Return path opened the matching source. F1070's sub-minute ending showed a lit ring and **<1 min** in the inspected phone screenshot. F739's page dates reached all eight saved ratings. F979's intentional toast layering explains the drawer UX miss above. Excluded open rows were not refiled. This is not an exhaustive regression certification.

## What passed

- The five added Mac titles were saved intact and found by emoji, Arabic, Chinese, numeric text and the full 200-character title. Numeric frontmatter remained a quoted string.
- Mac search returned a skill, Settings command, source note, highlight/key-point matches and exercise questions; the ledger records the actual top results. Question-shaped exercise queries still place Ask first, as earlier reports noted.
- Phone title, author, skill, body, exercise and newly written source-note searches returned matches. Tapping the note result opened its note; a body result accepted Return.
- Renaming the Mac numeric source updated search to **20261202 — numeric retrieval**. The phone rename to **20261203** remained findable after reload.
- Deleted Mac skill **Retrieval workshop** disappeared from search and returned after Undo. Archived source search suppression matched the saved archive field.
- Text filtering on Mac showed nineteen rows, including the added texts; removal restored the list. Broader kind/author/skill filter combinations from earlier rounds were not exhaustively rerun.
- Mac Archive twenty, file twenty under Teaching, and mark twenty Done each changed the expected source fields; Undo restored them. See the exact field deltas in `audit.jsonl`.
- Final filing under Piano and Undo checked exercise membership too. The raw whole-library audit includes an unrelated source gaining Learning while the operation ran; it is separated below, not called a batch error.
- Phone archive, Teaching filing and mark-done on ten sources returned all ten sources to their prior tracked fields after Undo and persistence settled. The first archive audit was read during IndexedDB writes; the later settled audit, not that partial snapshot, is the recovery check.
- The fourteen course lessons all received the renamed course title; filing reached all fourteen, Undo removed that filing, Archive set fourteen archive dates and Undo restored all fourteen. Course assembly/reordering is deliberately deferred by D79.5.
- Mac collection creation with a first skill, rename, reorder, move-skill-out/Undo, delete/Undo worked. Phone renamed/reordered/deleted/restored Craft, then created Pocket studies and moved its skill out and back with Undo.
- Phone's **Silver orchard** note survived leaving, search navigation and reload. Its new source's empty exercise state explained that AI drafts exercises on the Mac after Finish.
- No accepted bulk change in this run produced a demonstrated lost source or lost exercise. No unverified whole-library/body-integrity claim is made.

## Saved days and counts

| Day | Mac rating / credit | Phone rating / credit | Saved next due |
|---|---|---|---|
| 1 | Again / 7,961 ms | Again / 455 ms | Mac 2026-12-02T16:00:23.442Z; phone 2026-12-02T16:00:29.095Z |
| 2 | Again / 233 ms | Again / 446 ms | Mac 2026-12-03T16:00:02.261Z; phone 2026-12-03T16:00:02.249Z |
| 3 | Again / 291 ms | Again / 451 ms | Mac 2026-12-04T16:00:02.296Z; phone 2026-12-04T16:00:02.475Z |
| 4 | Again / 560 ms | Again / 454 ms | Mac 2026-12-05T16:00:02.194Z; phone 2026-12-05T16:00:02.123Z |

All eight were already due according to `state_before`; one rating per date was saved on each platform. Each nonempty session receipt records one review and zero kept, matching Again. Phone also has empty start/end pairs (and a no-exercise attempt); these were not promoted to a user-facing defect. Review credit is the saved per-exercise elapsed time, capped at three minutes in `review-session.ts`; reading does not enter these tiny figures. The phone's settled Day 1 ring was visually checked as <1; other screenshots include entrance-animation frames, so the report does not certify their final pixels. No new-exercise limit or missed-day conclusion follows from these checks.

The final Piano audit initially counted **20 whole-library skill differences and 16 associated existing exercises**, with two lacking Piano. One difference was unrelated source `01M8RKC7WD9VEV47PYB6Q32HYV` gaining **Learning**, not Piano; it remained after Undo and accounts for the two old exercises included by that overbroad comparison. Thus it is not evidence of an incomplete Piano write. The remaining differences gained Piano, and **all preexisting exercise skill arrays matched their before-values after Undo**. Background enrichment was active; the exact writer of the unrelated Learning addition was not proven. `exercise-filing-audit.json` preserves the raw counts, and `audit.jsonl` shows the distinguishing field change. Source status/filing snapshots do not include every possible metadata field.

## Where the minutes went

These columns describe measured portions of compressed visits, not reconstructed human session lengths. Waiting is the sum of recorded intervals over one second; it overlaps adding/sorting, includes polling allowances, and is not all blocked time. Review figures include test-speed actions and should not be read as plausible human recall times.

| Day | Review credited, Mac / phone | Reading | Adding | Waiting observations >1 s | Lost effort |
|---|---:|---|---|---:|---|
| 1 | 7.961 s / 0.455 s | Sampled passages and finding; not continuously timed | Five Mac texts: 5.715 s; phone text: 0.296 s | 13.480 s | Sort discovery; time unmeasured |
| 2 | 0.233 s / 0.446 s | Sampled passages and finding; not continuously timed | No sources added | 18.911 s | Repeated selection: Mac 2 presses; phone 11 taps per ten-source set |
| 3 | 0.291 s / 0.451 s | Sampled passages and finding; not continuously timed | 14-lesson course: observed complete by 48.328 s; collection work unmetered | 51.749 s | Hidden collection Undo: close drawer first (one extra tap) |
| 4 | 0.560 s / 0.454 s | Sampled passages and finding; not continuously timed | Phone note, skill and collection; unmetered | 9.201 s | 3 failed batches required reselection; recovery time unmeasured |

## Felt slow

The largest cost was the course import, observed complete by **48.328 s**, with **Reading the course…** visible. Twenty-source Mac changes typically took **4–5.6 s** to finish saving, with earlier optimistic feedback. The final Piano Undo took **3.999 s**. None of these measurements establishes a continuous blank wait or missing 100 ms acknowledgement. Search measurements deliberately include 350 ms settling, later 500 ms total; phone bulk measurements stop at the optimistic toast and are not durable-write latency. Tester selector timeouts and screenshot/inspection delays are excluded.

Every recorded action interval appears below, slowest first (also in [felt-slow.md](felt-slow.md)). Open Mac's two navigation timings include an initial setup connection that closed immediately; neither is a usable-Home measurement.

| Day | ms | Action |
|---|---:|---|
| 3 | 48,328 | Course add (completion observation upper bound) |
| 2 | 5,558 | File 20 under Teaching |
| 4 | 5,202 | File20 Piano final |
| 2 | 4,755 | Mark done 20 |
| 1 | 4,720 | Archive 20 |
| 1 | 4,418 | Undo archive 20 |
| 2 | 4,384 | Undo file 20 |
| 2 | 4,214 | Undo mark done 20 |
| 4 | 3,999 | Undo file20 Piano final |
| 3 | 3,421 | Undo course filing |
| 1 | 1,861 | Add title 4 |
| 1 | 1,354 | Add title 3 |
| 1 | 1,127 | Phone launch |
| 3 | 894 | Archive course |
| 1 | 841 | Add title 2 |
| 1 | 831 | Rate Again and leave |
| 1 | 830 | Add title 1 |
| 1 | 829 | Add emoji source |
| 4 | 546 | Search 20261203 |
| 2 | 542 | Search What is the key idea behind agen |
| 2 | 537 | Search Searcher phone copper compass |
| 1 | 535 | Search 学习 |
| 3 | 529 | Search Searcher phone copper compass |
| 2 | 524 | Search Learning |
| 4 | 522 | Search Retrieval workshop |
| 4 | 522 | Search Silver orchard |
| 4 | 521 | Search Retrieval workshop |
| 2 | 518 | Search Researchers found the effect |
| 4 | 518 | Search Phone workshop |
| 2 | 516 | Search Sam Okafor |
| 3 | 516 | Search 20261203 |
| 4 | 512 | Search 20261202 |
| 1 | 421 | Search 学习 |
| 4 | 420 | Failed mark done 20 repeat |
| 4 | 418 | Failed mark done 20 |
| 1 | 410 | Search Learning |
| 1 | 402 | Search Researchers found the effect |
| 3 | 366 | Search New collection |
| 1 | 365 | Search 🧭 |
| 1 | 365 | Search التعلّم |
| 1 | 364 | Search Settings |
| 1 | 362 | Search 20261201 |
| 1 | 362 | Search Searcher retrieval practice and  |
| 1 | 362 | Search What is the key idea behind agen |
| 2 | 361 | Search 20261202 |
| 1 | 296 | Phone add multilingual source |
| 4 | 215 | Failed mark done fresh page |
| 2 | 125 | Phone file10 Teaching |
| 1 | 121 | Phone archive 10 |
| 1 | 113 | Phone Undo archive10 |
| 1 | 106 | Open Mac |
| 2 | 106 | Phone mark done10 |
| 1 | 100 | Open Mac |
| 1 | 100 | Start review |

## Boundaries and cleanup

All outputs are under `codex-out/searcher/`, below 200 KB excluding screenshots. Library reads used this tester's Mac files and the phone page's IndexedDB; writes went through UI actions. Only one context and one page were open at a time. All owned contexts and the driver were closed. Shared services stayed running. No source changes, commits, pushes or findings-registry edits were made, as requested.
