# Pocket4 — three phone days outside review

I used one retained iPhone-build page in WebKit at 390×844, 2×, dark mode across **December 1–3, 2026**, moving time forward with `setSystemTime` before reloads. Covered a skill and its note; paragraph, bold, list, toggle and internal link; Dig and Forge drafts and saved writing; source pin/move/filing/archive, bulk actions and Undo; search; Feed Follow/Later/preview/unfollow; and every visible phone Settings row. **Three repeated findings**, with no lost saved learning note or recorded rating. This was a compressed writing/organizing journey, not three full review sessions. Native keyboard, notch/home bar, OS background/lock, native gestures, notification delivery and haptics could not be certified in this browser. Diagram creation was not exposed in the phone block menu, and no existing drawing was encountered. [Friction log](log.md) · [All measured intervals](felt-slow.md).

## Findings

### 1. An interrupted daily-plan edit disappears on reload

**S1 — iPhone — unsaved text loss under this run's severity definition.** The loss is limited to the short unfinished Settings cue; saved settings and learning notes remained intact.

1. From a fresh page, open the menu → Settings.
2. In **When you review**, type `walking the dog`. Keep the field focused; do not press Return or tap another control.
3. Background/return, then reload. The run used a temporary blank browser page as the background proxy.
4. Inspect the field. Repeat with `after my morning walk`, reloading while it is still focused.

**Actual:** the field returns to its previous saved value, empty in both trials. The words were only in component state. The second screenshot shows the placeholder `my morning coffee`, not a saved replacement. **Expected:** retain the unfinished value and restore it when Settings reopens, as Add, Follow, note, Dig and Forge drafts do. Return should commit it; an explicit cancel may discard it.

**Reproduction:** **2/2** on Day 2, with 15- and 21-character values. A subsequent `walking the dog` committed with Return survived reload, isolating the failure to an interrupted draft. No injected write failure was used.

**Evidence:** [before](d2-plan-before.png), [after](d2-plan-lost.png), [saved control case](day2-audit.json). The first trial was logged from the live field; the second has before/after screenshots.

**Suspected code:** `apps/desktop/src/Settings.tsx:578` initializes `PlanField` from the saved plan; `:580–587` retains editing state only in React refs/state; `:616–626` changes that state on typing and saves on blur only when the document has focus. The phone uses this shared field. This is a persistence gap beside F276/F307/F1003, not a reproduced failure of their save-error, click-away or overlapping-save fixes.

**Suggested fix:** keep this field's unsaved text in the existing retained-draft store, clearing it after a successful save or explicit cancel. Restore it without overwriting a newer saved plan silently.

### 2. A note's toggle arrow requires a precision tap

**S3 — iPhone — frequent note control is substantially smaller than 44×44 pt.** A near-center thumb tap entered the editor instead of opening or closing the material.

1. From a fresh page, open Learning → Your note.
2. Type `/`, choose **Toggle**, enter a summary and body text. Leave the editor's keyboard mode.
3. Tap approximately **15 pt below the center** of the small disclosure arrow. This is within a 44 pt target centered on the arrow.
4. Tap the arrow's exact center, reload the note, and repeat the near-center/center comparison.

**Actual:** the off-center tap does not change the toggle. The center tap does. The rendered button measured **14.30×18.20 pt**; all four sampled points 21 pt from its center fell outside its hit area. The second off-center attempt still had unchanged state after **164 ms**, including a deliberate 150 ms observation window. **Expected:** the arrow should answer over at least 44×44 pt while preserving editing in the summary beside it.

**Reproduction:** **2/2 missed off-center taps**, the second after reload; both center-tap controls worked. The note content and bold formatting survived reload. This build's font scaling affects the exact dimensions, but the CSS sets the target to only 1.1×1.4 em and provides no phone hit-area expansion.

