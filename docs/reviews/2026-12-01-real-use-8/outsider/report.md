# Outsider — three days with files changing under Ore

Used the supplied release Mac app in WebKit at 1280×800, 2×, across **December 1–3, 2026**, keeping the journey page open and advancing only forward with `setSystemTime` before each next-day reload. Covered CLI add/archive/restore/rating/exercise edit/skill rename; direct edits to source text, source notes, highlight annotations, exercise files and skills.yaml; source and skill folder renames/moves; three malformed frontmatter forms; exercises with deleted sources; and deleting `.index` both outside and during Review. Three issues reproduced at least twice. Relevant previous reports and the findings registry informed the checks. Skipped iPhone, native file watching, actual iCloud sync, a missed calendar day, daily-limit exhaustion, goal/bonus laps, and diagrams (none encountered). These were compressed test visits, not three full human study sessions. No repository files changed. [Chronological log](log.md).

## Findings

### O1. Closing a highlight note silently overwrites a newer outside correction

**S1 · Mac · 2/2.** An already saved correction disappears from the active note. Its earlier revision remains in the annotation journal, so this is not destruction of every historical copy.

1. From a fresh page, open **The Testing Effect: Why Retrieval Beats Rereading** → **1 Highlight**. Click the passage beginning “Retrieval practice is the act…”.
2. Type a partial thought into its Note field and leave the popup open.
3. In the source’s `annotations.tys-mac.jsonl`, append a valid next revision of that highlight with a different note. Preserve the highlight ID, increment `rev`, and use the current timestamp. This run used “External highlight correction 1/2”.
4. Return to Ore after at least ten seconds away. The partial local thought remains, with no conflict notice.
5. Close the popup with Esc. Read the latest annotation revision and reopen the highlight.

**Actual:** The latest revision becomes “My partial highlight thought 1/2”. Neither outside correction is included. The first trial wrote revision 3 over revision 2; the second wrote revision 5 over revision 4. No warning distinguishes this from an ordinary successful save.

**Expected:** Keep the draft and the outside correction, or explain the conflict before replacing saved text. Ordinary source notes successfully merged concurrent contributions in this run.

**Evidence:** [First draft after return](d1-highlight-conflict-1.png), [repeat](d1-highlight-conflict-2.png), annotation revision summaries in [Day 1 audit](d1-audit.json), [reproduction script](d1-highlight.cjs).

**Suspect:** `apps/desktop/src/Reader.tsx:2054` saves the popup on close; `apps/desktop/src/highlights.ts:180` writes the note without a base revision. The comparison at line 185 is used for Undo/Redo, not an ordinary new save.

**Suggested fix:** Send the note’s base revision/text with the save and compare under the library lock. Merge independent additions or retain both versions with a clear conflict choice.

### O2. A damaged source silently disappears while its open reader looks healthy

**S2 · Mac · 6/6:** unclosed quote, missing title, and wrong-type title, each reproduced twice. This made me hunt for a source that still existed on disk.

1. From a fresh page, open a valid source. The test source was **Field notes on retrieval**, imported through the CLI from [this input](inputs/field-notes.md).
2. Outside Ore, change its `doc.md` frontmatter to one of: `title: "Unclosed title`, remove the `title` line, or set `title: [not, a, title]`.
3. Return after at least ten seconds away.
4. Open **All sources**. Repair the file and return again to verify recovery; repeat the edit.

**Actual:** The open reader continues displaying its last valid title and body, without warning. All sources silently excludes the source while listing the others normally. Repairing the file brings it back on return. Nothing identifies the unreadable file or repair needed.

A related save check reproduced twice: typing a source note while the source’s title quote was broken showed **“Notes not saved: YAML Parse error: Unexpected character”** and Try again. The message did not identify `doc.md` or a line. Both drafts survived repair and retry.

**Expected:** Keep other sources usable, but name the unreadable source/file and problem. An already open reader should identify its text as the last readable version. A failed note save should explain that the source metadata needs repair.

**Evidence:** [Unclosed quote, stale reader](d3-quote-reader-1.png), [source missing from list](d3-quote-list-1.png), [repeat list](d3-quote-list-2.png); [missing title](d3-missing-list-2.png); [wrong type](d3-type-list-2.png); [failed note save](d3-typo-note-save-1.png), [repeat](d3-typo-note-save-2.png). [Script](d3-broken.cjs).

