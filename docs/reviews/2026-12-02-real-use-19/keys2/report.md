# keys2 — five days with the keyboard

Used the supplied Mac release build in connected WebKit at 1280 × 800, 2× screenshots, over December 1–5, 2026. Reviewed before reading each day, used Command-K to navigate, added and finished an original lesson, annotated it, created and reopened a diagram, followed and kept four feed posts, used real tutor/quiz/grading calls, changed shortcuts and AI settings, and recovered a failed note save. **One confirmed S2 bug and two UX misses** came from [the friction log](log.md). F1190 and F1191 passed twice. These were compressed learning visits, not five fully timed 10-minute sessions; the tutor journeys have four turns in one saved chat and two in another. No mouse, new browser, server, watcher, product-file edit, or direct library write was used. One context/one page was kept and then closed. Skipped iPhone, OS integrations, complete media/course behavior, missed days, full-goal/bonus laps, and new-exercise-limit exhaustion. The shortcut sheet was inventoried, but **not every shortcut has a verified behavioral result**; [coverage.md](coverage.md) explicitly separates passes, attempts and unavailable cases. Previous reports and registry rows were consulted; no known open row is presented as new.

## Findings

### S2 · Mac · Tutor “Try again” loses keyboard focus and drops the next words

**Cost:** encountered on Days 1 and 2. The request restarted, but I could not continue the conversation where I had just been working. Typing `Why` produced an empty composer. Closing and reopening the tutor restored focus.

From a fresh page connected to this scratch library:

1. Open a source with Command-K. Open the tutor with Command-J (or the binding assigned in Settings).
2. Type a question and Enter. While the reply is pending, press Command-period to stop it. Wait for “Stopped. Try again.”
3. Use Option-Tab or Shift-Option-Tab to focus **Try again**. From the composer, the second reproduction needed one reverse traversal.
4. Press Enter, then type `Why`.
5. Observe the composer and the focused element. For the second run, reload on the next day, reopen the saved chat, and repeat with a new question.

**Happened:** activating the focused button removed it, leaving `document.activeElement === document.body`; the composer stayed empty after typing. The retry request itself ran. On Day 2 the focus loss was observed 21.4 ms after Enter. Stopping the preceding live reply took 23.7 ms.

**Expected:** retry hands focus to the composer before removing the focused button, so a follow-up can be typed, or keeps focus on an explicitly identified stable control. No silent lost keystrokes.

**Reproduced:** 2/2 journeys across a reload, plus an extra same-day attempt. This is a different action from F900, whose fixed case is **keeping an exercise**, not retrying a reply.

**Evidence:** [focused retry](d1-retry-focused.png), [focus lost](d1-retry-lost-focus.png), [Day 2 repeat after typing](d2-retry-focus-repeat.png), [reproduction action](repro-tutor-focus.cjs). The action snippet uses the persistent driver helpers; it is not a standalone script.

**Suspected code:** `apps/desktop/src/Tutor.tsx:892` calls `chat.retry(t.id)` without handing off focus; `:323–330` immediately replaces the stopped turn. The adjacent “Try another reply” at `:910` uses the same pattern but was not independently certified as a failure.

**Suggested fix:** focus the message field before retry replaces the button. Add a keyboard journey that stops a reply, activates Try again, types a follow-up, and verifies those words remain in the composer.

## UX misses

### The palette cannot find the skill menu’s own “Review this skill” wording

**Where:** Keyboard fluency skill page, Days 4 and 5. **Observed 2/2 queries; submitted once.** I expected Command-K → `Review this skill` to find the action with that exact name in the skill menu. It offered only **Ask your library**, and Enter on Day 4 started an unnecessary AI request. I stopped it and discovered that searching `Review` reveals **Review Keyboard fluency**. The second query was observed without submitting it.

**Suggested change:** add “review this skill” and “skill” as palette search aliases for the contextual action. Match the visible menu wording before offering Ask. This is discoverability around the working F1069 action, not a claim that skill-specific review is absent.

**Evidence:** [missed search](d5-review-search-miss.png), [working shorter search](d4-review-palette.png). Suspected code: `apps/desktop/src/App.tsx:1668` names the menu action; `:1891` gives its palette entry only `quiz`, `practice`, `exercises` keywords.

### Reopening a saved diagram requires an undisclosed selection trick

**Where:** source note in Keyboard practice lab, Day 5. I expected to reach the diagram’s “click to edit” control through keyboard navigation. Its preview has `role="button"` but no tab stop; an 80-step bounded traversal never reached it. I had to read the editor code to learn that **selecting the diagram node inside the note and pressing Enter** opens it. That route works and the saved diagram survives reopening.

For this note, open/focus the note with N, go to the first paragraph, move to its end and arrow onto the diagram node, then Enter. This is not an inaccessible diagram report; it is a missing instruction at the point of use.

**Suggested change:** show “Enter to edit” when the diagram node is selected and describe the keyboard route in its accessible label/help. Consider whether the button-like preview should itself be focusable without making note editing cumbersome.

