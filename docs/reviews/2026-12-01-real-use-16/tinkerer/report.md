# Tinkerer — Finder changes across four days

Used the supplied Mac release build in connected WebKit at 1280×800, 2×, across December 1–4, 2026. Covered daily review, reading and a new Key point, source/skill exercise sheets, skill names changed in the app before and after Finder renames, skill/source folder renames, nested moves, copies, deletion and restoration, stray files, notes, links/backlinks, search, real Dig questions/feedback, interrupted Dig resumption, and a failed note save with retry. **Three S2 findings, each observed on two separate targets; one repeated UX miss. No confirmed loss of the original files.** These were compressed visits with inspection between actions, not four full human study sessions. Skipped iPhone/native OS behavior, sync, import/enrichment, full daily goals, missed days, new-exercise-limit exhaustion, Explain grading, tutor, Feed, tables, toggles and diagrams; no diagram appeared in this journey. Read the findings registry and prior-round report findings/UX, with the folder and Dig reports in detail. No implementation, shared findings or Git changes. Checkout: `8b45e30ca22f5d845afe9463fde41e570ebd8594`. [Friction log](log.md).

## Findings

### 1. A copied, renamed source lists once but cannot be opened — F176 recurrence

**S2 · Mac · 2/2 separate sources.** Both the retrieval article and The Story Spine became unreadable through the app until their Finder copies were removed. This blocks reading those sources, not the entire daily review loop.

From a fresh page on the supplied seed:

1. Open **The Testing Effect: Why Retrieval Beats Rereading**, then close the page.
2. In this tester's library, rename its folder under `items/2026/` to `retrieval-workshop`, preserving every file. The renamed source opens normally.
3. Close the page and copy that folder to `items/2026/Backup-retrieval` with `cp -R`.
4. Open a fresh page. Click the article in Home, its skill, or search.
5. Repeat with The Story Spine: rename its folder to `story-notes`, copy it to `Backup-story`, and open its search result.

**Actual:** each source lists once, but opening shows `"<full 26-character ID>" matches 2 items; use more of the id`, with Try again. The ID is already complete, so the proposed remedy cannot work. The retrieval source is also reached by a saved note link, which encounters the same lookup. Deleting only the copies restored both readers; The Story Spine still opened after moving its original into `items/2025/`.

**Expected:** resolve the same canonical source chosen by the list, as F176 already does for copied folders whose names end in their IDs. If copies diverge, explain the conflict and identify the actual paths.

**Evidence:** [article failure](d3-duplicate-source-blocked.png), [second source failure](d3-duplicate-story-blocked.png), [article recovered](d4-source-restored.png), [second source recovered after year move](d4-story-year-move.png), [copies audit](audit-d3-copies.json).

**Suspected code:** `packages/core/src/items.ts:327–329`. The renamed-folder fallback throws on two matches without applying the same-ID deduplication used at lines 309–312 and by the lists.

**Suggested fix:** apply the list's same-ID resolution to the renamed-folder fallback too. Keep the ambiguity error only for genuinely different IDs matching an abbreviated reference, and give a path-based recovery message for conflicting copies.

### 2. Search finds a renamed skill's note but clicking opens nothing

**S2 · Mac · 2/2 separate skill notes.** The note remains usable from the sidebar, so the failure is specifically search identity and navigation.

From a fresh page:

1. Open Habits and put a distinctive phrase in its note; this run used `Tinkerer day one`. Put `Tinkerer workshop plan` in Learning's note.
2. Close the page. Rename `skills/habits` to `skills/morning-routine` and `skills/learning` to `skills/workshop-learning`. Keep each `.skill` marker unchanged.
3. Open a fresh page, go Home, press **⌘K**, and search `Tinkerer`.
4. Click the Habits note result. Reopen search and click the Learning note result.

**Actual:** search names the hits **Notes: morning-routine · skill note** and **Notes: workshop-learning · skill note**, ignoring the skill names. Each click closes the palette and leaves Home on screen with no note and no explanation. The second click closed the palette in **70 ms**, but no destination appeared after a further 1.2 seconds. Sidebar access, direct note links and backlinks still worked after these same direct folder renames.

**Expected:** the search row uses the skill's stable ID from `.skill`, displays its current name, and opens its note at the matching text.

**Evidence:** [both search hits](d2-search-both-hits.png), [first click leaves Home](d2-search-broken-habits.png), [second click leaves Home](d2-search-broken-learning.png), [renamed folders and intact notes](audit-d2.json).

**Suspected code:** `packages/core/src/db.ts:426–428` indexes a skill note using `basename(dir)` as its ID, even though discovery at line 99 already uses `skillFolders()` and knows the marker's ID. `apps/desktop/src/Palette.tsx:331` navigates using that incorrect ID.

