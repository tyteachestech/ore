# Noter — four days of writing notes

Used the supplied Mac release page on November 30–December 3 and the iPhone page on December 3, in connected WebKit at 1280×800 and 390×844 with 2× screenshots. Wrote and revisited the Testing Effect source note and Habits skill note: headings, nested lists, toggle, callout, table, code, equation, pasted picture, HTML clipboard fixture, PDF-extracted text, links/backlinks, Find, block movement, multiple-block deletion, Undo/Redo, interrupted writing and failed saves. Read the earlier reports and relevant known findings. **Two confirmed findings; no observed loss of saved writing.** These were compressed visits with four short reviews, not four full-length daily sessions. Skipped native macOS quit, native iPhone keyboard/selection, automatic sync, and a direct external Markdown edit because the run also forbids writes outside `codex-out/noter` and direct library changes. A working passage-specific link was not established; the attempted Copy with source path is inconclusive. HTML paste used an authored fixture, not a live website’s system clipboard; PDF paste used text extracted from the repository’s learning textbook fixture. Clipboard events exercised the app’s paste handlers, not macOS clipboard integration.

## Findings

### 1. A failed note save has no recovery action or next step

**S2 · Mac · reproduced 2/2, Day 3.** The words remained recoverable, but the learner had to discover how to make saving try again. This is an error-recovery problem, not demonstrated data loss.

1. From a fresh Mac page, open **The Testing Effect: Why Retrieval Beats Rereading**, with **Source note** open.
2. After the note loads, set the documented hook: `window.__ORE_FAIL = { notes: "Disk temporarily unavailable" }`.
3. Append a sentence and let autosave run. This run used “tomorrow, even if the save fails” and, independently, “Second save interruption: keep this sentence.”
4. Read the error and look for a way to retry saving. Clear the hook without typing or leaving the note.
5. Leave for Home and reopen the note to recover. Repeat with a different appended sentence.

**Expected:** the failed save should expose Retry/Try again or tell the learner the next step, while retaining the draft. The interaction agreement requires errors to explain recovery.

**Actual:** the only recovery information was **“Notes not saved: Disk temporarily unavailable”**. There was no save/retry control; enumerating visible buttons found none. The error callback does not provide one. Leaving/reopening retried and retained the text, but the screen did not explain that. I read `Notes.tsx` to discover that another flush—blur, leaving, or reopening—retries. Both sentences are in final canonical Markdown.

**Cost:** two uncertain save interruptions; repeat error appeared **1,359 ms** from starting to type its 45-character sentence, including typing and debounce, not 1,359 ms of frozen UI. Recovery used Home → reopen, two navigation presses. Total diagnosis/recovery minutes were not separately timed.

**Evidence:** [first failure](d3-save-failure.png), [repeat](d3-save-failure-repeat.png), [after restoring storage](d3-restored-storage-no-retry.png), [final saved files](final-files.json), [log](log.md).

**Suspected code:** `apps/desktop/src/Notes.tsx:158–162` keeps the draft and calls `notify` without a retry callback. `NoteBody` at `:319–327` offers Try again for a *load* error; the failed-save path does not set that error state. No matching existing row was found; F23 and F143 cover retained drafts/lifecycle, not this missing recovery affordance.

### 2. Back from a skill note’s link closes the note

**S3 · iPhone · reproduced 2/2, Day 4.** Every return from checking a linked source takes an extra tap to resume writing.

1. From a fresh phone page, open **Habits → Your note**.
2. At the end, type a sentence with `[[Testing`, then tap **The Testing Effect: Why Retrieval Beats Rereading** in the picker.
3. Tap the inserted link to read that source.
4. Tap **Back** in the source’s top bar.
5. Tap **Your note** to resume, follow the link again, and repeat Back.

**Expected:** Back returns to the open Habits note that the link left, preserving the writing context.

**Actual:** Back returns to the Habits overview with **Your note** closed. The editor is absent, so another tap is required. The saved writing and table change survive. A source’s **Linked from** row *does* open the skill note directly, so that route behaves better.

**Cost:** one extra Your note tap per return, twice observed. The repeat Back-to-overview transition took **806 ms** to the editor being hidden; this is a completion measurement, not proof of 806 ms without feedback.

