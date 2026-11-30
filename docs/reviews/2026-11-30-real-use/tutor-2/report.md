# Tutor — five-day learner report

I used the release Mac app in the supplied WebKit from November 30 through December 4, 2026, reading the opening of Chapters I–V of *Alice's Adventures in Wonderland* (29,679 words in the usable import), with real Codex tutoring and grading. I exercised next-section previews, chapter summaries, current-section context, Selected/clear/reselect, a linked skill goal, cross-source questions, every saved citation, Stop/retry, saved-chat reopening, Explain ratings, a failed rating write, Undo, daily quick review and end screens. Day 3 included the separate phone seed and manual review without AI. Two S2 findings reproduced; no saved learner text or rating was lost. I skipped pure taste, the excluded open rows, audiobook/feed work, native shortcuts/keyboard behavior and a missed calendar day. The independent phone seed and Mac-only tutor prevented testing the same chat on the phone. Exact reading wall time was not instrumented; that limitation is explicit below. Tested checkout: `cc161c16aaa032faedc8d091da3ace190294c90d`. Product files were not changed.

The [friction log](log.md) is the main chronological evidence. [Saved ratings](ratings.md), [file checks](verification.json), [timings](felt-slow.md), screenshots and `commands.jsonl` provide the supporting detail.

## Findings

### T1 — A follow-up sent while another chat opens goes into the chat being left

**S2 · Mac · reproduced 2/2:** once naturally with a pasted follow-up, once with the documented two-second `chat` delay. This was the largest repeated interruption: the displayed destination had no question or reply, so I searched for it and repeated the question. The original question and answer were saved in the other chat; this is misrouting, not data loss.

1. From a fresh Mac page, open the tutor. Have two saved chats with completed replies; this run has **Alice’s changing sense of self** and **The Pool of Tears**. On an untouched seed, create two chats first.
2. Open chat A and wait for it to load.
3. For the deterministic repeat only, set `window.__ORE_SLOW = { chat: 2000 }` using the supplied hook.
4. In Chats, choose B. Immediately paste a follow-up in the still-active composer and press Send, before B's read finishes.
5. Wait for B to open. The new question is missing. After the reply finishes, reopen A: the follow-up and its answer are there. Clear the delay hook.

**Expected:** Selecting B should establish B as the destination before accepting a send, or clearly disable sending while it opens. A submitted question should remain visibly associated with its destination.

**Actual:** Opening awaits the saved-chat read while the old chat and composer remain active. Send uses the old chat ID; the later load replaces the visible turns. In the natural case, the displaced cross-source answer took **23,538 ms bridge time**; the repeated question took **17,043 ms UI time**. The second, delayed-read confirmation displaced the Mabel question and took **21,223 ms bridge time**. Search/retyping time was not separately measured. The logged 62 ms stop-state transition is not an answer latency.

**Screenshots:** [sent during switch](d2-chat-open-race-sent.png), [destination after switch](d2-chat-open-race-after.png), [saved wrong-chat proof on Day 5](d5-wrong-chat-saved-proof.png). Canonical chat copies are in `final-files.json`: `chats/mx3gsayf-1.json` and `chats/mx4vvm1r-1.json`.

**Suspected code:** `apps/desktop/src/Tutor.tsx:372` opens a saved chat asynchronously and replaces its turns at line 378; `:208–210` takes the active chat ID for a send; `:513` defines busy from unanswered turns, not an opening chat. Related to F496's asynchronous chat-switch theme, but that row covered New chat/save failure, not this saved-chat read path. I am not claiming F496's exact fix regressed.

### T2 — The raw HTML book link loses its chapter outline and leaks markup into reading and citations

**S2 · Mac · reproduced on initial import and Reimport (2/2).** It forced a different import route before normal chapter reading could start. Its surviving duplicate later appeared in tutor citations with HTML tags/entities in excerpts.

1. From a fresh Mac page, choose **+ Add**.
2. Paste this public-domain HTML book URL into **Link, file path or text** and choose **Add**:
   `https://raw.githubusercontent.com/GITenberg/Alice-s-Adventures-in-Wonderland_11/master/11-h/11-h.htm`
