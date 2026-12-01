# Keys — four Mac days by keyboard

Used the supplied release Mac app in WebKit at 1280×800, with 2× screenshots, on November 30–December 3, 2026. All app interaction used `page.keyboard`; no mouse, injected selection, programmatic focus, direct library writes, or product edits. Covered four review sessions, reading and highlights, note editing and reopening, every textual slash-block category, a keyboard-created diagram, Find/outline/back/forward, source menus, Settings sections, command-palette navigation, and cross-screen undo/redo. **One new undo-order finding and a reproducible note-focus gap related to known F912.** These were compressed visits, not four uninterrupted ten-minute human learning sessions: Day 2 included simulated thinking time. Native file pickers, native/global Mac shortcuts, iPhone, media playback, missed-calendar-day behavior, daily-new-limit exhaustion, and exhaustive execution of every context-dependent palette command were not tested. Menu/block coverage accumulated across the four days; it was not repeated exhaustively every day.

[Chronological log](log.md) · [complete timing ledger](felt-slow.md) · [saved-file audit](audit.json) · [keyboard actions and focus](actions.jsonl)

## Findings, most costly first

### K1. Undo after Archive removes an earlier note edit before restoring the source

**S2 · Mac · 3/3 sequences across two sources.** Two normal-speed occurrences on Day 3; a third on Day 4 after a failed note save had successfully been retried. The first Undo removes saved writing while leaving the source archived. A second Undo restores the source without that writing. Redo can recover it; permanent data loss was not observed.

1. From a fresh page, use ⌘K to open **The Testing Effect: Why Retrieval Beats Rereading**, or any source with a note.
2. Open Source note with N, type an additional sentence, and allow it to save.
3. Press Esc until focus is back in the reader, **leaving the note panel open**. The Day 3 repeat waited another 1.2 seconds before continuing.
4. Press ⇧⌘A to archive the source. Wait for the source to close.
5. Press ⌘Z once. Then press it a second time.

**Expected:** the first Undo restores the most recent change, Archive, with the saved note intact. A later Undo takes back the earlier writing.

**Actual:** the first toast says **“Undone: Edited the note”** and removes the added sentence from `notes.md`; `archived_at` remains in `doc.md`. Only the second Undo removes `archived_at`. The toast accurately names the step it performed, but the history order differs from the learner’s action order.

**Evidence:** [Day 3 repeat](d3-archive-undo-note-repeat.png), [Day 4 repeat](d4-note-order-after.png), `chain-before-undo.json` → `chain-undo-1.json` → `chain-undo-2.json`, `archive-undo-note-repeat.json`, and `d4-note-order-before.json` → `d4-note-order-after.json`. The first sequence removed **“Day three: explain the gap before checking.”**; the repeat removed **“Order probe B: keep this thought.”**

**Suspected cause:** `apps/desktop/src/Notes.tsx:99` registers the note’s history step when its editor closes (`:179–185`). Archive registers its own change at `apps/desktop/src/list-actions.ts:61`, then closes the reader, putting the note checkpoint above Archive. The earlier skill-deletion fix calls `settleOpenNotes()` in `Skills.tsx:536`; this archive path does not. This is **related to F1024**, but it does not reproduce F1024’s deleted-skill error or permanently blocked Undo.

**Control:** closing the note panel before subsequent changes avoids the misordering. The final ten-change chain undid and redid all ten steps in the expected order, with canonical metadata, note text, and effective annotation records matching their before/after states. See [chain3.jsonl](chain3.jsonl) and `audit.json → chain_checks`.

### K2. Opening a note while its text is loading leaves typing in the reader

**S2 · Mac · 2/2 controlled repetitions with a two-second `notes` delay; one natural symptom earlier on Day 4. F912-related focus gap.** This is reported as evidence for the existing note-focus family, not as a claim that a fixed F912 returned: F912 is still open.

