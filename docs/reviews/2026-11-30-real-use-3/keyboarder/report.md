# Keyboarder — four Mac days without the mouse

Used the supplied release Mac app in connected WebKit on November 30–December 3, 2026, at 1280×800 with 2× screenshots. All app interaction used `page.keyboard`: Home, review, Continue reading, passage selection/highlight notes, source notes, command palette, filing, rename, archive/restore, Add, Settings, tutor, Feed and shortcut sheet. **Two repeatable findings; no observed loss of saved writing or ratings.** Reviewed the earlier real-use reports and F982–F995, and matched candidate issues against the findings registry. These were compressed visits: Day 2 passed the ten-minute goal using advanced thinking time; the other days were short sessions. Skipped iPhone, native Mac menu/global shortcuts, media playback, diagram editing, exhaustive shortcut rebinding, missed-calendar-day behavior, daily new-limit exhaustion and visual taste. No product files were changed. Tested checkout: `810fe6a26d0965be4a589c5d0613b7f2cbebe907`.

[Chronological friction log](log.md) · [every recorded interval](felt-slow.md) · [saved-file audit](audit.json) · [keyboard focus walk](d4-focus-walk.json)

## Findings, ordered by learner cost

### K1. Finish leaves typing in the hidden reader when the source note was open

**S2 · Mac · 3/3 openings across three sources; control with the note closed passed.** This interrupted the handoff from reading/writing to recall on three days. One attempted 39-character sentence was not entered anywhere and had to be typed again. Already-saved writing was retained.

1. From a fresh Mac page, open a source through Continue reading or ⌘K. In this scratch library use **RAG — keyboard study**, originally **Retrieval-augmented generation, explained**.
2. Keep **Source note** open. If it is closed, press N to open it. Write a note, then press Esc to put focus back in the reader while leaving the note panel open.
3. Press ⇧⌘Enter to Finish. Wait for the **Free recall** box.
4. Start typing an answer. In the repeat, type `Recall practice helps me explain ideas.`
5. Inspect the answer box. Press Tab, then type the sentence again to recover.

**Expected:** Finish focuses Free recall, as it does when the note panel is closed. **Actual:** the reader `<div>` retains focus after 300–500 ms, despite its source being hidden. Ordinary text goes nowhere; the recall field remains empty. One Tab reaches it. Day 3's control closed Source note before Finish and correctly focused Free recall.

**Evidence:** [Day 1](d1-recall-focus.png), [Day 2 before typing](d2-recall-focus.png), [Day 2 missing answer](d2-recall-typing-lost.png), [Day 4 complete-source repeat](d4-recall-focus-repeat.png), [note-closed control](d3-recall-note-closed.png). The Day 1 source was accidentally title-only because of a driver newline error; the Day 2 and Day 4 reproductions used complete sources, so this finding does not depend on that error.

**Suspected cause:** `apps/desktop/src/Finish.tsx:203–210` focuses the field, but hiding the open note changes `notesShown`; the reader's effect at `apps/desktop/src/Reader.tsx:1998–2009` then focuses `scrollRef` when the note is no longer shown, including when Finish has just opened. This is a specific competing-focus path, not a claim that F912's earlier note-typing race recurred.

### K2. A fast rating key is silently discarded after showing the answer

**S3 · Mac · 2/2 instrumented repetitions on different Fact exercises, plus two earlier observations.** The learner has already chosen No idea, then presses Again; nothing happens until they press Again a second time.

1. From a fresh page, start a review containing a Fact exercise.
2. With its answer field focused, press ⌘Backspace for **No idea**.
3. Once the answer and rating controls appear, press **1 / Again** within 300 ms of the reveal. The measured intervals between No idea and Again were **106 ms** and **160 ms**.
4. Wait at least 700 ms. The same checked exercise remains, without a refusal, progress indication or saved rating.
5. Press 1 again after the pause. The rating saves and the next exercise opens.

**Expected:** a distinct rating press on the visible rating choices either acts or explains why it cannot. **Actual:** the first press is silently ignored. This is a repeatable keyboard dead period, not a slow CLI save: no review write starts for the ignored press.

**Evidence:** [first repeat](d4-rating-fast-first.png), [second repeat](d4-rating-fast-second.png), [first event times](d4-rating-fast-first.json), [second event times](d4-rating-fast-second.json), [successful later writes](commands.jsonl). The 700 ms observations are bounded waits after the failed presses, not estimated human recovery time.

**Cause:** `apps/desktop/src/Review.tsx:814` returns on every keyboard event during the first 300 ms after revealing the answer, separately from `e.repeat`. This is an intentional guard in the implementation; the finding is its silent cost to a distinct, fast keyboard action. No change to that rule was made.

## Other keyboard friction and scope