**Suggested fix:** carry the discovered skill ID into the search row instead of deriving it again from the folder name. Rebuild affected rows and guard renamed-folder search, current labels, and opening the result.

### 3. Putting a marked skill folder inside a subfolder still makes its note disappear — F1080's nested-move path

**S2 · Mac · 2/2 separate skill folders.** Direct renaming is fixed; nesting is not. The files remained intact and moving them back restored access.

From a fresh page:

1. Open Habits and Learning so their existing notes and `.skill` markers are established. Learning in this run also has two saved Digs.
2. Close the page.
3. Move the intact Habits folder to `skills/Life/morning-routine` and Learning to `skills/Work/workshop-learning`.
4. Open a fresh page and open each skill from the sidebar. Search for a distinctive phrase in either note.
5. Close the page, return both folders to the immediate `skills/` directory, and reopen to verify recovery.

**Actual:** both skills still exist in the sidebar, but both notes show a blank editor with no moved/missing message. Search no longer finds either note. Existing Dig records remain in the moved Learning folder; the folder resolver used by Dig cannot discover that location either. This run did not start a new Dig or write into the blank notes, so no claim is made that it overwrote their contents.

**Expected:** follow the intact marker within the skill tree, or explicitly say that the folder cannot be found and where to return it. A previously populated note must not look like a new empty one without explanation.

**Evidence:** [Habits blank](d3-nested-habits-empty.png), [Learning blank](d3-nested-learning-empty.png), [search has no note hits](d3-nested-search-missing.png), [intact moved notes and Dig records](audit-d3-before.json), [restored writing](d4-habits-after-copy-deletion.png).

**Suspected code:** `packages/core/src/skill-path.ts:24–25` inspects only immediate child directories. `skillDir()` at lines 49–52 falls back to the missing original path; the notes layer treats that as an empty note. `packages/core/src/digs.ts:50` uses the same resolver.

**Suggested fix:** search for `.skill` within the permitted skill tree, without following paths outside the library. If nested folders deliberately remain unsupported, preserve the known-missing state and show a precise recovery message instead of a blank editor.

## UX misses

### Dig's long waits show a mole but do not say what is happening

**S3 · Mac · 2/2 live AI phases, across Days 1 and 2.** Questions took **109,821 ms** after Done; checking the answer took **70,485 ms** after Answer. During the wait, the sheet showed its goal and a thinking mole, with no visible operation label, elapsed/long-wait explanation or indication that the saved work was safe to leave. The status has an accessible label, **The mole is reading**, but no visible words. This is not a claim that nothing animates or that Ore caused the AI service latency.

I expected to know whether the explanation was being saved, read or checked, and whether closing would keep it. Use a visible status such as “Reading your explanation…” / “Checking your answer…” and the existing long-wait wording. `apps/desktop/src/Dig.tsx:214–217` renders only the mole for both phases. [Wait screenshot](d1-dig-wait.png), [answer restored next day](d2-dig-resumed.png), [feedback](d2-dig-feedback.png).

Two narrower observations stay in the log, not additional confirmed findings:

- The first Dig, with only one Key point, ended with the goal and Done but no result. I read the code to learn that fewer than two ideas skips checking. Observed once; the false “Didn't come” result from F1042 did **not** recur.
- Source folders nested below `items/2026/workshop/` disappear from ordinary discovery, while their standalone exercises remain. The retrieval source vanished from its skill and To read. This is outside the fixed depth documented in `docs/SPEC.md`, so I do not claim arbitrary nested source layout is supported. The app gives no explanation of this boundary; consider detecting misplaced `doc.md` files and naming the required location. Moving between the immediate year folders worked. `items.ts:292–298` fixes discovery to two levels.

## Known rows seen come back

- **F176:** two copied source folders with their ID suffixes removed cannot open, although they list once. Two independent sources; finding 1.
- **F1080:** the direct rename path passes, but its earlier nested-move variant still makes notes blank. Two independent skill notes; finding 3.
- **F1167 held in the tested case:** an unfinished Dig answer survived closing the page, renaming the skill folder, and reopening the next morning. The typed answer was restored and then saved into `digs.json` with the completed Dig. This run had one follow-up; two-follow-up submission order was not retested.
- **F1163 held:** source and skill exercise sheets opened, and a question edited on Day 1 still had the new wording on Day 4.

## Saved days and endings