3. Open the resulting **11-h** source. Inspect its title/author, contents area and chapter navigation.
4. Use **Source actions → Reimport**. Reopen/return to the top and inspect again.
5. As a comparison, add the downloaded same HTML as a local `.html` file. This run's permitted copy is `codex-out/tutor/alice.html`.

**Expected:** The HTML link should yield the book's title, author and chapter outline, as the local HTML route does, with markup rendered as document structure.

**Actual:** It is stored as `type: markdown`, title `11-h`, without author metadata. The title/contents markup is a code block and the Reader has **zero outline buttons**. Many prose paragraphs remain readable; this is not complete text loss. Reimport reports success/changed but retains these problems. The local HTML route produced the proper title, Lewis Carroll and all twelve chapter headings.

**Cost:** Initial mirror import **847 ms UI / 358 ms bridge**, followed by an extra downloaded-file import (**826 ms UI / 252 ms bridge**), plus untimed download/navigation effort. Reimport confirmation took **431 ms bridge**. The two earlier Gutenberg HTTP 503 refusals were external failures with useful recovery text, not additional product findings.

**Screenshots:** [initial import](d1-book-ready.png), [markup after Reimport](d5-raw-html-code-and-no-outline.png), [missing metadata after Reimport](d5-raw-html-reimport.png), [markup in tutor citation excerpts](d5-alice-chat-r6-c2.png), [usable local import](d1-alice.png).

**Suspected code:** `packages/core/src/ingest/index.ts:364–381` checks a `text/plain` content type before the `.htm` extension, routing raw GitHub HTML through Markdown. The selection occurs at `:443`; `markdownFile` at `:68–84` does not recover this indented whole-document HTML as an HTML import. D122's whole-source promise is affected. No matching known row was located.

## Known rows seen again

No exact previously fixed finding was confirmed to recur. **F965** specifically held: in this >15,000-word book, the unqualified “Explain this part simply” identified the current Chapter IV and cited its text. **F739** held for the observed day resets and review totals. F496 is related context for T1, not a demonstrated recurrence of its original failed-save case. Excluded open rows were not re-reported.

## Where the minutes went

The review goal was deliberately set from ten to **five minutes** for a reading-heavy session. Review totals below are **credited app time**, including forward-only simulated thinking time, not a claim of human stopwatch time. Per-exercise credit is capped at 180,000 ms (`packages/core/src/study.ts:142–145`). Each morning moved forward to 08:00 local with `setSystemTime`; timers were not frozen. Day 1's runner restart advanced to 08:10, never backwards.

| Day | Review credit | Reading | Adding / recovery | AI waiting, cumulative | Lost / repeated effort |
|---|---:|---|---|---:|---|
| 1 | 6:20.973; 4 ratings | Chapter I and goal example; time not separately recorded | At least 3.650 s across two refusals and two imports; download/setup untimed | 40.289 s | Two refused URLs, one malformed import, one extra file import |
| 2 | 6:36.124; 4 ratings | Chapter II, selected phrase, Story Spine connection; time not separately recorded | No new source | 123.102 s | One natural repeated question; second misrouting was deliberate reproduction. Failed rating needed one retry |
| 3 | 5:40.700; 2 Mac ratings | Chapter III and phone handoff check; time not separately recorded | None | 24.305 s | Same-chat phone handoff unavailable in separate seed; no lost work shown |
| 4 | 5:45.620; 2 effective ratings | Chapter IV and replacement selection; time not separately recorded | None | 50.386 s | One extra Show answer press, twice; one test rating undone |
| 5 | 6:00.000; 2 ratings | Chapter V opening, requested ending, final citation pass; time not separately recorded | Reimport confirmation 0.431 s bridge | 47.054 s | Malformed import persisted; no new lost work |

AI waiting sums tutor bridge times and observed grading waits once per call, including stopped/misdirected calls. It is **not additive wall time**: some tutoring and quick-review grading overlapped on Days 4–5, grading time also falls within review time, and Day 4 grading is an observation upper bound. Reading/search/retyping time was not separated from test orchestration; assigning invented minutes would overstate this run's measurement quality. Day 3 phone separately credited **0:15.031**, outside Mac totals. Day 4 also recorded then undid a 180,000 ms capped rating; its time is correctly excluded.

