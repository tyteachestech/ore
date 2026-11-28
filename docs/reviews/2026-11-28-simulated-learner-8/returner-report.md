# Returner — back after three months

Used the supplied release Mac page and touch-enabled iPhone page in WebKit, at 1280×800 and 390×844 with 2× screenshots, on checkout `34f44a2f0ca6b11a6cf061786881efcebb60fd31`. Day 1 was **February 9, 2027**, 90 calendar days after the last review's Pacific date, November 11; Day 2 used the phone, Day 3 the Mac, Day 4 was missed, and Day 5 returned to the Mac. Covered Home, review to the Day 1 goal, real grading, a failed rating and retry, the phone's two-minute return and manual marking, skill strength, reading/search, unfinished answers, and calendar/file checks. **One confirmed finding: unfinished writing and its saved active time silently expire after a missed day.** A focused Day 7 extension reproduced it a second time. Skipped imports, Feed, tutor practice, native iOS/simulator behavior, sync, and visual taste. The supplied library has **67 sources, 38 exercise files, 11 retired exercises, and only three historical ratings across two exercises**: it cannot establish behavior under a large learned backlog or a previously earned nonzero level. [Friction log](log.md).

## Findings

### 1. A missed day silently discards the unfinished answer and its saved time

**S1 — loss of unfinished writing · Mac.** No saved rating was lost. This is an existing expiry policy causing learner-visible loss, rather than a failed disk write.

I left an Explain answer unfinished on Day 3. On Day 5 the same unchanged question appeared with an empty answer field. Its **84 characters and 71,942 ms** had been saved before leaving. I wrote a second partial answer on Day 5, confirmed it restored during that day, skipped another day, and opened a fresh page on Day 7: its **119 characters and 102,425 ms** also disappeared. No warning explained the expiry, and no recovery was offered. The unfinished question was never rated in between.

**Reproduce from a fresh Mac page using the supplied library:**

1. Set the page to a future morning before loading. From Home choose Start review, Deselect all, select No skill, and start. The first new exercise asks: “An AI tutor gives useful answers that sound human. How would you assess a developer’s further claim that it reasons the way people do?”
2. Type a partial answer and choose Think so. Spend time on it, then leave Review without checking or rating it.
3. Start another No skill review that day. The answer restores. Leave again.
4. Move forward one day without reviewing, then forward one more day. Reload or open a fresh page in the same browser context, preserving its storage.
5. Start the same No skill review. The same question is blank. Its saved confidence and active time are unavailable too.

**Expected:** interruption and a missed day preserve unfinished writing, or provide an explicit, recoverable way to start the answer afresh. The daily-session agreement says sessions get cut short, missed days carry no penalty, and Esc leaves nothing lost. **Actual:** the answer is silently treated as expired after 24 hours; a subsequent draft-store write deletes the expired entry. I had to inspect the code to learn why it vanished. The screen should explain any deliberate fresh-attempt rule and let the learner recover their previous work.

**Reproduction: 2/2 independent draft instances**, Day 3 → Day 5 and Day 5 → Day 7; the second includes a same-day restoration control and a fresh-page return. The clock moved forward only. The active-time figures include simulated time, not measured human effort.

**Evidence:** [first blank return](day5-resumed.png), [first saved draft](day3-draft.json), [second answer before leaving](day5-repeat-draft-before.png), [same-day restoration](day5-same-day-draft-restored.png), [second saved draft](day5-repeat-draft.json), [second blank return](day7-repeat-draft-lost.png), [expired store](day7-draft.json). Exercise ID: `01M73GRQKWNAN5DPHZ9FHXY67Q`.

**Cause inspected:** `apps/desktop/src/util.ts:53` sets `DRAFT_MS` to 24 hours; `:88` tests freshness; `:120` removes expired entries on a flush; `:143` refuses to return them. `apps/desktop/src/Review.tsx:75` uses this store for answer text, confidence and elapsed time. `apps/desktop/test/kept.test.ts:25` explicitly tests expiry. The comment at `util.ts:52` cites D65's daily slice to justify asking anew tomorrow; I found no explicit draft-expiry decision in D65. **The policy needs a decision, not merely a regression patch.** No implementation was changed.

## Known rows and recent repairs

- **No confirmed recurrence of a known fixed row.** The finding shares the interruption theme of F796, but differs: F796 preserves time while an answer remains in the draft store; this run loses the entire expired draft. Same-day restoration still worked.
- **F739 held:** page dates reached the bridge; saved reviews and due dates moved to February, and later days reset their own minutes and new-exercise count.
- **#604 / F901 held:** Home initially focused Start review. In the focused follow-up, leaving a palette-opened source returned focus to Start review. [Evidence](regression-home-focus.png).
- **#604 / F902 held in the exercised path:** the reader exposed a named region and keyboard passage selection populated its polite live status. [Evidence](regression-reader-name.png).
- **#600 / F891 partial check:** phone search displayed Key point on its own line at both normal and 28/17 text scale. This used an existing medium-length title, not the original long-title/source-note combination. [Large-text evidence](day2-search-large.png).
- The other #600/#604 fixes concern Feed, import, tutor practice, finish feedback, and archived answers. They were not exercised; this is not blanket verification of either PR. Known out-of-scope visual issues were not promoted into findings.

