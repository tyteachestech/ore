# Tutor learner — five attempted page days

I imported Bertrand Russell’s **The Problems of Philosophy**, read portions of Chapters I–V on November 30–December 4 page dates, and tested selected passages, next-section and named-chapter questions, an ending question, a cross-library question, a stated learning goal, reopening chats, stopping/retrying, review and quick quiz. I used the supplied release WebKit pages, one context at a time, at most two pages, and the iPhone copy on Day 3. **Two tutor interaction findings reproduced. This is not a completed five-day AI/scheduling validation:** the Mac bridge returned `null` for every tutor request and ignored page dates; the phone had an independent seed without the new book/chat. No real tutor answer or citation was available to assess. I did not claim spoiler handling, use of goals, retrieval quality, AI grading fairness, daily new-exercise limits, missed-day behavior, or Mac–phone chat continuity passed. No product files, servers, installed app or personal library were changed. [Chronological friction log](log.md).

## Findings, ordered by cost

### T1 — Clearing Selected loses keyboard focus and can put the removed passage back

**S2 · Mac · Reproduced across Chapters I, II, IV and V.** The learner cannot reliably exclude a passage before asking a broader question. Continuing to type can act on the reader instead of the chat.

1. From a fresh Mac page on this run’s library, open **The Problems of Philosophy, by Bertrand Russell** from Home. Open the tutor with Command-J and dock it beside the reader.
2. Hover the reader’s outline and open Chapter I, II or V. Drag across the first sentence of a paragraph. The highlight popup and **Selected** chip appear.
3. Hover Selected and click its ×, labelled **Leave the selected words out**.
4. Immediately click the message field, type a question about the whole chapter, and send it.
5. Separately repeat step 3 and type directly, without clicking the message field first.

**Expected:** × removes the passage from the next message and leaves focus in the composer. Ordinary typing writes the message.

**Actual:** the chip disappears but focus falls to `BODY`. Clicking the composer promptly brings the chip back and includes the excluded quote in the sent/saved message. On Day 4, typing `Explain the chapter as a whole, without the selected words.` directly after × triggered reader shortcuts, closed the tutor, and saved ` the chapter as a whole, without the selected words.` into the source note. The note was previously empty. This unintended edit occurred once; the underlying lost focus was independently confirmed twice, including after 300 ms. No existing note text was lost.

**Reproduction counts:** unwanted quote saved **3/3 immediate-refocus attempts** on Days 1, 2 and 5. Day 2’s chip count was **0 after ×, 1 after refocusing/filling**; Day 5 reproduced using a real click and ordinary keyboard typing. Focus loss confirmed **2/2 explicitly inspected attempts** on Days 4 and 5. A delayed-refocus control on Day 4 kept the quote excluded; this is timing-sensitive, not an unconditional failure.

**Evidence:** [selection before removal](d1-new-selection.png), [removed chip](d2-chip-cleared.png), [excluded quote sent anyway](d2-cleared-sent.png), [ordinary typing reached the note](d4-clear-real-typing.png), [focus repeat](d4-clear-focus-repeat.png), [Chapter V repeat](d5-clear-repeat.png). `final-files.json` includes the unintended `notes.md` and chat files; `audit.json` includes all saved turns. The original chat `mx3gimwp-1` retains the Chapter I and II quotes, and `mx966g1u-1` retains the Chapter V quote.

**Suspected code:** `apps/desktop/src/Tutor.tsx:689` clears the chip and focuses the field within the same click; `Tutor.tsx:476–479` resets exclusion on a new selection and retains recent selection on focus. `apps/desktop/src/App.tsx:2453` offers the last selection for 600 ms. `apps/desktop/src/Reader.tsx:872` publishes and clears popup selection. These are investigation points; the exact focus-stealing event was not traced. This is distinct from F900’s saved-exercise button.

### T2 — A follow-up sent while a saved chat opens goes into another chat and disappears from view

**S2 · Mac · Reproduced 2/2: once at normal speed, once with a 1,500 ms chat-read delay.** Returning the next day should preserve the conversation’s context; this instead splits it without telling the learner.

1. From a fresh page, open the book and tutor. Have a saved chat available; this run’s title starts **I have just started chapter I…**.
2. Start a new blank chat, open Chats, and choose the saved conversation.
3. Before that conversation finishes loading, paste a follow-up into the enabled composer and send it. A controlled reproduction uses the supplied `window.__ORE_SLOW = { chat: 1500 }` hook after opening the list and before choosing its row.
4. Watch the new message appear, then wait for the chosen conversation to arrive. Open Chats to find the follow-up again.

**Expected:** the chosen conversation receives the follow-up, or the composer clearly waits for it to open.

