# Student: seven days before a microeconomics exam

I used the Mac release build from an empty library across November 28–December 4, 2026, with the exam on Day 7, and the independent iPhone build on Day 4. The journey covered five course sources, reading and Key points, 20 ratings, an increased review goal and plan, tutor Practice, questions written on Economics, saved answers becoming exercises, and a failed note save followed by recovery. One new bug interrupted the question-to-exercise workflow. A documented PDF limitation and an exam-prep limitation also cost effort. I used a two-page MIT lecture **handout**, rather than a slide deck, and one OpenStax section, rather than a whole chapter; these narrow import coverage. I skipped pure appearance, unrelated known rows, native simulator/keyboard behaviour, sync between the independently seeded libraries, and video playback that this harness does not provide. This is a compressed simulation, not seven real days or a claim of full exam readiness.

## Findings, ordered by the cost in this journey

### 1. Some long questions open the reader instead of the answer form — S2, Mac, new

On Day 1, my first self-written exam question opened a reader with my question repeated as its source text. I worked around it by writing a source note and finishing that source. On Day 6, another question opened the expected answer form, exposing the inconsistency. A second long question reproduced the wrong route after reload. This changed how I made exercises, rather than merely changing a label.

1. From a fresh Mac page, open a skill, then Questions → Add a question.
2. Paste exactly: `Past exam: If consumer preferences are U(x,y)=min{x,y}, why does purchasing only good x fail to raise utility?`
3. Press Enter and wait for the question to save. Reload, return to the skill, and click that question.
4. Compare with `Past exam: Why does Pedro's food-stamp budget constraint have a flat section before it slopes downward?`, which opens the answer form correctly.

**Expected:** A question I typed opens its answer form, including Answered + exercise, consistently. **Actual:** The first question opens a separate source reader with Source note and Finish. The skill row also repeats the truncated source title. A nearby question of similar length opens the correct form.

**Reproduction:** Two distinct failing questions; the original on Days 1 and 6, and the second after a fresh reload on Day 6. Two comparison questions opened correctly. The measured second failing open took 237 ms; the loss was the wrong destination and extra workflow, not loading speed. No question text was lost.

**Evidence:** [question row](day6-long-question-row.png), [wrong destination](day6-long-question-wrong-route.png), [correct answer form](day6-question-opening.png), [saved answer/exercise handoff](day6-own-question-exercise.png), and `day6-library.json`.

**Suspected cause:** `apps/desktop/src/Questions.tsx:24–27` decides whether a question was typed by reconstructing its source title using a raw 77-character cut. `packages/core/src/ingest/index.ts:793–799` now shortens titles between words or at a sentence boundary. When those strings differ, `apps/desktop/src/SkillPage.tsx:761, 829–844` treats the typed question as a highlighted source passage. This looks like a downstream regression from F758's title change, **not a recurrence of F758's original cut-word appearance issue**. No matching existing findings row was found.

### 2. The past paper silently loses its budget graph — S2, Mac, existing documented limitation

The exam asks me to draw a budget constraint, then supplies its graphical answer. Ore's reading text keeps “Graphically” and stray labels but loses the graph. I cannot compare my drawn answer with the model answer in the normal reader. Opening Original recovers it.