## What the return felt like

Home made the first visit approachable: **0 of 10 min**, “Two minutes is plenty today,” a quiet **2 minutes** alternative, and no standing backlog count. I used the full review on Day 1 and the short alternative on the phone. The short session ended at the rating crossing two minutes, with no skill picker; its partial day survived reload. The Mac remembered the skill page I had last opened on Day 1, so Day 3 required one Home click; that was restored navigation, not a broken launch.

The oldest two historical exercises appeared on Day 1, then stopped occupying the next sessions. Their saved next dates became **February 19** and **April 16**. Day 3 started with the two new exercises missed on Day 1. Day 5 started with the ANI/AGI/ASI and backend-API exercises now due. These sessions did not repeatedly flood with the original oldest exercises.

However, each morning had only **two previously reviewed exercises due**. The other ten queue entries were new. D144 inserts a new exercise every fifth place **while due exercises last**; with only two due, new material correctly begins in position three. This run did not test sustained one-in-five mixing, the ten-new cap being exhausted, or D360's rescue from a long run of likely misses. Initial modeled recall chances were above its 0.5 threshold: 0.5788/0.5688 on Day 1, 0.7662/0.7662 on Day 3, and 0.8809/0.8809 on Day 5.

All starting levels were zero. Computer Science gained one cut gem on Day 1 and retained it through Day 5; its saved stability was 49.76794834 days, above the 21-day threshold. The phone's independent successful recall raised its Learning/Teaching memory to 22.09208397 days and one cut gem in each skill. Levels remained zero because five cut memories are needed for level 1. This is truthful, calm behavior, but does not test loss or preservation of an already earned higher level. [Mac skill](day1-skill.png), [phone skill](day2-learning.png).

## File and count checks

Last baseline review: `2026-11-12T02:46:54.733Z`, November 11 at 18:46 Pacific. Of the 27 non-retired exercises, two already had reviews and 25 were unseen. A card file may still say draft after its first rating: review history determines its effective state.

| Visit | Prior exercises due at opening | New admitted / waiting beyond cap | Ratings saved | First-time ratings | Goal credit | End-screen check |
|---|---:|---:|---:|---:|---|---|
| Day 1 · Feb 9 · Mac | 2 | 10 / 15 | 6 | 4 | 10:43.698 | Receipt: 4 kept, +46 days, 1 cut; Home goal met |
| Day 2 · Feb 10 · phone | 2 in independent seed | 10 / 15 from seed | 1 | 0 | 2:58.765 | 2 min, 1 kept, +20 days, 1 cut |
| Day 3 · Feb 11 · Mac | 2 | 10 / 11 | 2 | 0 | 3:15.291 | 3 min, 2 kept, +4 days |
| Day 4 · Feb 12 · missed | Not opened | Not measured | 0 | 0 | 0 | No session |
| Day 5 · Feb 13 · Mac | 2 | 10 / 11 | 2 | 0 | 4:23.520 | 4 min, 2 kept, +28 days |

The phone seed calculation is from its separate baseline; no phone queue response was intercepted. The Day 1 screenshot was captured mid-animation, so **the fully settled Day 1 end-ring number was not verified**. Its saved receipt and Home were checked. Day 2/3/5 settled end screens were captured. [Day 2](day2-short-end.png), [Day 3](day3-end.png), [Day 5](day5-end.png).

Independent calculations from the files match all three Mac morning queue totals (**12**), waiting counts, rated time, session rating counts, kept counts, and memory-day sums. Review credit is `sum(min(elapsed_ms, 180000))`; memory-day gain is each kept exercise's positive stability gain capped at 30 days, summed and rounded. The Day 1 queue estimate was **940,000 ms / 15:40**; Day 3 the same; Day 5 **1,010,000 ms / 16:50**, matching the observed queue's Fact/Explain mix and 20/90-second defaults. The full backlog estimate stayed in the hover hint rather than standing over the session.

Day 5's weekly data retained Day 1 as met and Day 3 as short, with Day 4 empty. Day 2's phone activity is absent from Mac files because the supplied builds use independent copies; this is a harness boundary, not a sync finding. There were no February 12 ratings. The repetition extension made no further ratings. [Count checks](count-checks.json), [session arithmetic](session-checks.json), [daily audit](numbers.json), [Mac snapshots](final-files.json), [phone stored files](day2-indexeddb.json).

## What passed

- A calm return invitation offered a short session without demanding the backlog be cleared.
- Day 1's full review met the ten-minute goal; the next exercise remained available.
- The phone's short return ended automatically and remained a partial day after reload.
- AI checking had visible feedback; final ratings remained my choice and were saved with the model stamp.
- The phone explained the lack of AI and let me mark key points and rate manually.
- A forced rating failure preserved the answer; retry saved one rating, with no duplicate.
- Previously missed exercises came before new material on Day 3.
- The two oldest baseline exercises stayed out of subsequent sessions after being rescheduled.
- A missed day did not erase ratings, reset earned gem counts, or add guilt copy.
- Phone Find reopened the saved retrieval passage; search distinguished its Key point at large text.
- Same-day unfinished-answer restoration worked; cross-day expiry is the finding above.

