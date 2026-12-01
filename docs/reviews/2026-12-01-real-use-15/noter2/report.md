# Noter2 — notes and diagrams, round 15

Used the supplied release Mac page in connected WebKit across December 1–3, 2026, then the separate iPhone page at 390×844 with touch; screenshots are 2×. Covered source and skill notes, unique and repeated toggle titles, rename/reload, independent folds in two sources, table row/column insertion and deletion with Undo/Redo, selected-word menu suppression, pasted source links versus fenced code, diagram Tab cues, two slow renames while typing, and a failed note save followed by reload recovery. **Two reproducible fold findings; no observed loss of note or diagram contents.** These were compressed note-focused visits, not three full ten-minute learning sessions. Skipped real AI grading/tutoring/enrichment, native OS menus and keyboard, native iOS, sync, missed days, daily-limit saturation, full goals/bonus laps, and phone diagram viewing: its separate seed has no drawings. Recreated the same text notes through the phone UI; did not copy Mac files into its library. Checkout: `1f9e9058092b2f8490e5689bf1370565645a9d29`. [Chronological log](log.md).

## Findings

### 1. F1154 returns in skill notes: reopening unfolds everything

**S2 · Mac and iPhone · Mac 3/3, iPhone 2/2.**

The saved source note remembers what I folded. The skill note does not, even with unique titles. Returning to my routine means folding it down again; two corrective presses in the tested note, each return.

1. From a fresh page, open **Learning → Your note**.
2. Add two toggles with distinct names, such as **Recall without looking** and **Check afterwards**, and put a sentence inside each. The tested Learning note also contains two Example toggles, but duplicates are not necessary for this failure.
3. Close **Check afterwards** and another toggle. Wait for the note to save.
4. Reload, then return to Learning’s note if it is not already open. On Mac, leaving for Home and returning also reproduces it.
5. Close the same toggles and repeat.

**Actual:** all toggles are open. **Expected:** each skill note retains its own folds on that device, just like a source note. Mac reproduced on Day 2 by reload and navigation, then again from a fresh browser context on Day 3. Phone reproduced on two reloads of the same continuing page. The note bodies stayed intact in Markdown / phone IndexedDB.

**Screenshots:** [Mac folded](d2-duplicate-fold-before.png), [Mac reopened](d2-duplicate-fold-after.png), [Mac navigation repeat](d2-skill-fold-repeat.png), [fresh-context before](d3-fresh-skill-before.png), [fresh-context after](d3-fresh-skill-after.png); [phone before](phone-skill-before.png), [phone after](phone-skill-after.png), [phone repeat](phone-skill-repeat.png). All paths are relative to `codex-out/noter2/`.

**Suspected code:** `apps/desktop/src/SkillPage.tsx:276` and `apps/desktop/src/phone/PhoneApp.tsx:429` render `NoteBody` without `place`. `apps/desktop/src/editor/NoteEditor.tsx:311` only installs fold persistence when `place` exists. The observed localStorage held the source’s fold entry and no skill entry.

**Suggested fix:** pass a stable `skill:<id>` place through both skill-note surfaces. Guard closing a uniquely named toggle, leaving/reloading, and returning on both devices; include a source with the same toggle title to verify isolation.

### 2. Two toggles with the same title restore the wrong fold

**S3 · Mac and iPhone · Mac 2/2 across Days 2–3; iPhone 2/2 reloads.**

Two ordinary **Example** toggles under separate headings are enough. On return, the example I was using is hidden and the one I put away is expanded. Repair takes two presses.

1. From a fresh page, open **The Testing Effect: Why Retrieval Beats Rereading → Source note** (phone: **Note**).
2. Under a **Teaching** heading, add an **Example** toggle containing “Explain spacing to a colleague.” Under **Building**, add another **Example** containing “Rebuild an agent from memory.”
3. Leave the first Example open and close only the second. Wait for saving.
4. Reload and reopen the note.
5. Open the first and close the second again. Reload again.

**Actual:** the first Example becomes closed; the second becomes open. **Expected:** remember which occurrence was closed, including open occurrences before it. A unique **Recall without looking** toggle kept its correct fold throughout. On phone, simply switching **Source → Note** without unloading the reader preserved the mounted editor and did **not** reproduce (0/1); reload did (2/2).