**Suspect:** `packages/core/src/items.ts:273` catches parse errors and returns no row; `:347` uses that result for source lists. `apps/desktop/src/Reader.tsx:1363` ignores refresh errors for an already opened source unless they match “no item matches”.

**Suggested fix:** Return unreadable-file diagnostics alongside healthy list entries and show a repair notice with the path. Surface refresh failures in the open reader without discarding its last readable text or note draft.

### O3. Moving a skill folder makes an existing note look empty without explanation

**S2 · Mac · rename 2/2; move during typing 1/1.** The repeat-confirmed finding is the silent empty note. The recreated-folder observation is supporting coverage, not a separately confirmed defect.

1. From a fresh page, open **Habits** (renamed **Daily Habits** during this run). Its seeded note contains fourteen weeks of writing.
2. Outside Ore, rename `skills/habits` to `skills/habits-renamed` without changing skills.yaml.
3. Return after at least ten seconds away. Inspect **Your note**.
4. Restore the original folder name and return. Repeat.

**Actual:** Your note becomes a blank editor with no explanation or expected path. Restoring the folder restores the fourteen weeks. In a further trial, moving the folder to `skills/moved/habits` while a sentence was pending recreated `skills/habits/notes.md`; the moved original remained separate. Both files survived.

**Expected:** A previously loaded note that disappears should be identified as missing/moved, with the draft kept. The screen should not imply that this is a never-written note. Source folders successfully followed both rename and move in the same run.

**Evidence:** [First empty note](d2-skill-folder-renamed-1.png), [repeat](d2-skill-folder-renamed-2.png), [move with writing pending](d2-skill-moved-draft.png), [script](d2-skill.cjs).

**Suspect:** `packages/core/src/skill-path.ts:10` derives the folder strictly from the skill ID; `packages/core/src/notes.ts:105` treats a missing note as empty; `:144` subsequently writes to that expected path.

**Suggested fix:** Distinguish a previously opened note going missing from a new empty note, explain the expected location, and preserve pending writing before creating a replacement. Automatic relocation would require a stable identity for the moved folder; silently guessing is unnecessary.

## UX misses

- **Review, question changed while answering:** The unfinished answer survived, but the screen retained the old question without saying a newer version existed. I read `Review.tsx:244–258` to understand the intentional protection of started attempts. Offer a small “Changed elsewhere” notice with a way to keep this attempt or reload the exercise. This is not a duplicate stale-question finding: an untouched question refreshed correctly.
- **Source-note save after a metadata typo:** The parser error does not tell me which file to repair. Fold this into O2’s diagnostic fix; do not file a second finding.

## Known rows seen come back

No exact previously fixed reproduction was confirmed as regressed. F173’s valid outside changes refreshed on return; the malformed-source branch in O2 is narrower. F174 held: editing only a question preserved an answer changed through the CLI. F724’s sidebar rename refreshed. Renamed source folders without their ID suffix continued opening and saving; full search/priority coverage of F561 was not repeated. F1’s known note-Undo issue was not tested or re-reported. The prompt’s excluded rows were not refiled.

## Saved days, ratings and endings

[Reconciliation](reconciliation.json), generated by [reconcile.cjs](reconcile.cjs), matches canonical journals against each day’s captured Today and due queue. There are **five ratings**, none undone: one CLI rating and four app ratings. All five rated exercises were absent from the subsequent checked due queue and had future `state_after.due` values. AI proposed Easy for the Explain answer; my chosen **Good** was saved separately with Codex/model/prompt provenance.

| Day | Effective ratings | Saved review credit | Due queue | New used |
|---|---:|---:|---:|---:|
| Dec 1 | 3 | 237,084 ms | 4 | 0 |
| Dec 2 | 1 | 322 ms | 7 | 0 |
| Dec 3 | 1 | 37,248 ms | 10 | 0 |

All three Today totals equal journal time, capped at three minutes per rating (`packages/core/src/study.ts:142–145`). The Day 1 settled end screen showed **3 min, 3 memories kept, +46 days**, matching its receipt. Day 2/3 ending screenshots caught animation; their saved receipts contain one rating each, but their final ring frames were not independently verified. Two later ungraded sessions ended with zero ratings. The sub-second Day 2 rating tested persistence, not meaningful learning time.