**Evidence:** [first return](d4-back-lost-skill-note.png), [repeat](d4-back-lost-skill-note-repeat.png), [link picker](d4-phone-link-picker.png), [backlink opens the note](d4-phone-backlink-open.png).

**Suspected code:** `apps/desktop/src/phone/PhoneApp.tsx:888–895` retains a return destination only for an open *source* note, then clears `skillNote`. `:906–911` restores source-note destinations only. Related to **F522**, whose fixed case is a link from one source note to another source. This run shows the uncovered skill-note case, not a confirmed regression of F522’s original case. F519’s retained scroll position is a separate behavior.

## Known rows seen again

No exact fixed row was confirmed to recur. F522 is related to finding 2 as explained above. No excluded open row was promoted to a finding. The simulated dates advanced, so this run does not reproduce F739. F803’s native quit fix was not verified: browser page close is only a partial lifecycle check.

## Saved-file and daily checks

[Audit](audit.json), [audit script](audit.cjs), `day1-files.json` through `day4-files.json`, [final Mac files](final-files.json), and [phone IndexedDB files](phone-final-files.json) hold the evidence. The daily snapshots were taken after navigation and can precede a queued write: Day 3’s skill reflection and Day 4’s quote conversion were confirmed in subsequent/final files. They were not silently classified as lost.

- The source note’s original heading and introductory paragraph stayed byte-for-byte. The original two list lines were intentionally reordered on Day 2; that explains the audit’s false `baselinePrefixKept` for the whole source-note prefix. Both lines’ exact text survives.
- The entire original Habits note—14 weekly entries and What worked—remains an exact prefix of the final Mac note. The authored table, code block and reflection follow it.
- Toggle markup, callout markup, equation, nested list, link target and PDF paragraph line breaks remain in Markdown. The final quote conversion adds the intended `> ` to its paragraph. No unrelated normalization was found in the inspected diffs.
- The pasted Mac PNG matches the original screenshot bytes by SHA-256. It is stored beside the note as `images/pasted.png`.
- The phone’s separate seed did not have the Mac edits. I manually pasted the authored text into the corresponding source/skill notes through the editor, excluding the Mac image reference, then pasted the picture into the phone skill note separately. This is staged editing coverage, **not sync verification**. An initial one-press Select All selected one block; I undid that staging paste and selected the full note before replacing it. Final phone files contain one copy of the note, the changed table cell, both note links, the train reflection and the picture reference.
- A phone reload retained the table’s **Explain before reading** cell, reflection and image. IndexedDB is the evidence of phone writes; its seed directory is not treated as updated storage.
- Background work added **12 exercise Markdown files** during reading; one additional `.variants.jsonl` is not another exercise. No new exercise was rated in these short sessions, so the daily new-exercise cap was not stress-tested.

| Day/device | Saved choice | Credited review time | Next due for the rated exercise | Saved session receipt |
|---|---|---:|---|---|
| Nov 30 Mac | Good, 50-percent comparison | 51,593 ms | Dec 15, 08:01:16 PST | 1 review, 1 kept, 1 rescued, +18 days |
| Dec 1 Mac | Good, hypercorrection | 13,969 ms | Dec 7, 08:00:36 PST | 1 review, 1 kept, 1 rescued, +5 days |
| Dec 2 Mac | Good, Explain rereading | 37,609 ms | Dec 20, 08:00:52 PST | 1 review, 1 kept, 1 rescued, +22 days; Learning gem |
| Dec 3 phone | Good, workflow patterns | 13,737 ms | Dec 13, 08:00:33 PST | 1 review, 1 kept, +12 days |

The AI suggested Easy on Day 3, while my saved choice is Good: the AI did not replace the recorded rating. Its provenance is `codex / gpt-6.2-sol / grade@4`. Mac `today` responses match the three daily review totals; their post-review due counts were 4, 5 and 8. The Day 1 `new_today: 1` includes a seed review later that calendar day; it is not a new exercise rated by this tester. Days 2–3 show zero new introductions. Due dates above come from review replay records, not the unchanged exercise frontmatter. No independent FSRS recalculation or complete due-queue replay was performed.