1. From a fresh page, open **The Testing Effect**, close its note panel with N if it is open, then go Home. This establishes that the next N means “open note.”
2. For the deterministic reproduction, set the supplied hook `window.__ORE_SLOW = { notes: 2000 }`.
3. Open The Testing Effect through ⌘K. About 150 ms after its reader appears, press N.
4. Wait until the Source note editor is visibly populated, then type `a`.
5. Close and reopen the now-loaded note with N, N and type again.

**Expected:** N either focuses the usable note or shows a loading state and transfers focus when the editor becomes usable. Typed text then enters that note.

**Actual:** after the editor appears, `document.activeElement` remains `.reader-scroll`, the source’s region. The typed `a` changes nothing in the note in both controlled repetitions. N, N after loading restores focus to the note. One measured N-to-editor interval was **2,300.5 ms with the injected delay**; the note’s initial placeholder is empty, with no loading message.

**Natural symptom:** during the earlier Day 4 attempt, a 42-character sentence, **“Day four failure test: keep this evidence.”**, became only **“ce.”** at the beginning of the existing note. The action log shows that both N presses and the following navigation keys still had reader focus before typing. This resembles F912’s letters invoking reader shortcuts until N enters the note, but no individual-character focus trace was recorded, so that exact explanation remains an inference. The immediate repeat after the editor was already loaded passed. Do not count this as two natural reproductions or as proof that already-saved text was lost.

**Evidence:** [first delayed opening](d4-slow-note-open2.png), [repeat](d4-slow-note-open-repeat.png), [focus and unchanged-text checks](note-focus.jsonl), [natural partial input](d4-note-save-error.png), [loaded-note control](d4-fast-note-repeat.png). The controlled repetitions did not fail writes; only the earlier natural attempt used the separate write-failure hook.

**Suspected cause:** `Reader.tsx:2014–2029` attempts focus when `notesShown` changes, but the editor ref does not yet exist. `Notes.tsx:349` renders an empty placeholder until the note text and directory arrive. The later editor mount does not repeat that reader focus request. This supplies a deterministic keyboard/loading route alongside **F912’s** unresolved click/focus report; it is not evidence that F623’s selection-restoration theory is the cause.

## Known rows seen again and excluded candidates

- **F912 family:** the partial-input symptom and reproducible late-note focus path above. The original click → ⌘A sequence was not rerun; the focus in this route never arrives in the note, rather than being observed leaving it.
- **F1024 family:** K1 is the source-archive counterpart. Its exact skill-deletion failure was not tested and is not claimed to have regressed.
- **F1004 did not recur:** Finish with the note open focused Free recall, and typed recall landed there.
- **F1020 did not recur:** a typed Fact answer and its revealed result survived rating Undo, then Redo advanced normally. This is a Fact control, not a repeat of the earlier Explain-only failure.
- The excluded open rows were not re-reported. F275’s preference changes staying outside app Undo were treated as intended.
- An **“All sources”** query once offered only Ask, and an earlier Enter sent an unintended tutor request. Later the navigation command appeared. Inspection showed that this command is conditional on the underlying context (`App.tsx:1816`); from some reader contexts the command is **Back to sources** instead. No clean two-for-two timing failure was established, so this remains a discoverability detour in the log, not a new search regression.
- A query beginning **“Why Retrieval Beats Rereading”** selected Ask rather than the desired source. The fuller title selected the source. This was not classified as F993: the query reads like a question.

## Saved days, ratings, and endings

Canonical evidence is in the daily snapshots, `commands.jsonl`, and [audit.json](audit.json). The audit script reads only the snapshots and library records captured by the app.

| Day | Effective ratings made in this run | Review credit | New ratings in this run | Last Home active time agrees | End receipt: reviews / kept |
|---|---:|---:|---:|---|---|
| Nov 30 | 1 | 0:36.331 | 0 | Yes | 1 / 0 |
| Dec 1 | 4 | 11:02.937 | 2 | Yes | 4 / 4 |
| Dec 2 | 1 | 0:08.718 | 0 | Yes | 1 / 1 |
| Dec 3 | 2 | 0:09.941 | 0 | Yes | 2 / 2 |