**Evidence:** [reopened diagram](d5-diagram-reopened.png), [saved diagram in the note](d5-note-recovery-state.png). Suspected code: `apps/desktop/src/editor/NoteEditor.tsx:1096–1103` contains the Enter route; `:1363–1369` creates the click-only label.

## Known rows and the requested retests

No known fixed row was confirmed to have returned.

| Row | Result and evidence |
| --- | --- |
| **F1190** · every recent feed post kept | **Pass 2/2**, Day 3 and Day 5 after reload. Followed xkcd, kept all four recent posts as sources. Recent · All says “No other posts in the last two weeks. The ones you kept are in your sources.” [First](d3-feed-kept-empty.png), [repeat](d5-feed-empty-repeat.png). Four corresponding source folders exist. |
| **F1191** · Dig with one Key point | **Pass 2/2**, Days 3 and 4. Both endings say the answer was saved in the note and explain that the skill has fewer than two Key points. Each saved Dig contains exactly one `ideas` entry, the same annotation. [First](d3-dig-one-point.png), [repeat](d4-dig-repeat.png). |
| F1002 · overridden provider/model | Holds: Settings names the `ORE_AI` environment override, shows Codex models, disables provider and all four By job choices. GPT-6.2-Sol saves as `models.codex: gpt-6.2-sol`. [AI](d2-ai.png), [model](d2-model-selected.png). |
| F1004 · Finish while note is open | Holds: Shift-Command-Enter puts focus in Free recall; typed recall is saved. [Finish](d3-finish.png). |
| F1013 · failed note save across reload | Holds in one fault-injected journey: `__ORE_FAIL = {notes: "Test: disk temporarily unavailable"}` shows an error; reload, then reopen the source, recovers and saves `Unsaved recovery marker: amber keyboard.` [Failure](d5-note-failure-real.png), [recovery](d5-note-recovery-state.png). Exact sentence verified in `notes.md`. |

The previously reported ambiguity of **Answered in my head** remains relevant: it is contextual to eligible older Explain exercises, not new exercises. It is not counted as a new bug here. Synthetic seed prose was not treated as authoritative educational material; the authored keyboard lesson was used for substantive learning/feedback checks.

## What passed

- Home and the review day advanced with `page.clock.setSystemTime`, without freezing timers; recorded dates and due dates are in the requested days.
- Six ratings persisted; every saved FSRS transition matched an independent calculation, and each session receipt’s review count matched its logged ratings.
- Hint, No idea, Later, confidence/rating choices used in the journeys, leaving review, first-review editing, draft deletion and Undo were reachable by keyboard.
- Finish with the source note open retained recall, checked three answers, and drafted four exercises for later review.
- Reader Find and its forward/reverse match keys worked; custom Find reached the source search.
- Hint and Tutor bindings worked after rebinding. A conflicting Tutor → Command-K binding named Command palette; Escape canceled. Reset all restored defaults.
- Tutor stop, new chat, old-chat reopening and closing/reopening during a reply worked; the retry focus failure is listed separately.
- Source rename/Undo, pin toggles, archive/Undo, list navigation and the Control-Enter actions menu responded.
- Note Bold produced strong markup; duplicate created two copies. Notes and the map survived reopening.
- Diagram tool letter/number selections, typed map creation, Find, zoom, group/ungroup, Undo/Redo and closing were exercised successfully; advanced bulk actions have narrower evidence in coverage.md.
- Feed read/unread and Later/Undo worked before the posts were kept; both required empty-state retests passed.

## Where the minutes went

**Review credit is not elapsed human study time.** It comes from the saved ratings, capped at three minutes per exercise (`packages/core/src/study.ts:141–145`). Reading/adding time does not contribute. Day 4 deliberately advanced the page clock by two 155-second thinking intervals; it also contains harness dwell, including a 55-second timeout before choosing confidence. The six-minute credit is correct for those inputs, not evidence of six minutes of actual human recall.

The waiting column sums only successfully measured UI intervals, including fast actions. It is a **partial measurement**, not total waiting, and may overlap review credit. Service timings are not added again. Reading and lost time were not continuously metered; numbers are not invented for them.

| Day | Review credit / ratings | Reading and practice | Adding | Measured UI waits | Lost / unnecessary effort |
| --- | --- | --- | --- | ---: | --- |
| Dec 1 | 0.579 min / 1 Again | Seed RAG source, Find, note and tutor; duration unmetered | None | 19.192 s | Retry focus loss twice in same journey; long forward keyboard traversal before learning the shorter route. |
| Dec 2 | 0.010 min / 1 Hard | Old chat, settings, lesson and Key point; duration unmetered | Original lesson import 0.805 s; one skill | 1.258 s | Retry lost focus again; three typed characters `Why` absent; close/reopen needed. |
| Dec 3 | 0.007 min / 1 Good | Map, Finish quiz, recall, one-point Dig; duration unmetered | Feed follow 0.805 s, four posts kept; last three Keep actions total 0.656 s | 18.793 s | One early M landed before the diagram was ready; unmeasured and not repeated, so not a finding. |
| Dec 4 | 6.000 min / 2, Good and Hard | New exercises, Dig, two-turn new chat, reader operations; duration unmetered | No source | 15.734 s | “Review this skill” sent an unwanted Ask request; stopped. Harness timeout excluded from product latency. |
| Dec 5 | 1.437 min / 1 Again | Diagram reopening, custom Find, review Ask, note failure/recovery; duration unmetered | No source | 11.488 s | Diagram navigation/code-reading detour; repeated palette miss caught before sending. |

