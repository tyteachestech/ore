# Organizer2 — four days of skills and lists

Used the assigned Mac release build and independent iPhone library over **December 1–4, 2026**, advancing forward with `setSystemTime` before each daily reload. Organized a 238-source library: created, renamed, colored, moved, reordered, archived and deleted skills/collections; filed two sources together, moved one between skills, changed individual/bulk importance, pinned/unpinned, archived/restored, combined filters, and used Mac ⌘K including Tab on a source result. Repeated supported operations with Undo/Redo and checked persistence. **One S2 regression reproduced twice.** These were compressed organization visits, not four complete learning sessions: no reviews, Finish, tutor, import, or AI grading requests were made; background enrichment remained enabled. Native iPhone keyboard/shake, sync, diagram editing, exhaustive due-queue/new-exercise-limit checks, and continuous first-feedback timing were not covered. No repo files were edited; output is confined to this folder. [Friction log](log.md), [file reconciliation](reconciliation.json), [timings](felt-slow.md).

## Findings

### 1. F1033 recurrence: Undo on an earlier skill move also reverses a later skill move

**S2 · Mac · 2/2**, including a fresh reload before the second attempt. This loses a later organizational edit while leaving a toast that says it still stands. No source body or exercise was deleted.

1. From a fresh page, have two skills in one collection. This run used **Workshop Design** and **Distributed Systems** in **Studio** (the renamed seed collection Craft).
2. Open Workshop Design’s sidebar actions → Move to → **Life**.
3. Open Distributed Systems’ actions → Move to → **Ty Teaches Tech**.
4. Hover the toast stack to expose both confirmations. Press **Undo on the older Workshop Design toast**.
5. Inspect the sidebar and `skills.yaml`.

**Actual:** both skills return to Studio. The newer toast still says “Moved ‘Distributed Systems’ to Ty Teaches Tech.” Its saved collection is Studio. **Expected:** only Workshop Design returns to Studio; Distributed Systems remains in Ty Teaches Tech. Chronological Undo/Redo passed elsewhere; this failure concerns the older toast’s own Undo.

**Evidence:** [first result](d3-older-move-undo-1.png), [second before](d3-older-move-before-2.png), [second result](d3-older-move-undo-2.png), [saved layout before](d3-move-before.yaml), [saved layout after](d3-move-after.yaml), [repeat script](repro-move.cjs). The second Undo reached its observed UI result in **100 ms**; the saved file was checked separately after settling. Recovery time was not measured.

**Suspect:** `apps/desktop/src/list-actions.ts:280–307`. `arrange()` retains/restores a whole layout; `renamed()` preserves later collection *names*, but not later skill *moves*. This is the same whole-layout inverse behind F1033, reached through a later move instead of the later rename in its existing guard. The original rename-only case is not claimed to have returned.

**Suggested fix:** represent a skill move’s inverse as that skill’s prior collection and position, applied to the current layout. Preserve later moves of other skills; add an older-toast test with two successful moves before Undo.

## UX misses

### A redundant skill cannot be deleted on the iPhone

**Where:** drawer → hold a skill → its menu, then Edit skill. Checked on **Workshop Design and Learning, 2/2**. Both menus offer Archive; both editors omit Delete, although the Mac supplies it. A mistakenly created or redundant skill must be kept/archived until the learner returns to the Mac. [Menu](phone-d4-learning-menu.png), [editor](phone-d4-learning-editor.png).

**Expected/change:** the same deliberate, undoable delete flow as the Mac, including treatment of exclusively filed sources. `phone/PhoneApp.tsx:1014–1022` supplies no delete callback to the shared skill menu, and `:1529–1536` supplies no `onDelete` to `SkillEditor`. This was already mentioned as an untested capability limit in round 9 historian, so it is **not counted as a new bug**; this run supplies direct evidence and the learner cost.

### Earlier-reported organization friction still encountered

- **Mac successful bulk filing clears the pick.** Filing a pair and then prioritizing it required two more modified clicks. Phone filing retained it. This repeats earlier organizer/searcher reports; no new row requested.
- **List search preserves list order.** “worked examples” put the exact title well below long titles containing “with examples” and “worked case.” Finding the intended source required scanning. Keep the existing ordering decision visible, or offer relevance ordering if that decision changes. This was an observation, not a twice-reproduced bug.
- **Keyboard routes have boundaries.** Mac ⌘K supplies open-skill actions and Tab on a source supplies filing, importance, pinning and archive actions. Collections’ rename/reorder/delete remain in sidebar menus; bulk commands do not follow selections under D178. Phone Search can create skills, but did not expose the Mac source-action stack in this run. Skill merge was not found. These established limits were not manufactured through direct library edits.

The log corrects two premature observations: phone New skill **does** appear when search settles, and Home’s briefly old metrics updated after its asynchronous read. Neither is a finding.

## Known rows seen come back

- **F1033:** later skill movement is overwritten by an older move’s Undo, as detailed above, 2/2.
- No other known row was confirmed as regressed. F1111’s failed-batch selection recovery, F1127’s Restore source palette wording, F1141’s phone selection retention, and F1142’s drawer Undo placement held in the tested paths.

## Saved files, dates and counts

Daily Mac summaries: [Day 1](audit-d1.json), [Day 2](audit-d2.json), [Day 3](audit-d3.json), [Day 4](audit-d4.json). Phone skill snapshots: [Day 1](phone-audit-d1.json), [Day 2](phone-audit-d2.json), [Day 3](phone-audit-d3.json), [Day 4](phone-audit-d4.json). Phone source checks use IndexedDB changes over its independent seed, not an assumption that the seed directory changes.