The strict Fact check added friction when “Difficulty and stability” failed to match “Stability and difficulty” twice. Show answer allowed my Good rating. **D359/D372 explicitly choose this tradeoff**, so it is not listed as a defect. Evidence: [first attempt](d4-fact-order-rejected.png), [repeat](d4-fact-order-rejected-repeat.png).

## Felt slow

The [full timing ledger](felt-slow.md) contains **370 measurements**, globally sorted slowest first: 45 UI timings, bridge calls and 32 final citation checks. It labels overlapping measurements, endpoints and intentional settling delays.

| Action | Observed wait |
|---|---:|
| Day 5: requested book ending | 25,123 ms |
| Day 2: retry chapter summary | 24,900 ms |
| Day 4: explain current section | 24,097 ms |
| Day 2: selected-word question | 18,094 ms |
| Day 2: correctly addressed cross-source question | 17,043 ms |
| Day 1: goal-relevant example | 17,028 ms |

AI waiting text and Stop/checking states were visible. “About 10 seconds” understated several tutor waits, but I did not confirm a repeated blank AI wait. Click-to-next-state timings above 100 ms do not by themselves prove absent initial feedback; no such claim is made from these measurements.

## Saved-data and counter checks

- **15/15 Mac rating actions** match the saved chosen values; one was undone, leaving **14 effective ratings**. The separate phone Good also persisted in IndexedDB. See [rating ledger](ratings.md).
- **19/19 observed Today `active_ms` responses** match the effective saved reviews at the response time. All five daily goals were reached. Day 1's final quick rating had no subsequent same-day Home fetch; its total is file-derived. The earlier Day 1 end total matches its three-review session.
- **6/6 completed nonempty session receipts** match independently counted reviews, kept memories and rounded memory-day gains. Day 1's unfinished quick burst has no completed receipt claim. Main cart/end counts and quick goal endings were inspected; the entire cart animation was not timing-tested.
- The daily new-exercise count was **1, 4, 0, 1, 2**, including one preexisting seed finishing event on Day 1. No ten-new limit was exceeded; this was not a saturation test.
- **5/5 captured main-page rating responses** match a unique saved rating and next due date. Quick ratings were checked against chosen actions and saved rows; their network responses were not instrumented.
- Of eight captured queue entries, seven due values match the latest effective saved state's due date directly. One Day 1 hypercorrection entry shows November 25 while the latest timestamp's stored state says November 24; the seed already contains inconsistent historical before/after chains. The replay logic is `packages/core/src/scheduler.ts:79`. This audit did not independently replay that seed history, so it does not claim an eight-for-eight due proof or a new scheduling bug. Both dates were overdue that morning.
- Day 1's Again became due December 1 at 08:18, so not appearing at the next 08:00 opening was correct; it returned on Day 3. The Day 2 missed FSRS Fact was due December 2 at 08:06 and returned on Day 4. No missed calendar day was simulated.
- The source note and linked skill goal survived. Tutor-created exercises retained Codex/model/prompt provenance. Explain suggestions remained separate from my final ratings; the failed rating retry produced no duplicate.
- **32/32 saved citations** were opened across both chats in the final bounded pass. The corresponding screenshots and source labels are indexed in `citations.jsonl`. This checks navigation and inspected passages, not a claim of universal model accuracy.

## What passed

- Local HTML book import preserved usable title, author, full ending and all twelve chapter headings.
- Long-book section jumps, selected passages and citation returns worked through Chapters I–V without losing the main reading source.
- Tutor used the linked science-explainer goal when asked for an application.
- Current-section context worked without naming the chapter; spoiler-free requests stayed within the current scene and an explicit ending request was answered.
- Selected → ask → clear → new selection used the new words; saved requests confirm the selection values.
- Cross-source answers connected to The Story Spine and their source entries opened.
- Stop offered retry; retry completed; saved chats retained the replies across day changes.
- Correct and deliberately wrong Explain answers received useful feedback; manual key-point correction and chosen ratings remained available.
- Failed rating write retained the answer; retry saved once. Undo removed time credit and restored the exercise to due.
- Quick review ran each day; Days 2–5 reached and displayed the goal ending. Day 1's quick burst saved its rating before interruption.
- Phone review explained absent AI and supported manual marking/rating with persisted data.
- All owned pages/context were closed at the end; shared WebKit and supplied servers were left running. Git tracked files remained unchanged.