**Evidence:** [missed tap](d3-toggle-missed.png), [successful center tap](d3-toggle-collapsed.png), [repeat after reload](d3-toggle-repeat.png), [control measurements](controls.jsonl).

**Suspected code:** `apps/desktop/src/styles.css:1559` sizes `.toggle-caret`; `apps/desktop/src/editor/NoteEditor.tsx:1349–1356` gives that button the collapse handler. The broad control checker excludes controls inside `.ProseMirror` as running text (`apps/desktop/e2e/controls.ts:149`), which appears to leave this actual button outside its size check. F349 concerns a to-do checkbox, not this toggle arrow.

**Suggested fix:** give the toggle caret a 44 pt effective touch area and enough separation from editable text and neighboring rows. Exempt ordinary text links from size checks, but include editor chrome such as this button.

### 3. Reload leaves the Forge and hides the retained draft behind extra steps

**S3 — iPhone.** Writing survives, but the app repeatedly loses the learner's active page.

1. From a fresh page, open Learning → Forge → **+**.
2. Type an “I'll” action and a “when” cue, then reload before Add.
3. Return through Forge → +. The draft is there. Add it, open the try, choose **I did it**, and type a reflection.
4. Reload again. Return through Forge → the try → I did it to recover the reflection.

**Actual:** both reloads open Learning's main skill page. The new-try draft needs **two taps** to recover; the reflection needs **three taps**. On Day 3, merely opening Forge and reloading again returned to Learning. **Expected:** return to the Forge or try page being used, with its retained writing visible or immediately available there.

**Reproduction:** **3/3 reloads** across Days 1 and 3, including an unsent try, a reflection, and the Forge list. The Day 3 reload reached the wrong destination in **567 ms**; this is loss of place, not a slow load. F1067's draft retention held.

**Evidence:** [reflection before](d1-forge-reflection-before.png), [return to Learning](d1-forge-return.png), [Day 3 before](d3-forge-before-reload.png), [Day 3 after](d3-forge-return.png), [saved reflection](day1-audit.json).

**Suspected code:** `apps/desktop/src/phone/PhoneApp.tsx:557` initializes `skillSub` to null; the saved-place object at `:609` omits it.

**Suggested fix:** include the active Forge/try location in the phone's saved place and restore it if the target still exists. Preserve the existing draft retention and use the skill page only when that destination is gone.

## UX misses

No additional twice-checked UX miss is filed beyond the findings. Search closed and dropped its query on one reload, requiring re-entry; that single observation remains in the log. Bulk selection exposed Mark done, Skills and Archive, but no bulk pin control; single-source pin/unpin was tested instead. No claim is made that bulk pin is a required existing feature.

## Known rows seen come back

**None confirmed.** F1001 held: Back from a source linked in the skill note returned directly to that open note. F1067 held for both Forge drafts and the Dig explanation. F982 held: Later remained reachable after unfollowing the last feed. F988 held for the feed's Today/Yesterday labels. F1008's pasted-query/Return path opened the skill note. The supplied exclusions were not refiled.

## Where the minutes went

Reading, composition and organizing wall time were **not separately metered**, so the table does not invent a full time budget. “Measured intervals” sums retained action-completion samples, including automation overhead; it is not all waiting or all elapsed time. Intentional background pauses, screenshot work and selector mistakes are excluded.

| Day | Review | Reading / writing | Adding / organizing | Measured intervals | Lost / repeated effort |
|---|---:|---|---|---:|---|
| 1 · Dec 1 | 0 | Skill note, source-link reading, Dig explanation, Forge reflection; duration unmetered | One original try and its cue | 1.108 s / 25 samples | 5 recovery taps across two Forge reloads |
| 2 · Dec 2 | 0 | Search found the saved Dig note | Source actions and bulk Undo; all Settings rows | 4.372 s / 43 samples | Two short plan drafts retyped; one search query re-entered |
| 3 · Dec 3 | 0 | Reopened note, bold edit, Feed preview | Follow, Later, unfollow; repeat checks | 3.531 s / 28 samples | Two precise replacement taps for the toggle; another Forge location reset |