## Saved-state reconciliation

[Audit](audit.json), [FSRS check](fsrs-check.json), and [read-only audit script](audit.cjs) contain the compact evidence. No full library or long response dump is included.

| Day | Saved result | Next due, America/Los_Angeles | Ending receipt: reviews / kept |
| --- | --- | --- | --- |
| Dec 1 | Again | Dec 2, 08:01:18.855 | 1 / 0 |
| Dec 2 | Hard | Dec 4, 08:00:02.651 | 1 / 1 |
| Dec 3 | Good | Jan 16, 2027, 08:00:01.787 | 1 / 1 |
| Dec 4 | New Fact: Good | Dec 6, 08:05:50.774 | 2 / 2 combined |
| Dec 4 | New Explain: Hard | Dec 5, 08:09:53.567 | same session |
| Dec 5 | New Explain: Again | Dec 6, 08:08:13.387 | 1 / 0 |

Day 5’s settled ending showed **1 min, 1 missed**, agreeing with 86.209 seconds and one Again: [ending](d5-ending-settled.png). Earlier ending screenshots were taken during animation, so they are not claimed as settled-number checks. Their session receipts are reconciled instead. The Day 4 Hard was due after 08:09 on Day 5; it was not yet overdue when the Day 5 review ended at 08:08. Two first-seen exercises were recorded on Day 4 and one on Day 5; the limit was not exhausted.

The original lesson is `items/2026/keyboard-practice-lab-01M8VQWW1F5A23Q71K01R3RSGJ/`. Its Key point and annotation note are saved; the diagram and recalled paragraph remain in its notes; the failed-save marker was recovered. `skills/keyboard-fluency/digs.json` contains the two dated, one-idea Digs. `chats/mx4vydab-1.json` contains four turns in **Two kinds of retrieval**; `chats/mx96keep-3.json` contains two turns in **Keeping your place**. All paths in this paragraph are relative to the assigned scratch library.

## Felt slow

Every recorded interval, sorted slowest first, is in [felt-slow.md](felt-slow.md); raw measurements are in [timings.jsonl](timings.jsonl). The largest waits were AI work. Waiting indicators and Stop were available in the observed tutor/grade/quiz states; the duration alone is not reported as a bug. Background work is distinguished from blocking work.

| Day | Wait | Seconds | Meaning |
| --- | --- | ---: | --- |
| 3 | Exercise drafting | 45.591 | Background service after Finish, not 45 seconds blocked in the UI. |
| 3 | Recall feedback | 30.117 | Service request; overlaps the Finish flow. |
| 4 | Accidental “Review this skill” Ask | 29.332 | Backend completion of the unnecessary request; the UI was stopped earlier. |
| 1 | Tutor follow-up | 18.952 | Measured to request completion; final text animation may continue. |
| 4 | Tutor second turn | 16.869 | Service; survived close/reopen. |
| 4 | New chat first answer | 14.934 | UI to request completion. |
| 4 | Explain grade | 13.350 | Service, with checking state. |
| 5 | Explain feedback | 10.191 | UI; specific partial-credit explanation appeared. |
| 3 | Third quiz check | 9.126 | UI, with checking state. |
| 5 | Review Ask | 7.859 | Service. |
| 3 | Second quiz check | 7.133 | UI, with checking state. |
| 5 | Failed note save reported | 1.298 | Escape to visible error; includes editor save/debounce behavior. |

## Limits and evidence hygiene

- This is a five-day chronological exercise, not proof that every listed shortcut or a long, dozens-of-turn tutor conversation is sound. See coverage.md before using a pass to avoid retesting.
- No native Quick quiz, Finder, Open original, file picker, OS clipboard, microphone, system shortcuts or actual media playback result was certified through the browser bridge. The seeded “Full lecture” source had no player.
- Some early scripts had wrong wait labels, inappropriate focus/context or an incorrect failure-hook key. Those timeouts and ineffective dispatches are excluded from findings. The correct note failure hook is `notes`, not `notes --set`.
- The diagram bulk sequence sometimes had a text editor or the wrong selection active. Extra scratch labels/shapes came from that sequence; they are not product corruption evidence. A `/diagram` creation and later saved reopening were valid.
- Recall persistence is verified; a separately entered application sentence was not found in the final source note, but that path was not reproduced or traced sufficiently to report a loss. Do not count it as a pass.
- Screenshots are 2× PNGs. CJS day files are action snippets for runner.cjs, including exploratory steps; the numbered finding steps are the authoritative reproduction. Replay only on an independently reset scratch library, not this completed five-day record.