**Screenshots:** [Mac before](d2-source-duplicate-before.png), [Mac after](d2-source-duplicate-after.png), [next-day repeat](d3-source-duplicate-after.png); [phone before](phone-source-before.png), [phone after reload](phone-source-reload.png), [phone repeat](phone-source-repeat.png).

**Suspected code:** `apps/desktop/src/editor/folds.ts:15` matches saved titles against the first matching toggle; `:22` stores only the titles of closed toggles. It cannot distinguish the second Example from the first when only one is closed. The comment promises occurrence handling, but the stored representation loses that information.

**Suggested fix:** identify each toggle by title plus its occurrence among all toggles, or another stable per-note identity. Preserve the existing rename behavior and test a closed second duplicate with an open first duplicate.

## UX misses

The two fold failures above are the observed everyday UX cost: the same control behaves differently in skill and source notes, and repeated labels make the learner’s reading layout unreliable. Expected behavior is to return to the outline as left; fix persistence rather than adding instructions about which titles or note types work. No additional independent UX miss was confirmed. The new table menu and diagram link-label cue reduced the previous need to hunt or read code; the code reads in this run were for diagnosis and harness setup, not needed to understand those controls.

## Known rows seen again

- **F1154:** skill-note persistence remains broken on both devices. The duplicate-title source case is a neighboring gap in the same change, with a different cause.
- **F1147 held:** two renames with `window.__ORE_SLOW = { diagram: 1500 }` completed while a label was active; focus stayed in `.draw-text`, and “Try again tomorrow” remained complete.
- **F1153 held:** prose `[[Building Effective Agents]]` became a source link, while the fenced code example kept its brackets, on both devices.
- **F1155 held:** right-click row/column operations and their Undo/Redo worked. With the word **When** actually selected, the custom menu stayed absent. Native macOS menu contents were not accessible in this remote browser.
- **F1157 held:** Tab on a box showed **Link label, ↵ to skip**, followed by **Idea** for the new box; the cue was readable in the screenshot.

## Saved files and daily accounting

[Day 1 audit](day1-audit.json), [Day 2 audit](day2-audit.json), [Day 3 audit](day3-audit.json), and [phone note audit](phone-audit.json) are compact read-only checks. Phone changes were verified in its IndexedDB, not its unchanged seed directory.

| Local day | Saved rating | Credited review | Saved next due, Pacific | End receipt / screen |
| --- | --- | ---: | --- | --- |
| Dec 1 | Again, one-week testing advantage | 21.014 s | Dec 2, 08:00:53.268 | 1 reviewed, 0 kept; `<1 min` ring |
| Dec 2 | Again, hypercorrection | 7.709 s | Dec 3, 08:00:30.315 | 1 reviewed, 0 kept; `<1 min`, 1 missed |
| Dec 3 | Again, hypercorrection | 0.286 s | Dec 4, 08:00:50.189 | 1 reviewed, 0 kept; `<1 min`, 1 missed |

Total saved review time is **29.009 seconds**. Day 3’s fast reveal/rate is a persistence check, not evidence of meaningful learning time. The December 1 seed already contains a later-morning rating with no `elapsed_ms`; it is excluded from this run’s totals. Each next morning showed zero credited minutes. At Day 2’s first exercise the Day 1 item was not due until 08:00:53; Day 3’s hypercorrection item was due by its 08:00:49 session start. No inconsistent due date was observed, but this does not certify full queue ordering or the daily new-exercise limit.

The end screenshots are [Day 1](d1-end.png), [Day 2](d2-end.png), [Day 3](d3-end.png). Day 1 caught the cart entrance and Day 3 caught the message typing; their ring values are visible, but their completed animation/message is not asserted. Review credit is active exercise time, paused when away or reading a source (`apps/desktop/src/review-session.ts:431`), capped at three minutes per rating (`packages/core/src/study.ts:142`). None reached the cap. Note work added no extra reviews.