- **10/10 successful rating responses** match a saved record’s chosen rating and next due date. Two ratings were subsequently undone and redone, leaving **eight effective ratings** from the run.
- **75/75 captured Today responses** match the saved effective review-time sum at the request’s simulated time. The calculation is `sum(min(elapsed_ms, 180000))`, from `study.ts:142`. Reading time did not add to the goal.
- Day 2 added **four forward-only 155-second thinking intervals**. These 620 seconds are simulated, not stopwatch study time. Day 1’s review credit also includes an invalid 30-second tester selector wait; it is not evidence of 36 seconds of fluent learning.
- The two later queue entries previously rated by this tester matched their saved due timestamps exactly. The audit also records comparisons against synthetic seed history; two raw seed-history dates differ from the queue before this tester’s first rating. Those are not attributed to this run or reported as scheduling defects.
- `new_today` was **1, 2, 0, 0**. Day 1’s one introduction already existed in the seed; this tester introduced none that day. The seed includes a later same-calendar-day finishing record, so its counter is not a clean first-use zero. The two Day 2 introductions are present in the saved reviews.
- **All four session receipts** agree with the saved review counts and kept counts at the time each session ended. Reported memory-day gains were 0, 27, 3, and 10; these were read from the receipts, not independently recomputed with FSRS.
- Day 3 and Day 4 end screenshots were taken after a 6.5-second settling interval and showed one and two kept memories respectively. Day 2’s screenshot is mid-animation; it proves the full goal ring appeared, **not** the settled bonus-lap fraction or final numerals. Its receipt and Home data provide the count evidence.
- The added **Keyboard practice journal** retained both authored paragraphs, heading, source original, recall, and background-generated exercises. Source-note blocks and the saved diagram survived reopening. Effective annotations retain their note text and intended kinds after the successful ten-step redo.

## Where the minutes went

Reading/writing and diagnostic time were not continuously timed, so no invented category totals are supplied. Waiting overlaps review credit; do not add these columns together.

| Day | Review | Reading / writing | Adding | Waiting measured | Lost / detour |
|---|---|---|---|---|---|
| 1 | 36.331 s recorded; includes 30 s tester timeout | Testing Effect and lecture; highlight note; headings/list/toggle; map | None | Chooser 38 ms; rating-to-next 193 ms | Wrong title-query route to tutor; 30 s invalid selector wait excluded from app friction |
| 2 | 662.937 s recorded; 620 s deliberately advanced | Remaining note blocks; equations/date/links; outline and Find; free recall | Complete authored Markdown source | Explain check 10.835 s with progress; recall-to-next step 285 ms | Context-dependent All sources search caused an unintended Ask; no validated repeated search defect |
| 3 | 8.718 s recorded | Journal edits, filing, rename, annotations; first undo chain | None | Bridge reads observed up to 659 ms | Two Archive → Undo sequences each needed a second Undo and separately disturbed earlier writing |
| 4 | 9.941 s recorded | Final ten-change chain; menus; failed save/retry; note-focus repetitions | None | Tutor bridge 13.112 s; models 828 ms; delayed note open 2.301 s (injected) | Third archive-order occurrence; 39 of 42 intended characters absent in one natural input attempt; two controlled note opens needed close/reopen |

## Felt slow

The [complete sorted ledger](felt-slow.md) contains **1,066 measured intervals**, separating UI endpoints, bridge responses, keyboard-dispatch/focus reads, and fixed-pause navigation observations.

