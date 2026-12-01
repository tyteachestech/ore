# Thumbs — five iPhone writing and collecting days

Used the supplied iPhone endpoint in connected WebKit at 390×844, touch, mobile, dark, 2× screenshots, on December 1–5, 2026, starting each day at 08:00 Pacific. One retained context, one page per day; dates only advanced, with a same-day move to 08:15 on Day 5. Covered pasted text, file imports, duplicate capture, failed links, add Undo, long source and skill notes, rich/plain paste, headings/lists/checklists/toggle/callout, `[[` links, failed-save recovery, highlights across paragraphs and a folded note, Key point/note edits, Collected, source/skill organising, existing-exercise editing/retire/Undo, and two short rated sessions. **One repeated S3 finding; no observed lost writing or wrong saved rating.** This was a compressed writing-focused simulation, not five full daily review sessions. Native keyboard, selection handles, notch/home indicator, native Back/undo gestures, successful native networking, sync and AI could not be certified in this browser. A manual prose-exercise creation control was not available. [Friction log](log.md) · [Timings](felt-slow.md) · [File audit](audit.json).

## Findings

### 1. A source with no exercises says only that none are due

**S3 · iPhone · reproduced 2/2 on different days.** After collecting and marking a passage, the learner cannot tell whether exercises exist for later or whether the Mac still needs to create them. The message offers no next step. This cost two unsuccessful review visits and inspection of the implementation to resolve the ambiguity.

1. From a fresh phone page, open Add and paste a short titled source, such as the **Thumbs field notebook** text retained in `d1-files.json`.
2. Open the source, highlight its first two paragraphs, and mark the passage as a Key point. The phone has no AI and creates no exercise file.
3. Open **Source actions → Review this source**.
4. Observe **“Nothing from this source is due right now.”** The first tap completed in **191 ms**; it returned to the source without an exercise.
5. Finish the source, write a recall, Continue → Done. Finish correctly says the Mac drafts exercises.
6. Advance one day, reload, and open the source’s long-press menu in Sources → **Review this source**. The same message appears, **120 ms** to the message. During this journey the source was renamed **Retrieval field notebook**.

**Expected:** distinguish “no exercises have been created” from “existing exercises are scheduled later,” and say that this phone-created source needs the Mac’s drafting step. **Actual:** both cases use the due-date message. The finished source still has zero exercises on Days 4 and 5; waiting alone in this phone-only run cannot fill that gap.

**Evidence:** [first message](d3-no-exercises.png), [next-day repeat](d4-no-exercises-repeat.png), [correct handoff message at Finish](d3-done-ai-message.png), `d3-finished.json`, `d4-files.json`, `audit.json` (`notebook_exercises: 0` on all five days).

**Suspected code:** `apps/desktop/src/review-session.ts:74` returns the generic message whenever a source is specified and `isDrafting(source)` is false. It never checks whether the source has any exercises. Related to **F734**, but not a recurrence of its fixed case: F734 covers a Mac draft currently running; here no phone draft runs. The intentional no-AI boundary itself is not reported as a bug.

## Known rows seen come back

None confirmed. F999/F1013’s note-save recovery held: Try again saved the first failed draft, and a reload retained and saved a second. No claim of a new F16 late-Undo problem: several tester-side delays let toasts expire, and keyboard Undo worked afterward. The browser keyboard/rotation/dynamic-type limitations match the earlier phone reports and are not refiled. The latest findings file had already marked F1009, F1021 and F1025 fixed in #647; none was refiled from the prompt’s older status.

## What passed