The Day 1 settled end screenshot shows **0 whole minutes, 1 memory kept, +18 days**, matching its sub-minute credit and receipt. Day 2/3 and phone end screenshots were captured during their entrance animations, so they do **not** prove the final displayed numbers; the saved receipts above were checked instead. `study.ts:142–145` caps per-exercise review credit at three minutes; these four entries are below that cap. Reading/notes did not increase captured Mac daily review totals. No full-goal or bonus-lap claim is made.

## What passed

- Source and skill notes retained headings, nested lists, toggle, callout, table, code, equation and link destinations across days.
- Slash commands inserted the requested block types; block-menu Turn into Quote and its Undo/Redo reached the intended final Markdown.
- Dragging a list item changed its order; Undo/Redo preserved the move.
- Esc then Shift-Down selected two blocks; delete → Undo → Redo → Undo restored the paragraph and nested list.
- Find in source and note located “fluency”; opening the Find bar took 7 ms.
- Source-to-skill link produced a backlink with the right heading and sentence.
- Leaving mid-sentence and immediately closing the browser page retained the last words.
- Both injected note-save failures retained their drafts, and reopening recovered the saved text.
- HTML-fixture and PDF-extracted clipboard pastes preserved structure/text; picture paste produced a valid saved image.
- Phone link picker, direct link opening, backlink opening, table editing, image paste and reload retention worked.
- Date rollover reset observed Mac daily credit; the real Explain grade had a visible checking state and respected the human rating.

## Where the minutes went

These are short scripted visits. Active reading/writing and diagnosis were not continuously clocked, so unrecorded minutes are labelled rather than estimated. Waiting totals sum recorded action-completion measurements; they overlap other categories and are not all silent waits.

| Day | Review | Reading / writing | Adding | Measured action time | Lost / repeated effort |
|---|---:|---|---|---:|---|
| 1 | 0.860 min | Retrieval article; source plan; Habits table/code. Minutes unrecorded | No source imports | 1.363 s, excluding discarded initial connection | None confirmed |
| 2 | 0.233 min | Complete sentence; equation; pasted material; drag; Find. Minutes unrecorded | No source imports; note image 0.187 s | 0.933 s | Passage-link route ultimately not established; untimed |
| 3 | 0.627 min | Explain; failed-save recovery; close/reopen; multiple blocks; skill reflection. Minutes unrecorded | None | 3.549 s recorded; only the final 1.804 s of AI grading was timed | Two failed-save recoveries; diagnosis/reopen time unrecorded |
| 4 | 0.229 min phone; no Mac rating | Revisit Mac note; stage/edit both phone notes. Minutes unrecorded | No source imports; phone image 0.046 s | 3.636 s | Two extra Your note taps; manual transfer required by separate seeds |

## Felt slow

[Every recorded measurement, slowest first](felt-slow.md). Measurements use Node `performance.now()` around the action and the stated endpoint; locator readiness and automation round trips are included. A click-dispatch timing does not prove first-paint timing. The misleadingly named **D3 Explain grading, 43 ms** ends when rating controls appear, while AI is still running; **1,804 ms** measures only the remaining wait after a later observation. The full AI latency was not timed. The discarded first connection’s 151 ms load is retained in raw data but excluded from the Day 1 total.

The longest measured intervals were the partial grading wait (1,804 ms), the injected save failure including typing/debounce (1,359 ms), and phone startup to Home (1,196 ms). No new performance finding is supported by these intervals alone. UI actions over 100 ms are also listed in the friction log, without claiming they were silent.

## Execution limits and cleanup

All direct writes are inside `codex-out/noter`; library changes went through the app. No repo source, findings registry, live library/app, or supplied server was changed. No commit/push was made for this findings-only run. The final inspected checkout is `1fc3f64a36a738c85cc2ec276892d1944978efd2`; the served build hash was not independently identified.

The active Mac and phone contexts were closed and their connection disconnected. **Cleanup exception:** the first non-interactive runner lost stdin and retained an idle WebKit connection (PID **85661**, confirmed as `node codex-out/noter/driver.cjs`). Its initial page performed no learning actions. The sandbox denied `kill -TERM 85661`; it could not be closed through that runner. Consequently this run briefly and then inadvertently retained an extra idle context alongside the active one; it does not satisfy the one-context limit throughout. No loop or background test was left running. The external sweep owner must close that idle runner/connection. Other testers’ processes and the WebKit server were not stopped.