## Where the minutes went

These are instrumented/simulated sessions, **not a human-speed benchmark**. Credited review time includes 445 seconds advanced on Day 1, 125 on Day 2, and 180 on Day 5. Unrated drafts separately include 45 seconds advanced on Day 3 and 30 on Day 5. Some on-screen time also includes inspection/automation overhead. Reading was not continuously timed. Waiting overlaps review and must not be added to it. “Lost” is preserved work later made unavailable, not an extra clock interval to add.

| Day | Review credited | Reading | Adding | Measured waiting | Lost |
|---|---|---|---|---|---|
| 1 | 10:43.698 | Answer/source excerpts; not separately timed | 0 | Grading 37.367 s; other actions listed below | None observed |
| 2 | 2:58.765 | Prompt-writing passage, skill and search; untimed | 0 | Open Today 1.177 s; other actions below | None observed |
| 3 | 3:15.291 | Answer/source excerpts; untimed | 0 | Grading 9.929 s; failed-save feedback 0.120 s | 84-character draft and 71.942 s stored time later unavailable |
| 4 | 0 | 0 | 0 | 0 | No visit |
| 5 | 4:23.520 | Answer/source excerpts; untimed | 0 | Grading 29.939 s; other actions below | First draft gone; rewrote 119 characters, then lost them in the repeat |
| Day 7 repeat only | 0 | Named-reader/focus regression check; untimed | 0 | No valid additional timed wait | Second draft and 102.425 s stored time unavailable |

Total stored draft time lost across the two cases: **174.367 seconds**, including **75 seconds explicitly advanced**. This is not a claim of 174 seconds of real human work.

## Felt slow

The longest valid measured action was **16.996 seconds** for Explain grading. Every grading wait showed Checking your answer. No repeatable silent wait over one second or ignored press was established. Completion over 100 ms alone does not prove the first response was silent.

| Day | Action | Milliseconds |
|---|---|---:|
| 5 | Day 5 grade ANI | 16,996 |
| 1 | Grade backend Explain | 15,997 |
| 5 | Day 5 grade backend | 12,943 |
| 1 | Grade ANI Explain | 12,441 |
| 3 | Day 3 grade AGI routes | 9,929 |
| 1 | First Explain grading (bridge performance.now) | 8,929 |
| 1 | Open Home | 1,443 |
| 2 | Open phone Today | 1,177 |
| 5 | Leave second unfinished answer | 847 |
| 1 | Leave at goal | 834 |
| 3 | Leave unfinished answer | 819 |
| 5 | Start Day 5 review | 814 |
| 1 | Begin Day 1 review | 809 |
| 3 | Start Day 3 review | 800 |
| 1 | Open Home | 331 |
| 1 | Rate ANI Good | 328 |
| 5 | Day 5 reload after missed day | 257 |
| 3 | Day 3 go Home | 242 |
| 2 | Phone reopen prompt-writing source | 231 |
| 1 | Rate backend Good | 226 |
| 1 | Rate API Good | 219 |
| 1 | Rate AGI routes Again | 214 |
| 1 | Rate first Hard | 212 |
| 1 | Rate Again | 210 |
| 3 | Retry saved rating | 203 |
| 2 | Phone search retrieval | 187 |
| 2 | Phone two-minute return | 120 |
| 3 | Rating failure feedback | 120 |
| 2 | Phone Good ends short session | 103 |
| 2 | Phone Check without AI | 65 |
| 1 | Reveal API answer | 43 |
| 1 | No idea recursive improvement | 35 |
| 1 | Start review picker | 30 |

The 49 ms raw entry labelled Grade first Explain was only answer reveal; it is replaced above with the actual 8,929 ms bridge measurement. The initial Home load and restarted active-client load are both retained. Wrong-selector timeouts (including a 120-second wait for “Another hint” when the button actually said “More”), fixed screenshot settling waits, and the assumption that a resumed app would open Home are harness errors and excluded from learner wait totals. [Raw timings](timings.jsonl).

## Boundaries and cleanup

All authored files are inside `codex-out/returner/`; no product files, findings rows, Git commits, installed apps, live library, other tester folders, servers, or watchers were changed. Library writes came only from the app. The existing untracked `docs/reviews/2026-11-28-simulated-learner-8/` directory was left untouched. No tests/builds or extra browsers were launched.

**Cleanup exception:** the initial noninteractive Node client lost stdin and retained one idle Home page. Stopping that owned client (PID **40204**) was denied by the sandbox. It remained at the final check. The replacement active journey used one context and one page at a time; that context and its connection were closed. Thus the intended one-context limit was exceeded by the initial idle context, although at most two owned pages were open. The shared WebKit server and other testers were not stopped. The driver is an interactive helper, not a complete replay script; reproduction steps and saved evidence are the replay specification.