### Saved-data reconciliation

- **Day 1:** [writing snapshot](day1-audit.json) contains the list, toggle, internal source link, `Dig, 2026-12-01` explanation, and the Forge reflection in its annotation history. The try and reflection timestamps fall on Dec 1 Pacific.
- **Day 2:** [snapshot](day2-audit.json) contains the same writing and the committed settings: 15 minutes, weekdays only, five new exercises, `walking the dog`, and reminder `08:30`. The unfinished cue values were not saved. Source action results were checked on screen/reload that day and reconciled against their final files on Day 3.
- **Day 3:** [selected-file summary](day3-summary.json) shows Building Effective Agents restored, unpinned, filed only under AI; Lecture 4 restored under Learning; the retained note including the bold edit; and the Later post retained with no subscriptions. The preview did not become a canonical source merely by being read.
- **No new rating or review-session files were written.** There are eight seed exercise Markdown files. Two draft files rewritten by organization are [byte-identical to their seeds](card-check.json) after the reversals. Their scheduling was not changed. No end screen was shown; new-exercise limits, daily review counts under load and FSRS progression were outside this assigned journey.
- Final [Today](d3-home-final.png) reads **0 of 15 min**, consistent with no review credit. The seed directory is read-only input; phone writes were inspected in IndexedDB, not mistaken for writes back to that directory.

## Felt slow

[Every retained interval, slowest first](felt-slow.md), with [raw samples](timings.jsonl). The slowest was the **567 ms Forge reload**; the slowest recorded tap completion was **431 ms opening Learning from the drawer**. Note-phrase search returned in **188 ms**. No twice-confirmed silent wait over one second occurred. These are completion timings, not proof that a press had no visual acknowledgement during its first 100 ms. The toggle miss is independently verified by its unchanged state.

## What passed

- Skill-note text, bold, list, toggle and internal link saved and reopened across days.
- Back from a linked source returned to the open skill note.
- Dig saved the retained explanation under the correct date without pretending to grade it on the AI-free phone.
- Forge retained an unsent try and reflection, then saved the reflected use.
- Pin/unpin, move/back, skill filing/removal, single archive/restore, and bulk move/filing/archive with Undo produced the expected final data.
- Search found words in the saved Dig explanation and Return opened its note.
- Follow retained its URL draft; Later and a feed preview survived reload.
- The Feed view sheet closed on a synthetic downward touch gesture; outside taps dismissed tested sheets.
- Removing the final feed left its saved Later post accessible.
- Every visible Settings row was exercised; committed values survived reload, and the disconnected iCloud message was accurate for this browser copy.
- No source, exercise or saved note loss was observed from the tested organization steps.

## Limits and cleanup

The RSS and article responses were original controlled fixtures at `pocket4.example.org`, intercepted by [feed.cjs](feed.cjs). They test the real phone Feed/import/UI, not public-site reliability. Ordinary controls used touch taps; long presses/swipes used synthetic touch events, and some early source actions used contextmenu dispatch. Neither certifies native gesture arbitration. Backgrounding was a second blank page brought forward and closed; it does not simulate OS suspension. The 390×500 keyboard stand-in was a viewport resize only, and the native keyboard/safe-area requirements remain unverified. Control samples checked visible hit areas; this is not an exhaustive certification of every control, scroll position or animation frame. Other small visual boxes were not promoted without ruling out expanded hit areas, ancestor actions and clipping.

No Mac page, simulator, server, watcher or extra browser was launched. The owned page/context were closed; shared services were left running. A first non-PTY driver lost stdin before learner actions; the retained run used the PTY driver. Scripts, logs, screenshots and this report were written only under `codex-out/pocket4/`. No product files, registry rows, seed files, installed app, Git commits or pushes were changed.