**Actual:** the follow-up is sent under a new chat ID. When the old chat finishes loading, its turns replace the new message on screen. The follow-up survives as a separate chat, with none of the intended conversation’s history. No loading state or disabled Send prevented this.

**Evidence:** Day 2’s `Summarize chapter II in plain language…` became `chats/mx4vvtsy-1.json`, separate from `mx3gimwp-1.json`. The delayed repeat’s `Second-day follow-up: why is matter an inference?` became `chats/mx4vyt2i-5.json`. Compare [new follow-up on screen](d2-open-chat-race.png) with [old conversation replacing it](d2-chat-race-settled.png), and [reopened chat](d2-summary.png). `responses.jsonl` records the distinct `--chat` IDs; `audit.json` and `final-files.json` prove both messages remain saved. This finding does not depend on receiving an AI answer.

**Suspected code:** `apps/desktop/src/Tutor.tsx:372–381` awaits a serialized chat read, then unconditionally replaces turns and metadata. It does not check whether a message was sent while the read was pending. `Tutor.tsx:1251–1254` closes the picker and starts that read without awaiting it. Related to F496’s asynchronous chat-switch problem, but a different path: F496 covers retrying a failed save; neither reproduction here involved a failed save.

## Test environment blockers

These are not promoted to product findings or regressions.