The diagram’s note link and file agreed after each day: `retrieval-loop.excalidraw`, then `retrieval-loop-revised.excalidraw`, then `retrieval-loop-final.excalidraw`. Day 1 retained Recall, Check and then; Days 2–3 retained the complete extra label. No orphaned rename or partial label was observed. After injected `notes` failure, the message said **Notes not saved** with **Try again**; reload recovered the sentence and the subsequent canonical file contained it. Both toggle bodies remain intact; folds are device preferences, not Markdown deletions.

## What passed

- Unique source-note folds survived reload, next-day reopening and renaming a closed toggle.
- Two separate source notes with the same titles retained opposite folds independently; [final check](d3-second-source-confirmed.png).
- Insert row below, insert column right, delete row and delete column each restored the exact preceding cell matrix on ⌘Z and the changed matrix on ⇧⌘Z.
- Selecting an actual table word suppressed the custom table menu; no claim about the OS menu itself.
- Pasted source titles resolved in prose and remained literal in fenced code, Mac and phone.
- Diagram Tab cues correctly distinguished the arrow label from the new box’s label.
- Slow diagram rename preserved typing focus twice, with complete text and a valid renamed file link.
- Failed note writing showed a recovery action and survived reload without losing the draft.
- All three review events and session endings were saved on their intended days.

## Where the minutes went

Reading/composing time was not continuously metered. It would be misleading to call tool inspection gaps human learning time. Completed action durations below overlap reading/adding and are **not** a measurement of idle time.

| Day | Review | Reading / writing | Adding | Measured action time | Lost / repeated work |
| --- | ---: | --- | --- | ---: | --- |
| 1 | 0.350 min | Retrieval source, note, table, diagram; unmetered | One diagram and note blocks; no source import | 2.171 s | No product-caused loss; initial caret placement was a harness error and was undone |
| 2 | 0.128 min | Rename, routine in skill note, duplicate examples; unmetered | Skill-note content; no source import | 1.306 s | 4 corrective fold presses observed; duration unmetered |
| 3 | 0.005 min | Reopen/revise, failed-save recovery, two-source isolation, phone notes; unmetered | Second source note and phone copies through UI; no import | 2.025 s | 4 corrective phone fold presses observed; duration unmetered; fresh-context skill recheck also failed |

## Felt slow

Every retained `performance.now()` action measurement, slowest first, is below and in [timings.jsonl](timings.jsonl). These measure action-to-condition completion, sometimes including Playwright’s click settling; they do not establish the time of the first visual response. No silent wait over one second or unacknowledged press over 100 ms was established. The initial phone load is the sole measured completion over one second. The 1,500 ms diagram hooks and explicit observation delays are deliberate tests, not natural performance measurements.

| Day | Action | ms |
| --- | --- | ---: |
| 3 | Phone initial open | 1307 |
| 2 | Diagram Done after slow rename | 840 |
| 1 | Reload and reopen source note | 632 |
| 3 | Phone reload note | 632 |
| 2 | Reopen skill note | 466 |
| 1 | Mac initial open | 414 |
| 1 | Table insert column right | 268 |
| 1 | Table delete row | 258 |
| 1 | Open retrieval source | 252 |
| 1 | Table delete column | 249 |
| 1 | Table insert row below | 56 |
| 3 | Phone open note | 49 |
| 1 | Open review picker | 42 |
| 3 | Diagram Done after slow rename | 37 |

## Boundaries and execution caveats

Only `codex-out/noter2/` was written directly. Library mutations went through the app. No repository source, findings registry, installed app, live library, other tester’s folder/port, server, watcher, Git commit or push was touched. Only one browser context was alive at a time; all owned pages/contexts and the bounded driver closed successfully. Git status remained clean. Driver snippets are CommonJS `.cjs` files; `driver.cjs` is the node entry point, and snippets are evaluated inside its connected session.

Selector mistakes, hitting an empty table cell instead of a word, an overlong terminal command, and failing to anticipate the legitimate **Did you try it?** review check-in were harness errors, excluded from findings/timings. The first second-source screenshot was taken before its editor loaded; the later fresh-context check explicitly waited and confirmed isolation. Native clipboard delivery was simulated with a `ClipboardEvent` carrying text, as the repository’s existing journeys do; it exercises the paste handler but not system clipboard integration.