- **⌥Enter / Answered in my head:** no effect on two Fact exercises. The shortcut sheet presents it under Review without its eligibility condition. I had to read `Review.tsx:801` and D68 to learn that it is only offered for eligible older Explain exercises. The gating is intended, so this is logged as a discoverability gap rather than a broken shortcut. [Filtered shortcut sheet](d3-shortcut-eligibility.png).
- **Plain Tab in this WebKit session** skips many buttons and reaches gem-count spans. Option-Tab reaches the buttons. Used that browser convention throughout; did not classify it as an Ore defect.
- **One normal document-boundary Tab stop reached BODY** after the source-note editor, then the next Option-Tab reached Hide sidebar. This was a browser traversal boundary, not a trapped dialog. The [24-stop focus walk](d4-focus-walk.json) records it rather than hiding it.
- **Control-Enter** opened a source row's actions in Archived. It did nothing in the reader itself; the shortcut sheet groups it under Sources/list navigation. Source actions remained reachable with Option-Tab.
- **N** closes an already-open source-note panel before a second N opens and focuses it. This toggle behavior worked, but initially cost an extra press when I wanted to start writing.
- Adding while already reading left the old source open. ⌘K found and opened the newly added source in 203 ms. This was an extra navigation step, not a confirmed regression.
- One early ⌘K `Home` attempt selected Ask and started a tutor request; later attempts showed and selected **Go to Home** correctly. Stopped the unintended request. Not reproduced twice, so not a finding or an F993 recurrence.
- No inaccessible hover-only action was established among the controls visited. The reader's 24-stop walk exposed shortcut hints for original page, note, sidebar, Back, tutor, ambience, collected highlights, hide source, Finish and side panel. A complete inventory of every control in Ore was not attempted.

## Known rows seen come back

No exact fixed row was confirmed to recur. F158's note → ⌘K → another source focus path worked; F983's Selected removal worked by keyboard and returned focus to the composer; F899's first Follow returned focus to the Feed list; F901's Home focus started at Start review. The excluded open rows were not re-reported. The deliberate rating guard is not F115's focus-ring issue.

## Saved files, days and ending checks

Canonical data was read only from `codex-out/libs/keyboarder`. [audit.json](audit.json) contains the effective ratings, Undo, schedules and six saved ending receipts. [final-files.json](final-files.json) preserves the relevant library files; [commands.jsonl](commands.jsonl) captures app-to-CLI requests and responses.

| Day | Effective ratings | Review credit | New ratings | Last Today agrees | End receipts: reviews / kept |
|---|---:|---:|---:|---|---|
| Nov 30 | 1 | 2:45.328 | 0 | Yes | 1 / 1 |
| Dec 1 | 4 | 11:09.563 | 0 | Yes | 4 / 4 |
| Dec 2 | 2 | 0:51.260 | 1 | Yes | Two sessions, each 1 / 1 |
| Dec 3 | 3 | 1:26.558 | 0 | Yes | 1 / 0, then 2 / 0 |

- All **11 successful review responses** matched canonical rating values and next-due timestamps. One was undone, leaving **10 effective ratings**. The injected failed rating added no review record.
- Every day's final Today credit equals `sum(min(elapsed_ms, 180000))` over its effective ratings. This follows `review-session.ts:429,628` and `packages/core/src/study.ts`; the clock was moved forward with `setSystemTime`, never frozen. Day 2 intentionally added thinking intervals of 150–155 seconds per exercise. These are simulated minutes, not stopwatch human-study time.
- Today's minutes reset each morning; `new_today` was 0, 0, 1, 0, matching the saved introductions. The first Explain introduction on Day 3 saved **Good**, despite the AI suggesting **Easy**, with `codex / gpt-6.2-sol / grade@4` provenance.
- The observed queue contained one exercise already rated in this run: its due timestamp exactly matched its latest effective file record. It was a same-day relearn entry after Again. The other rated exercises had future due dates; no premature ordinary reappearance was observed. This is not an independent FSRS replay of the whole synthetic backlog or a daily-cap saturation test.
- The Day 2 Home shows **11 of 10 min**. Its ending screenshot was still in the two-gem animation and does **not** certify the settled bonus-lap pixels. Its receipt records 4 reviews, 4 kept and +61 depth days. Day 4's final ending shows **1 min / 2 missed**, matching the day-wide 86,558 ms and that session's two misses. Earlier short ending shots also caught animations; their saved receipts, not unfinished numerals, are the numerical evidence.
- RAG's final source note contains all four daily additions and the recall sentence. The saved highlight revisions contain the Day 1 note text; the complete Day 4 source also retains its highlight note. An attempted Day 3 highlight-note sentence was not found in the final files or any annotate request. That attempt was not confirmed on screen before leaving and was not reproduced, so it is unresolved coverage, not a saved-note pass or a data-loss finding. Filing under Learning, rename and restoration persisted; the source is not left archived. The plan `morning tea` persisted.
- The complete Day 4 source's original `source.md` and the body of `doc.md` retain both authored paragraphs. Its highlight note, recall, three quiz answers/checks and `status: done` are saved. Enrichment completed. Day 1's separate source contains only its title because the driver submitted it early; it is not evidence of an import losing paragraphs.