- **Real AI was not active on port 1768.** Every captured `tutor` response was JSON `null`; Explain grading also returned an unexpected reply. The app showed an error and Retry. In `apps/desktop/scripts/mock/bridge.ts:48–55`, an AI request with no real-AI flag and no canned response returns exactly `null`. That behavior strongly indicates the promised bridge settings were absent. I requested an external check and did not restart or reconfigure anything.
- **The bridge ignored page time.** For example, the Day 1 source request used the page’s 16:02Z time while its saved `captured_at` was 15:10Z. Every subsequent Mac rating was stamped November 30 despite December page dates. Day 2 Home still showed 11/10 minutes. `bridge.ts:43` only forwards clock offsets when `ORE_BRIDGE_PAGE_CLOCK` is enabled. This does not establish a recurrence of F739.
- **No phone sync path was supplied.** Day 3’s separate seed lacked both the added book and saved Mac chats; [search found no chat](d3-phone-chat-search.png). I did not copy files into its IndexedDB. Its own reviews worked at the correct December 2 date.
- **Gutenberg returned HTTP 503.** The app refused the URL with a useful next step. I downloaded the public-domain HTML from the [GITenberg copy](https://github.com/GITenberg/The-Problems-of-Philosophy_5827/blob/master/5827-h/5827-h.htm) into this output folder and added its file path through the app. The resulting source preserves all fifteen chapter headings and the final bibliographical section. This used a full book in HTML, not an EPUB import.

## Day and saved-file audit

The Mac seed had **6 sources and 8 exercises**; the final library has **7 sources and the same 8 exercises**. Background exercise generation was not demonstrated. [Audit script](audit.cjs), [audit output](audit.json), [initial files](initial-files.json), [final files](final-files.json), and [phone IndexedDB records](d3-phone-files.json) preserve the checks. Phone storage was read only for the audit; all its edits came through the app.

| Journey | Saved ratings | Credited review | Receipt check |
|---|---|---|---|
| Day 1, Mac | Good, Again, Good, Good | 643,454 ms = 10:43.454 | 11 min; 3 kept, 1 missed, +42 days, one Learning gem; saved session agrees |
| Day 2, Mac quick quiz | Good | 61,871 ms = 1:01.871 | Rating saved; no settled receipt captured |
| Day 3, iPhone | Good ×4 | 640,501 ms = 10:40.501 | 11 min; 4 kept, +2 months; session records 75 depth days and three gems |
| Days 3–5, Mac | No further ratings | 0 additional | Goal already met according to the wrong bridge date; no valid new daily loop |

Every rating’s exercise, answer, chosen rating, timestamp and next due date is in `audit.json`. All nine choices match the saved records. The Mac Explain answer and the phone Explain answer were self-marked after AI was unavailable; these are not AI-grade fairness results. The intentionally reversed agent/workflow answer received my Again. The Mac’s next due dates are December 6, 1, 16, 15 and 3 respectively, all calculated from the bridge’s November 30 clock. The phone’s are December 10, 21, 20 and 19, calculated from December 2.

Credit uses `min(elapsed_ms, 180000)` per rating (`packages/core/src/study.ts:145`; the UI cap is also in `review-session.ts`). Clock advances supplied 10.5 minutes of simulated thinking for each full session; these totals are not wall-clock learning time. Day 1’s four ratings sum to 643,454 ms; all five Mac ratings sum to 705,325 ms. The phone’s four sum to 640,501 ms. Reading and tutor time did not add review credit.

## Known rows seen come back

No previously fixed row was conclusively shown to recur. F739-like dates were traced to the supplied bridge gate; F496 is related to T2 but concerns another transition. F900 is distinct from T1. Known open visual/layout issues were not re-reported.

## What passed

- The full book added through the app; title, author, fifteen chapters and final section are saved.
- Hovering the outline opened successive chapters in the long source; highlights persisted through reloads.
- A normal selected passage appeared above its message and persisted in the saved conversation.
- Failed tutor messages survived closing/reopening; errors offered Retry.
- A deliberately delayed request could be stopped, showed Stopped, and could be retried. Streaming real-answer cancellation remains untested.
- Explain review offered manual key-point marks and learner-chosen ratings when AI was unavailable, on both platforms.
- The iPhone explicitly said answer checking runs on the Mac; its local review loop reached the goal.
- Main-review receipts matched saved session counts and capped time; the phone’s bonus ring showed 11 minutes.
- Quick quiz opened an exercise and dismissed on Days 2–5; Day 2 also saved a rating. Day 1’s attempt emitted its shell event before listeners registered and is an invalid harness attempt, not a product failure.
- Owned pages and contexts were closed; shared WebKit and supplied services were left running. No repo changes or commits were made.

## Where the minutes went

Reading duration and recovery time were not continuously timed. Tool orchestration is not reported as learner time. Waiting below contains only the recorded intervals; it is not an additive total of the day. The full ten-minute Mac loop could not validly repeat after Day 1 because the bridge did not move days.

| Day | Review | Reading | Adding | Waiting | Lost/recovery |
|---|---|---|---|---|---|
| 1 | 10:43.454 credited, mostly simulated | Chapter I passages; duration unmetered | One whole book; 909 ms local add interval | Immediate null tutor responses; initial failed request observed within 10.255 s, an upper bound | HTTP 503 detour; selected passage sent after removal |
| 2 | 1:01.871 credited, stored on Nov 30 | Chapter II; reopened chat | None | Reload 330 ms; summary-to-failure capture 75 ms; deliberate 1,500 ms chat read | Two follow-ups split from intended chat; excluded quote reattached |
| 3 | iPhone 10:40.501 credited, mostly simulated | Chapter III on Mac; phone chat unavailable | None | Ending-question failure capture 188 ms; phone Explain 56 ms | Could not continue the Mac chat on independent phone seed |
| 4 | Quick quiz opened; no rating | Chapter IV, cross-source comparison attempted | No new source; unintended source-note edit | Retry 63 ms; injected 5 s/10 s delay used only to exercise Stop | Clear Selected sent keyboard input into reader/note; recovery seconds unmetered |
| 5 | Quick quiz opened; no rating | Chapter V; goal-oriented explanation attempted | None | Goal question failure capture 174 ms | Immediate-refocus selection bug repeated; AI/scheduling remained blocked |

## Felt slow

All recorded exact action intervals, slowest first. `performance.now()` surrounded each action; some include screenshot capture and automation scheduling, so these are upper bounds on usable-screen latency. They do **not** prove that the first visual response took that long. No repeated blank wait over one second was established. Real AI latency could not be measured.

| Interval | Day | ms |
|---|---:|---:|
| Local book add through dialog close and screenshot | 1 | 909 |
| Reload to Start review available | 2 | 330 |
| Good rating to next Check available | 1 | 201 |
| Ending question to failure capture | 3 | 188 |
| Goal-oriented question to failure capture | 5 | 174 |
| Tutor Retry to failure capture | 1 | 157 |
| Selected message send to wait control gone | 1 | 82 |
| Named chapter question to failure capture | 2 | 75 |
| Stopped request Retry to wait control gone | 4 | 63 |
| iPhone Explain Check to ratings available | 3 | 56 |
| Mac Explain Check to ratings available | 1 | 47 |
| Fact Check to ratings available | 1 | 45 |
| Intentionally wrong Fact Check to ratings available | 1 | 39 |

Additional bounds: the first tutor failure was observed within **10,255 ms**, but its readiness selector was wrong, so this is not an exact latency. Injected 1,500 ms chat and 5,000/10,000 ms tutor delays are reproduction controls, not measured service slowness. Gutenberg’s failure duration was not reliably captured. Selector timeouts, the quick-quiz listener race and time spent reading code are excluded from latency totals. Reading code was necessary to distinguish the bridge configuration from F739, understand the three-minute cap, and diagnose the chat/selection transitions; those are tester costs rather than claimed ordinary learner waits.