| Time | What was measured | What the learner saw |
|---:|---|---|
| 13.112 s | Day 4 tutor bridge request to response | “Reading your sources…” and a slower-reply explanation; this is service time, not verified completion of the typing animation |
| 10.835 s | Day 2 Explain check to completed feedback | Checking state, then two marked key points and relevant feedback |
| 2.301 s | N to populated note, with an injected 2 s note delay | Empty note area while waiting; after arrival, focus still in reader (K2) |
| 828 ms | Codex model-list bridge response | Settings remained usable |
| 659 ms | Backlinks bridge response | Background read; not proven to block the current action |
| 643 ms | Source-note bridge response | Normal note read; no claim that every such read takes this long |
| 288 ms | Day 4 Good to next answer field | Next exercise received focus |
| 285 ms | Free recall submitted to next quiz step | Saved recall and feedback-in-progress state |
| 193 ms | Again to next answer field | Next exercise received focus |

Key call duration is **not** a key-to-paint measurement. Navigation samples include a deliberate 250 ms observation pause and are labeled accordingly. An 11 ms Add-dialog endpoint was not independently validated and is excluded from import-speed conclusions. Invalid selectors, bounded reproduction waits, and tester recovery are not application latency. No browser `pageerror` was captured.

## What passed

- Home’s Enter path opened review; all four sessions could end and return to a sensible focused Home control.
- Fact answers, confidence, Hint, No idea, Later, rating selection, and exercise editing/cancel worked by keyboard.
- Real Explain grading returned meaningful feedback; saved ratings remained the learner’s chosen values.
- Rating Undo/Redo preserved the typed Fact answer and restored one effective rating.
- Arrow/Shift-Arrow/H created a highlight; Tab/Enter saved its note; type changes persisted.
- Source-note writing, editing, reopening, and the failure Retry path worked once the editor held focus.
- Heading 1/2/3, bullets, numbered lists, tasks, quote, callout, toggle and toggle headings 1/2/3, table, code, divider, inline/block equations, dates, and `[[` links were inserted through keyboard commands. Image invoked the native-picker route but no image was selected in this mock.
- Table Tab navigation and code-block exit worked; the table’s default three columns were retained, not treated as a two-column failure.
- `/diagram`, M, typed map, ⌘Enter to add, and ⌘Enter to close created a saved drawing without the mouse.
- Outline’s single Tab stop, arrows/Enter, Find next/previous, and ⌘[ / ⌘] navigation worked. Searching for every outline item with Tab was a tester error: it uses arrow navigation within the outline.
- Sidebar/list navigation and Control-Enter source menus worked; skill pickers, importance submenus, author and title edits were reachable.
- Settings sections supported Home/arrows; Model menu arrows/Esc returned focus to Model; closing Settings returned focus to its prior screen.
- Palette reached Home, Feed, To read, Done, Archived, sources, Settings, shortcuts, tutor, ambience, Add, New skill and New collection entry flows. New skill cancellation preserved its prior focus; New collection required the displayed Clear → Back → Close sequence.
- The final ten real changes undid to baseline and redid to their changed state, including annotation kinds/notes, metadata and source-note text. Closing the note before later changes is the passing control for K1.

## Limits and cleanup

The first noninteractive driver could not accept commands. A replacement with a terminal performed the journeys. The initial connection remained idle on Home and was explicitly interrupted at cleanup; this temporarily left an extra idle context, beyond the requested one-context limit. No journey actions were sent to that initial page. Later selector and focus-traversal mistakes are retained in the action log, not disguised as app failures. One interrupted chain attempted ten presses but contained fewer real changes after an extra Esc left the reader; it is **not** the successful ten-change proof. That proof is `chain3`, whose ten toasts and saved snapshots were checked individually.

Plain Tab and Option-Tab were both used. This WebKit configuration skips many buttons on plain Tab; Option-Tab reaches them. Ordinary document-boundary BODY stops are logged and are not treated as trapped-dialog bugs. The isolated BODY focus during the mistaken list traversal was not reproduced as a product defect.

The journey driver used one context and one page, and closed them at the end with no CLI calls in flight. The initial idle driver was then terminated (exit 130). Shared WebKit and servers were left running. No repo files outside `codex-out/keys` were written; no commit, push, fixes, or findings-registry edits were made.