All **20 draft appearances** across the captured due queues were created on an earlier **Pacific calendar day**, checked against their files in [draft-due-checks.json](draft-due-checks.json). The ten-new limit was never exhausted. This checks observed eligibility and saved due values, not an independent reimplementation of FSRS.

## Where the minutes went

Review credit includes time spent inspecting the live review; it is not a measure of uninterrupted study. Reading/writing and diagnostic time were not continuously timed and are **unmeasured**, not zero. Wait measurements can overlap review credit.

| Day | Review | Reading / writing | Adding | Waiting | Lost / repeated effort |
|---|---|---|---|---|---|
| 1 | 3:57.084 | Retrieval practice; concurrent source/highlight notes | One CLI source, 200 ms command | Real grade 9.070 s, visible checking state | Two outside highlight corrections replaced; historical revisions remain |
| 2 | 0:00.322 | Continue note; source and skill folder moves | None | Whole-day wait total unmeasured | Two apparently empty skill notes; two folder restorations; one split note location |
| 3 | 0:37.248 | Metadata repair; failed-note recovery; exercise editing | None | Measured actions below; no silent >1 s wait established | Six silent source disappearances; two failed note saves recovered |

## Felt slow

Every retained action measurement, slowest first. Node `performance.now()` surrounds actions; the AI duration comes from the bridge’s in-page `performance.now()` timer. Fixed observation sleeps and locator/debugging timeouts are excluded. Most measurements end at a usable control, not its first painted response.

| Day | Action | ms | Observed feedback |
|---|---|---:|---|
| 1 | Real Explain grading | 9,070 | Checking your answer shown; ratings available while it checked |
| 3 | Good after deleting/rebuilding `.index` | 838 | Advanced to the next exercise |
| 3 | Not yet → review question | 817 | Exercise loading state |
| 1 | Confirm review topics | 322 | Opened the review flow; initial try reminder followed |
| 1 | Good → next question | 321 | Next exercise available |
| 3 | Save question beside outside answer edit | 306 | Saved both independent changes |
| 1 | CLI add | 200 | Command completed; appeared after return |
| 1 | Check → answer and checking state | 42 | Immediate acknowledgement; not total grading time |

## What passed

- A CLI rating of the visible untouched exercise advanced Review on return and updated Home’s credit.
- A CLI question edit refreshed an untouched exercise; a started Explain answer survived a direct card edit.
- Deleting `.index` outside Review and during Review preserved drafts, notes, ratings and usable navigation.
- An outside `doc.md` section appeared in the reader and outline after return.
- Concurrent source-note contributions merged; a later app edit preserved both.
- Source folder rename without its ID suffix, then move to `items/research`, preserved the open note and later writes at the new path.
- CLI skill rename and direct skills.yaml name edit appeared in sidebar/source labels on return.
- Outside CLI add appeared in All sources; archive and restore removed/returned its row twice without restart.
- Broken skills.yaml syntax named the file, line, problem and repair step twice; repair recovered the app.
- Exercises whose source was physically deleted showed “Its source is no longer in the library.” with usable rating controls twice; sources were restored afterward.
- Editing only an exercise’s question preserved an independently changed answer.
- Two notes whose saves failed because source metadata was broken survived repair, retry and reopening.
- Daily time, receipt counts, checked due dates and draft-day eligibility reconciled with files.

## Scope and cleanup

Inspected checkout: `46bc3fa7d24ae97ca4593cbabea13253ebf16661`; served bundle: `index-DP2pFFp8.js`. This identifies the tested artifact and inspected source, not independently proven build provenance. Scripts are stateful journey fragments run by `driver.cjs`; they are evidence, not a clean-seed automated suite.

The away/back helper emits blur, advances system time eleven seconds forward, then emits focus. Timers keep running. This tests the app’s return handler, not native filesystem event delivery. One initial stdin-closed setup driver remained idle alongside the active journey context, so the run **did not strictly maintain the one-context limit**; no extra browser or server was launched. Both owned drivers were stopped and the journey page/context closed; shared services were left running.

All malformed files were repaired and the deleted Agents source restored. The skill folder returned to its original location; the separately recreated note was preserved under `skills/recreated-habits`. The source intentionally remains at `items/research/retrieval-notes`. Only the assigned scratch library and `codex-out/outsider` were written. Git status remained clean; no commit, fix, push, or findings-registry edit was made.