| Day | Mac sources / archived | Mac exercise files | Organization checkpoint |
|---|---:|---:|---|
| Dec 1 | 238 / 25 | 290 | Workshop Design, teal, in Craft; two sources and their two exercises filed there |
| Dec 2 | 238 / 26 | 295 | Craft renamed Studio and moved up; pair archived, incubation restored; phone pair archived |
| Dec 3 | 238 / 26 | 295 | Older-toast regression twice; skill deletion/Undo; Research Methods created; phone pair restored and Workshop moved into Research Lab |
| Dec 4 | 238 / 25 | 301 | Remaining Mac source restored; incubation moved to Research Craft, Normal and unpinned; phone pair retains Workshop, Focus and pins |

- **All 238 original source bodies match the independent seed.** No source-body changes were found.
- Final active/archived counts are **213/25 on both devices**. Different skill assignments at the end are intentional independent journeys.
- Mac’s combined Article + Lena Fischer + To read filter shows **7**, matching frontmatter. Phone’s Article + Lena Fischer + Workshop filter shows **1**, also matching saved metadata.
- Final Mac Home solid-memory counts match the latest saved review states for **all 16 shown skills**. This cross-check counts non-retired exercises with stability ≥21 days; it is not an independent FSRS replay or proof of every “nearly cut” prediction.
- No ratings were written on any of the four test dates. Home showed **0 of 10 min**. There were no end screens to reconcile, and no review due dates were changed by a learner rating. Skill/source priority changes were saved as metadata; no claim of exhaustive queue-order validation is made.
- Exercise counts increased while the supplied real background enrichment ran. No source was added by this tester. The daily files record the counts observed, rather than attributing that growth to organization.
- Sidebar membership and the touched skills’ source lists were checked throughout. The complete numeric Home cross-check was performed at the end; every skill’s daily statistics were **not** independently recomputed.

## What passed

- Mac skill creation, rename, color, collection assignment and their Undo/Redo persisted.
- Mac within-collection drag changed the order; Undo restored exact YAML and Redo restored the reordered YAML.
- Collection creation with its first skill, rename, reorder, and phone collection delete/Undo worked.
- Duplicate collection names were refused in place with “Life is taken.”
- Phone create/rename/color/move/reorder and palette creation persisted across reloads.
- Mac skill deletion preserved sources and Undo restored their exercise/skill memberships.
- Mac skill archive and Undo/Redo worked.
- Two-source filing, importance and pinning worked on both platforms; source archive/restore and Undo/Redo preserved source text.
- Mac ⌘K → Tab on incubation filed it under Research Craft, removed Workshop, changed importance and unpinned it, with Undo/Redo.
- An injected bulk archive refusal displayed its reason in **324 ms**, restored **both picks**, and allowed direct successful retry.
- Phone’s post-filing selection and collection deletion’s reachable Undo passed.
- Skill, kind and author filters combined correctly; searches and archive restoration remained usable.
- No newly confirmed silent wait over one second or crash occurred in these organizing paths.

## Where the minutes went

These are **measured components**, not invented ten-minute sessions. Total organization dwell, reading dwell and recovery were not continuously timed. Raw Undo/Redo samples include an intentional 450 ms observation pause each and must not be called product latency.

| Day | Review | Reading | Adding / organizing | Recorded action intervals | Waiting / lost |
|---|---:|---|---|---:|---|
| 1 | 0 | Not timed | Skill setup, two-source filing/priority/pins; no source import | 11.005 s, including 8.100 s deliberate pauses | Extra Mac reselection; duration unmeasured |
| 2 | 0 | Not timed | Collections, archive/restore, phone bulk parity | 10.961 s, including 9.900 s deliberate pauses | No confirmed loss; duplicate-name 11 ms sample is not a completion measurement |
| 3 | 0 | Not timed | Two moves, older Undo, skill deletion/recovery, new collection | 5.690 s, including 5.400 s deliberate pauses | Two later moves overwritten; recovery not timed |
| 4 | 0 | Not timed | Failure/retry, source move, filters, reorder and final checks | 10.642 s, including 9.900 s deliberate pauses | Phone deletion requires Mac; first-feedback gaps not continuously sampled |

## Felt slow

[Every recorded interval, slowest first](felt-slow.md), with its observation basis. Excluding the deliberate Undo/Redo pauses and invalid duplicate-name endpoint, the ordinary captured completion samples were: initial Mac Home **393 ms**, failed bulk archive feedback **324 ms**, skill rename **314 ms**, skill creation **301 ms**, phone creation **175 ms**, older-toast Undo **100 ms**, and optimistic two-source filing **39 ms**. These include automation overhead and do not prove the first visible response took that long. Locator mistakes, transport delays, long-press thresholds and screenshot settling are tester overhead, not app findings.

## Cleanup and limits

Owned pages and contexts closed; shared services left running. Mac uses 1280×800 and phone 390×844, screenshots at 2×. One context and at most two pages at a time; the combined phase enabled touch/mobile on that context, and the final Mac drag used a fresh desktop-only context. Phone holds used the repository’s synthetic touch-event pattern; real native gesture delivery was not certified. All files written by this tester are in this folder. No commit, push, product fix, shared findings-row edit, installed app access, or live-library mutation was performed.