[Final file audit](audit-final.json) reads only canonical files. There are **four new rating events**: Again on Days 1–3 and Good on Day 4. The seed's existing rating has no `elapsed_ms` and is excluded. All four associated end receipts contain exactly one review; the first three have zero kept, the fourth has one kept and +12 days. Day 4's [settled end screen](d4-end.png) matches. Days 2 and 3 show `<1 min` and `1 missed`; Day 1's screenshot caught the early animation, so its settled ring was not visually certified.

| Day | Rated exercise | Review credit | Saved next due, Pacific | End receipt |
|---|---|---:|---|---|
| Dec 1 | One-week testing advantage · Again | 19.711 s | Dec 2, 08:01:05 | 1 reviewed, 0 kept |
| Dec 2 | Hypercorrection · Again | 7.488 s | Dec 3, 08:00:25 | 1 reviewed, 0 kept |
| Dec 3 | One-week testing advantage · Again | 8.328 s | Dec 4, 08:00:09 | 1 reviewed, 0 kept |
| Dec 4 | Five workflow patterns · Good | 50.140 s | Dec 14, 08:00:58 | 1 reviewed, 1 kept, +12 days |

Total recorded review time: **85.667 seconds**. Credit is active exercise time, paused while away or reading and capped at three minutes per rating (`review-session.ts:435–462`, `:697`); none reached the cap. Inspection and locator troubleshooting while Review remained open contribute to these figures, especially Day 4. They are saved credit, not a measurement of uninterrupted human recall.

The Day 1 miss was not due yet at Day 2's 08:00 start and was shown on Day 3, consistent with its file. The new mornings showed zero progress before that day's rating. No observed due-date discrepancy; full queue ordering and the new-exercise cap were not independently certified. A final deletion probe revealed an unrated draft and left without rating; it added no review credit. Separate fresh-page visits began at the prescribed morning time; later same-day probes advanced to 08:10/08:15/08:20/08:25 before interactions. Dates only advanced across the four study days; no `clock.install` was used.

## Where the minutes went

Measured portions only; waiting overlaps the work that caused it. Reading, typing, folder handling and inspection were not continuously timed, so their minutes are not invented.

| Day | Review | Reading / writing | Adding | Waiting | Lost / repeated work |
|---|---:|---|---|---:|---|
| 1 | 0.329 min credited | Retrieval article, Key point, two skill notes, Dig | No source import; one Key point and exercise wording edit | Dig 1.830 min; review start 0.840 s | One unexplained empty Dig result; no confirmed lost writing |
| 2 | 0.125 min credited | Renamed notes, links, resumed Dig | None | Dig feedback 1.175 min | Two search results failed to open; needed sidebar route |
| 3 | 0.139 min credited | Notes after nested move and copies | Two note additions | No long measured app wait | Two blank skill notes; two source readers blocked; required filesystem recovery |
| 4 | 0.836 min credited | Recovered notes, exercise sheets, moved source | One note sentence | Fact check 41 ms; note retry 54 ms | Simulated failed save recovered; no confirmed content loss |

## Felt slow

All measured action intervals, slowest first: [felt-slow.md](felt-slow.md). The dominant waits were **109.821 s** for Dig questions and **70.485 s** for Dig feedback. Both showed the thinking mole, but no visible explanation. Other measured actions were under one second. Palette closure and optimistic edit rendering are explicitly distinguished from successful destination opening or disk-save completion. Startup shell visibility timings are not presented as full-load latency.

## What passed

- Direct Finder skill-folder renames retained both notes and their `.skill` IDs; app renames before and after Finder renames preserved that identity.
- The unfinished Dig draft survived next-day reopening after its folder rename; the final answer and AI provenance remained in the renamed folder.
- Direct source-folder renames preserved article text, highlights, notes and exercise identity.
- The Story Spine moved from `items/2026/` to `items/2025/` and reopened after its duplicate was removed.
- Renamed-folder skill/source note links and visible backlinks still opened correctly through their normal note surfaces.
- Source exercise sheet held three questions; Workshop Learning's sheet held those plus the FSRS question. The edit persisted across days and filesystem operations.
- Skill copies did not add sidebar duplicates; both Day 3 note edits went into the original folders in this run and survived deleting the copies. No portable canonical-copy-selection guarantee is inferred.
- A stray text file and `.DS_Store` caused no visible extra rows or failure.
- Full-disk note failure stated what failed, retained the draft, and Try again saved it after the hook cleared.
- An intentionally deleted source disappeared from source search; its surviving exercise said **Its source is no longer in the library** and Review remained usable. [Evidence](d4-deleted-source-review.png).
- All deliberately deleted original folders were restored; the final note link reopened its source. One context, at most two pages; all owned pages/context closed. Supplied browsers and servers were left running.