## Where the minutes went

Reading/writing and diagnosis were not continuously timed, so no totals are invented. Waiting overlaps reading/review and must not be added to saved review credit. Background generation is identified separately. The complete interval ledger is linked below.

| Day | Review credit | Reading / writing | Adding | Waiting measured | Lost / detour |
|---|---|---|---|---|---|
| 1 | 2:45.328 | RAG, highlight note, source note; unsegmented | Title-only capture; dialog closed in 187 ms | Review entry 807 ms; RAG open 205 ms. Tutor log records 37.793 s server work, not an action stopwatch interval | Finish required Tab; initial driver restart and premature multiline submission excluded from product loss |
| 2 | 11:09.563 | Revisited RAG, recall, note; Feed posts; unsegmented | Follow feed 1.796 s | Feed article 789 ms | Finish lost the attempted sentence; retyped 39 characters. Two unexplained In my head no-ops required checking the rule |
| 3 | 0:51.260 | RAG note/highlight, tutor example, source review; unsegmented | None | Explain service 8.315 s; tutor service 13.763 s, overlapping 13.935 s send-to-Stop-disappearing | One failed rating retained for retry; no lost saved text |
| 4 | 1:26.558 | RAG note, full new source, recall and three quiz steps; unsegmented | Full multiline source; separate palette open 203 ms | Three quiz checks total 23.885 s; recall feedback 16.617 s. Background key points 20.459 s and enrichment 37.526 s overlap these activities | Finish needed another Tab; two instrumented rating presses ignored, each still unchanged 700 ms later |

## Felt slow

[Every recorded interval, slowest first](felt-slow.md) lists **473** UI endpoints, CLI responses and key-dispatch intervals. Their clocks are monotonic `performance.now()`. It separates service completion, UI readiness and a key call returning; none alone proves a silent wait. The slowest recorded service was background enrichment at **37.526 s**. Key-point preparation took **20.459 s** in the background; it is not a measured foreground block. Recall feedback took **16.617 s** with its reading-recall state shown. The largest measured UI endpoint was tutor send → Stop disappearing at **13.935 s**; text was still being revealed afterward. The slowest measured rating-to-next-field transition was **1.857 s**. No repeated unexplained blank screen over one second was isolated.

Invalid timing endpoints and selector timeouts were excluded: in particular, the rating controls already existed disabled during Explain grading, so a 3 ms `waitFor(.review-rate)` did not time the grade. The corrected service measurement was 8.315 s. Deliberate 100/150/700 ms reproduction waits are explained under K2, not counted as spontaneous app latency.

## What passed

- Home focused Start review; Enter opened the chooser, then the answer field.
- Fact typing, confidence, No idea, Hint, Later, chosen ratings and Esc endings worked apart from K2.
- Failed rating retained the exercise and answer; retry saved once. Undo removed a rating, and rerating restored one effective result.
- Arrow/Shift-Arrow/H selected and highlighted source passages; Tab/Enter saved highlight notes.
- Source-note writing survived reopening and all four days; Escape returned to reader; palette navigation did not type shortcuts into the old note.
- ⌘K found sources, filing commands, Home, Archived and Review this source; arrow/Enter menus restored an archived source.
- ⌥⌘R rename saved on Enter and discarded on Esc; ⇧⌘A archive and keyboard restoration persisted.
- ⌘N, Shift-Enter multiline input and ⌘Enter added complete text; Finish quiz steps, saved recall and Done worked after K1's focus recovery.
- Settings opened with ⌘comma, sections changed with arrows, the plan saved on Enter, and Esc returned to the previous screen.
- ⌘J focused the tutor composer; keyboard Selected removal returned focus; real replies arrived with wait states; ⌘period stopped a request.
- Feed Follow, arrows/Enter, J/K, Esc and ⇧⌘L Later worked with focus retained.
- ⌘/ opened searchable shortcuts and Esc returned focus to the reader.
- Focus hints on the visited reader controls showed the matching key labels; the final Done button had a visible focus ring.

## Boundaries and cleanup

The initial driver was restarted after an incorrect wait for a rating button; the replacement began later on the same simulated day, never backward. Several later selector waits were corrected after inspecting the actual screen. No mouse, click, programmatic DOM focus, injected selections, direct CLI mutations, servers or extra browsers were used. Only the supplied failure hook, forward page-clock changes and passive telemetry supplemented keyboard interaction. The single owned page was closed after its pending CLI work drained; the shared browser and services were left running. No commit or push was made because this run authorized findings only, and all output is inside `codex-out/keyboarder`.