1. From a fresh Mac page, add [MIT 14.01 Fall 2023 midterm with solutions](https://ocw.mit.edu/courses/14-01-principles-of-microeconomics-fall-2023/mit14_01_f23_midterm.pdf), or reopen its saved source.
2. Read page 2, Consumer Theory, question 1, through “Graphically”.
3. Open the Original tab and compare page 2 with the reading text.

**Expected:** The graph is present, or its absence is explicitly marked with a route to the original. **Actual:** Only disconnected graph labels survive, with no missing-graph notice. Original has the red, kinked budget line.

**Reproduction:** Same missing graph verified twice, Days 2 and 6, the latter after reload. Original recovered it both times; the second opening took 844 ms. This is not two independent PDF-import attempts.

**Evidence:** [Day 2 comparison](day2-exam-original-ready.png), [Day 6 comparison](day6-exam-original-ready.png). The canonical `doc.md` contains no figure for this graph; the original PDF remains available.

**Known status/cause:** Already documented in `docs/reviews/2026-11-06-import-promise.md:25` and `packages/core/src/ingest/pdf-figures.ts:5–9`: figures drawn as vector paths are not kept. Included here because it materially affected this student's work; it is **not a newly discovered gap**. Nearby inline-math damage overlaps open F148/F150 and is not filed again.

### 3. No early rehearsal of saved exercises before the exam — S2 impact, Mac, product-fit gap

The 20-minute goal and the written plan mentioning December 4 saved correctly, but neither provides an exam date or changes what Review offers. Three exercises from my perfect-complements exam question were next due on December 7, 8 and 10. I could request new tutor Practice, but could not use Review this source for a final rehearsal of those saved exercises.

1. Use a source whose exercises have been rated Good and whose saved due dates are later than the intended exam.
2. From a fresh page, open that source and choose Source actions → Review this source.
3. Repeat the next morning, still before those due dates.

**Expected for this student:** A clear route to an optional rehearsal before the exam, without claiming that it is a due review. **Actual:** Review briefly opens, returns to the source, and says “Nothing from this source is due right now.” The message offers no Practice action. The plan remains a cue sentence; it does not express a scheduling deadline.

**Reproduction:** Verified on Days 6 and 7; measured responses 572 ms and 573 ms. There was an additional initial Day 6 attempt whose short-lived message was not captured, so it is excluded from the count.

**Evidence:** [Day 6 message](day6-exam-refresh-ready.png), [exam-morning message](day7-no-early-review.png), [goal and plan on exam morning](day7-home.png), `daily-audit.json` → saved due dates.

**Scope:** This follows the current habit-oriented design; it is **not incorrect FSRS arithmetic or a regression**. `packages/core/src/study.ts:211–213` excludes exercises not due unless they owe a retry, and `apps/desktop/src/review-session.ts:71–75` supplies the message. Tutor Practice did work, with roughly 16–22 seconds per turn in this run. The missing student capability is deliberate rehearsal of already-saved material before a date; deciding whether Ore should offer that is a product decision.

## Exam preparation: what the controls actually did

- **Goal:** 10 → 20 minutes on Day 3, persisted through Day 7. It measures review only. Reading, capture and tutor practice did not falsely increase it.
- **Plan:** “After breakfast, until my microeconomics exam on December 4, I review.” persisted. This is text, not an interpreted exam deadline.
- **New-exercise limit:** Stayed at 10/day. I introduced at most six in one day and did not exhaust the allowance. At the end of Day 7, 16 of 26 exercises had ever been rated; four were first rated that day. Ten remained unseen, six fit the remaining daily allowance, and `today` reported four waiting outside it. This verifies the counts, not the experience of hitting the limit. Source-scoped review bypasses the new-exercise limit in code; I did not test exhausting that path.
- **Order:** Day 4 opened with the overdue demand/quantity distinction. Day 5 opened with the previously missed complements question, followed by the shortage question. Day 7 opened with fresh lecture-note exercises: completeness, transitivity, nonsatiation, then an indifference-curve case. The two questions explicitly answered with “Answered + exercise” had generated saved exercises, but were not reached in that short final session. This run does not demonstrate that the queue makes those questions unreachable.
- **Ending:** Day 2 continued after the 10-minute goal and a later session showed the day's 11 minutes with its own one-memory result. Shorter days showed their actual credited minutes, without pretending the 20-minute goal was met. The end screen measures memory work, not coverage of the exam syllabus.
- **Own questions:** The working answer form saved my answers about constant returns and the food-stamp budget constraint and generated two distinct exercises. Their IDs are `01M8YACZQC0SFSXGKDXV7G5RHN` and `01M8YAGV54TQZ3VK4MEA0Z8CKS`. The long-question bug was the obstacle, not an absence of exercise creation.

## Daily file checks

The canonical scratch-library files were read after each day into `dayN-library.json`; the phone's in-page files were read into `day4-phone-files.json`. The phone writes are in IndexedDB, not its on-disk seed. `daily-audit.json`, `today-responses.json`, `requests.jsonl` and `ratings-ui.jsonl` retain the comparisons. No library file was directly edited.

| Day / local date | Ratings | First introductions | Credited review | End/Home minute count | File checks |
| --- | ---: | ---: | ---: | --- | --- |
| 1 / Nov 28 | 0 | 0 | 0:00.000 | 0 of 10 | Five course sources + two question snippets; notes and highlights saved; drafts produced in background. |
| 2 / Nov 29 | 7 | 6 | 11:27.975 | 11 of 10 | Six-rating receipt then one-rating receipt; a miss returned after three intervening exercises; seven rating timestamps on this day. |
| 3 / Nov 30 | 2 | 2 | 2:18.379 | 2 of 20 | Goal and plan persisted; lecture 1 marked done, note and Key point saved. |
| 4 / Dec 1 | 3 | 2 | 4:10.720 | 4 of 20 | Mac ratings on Dec 1; separate phone reminder source Done with both note edits retained; no phone ratings. |
| 5 / Dec 2 | 2 | 0 | 1:47.844 | 1 of 20 | Missed concepts rated Good; tutor exercise has two evidence anchors; lecture 2 note and Finish persisted. |
| 6 / Dec 3 | 2 | 2 | 2:32.258 | 2 of 20 | Two answered questions each produced an exercise; second long-question reproduction; skill note recovered after injected failure and survived edit/reopen. |
| 7 / Dec 4 | 4 | 4 | 4:01.768 | 4 of 20 | Three Good and one Again; end receipt says four reviews and three kept; missed case next due Dec 5, and today's retry remains available. |

All seven saved `active_ms` totals matched the final observed `today` result for that day: **20 ratings, 1,578,944 ms (26:18.944) credited**. No ratings leaked into another simulated day. Existing schedules were replayed from the review logs, rather than treating the exercise files' original `state: draft` as their current schedule. Day 3 at 08:00 did not yet owe a Day 2 miss due at 08:08; it was overdue and appeared first on Day 4. The shortage question due Day 4 at 08:10 appeared on Day 5, after the short Day 4 session ended earlier.

**Clock limits:** `setSystemTime` moved days forward; timers were never installed/frozen. Deliberate within-day thinking advances exercised the counter. Successful ratings include 580, 90, 60, 60, 90 and 150 seconds of such advances on Days 2–7 respectively. Day 4 also had a 45-second advance before a failed automation attempt; its first rating reached the three-minute credit cap. Tool/selector delays therefore make credited review unsuitable as a real-person time study. Lecture 2 was finished on Day 5, but its drafting job ran across the clock jump and saved drafts on Day 6; they became eligible on Day 7. This artificial overnight jump while background work was pending is not reported as a product date bug.

## Known rows seen again / recent fixes checked

No confirmed recurrence of a fixed findings row.

- **F892 / #600:** Kept tutor exercise `01M8VQXXCRFSPV1P2MMMC34M16` retained two exact passage anchors and its AI provenance. File persistence checked; that exercise was not reached in Review, so its full Review-to-source navigation was not rechecked.
- **F893 / #600:** Both tell-apart answer fields enabled Send and submitted together with an empty main message field. Tutor feedback recognised both answers.
- **F900 / #604:** Keeping the tutor exercise with Enter moved focus to Message the tutor. Disk save subsequently verified.
- **F901 / #604:** Day 4 Home had Start review as `document.activeElement`. Other palette-return cases were not rechecked.
- **F902 / #604:** Reader regions used their source title, and ArrowDown updated a polite live region with the selected lecture passage. No screen-reader speech test was performed.
- **F884:** Day 2's miss returned after three intervening ratings, and its retry was saved separately.
- **F148/F150:** Existing inline PDF-math limitations were visible; no claim of worsening.
- F734's Home drafting visibility limitation was encountered around Day 1, but not isolated twice; it is not a finding or a claimed recurrence. F894, F905, F906 and the feed/podcast/search-specific fixes were outside this journey's verified paths.

## What passed

- OpenStax retained its source identity, three figures, three tables and section structure in the inspected section.
- The two YouTube lectures retained substantial timestamped transcripts and chapter navigation; playback itself was not assessed.
- PDF Original remained available and let me recover the missing graph.
- Mac notes, Key points, status changes and skill answers persisted across navigation and moved days.
- A failed skill-note save displayed “Notes not saved”, kept my typed text, and saved after the failure was cleared; a further edit survived reopening.
- AI feedback left the final rating to me, including when I chose Good against a stricter suggestion; the recorded rating matched my choice.
- Tutor Practice corrected an incomplete answer, offered a saved exercise with citations, and accepted the two-case answer through Send.
- The phone saved, finished, reopened and edited a text source; its no-AI message explicitly said exercises come from the Mac.
- The raised goal and review plan persisted, with short-day and bonus-minute accounting consistent with saved files.

## Where the minutes went

Reading/correction time was not continuously metered. “Unmetered” means not recorded, not zero. Waiting overlaps review or capture and must not be added to those columns. Credited review contains simulated dwell and automation delay as explained above. No confirmed blank wait over one second was isolated; completion times above 100 ms do not by themselves prove that pressed-state feedback was absent.

| Day | Review credited | Reading | Adding / saving | Waiting measured | Lost / detour |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00 | OpenStax, handout and first exam question; unmetered | Five imports: 14.157 s total | Same imports; Finish→quiz 0.804 s; drafting ran in background | First long question took the source-note/Finish route; duration unmetered. |
| 2 | 11:27.975 | Exam paper; unmetered | No added source | First Explain UI measurement 16.542 s; another grade completed after I could rate | Needed Original for graph; duration unmetered. |
| 3 | 2:18.379 | Lecture 1 and note; unmetered | Goal, plan and note saved | Explain 10.938 s; background drafting below | No additional confirmed detour. |
| 4 | 4:10.720 | Phone reminders; unmetered | Phone add 0.121 s | Explain 8.871 s; phone Finish→recall 0.392 s | New phone exercises require Mac, explicitly explained. Selector mistakes excluded from learner loss. |
| 5 | 1:47.844 | Lecture 2 and tutor evidence; unmetered | Tutor exercise saved; note/Finish | Two grades + four tutor turns: 98.396 s, including response-display caveats below | Waiting for successive tutor turns was the largest measured study interruption. |
| 6 | 2:32.258 | Exam comparison and answers; unmetered | Answered + exercise 0.207 s; two new question prompts | Grades 24.284 s; Original 0.844 s | Wrong question destination reproduced; early review refused in 0.572 s. Injected save failure is a test, not spontaneous data loss. |
| 7 | 4:01.768 | Final look at own exam question; unmetered | None | Explain 11.410 s; Fact check 0.042 s | Early review refused again in 0.573 s. |

## Felt slow

Measured with Node's monotonic `performance.now()` around UI actions. The table contains every successful recorded UI action, slowest first, including fast controls for comparison. Failed selector waits and setup errors are excluded. A rating's endpoint is the next review turn signal, not a measured paint. “Keep tutor exercise” measures immediate acknowledgement; the actual 226 ms save was separately verified. The initial Practice and final case-feedback timers end when generation finishes and text starts displaying; their typewriter tail was not separately measured. Other long feedback timers wait for the feedback/form they name.

| Day | Action / endpoint | Milliseconds |
| --- | --- | ---: |
| 5 | Tutor Practice exercise (generation complete; text still revealing) | 21,528 |
| 5 | Tutor tell-apart exercise | 20,464 |
| 5 | Tutor Practice feedback | 19,171 |
| 2 | Day 2 Explain grading | 16,542 |
| 5 | Tutor case feedback via Send (generation complete; text still revealing) | 15,981 |
| 6 | Day 6 Explain feedback | 12,400 |
| 6 | Day 6 second Explain feedback | 11,884 |
| 7 | Exam morning Explain feedback | 11,410 |
| 3 | Day 3 Explain check | 10,938 |
| 5 | Day 5 Explain feedback | 10,881 |
| 5 | Day 5 second Explain feedback | 10,371 |
| 4 | Day 4 confidence to feedback | 8,871 |
| 1 | YouTube lecture 1 | 4,872 |
| 1 | YouTube lecture 2 | 3,846 |
| 1 | Add OpenStax section | 1,817 |
| 1 | Past exam PDF | 1,815 |
| 1 | Lecture handout PDF | 1,807 |
| 6 | Open original exam PDF | 844 |
| 1 | Finish recall to quiz | 804 |
| 7 | Exam morning early source review | 573 |
| 6 | Attempt early source review | 572 |
| 4 | Phone Finish to recall | 392 |
| 2 | Day 2 reload Home | 255 |
| 6 | Open own long exam question | 237 |
| 6 | Day 6 Home reload | 229 |
| 7 | Exam morning open Home | 219 |
| 6 | Past-exam Answered plus exercise | 207 |
| 5 | Rate Good: On a supply-and-demand graph for sponsored video slots, supply slopes up an | 201 |
| 4 | Rate Good: You graph a table of how many workshop tickets buyers are willing and able  | 198 |
| 6 | Rate Good: Your video script says, “A higher platform fee leaves creators with less mo | 196 |
| 3 | Rate Good: You have a fixed budget for filming kits. Each usable kit needs one light a | 192 |
| 1 | Second exam question save | 187 |
| 7 | Rate Good: In Jonathan Gruber’s consumer-choice model, what does nonsatiation guarante | 187 |
| 5 | Rate Good: A consumer uses two goods in one-for-one pairs and can buy fractional quant | 185 |
| 2 | Rate Good: You have estimates of how many seats buyers would book and how many seats i | 181 |
| 2 | Rate Good: At the going rate on a freelance video-editing marketplace, clients want to | 181 |
| 4 | Day 4 Home reload | 180 |
| 6 | Rate Good: How would you use opportunity cost to work out what you give up by spending | 180 |
| 2 | Rate Again: On a supply-and-demand graph for sponsored video slots, supply slopes up an | 179 |
| 7 | Rate Good: A workshop buyer prefers the live session to the replay bundle and the repl | 162 |
| 5 | Day 5 open second lecture | 154 |
| 4 | Phone add study reminders | 121 |
| 4 | Rate Good: In economics, what type of claim can be checked against evidence about how  | 104 |
| 2 | Rate Again: You graph a table of how many workshop tickets buyers are willing and able  | 102 |
| 2 | Rate Good: On a supply-and-demand graph for sponsored video slots, supply slopes up an | 102 |
| 7 | Rate Again: A client values both editing time and animation time. Two service bundles a | 102 |
| 3 | Rate Again: A consumer uses two goods in one-for-one pairs and can buy fractional quant | 101 |
| 2 | Rate Good: In consumer choice, what are two goods called when they provide additional  | 100 |
| 7 | Rate Good: What does completeness require of a consumer’s preferences over bundles? | 98 |
| 2 | Rate Good: What condition makes a price the market equilibrium price? | 92 |
| 4 | Rate Good: In economics, what term means the value of the best alternative you give up | 91 |
| 1 | Read demand section | 79 |
| 7 | Exam morning Fact check | 42 |
| 2 | Second Explain check to ratings | 40 |
| 4 | Phone Finish without AI | 32 |
| 5 | Keep tutor exercise by keyboard | 24 |
| 1 | Save exam question on skill (keypress only; not save completion) | 4 |

### Background and backend waits

These are separately observed bridge request durations above one second, **not extra blocking learner waits** and not added to the UI totals. Import, grading and tutor requests overlap the UI measurements. Background enrichment continued while I could read. Capture started before this request instrumentation, so it is not a complete background-job inventory. Source IDs and full arguments are retained in `request-times.jsonl`.

| Day observed | Command | Milliseconds |
| --- | --- | ---: |
| 3 | `enrich 01M8HEF5BACJGM8BSCT519VQT1` | 72,796 |
| 1 | `enrich 01M8HE7TJRMZC858FJWAZB2X9V` | 54,439 |
| 3 | `key-points 01M8HEF5BACJGM8BSCT519VQT1` | 49,485 |
| 1 | `key-points 01M8HEBA85R9HMSS8E3ZEZ0405` | 44,771 |
| 1 | `enrich 01M8HEBA85R9HMSS8E3ZEZ0405` | 32,393 |
| 5 | `tutor Practice` | 21,376 |
| 5 | `tutor` | 19,639 |
| 5 | `tutor` | 18,597 |
| 5 | `tutor` | 15,781 |
| 6 | `grade 01M8PK5QVSJFGZBXH82Y7YGM9S` | 12,336 |
| 6 | `grade 01M8PK5QVR3MR39K1S5E95KNKS` | 11,520 |
| 7 | `grade 01M8YA6Y2JXGZN5DC9KCJ9P62H` | 11,091 |
| 3 | `grade 01M8HEM2ZVZXGP829FQ8TT3S9A` | 10,830 |
| 5 | `grade 01M8HEM2ZWY0CMPRH16X4AG851` | 10,749 |
| 2 | `grade 01M8HEJ2W9GC7NDTJJJNC4H12S` | 10,707 |
| 5 | `grade 01M8HEJ2W9GC7NDTJJJNC4H12S` | 10,236 |
| 2 | `grade 01M8HEGRC6YSKRMF8TA9N29BRE` | 9,526 |
| 2 | `grade 01M8HEJ2W8TQTNE80EE37E6VPQ` | 9,055 |
| 4 | `grade 01M8HEGRC6YSKRMF8TA9N29BRC` | 8,605 |
| 1 | `add` | 4,394 |
| 1 | `add` | 3,551 |

## Run boundaries and artifacts

- Tested checkout: `34f44a2f0ca6b11a6cf061786881efcebb60fd31`; Mac 1280×800 at 2×, phone 390×844 with touch at 2×. Only supplied ports 1760–1763 were used.
- Main files: [friction log](log.md), [daily file reconciliation](daily-audit.json), [all UI timings](timings.json), [bridge timings](request-times.jsonl), [phone saved files](day4-phone-files.json). Scripts and all screenshots remain in this folder.
- Source URLs: [OpenStax 3.1](https://openstax.org/books/principles-economics-3e/pages/3-1-demand-supply-and-equilibrium-in-markets-for-goods-and-services), [MIT handout 1](https://ocw.mit.edu/courses/14-01-principles-of-microeconomics-fall-2023/mit14_01_f23_handout1.pdf), [MIT midterm](https://ocw.mit.edu/courses/14-01-principles-of-microeconomics-fall-2023/mit14_01_f23_midterm.pdf), [lecture 1](https://www.youtube.com/watch?v=8ssjKR7nNck), [lecture 2](https://www.youtube.com/watch?v=uuY13aUtFUo).
- Writes made by the tester were confined to `codex-out/student`; app interactions wrote only the supplied scratch library or phone IndexedDB. No product file, finding registry, Git commit, server, watcher or installed app was changed. An unrelated untracked `docs/reviews/2026-11-28-simulated-learner-8/` appeared in Git status and was left alone.
- **Harness cleanup exception:** An initial non-interactive driver lost stdin and left one idle Day-1 page/connection (client PID 38054, local port 62369 to 1760). The sandbox rejected terminating that client. The replacement interactive driver and its working context were closed at the end; it used one working context and one page at a time, closing the Mac context before the phone and the phone before returning to Mac. Thus one extra idle context existed during the run. No looping test remains; the supplied servers were left running. This is a tester setup limitation, not an Ore finding.