- Pasted Markdown opened as a source with the full beginning, middle, ending and headings.
- Markdown and EPUB files imported; duplicate Markdown said **Already here** and retained one source.
- Add Undo archived the temporary source and removed it from active sources; its original remained recoverable.
- Invalid and ordinary web links showed a connection error and the Mac fallback; no error page was imported as learning material.
- Source note saved headings, checkboxes, bullets, a toggle, a callout, strong/emphasis text, twenty long reflection paragraphs and an internal link; later-day reopening retained them.
- Skill creation and its note/internal link saved; the note remained under the same skill ID after rename and collection move.
- The `[[` picker inserted source links with the 390×500 keyboard stand-in; caret and toolbar remained visible in the checked writing states.
- Select-all/delete/Undo restored the long source note. The earlier single Select All affected the current list block; the final whole-note attempt used it twice.
- A failed source-note save exposed its reason and Try again; retry and reload recovery both preserved the exact new sentences.
- A held mouse drag on the touch page highlighted two paragraphs; the Key point change, revised note, removal and Undo are in six successive annotation revisions.
- Collected showed the saved Key point note. A drag across a shut EPUB Notes fold opened the fold and saved the whole passage, including its footnote and next chapter.
- Source rename, pin, skill filing, left-swipe archive and Undo persisted correctly.
- Skill Move up, Move to Life, rename, archive and Undo persisted correctly.
- Editing an existing exercise’s question and answer saved in 105 ms; retirement was undone and its final state is `live`. The phone calls this **Retire**, not Delete.
- Source actions closed with swipe down and outside tap; its Skills submenu’s Back returned to its parent list. Add closed by swipe, outside tap and Escape while retaining the unsubmitted link. Exercise actions closed by swipe down.
- Both chosen Again ratings saved once, with the correct local days and successive due dates; both end screens showed one miss and zero rounded minutes.

## Where the minutes went

The first three days concentrated on capture and writing and recorded no reviews. Reading/composition, organising, diagnostic time and lost effort were **not separately metered**; they are not zero. The action intervals below are selected completion measurements and overlap the work columns. They are not a complete wall-clock budget. No artificial review-time credit was added.

| Day | Review credited | Reading / writing | Adding / organising | Measured waiting | Lost / repeated effort |
|---|---:|---|---|---|---|
| 1 · Dec 1 | 0 | Original short source; formatted source note; time unmeasured | Pasted source, Markdown file, duplicate, temporary add/Undo | Open 730 ms; failed-link message 271 ms; temporary add 450 ms | One extra file-open tap; unsuccessful link; duration unmeasured |
| 2 · Dec 2 | 0 | Rich and long plain paste; source and skill links; skill note; time unmeasured | New skill, 121 ms | Open 1,327 ms; paste handlers 33/20 ms | Keyboard proxy compressed writing area; no demonstrated loss |
| 3 · Dec 3 | 0 | Two-paragraph highlight, Key point and note, Collected, recall | Finish source | Open 675 ms; empty-source review tap 191 ms | Searched three places for manual exercise creation; one failed review visit |
| 4 · Dec 4 | 29.224 s | Revealed a seeded exercise and selected Again | Source/skill organisation; exercise edit, retire and restore | Open 1,336 ms; empty-review message 120 ms; edit save 105 ms | Second empty-source review visit; tester selector/gesture corrections excluded |
| 5 · Dec 5 | 10.130 s | Long-note recovery; fold reading/highlight; a second Again | Link attempt, three small EPUB fixtures | Failed-save feedback 1,869/1,356 ms including typing/debounce; Retry 48 ms | Two deliberate storage failures recovered; link unavailable in shim |

**Total saved review time: 39.354 seconds.** The daily goal counts rated-exercise time only, capped at three minutes per exercise (`packages/core/src/study.ts:142–145`), not writing or reading. This run did not exercise goal completion, a bonus lap, a missed-day review penalty, or the daily new-exercise limit.

## Felt slow

[All 31 retained measurements, slowest first](felt-slow.md), with [raw values](timings.json). The longest was **1,869 ms from beginning a typed sentence to a failed autosave’s visible recovery control**, including typing and debounce. The two opens over one second were **1,336 and 1,327 ms**. No twice-reproduced silent wait over one second was established, and first visual acknowledgement within 100 ms was not continuously instrumented. Hold timings include an intentional 650 ms hold; clipboard handler timings do not measure final paint. Locator timeouts and screenshot time are excluded.

## Saved files and daily reconciliation

Phone changes live in IndexedDB; the seed folder does not receive these writes. `d1-files.json` through `d5-files.json` contain each day’s changed files. `served-seed.json` retains the served baseline. [audit.py](audit.py) merges these read-only snapshots and writes [audit.json](audit.json); it compares days in **America/Los_Angeles**, not by the UTC filename/date prefix.

| Day | Ratings made in this run | Nonempty end receipt | Day’s credited time / displayed minutes |
|---|---|---|---|
| 1–3 | None | None | 0 / 0 |
| 4 | One Again | 1 review, 0 kept, 0 rescued; screen 1 missed | 29,224 ms / 0 |
| 5 | One Again | 1 review, 0 kept, 0 rescued; screen 1 missed | 10,130 ms / 0 |

The Day 4 rating made the exercise due **Dec 5, 08:05:38 Pacific**. The Day 5 review was deliberately after a forward move to 08:15, and correctly included it. That Again made it due **Dec 6, 08:15:24 Pacific**. The final queue also includes it as `relearn: true`, the intended same-day return after a miss, not a broken future due date. The final eight queue entries comprise five dated exercises and three new drafts; all dated due values occur in saved review states. The seed has synthetic prehistory with timestamps out of append order; this is not an independent full FSRS replay certification.

There are **eight exercise files before and after** the run. One existing file contains the edited question and answer and is live after Undo. No exercise points at the phone-created notebook. That notebook is Done, has its Dec 3 finish time, remains pinned and filed under `field-practice`, and has no final archive marker. The renamed skill is **Daily field practice**, in **Life**, with its note preserved. Both failed-save sentences and all sampled note formatting remain. The temporary capture’s archive marker is the expected result of Undoing its addition.

## Limits and cleanup

- Used Playwright and the repository’s iOS-check guidance under the supplied test constraints. No simulator, server, watcher or extra browser was started. One initial driver lost stdin before any learner writes; its owned context was cleaned up before the retained run. All retained days used one context and one page at a time. Owned context closed at the end; shared services stayed running.
- Ordinary controls used touch taps. Holds/swipes dispatched touch-shaped events; text selection used a mouse hold/drag in the touch-enabled page. These verify app handlers and saved results, not native handle movement, gesture arbitration or haptics. Clipboard paste used `ClipboardEvent`, not the OS clipboard. Typing used keyboard events, not an actual onscreen keyboard.
- The keyboard stand-in left roughly one line visible on some note states. Landscape also looked largely blank; the native app is portrait-locked and the proxy interacts with its keyboard-height calculation. No native obstruction or rotation regression claimed.
- Add’s field computed to 12.24 px because this desktop WebKit sets `--type: 0.765`; actual viewport scale stayed 1. Its visible controls were 44 pt high. This repeats round 4’s environment limitation. Safe-area insets and every control’s effective hit area are not certified.
- No arbitrary highlight-colour picker was exposed; changing to Key point changed its semantic tint. No manual prose-exercise maker was exposed; an existing exercise was edited instead. A true Delete action and a successful phone link import were therefore not completed. Not every dismissal combination on every menu was exercised; verified combinations are listed above.
- File imports return to the list, unlike pasted text’s automatic opening. This required extra taps but is recorded as friction rather than a second finding. Imports showed Reading and Added/Undo; no absent-feedback claim.
- Screenshots taken immediately after navigation sometimes contain an animation frame. Findings use the toast text and saved files as well as screenshots. The two end screens were given time to settle, and their accessibility minute labels were checked.
- Only `codex-out/thumbs/` was written directly. No repository source, findings registry, seed file, installed app, Git commit or push was changed. Checkout inspected at the end: `308be7ba205d4463345b1e847288a10340bf4c15`.
