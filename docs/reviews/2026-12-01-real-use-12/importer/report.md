# Importer — seven days of adding everything

I used the Mac release build in the supplied WebKit session, moving its clock forward through December 1–7, 2026. The empty library grew to 26 sources, including a ten-lesson course; 23 ended Done. I added a live article, paper/slides/scanned PDFs, EPUB, YouTube video and playlist, MP3 and live podcast episode, pasted Markdown, an image, a dropped file, saved HTML and a notebook. I read and marked a Key point in at least one of every imported kind, used Finish, returned on later days, cancelled imports, retried a failed Add, added a duplicate and reimported. I skimmed course transcripts and advanced through all ten lessons; this was not ten full lectures of study. Native YouTube playback was unavailable in this bridge; acoustic transcript accuracy, iPhone, diagramming (none encountered), reminders and a large-backlog review session were not covered. Three ratings were saved. Real AI ran, but two Explain checks were still pending when I chose my own rating. No repository files were changed.

## Findings

### S2 · Mac · A finished source loses its drafting-failure recovery after reopening

**Reproduced 2/2 independent sources**, with further confirmation on Day 7. This cost the learner a fruitless return to material already finished: the app promises new exercises, then says to repeat a step it no longer offers. The source, highlights and recall remain intact. Other sources can still be reviewed, so this is not a whole-app daily-loop block.

**Steps from a fresh page:**

1. Open the supplied Mac page with bridge 1765 and the Tauri shim. In this run's library, use All sources → Done → **Why is DNS still hard to learn?**. Wait for its text to load.
2. Observe its saved Key point and recall, and that it has no Finish control or exercise-drafting retry.
3. Open Source actions → **Review this source**.
4. Ore returns to the reader with: “This source has no exercises yet. Mark Key points in it and Finish it: they start the next day.”
5. Reload and repeat with **Retrieval notebook**, which also has a saved Key point and Done status. The same advice appears, with no retry.

**How the state arose from an empty library:** On Day 1 I added the Julia Evans article and a pasted note titled Retrieval notebook, marked “the resolver checks its cache” and “Spacing distributes those attempts across days.” as Key points, and Finished both. I moved forward and reloaded between days while real AI worked. Both later had the saved error `codex took over 15 minutes and was stopped; try again`, zero exercise files, and Done status. The failure itself depends on the real AI run; the fresh-page reproduction above uses the resulting persisted state. I did not substitute a mock response for this finding.

**Expected:** Reopening a finished source with failed drafting should explain that its exercises failed and offer Try again. Advice to mark and Finish belongs to a source that has not already completed those steps. The screen should communicate this without making the learner inspect files.

**Evidence:** [DNS with the misleading toast](d6-dns-review-repeat.png), [notebook after its text reloads](d7-notebook-failed-message.png), [notebook's finished reader](d7-notebook-failed-state.png), [persisted failures, highlights and zero exercises](failed-drafting-evidence.json). Both sources' `finished_at` values are December 1. The earlier notebook screenshot caught the reader's Opening transition; the Day 7 screenshots replace it as the main evidence.

**Suspected code:** `apps/desktop/src/Finish.tsx:71` keeps failed runs and retry callbacks only in a module-level Map; `apps/desktop/src/drafting.ts:4` similarly keeps pending state only in memory. `packages/cli/src/cmd-items.ts:48` suppresses enrichment errors once `enriched_at` exists. `apps/desktop/src/Reader.tsx:4856` hides unanswered prequestions on Done sources, including their retry area. `apps/desktop/src/review-session.ts:74–76` then falls through to the generic mark-and-Finish advice. These are code-based explanations, not instrumented proof of every branch.

**Suggested fix:** Persist or reconstruct exercise-drafting state independently of initial prequestion enrichment, and expose failure/retry when a finished source reopens. Review this source should use that state and offer the same retry without requiring Move to To read and another Finish.

This is a new restart/recovery case adjacent to F734 and F1036, not a claim that their exact tested behavior regressed; F1084's malformed retry-response case was not exercised.

## UX misses

- **Explain checking gives a stale time expectation.** On Days 4 and 7, “This can take about 20 seconds” remained while checks were still pending at **93.675 s** and **68.002 s**. I expected feedback or a useful indication that this was taking longer. I self-rated Good in both cases and continued. Keep the working indication, replace the estimate once exceeded, and make the available self-rating path clear. This is 2/2 checks, not evidence that Ore caused the AI service's latency. Screenshots: [Day 4](d4-grade-long-wait.png), [Day 7](d7-check-long-wait.png). Copy is in `apps/desktop/src/Review.tsx:1231`.
- **Finish promises a date before drafting succeeds.** “Exercises start tomorrow” made Day 2's empty review state surprising after Day 1's two finished sources. Say they are being drafted, with tomorrow as the earliest review date, until drafting succeeds. This contributes to the finding above; it is not counted as a separate bug.

One question-shaped source search went to Ask your library when I pressed Return promptly. I did not establish whether results had loaded or reproduce it twice, so it remains a log observation, not a finding.

## Known rows seen again

No confirmed regression of a previously fixed row. The podcast's missing named speaker remains the already documented F987 limitation and is not filed again. F1021's PDF table, F1095's symbol bullets, F1086's Markdown inline math, F1093's notebook inline math and F1059's podcast audio import worked in the samples used here. F739's moving-day behavior held for the capture, Finish and rating timestamps checked.

## What passed

- Adding the same article reopened its existing source; it did not add another folder.
- Reimport preserved the article text, Key point and saved recall; no observed content loss.
- A forced full-disk Add error retained the complete input and explained how to recover; clearing the failure and retrying saved it.
- A 2.5-second artificial Add delay showed Adding and Cancel throughout the sampled wait.
- Two genuinely in-flight podcast cancellations retained the URL without adding an episode; retry imported the episode.
- The earlier MP3 cancellation was too late: the source had already saved. It left a complete source, not a partially saved one; this is not counted as a successful cancellation.
- The image File picker and a simulated native Markdown drop both reached readable sources.
- Article, PDF, book, image, audio, text, video, saved HTML and notebook each supported selecting a Key point and Finish.
- Ten course lessons advanced in order; Home resumed the next lesson across days; all ten persisted Done and the grouped course appeared in Done after reload ([screenshot](d7-course-done.png)).
- Eleven local original files matched the saved originals byte for byte ([checks](final-checks.json)); original media/transcript filenames are recorded in [content audit](content-audit.json).
- PDF tables and formulas were readable after background page reading; prices and code stayed literal in Markdown/notebook math samples.
- The saved HTML's local image and EPUB's image/table/poem survived; OCR exposed selectable image/scan text.
- YouTube and podcast transcripts retained timestamps and ending material; this checks coverage against saved transcripts, not speech-recognition correctness.
- Self-selected ratings, answers and confidence were saved while AI feedback was pending; no AI rating overwrote them.

## Content checks against originals

Checks covered title, available author/date, structural elements and beginning/end material. A missing author/date is not an error when the input supplies none. These are sampled import checks, not a claim to have compared every word of eleven long videos. [Content audit](content-audit.json) records each source's metadata and structure; [transcript checks](transcript-checks.json) check saved YouTube ending cues.

| Input | Comparison and outcome |
| --- | --- |
| Julia Evans DNS article | Title, Julia Evans, July 28 2023, section headings, four code fences and ending preserved. No image/table expected in the inspected article. |
| Pasted Retrieval notebook | Heading, two-column table, inline retention formula, code and final sentence preserved. No supplied author/date. |
| Paper PDF | Retrieval practice title, table and list retained after page reading; original PDF identical. |
| Two-page slides PDF | Title Two ways to practise and Ore Importer author retained; both pages' headings and instructional text present. No publication date supplied. |
| Scanned PDF | The testing effect title and both learning statements OCR'd into text; original identical. |
| Signs and Lines EPUB | Title and Ore Fixtures author, chapter, table, embedded image and poem line breaks present. |
| Screenshot PNG | Original displayed and preserved; title and both OCR statements selectable. |
| Dropped Markdown | Small retrieval habits, Ore Importer, supplied October 1 date, headings and fenced code preserved. |
| Josh Kaufman YouTube | Title, TEDx Talks, March 14 2013, chapter headings, timestamped transcript and closing applause retained. |
| Ten-lesson Karpathy playlist | Ten ordered parts; individual titles, authors/dates and timestamped transcripts, chapters and final cues retained. No claim that spoken code becomes code blocks or slide pixels become figures. |
| Chaptered MP3 | Tagged title/author, two chapters at 00:00 and 00:04 and original MP3 retained. Play/Pause controls responded; audio fidelity and ASR wording not acoustically verified. |
| Oxford Sleep for success episode | Recording plus full-length timed transcript rather than the page blurb; May 5 2016 date; final timed block at 08:48 of 09:23. Known missing speaker attribution excluded. |
| Memory models Markdown | Inline and display math render on reopen; dollar prices and fenced code remain literal. |
| Spacing and recall PDF | A. Reader, three data rows/four columns, values, caption, both formulas and last sentence retained ([settled reader](d7-table-settled.png)). |
| Saved HTML | Watching a seed sprout title, three paragraphs and local bean-jar picture preserved; no author/date supplied. |
| Notebook | Cooling, measured title, inline formulas, currency, shell path, code, dataframe numbers and last heading/sentence retained. |
| Weekend practice retry | Pasted heading and complete single sentence saved after the forced error. |

## Saved-day and review checks

Daily audits checked source counts and capture/Finish dates: **2, 5, 9, 20, 22, 24, 26** sources at the seven day boundaries. The ten course parts are uniquely numbered 1–10 and Done; their Finish dates follow the tested sequence on Days 4–7. Final state is 23 Done and three still reading. The three persisted reviews are below; no ratings exist on Days 1–3 or 5. Day 5 was a skipped review day, not a skipped app-use day. I did not reach the daily new-exercise limit, so its boundary is not validated.

| Day | Exercise | Saved rating | Recorded active time | Saved next due, Pacific |
| --- | --- | --- | --- | --- |
| 4 | EPUB Explain | Good (3), confidence 2 | 141,694 ms | Dec 7, 08:02:29 |
| 6 | Micrograd Fact | Again (1), confidence 1 | 218 ms | Dec 7, 08:01:12 |
| 7 | Scanned-PDF Explain | Good (3), confidence 2 | 94,371 ms | Dec 9, 08:01:54 |

Day 4's end showed 2 min; Day 6 showed under a minute; Day 7 showed 1 min. These match the saved durations at whole-minute display precision. Day 4's full ring/goal-met ending occurred with the queue caught up; Home still showed 2 of 10 and “All caught up, so today counts.” It is not evidence of ten minutes saved. `review-session.ts:453,667` counts time on the exercise, capped at three minutes per rating; `packages/core/src/study.ts:145` uses the same cap. AI waiting therefore contributes to these figures. The 218 ms review was an interaction check, not substantive study. I did not assert FSRS interval correctness beyond comparing the stored dates and the simulated day's timestamps.

## Where the minutes went

These are measured portions, **not full session totals**. Reading and typing were not continuously timed; reporting exact minutes for them would invent precision. Import waits overlap the Adding column; Explain waits overlap recorded Review time. Inspection/automation time is excluded from claims about learner time.

| Day | Review, recorded | Reading | Adding, measured responses | Waiting | Lost / recovery effort |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 | Article + note; not timed | 0.021 min | Prequestions/recall pending for minutes; not cleanly timed | None quantified |
| 2 | 0 | Paper, slides, scan; not timed | 0.080 min | Included in Adding; background page reading not timed | Returned expecting exercises; none yet |
| 3 | 0 | EPUB, image, drop; not timed | 0.080 min | Includes failed Add response and duplicate | One failed Add/retry; no input lost |
| 4 | 2.362 min | Video transcript + lesson 1; not timed | 0.652 min | 1.561 min AI check before self-rating; course import 0.577 min | AI wait yielded no feedback before exit |
| 5 | 0 | MP3 + lesson 2 + math; not timed | 0.057 min, plus post-commit cancellation experiment | 2.5 s of Add wait deliberately injected | MP3 cancellation too late; no partial data |
| 6 | 0.004 min | Podcast, table, lessons 3–5; not timed | 0.266 min, plus 0.240 s measured cancellation intervals | Podcast import 0.225 min | Two finished sources led to unusable retry advice; time not isolated |
| 7 | 1.573 min | Saved HTML, notebook, lessons 6–10; not timed | 0.031 min | 1.133 min AI check before self-rating | Reconfirmed missing drafting recovery |

## Felt slow

Every captured timing is listed below, slowest first. Add timings normally end when the Add sheet closes, **not necessarily when the entire reader or background AI is ready**. Working feedback was visible in the sampled import waits. I did not establish an unacknowledged press lasting over 100 ms or a completely blank wait over one second.

| Day | Action | Measured time | Interpretation |
| --- | --- | ---: | --- |
| 4 | Explain feedback still pending | 93,675 ms | Still pending at this time; self-rated and stopped waiting |
| 7 | Day 7 Explain feedback still pending | 68,002 ms | Still pending at this time; self-rated and stopped waiting |
| 4 | Playlist course add | 34,647 ms | Visible progress; timed response, not full background enrichment |
| 6 | Add podcast episode | 13,512 ms | Visible progress; timed response, not full background enrichment |
| 4 | Add YouTube talk | 4,443 ms | Visible progress; timed response, not full background enrichment |
| 5 | Add slow Markdown import | 3,441 ms | Includes 2,500 ms deliberately injected delay |
| 6 | Add paper with formulas and table | 2,440 ms | Visible progress; timed response, not full background enrichment |
| 2 | Add paper PDF | 2,437 ms | Visible progress; timed response, not full background enrichment |
| 2 | Add scanned PDF | 1,433 ms | Visible progress; timed response, not full background enrichment |
| 2 | Add slides PDF | 938 ms | Visible progress; timed response, not full background enrichment |
| 7 | Add notebook math and output table | 930 ms | Visible progress; timed response, not full background enrichment |
| 3 | Add retry retained draft | 927 ms | Visible progress; timed response, not full background enrichment |
| 3 | Add EPUB | 924 ms | Visible progress; timed response, not full background enrichment |
| 7 | Add saved HTML with local picture | 924 ms | Visible progress; timed response, not full background enrichment |
| 3 | Add image via picker | 922 ms | Visible progress; timed response, not full background enrichment |
| 1 | Add DNS article | 921 ms | Visible progress; timed response, not full background enrichment |
| 7 | Finish course lesson 10 | 830 ms | Just mark done to finished panel; no AI wait included |
| 7 | Finish course lesson 9 | 826 ms | Just mark done to finished panel; no AI wait included |
| 7 | Finish course lesson 7 | 825 ms | Just mark done to finished panel; no AI wait included |
| 3 | Drop Markdown to reader | 796 ms | Drop event to usable reader |
| 3 | Failed Add | 795 ms | Error visible; full input retained |
| 5 | Cancel MP3 at 700 ms | 749 ms | Includes 700 ms before Cancel; source already committed; not cancellation latency |
| 3 | Add duplicate article | 422 ms | Visible progress; timed response, not full background enrichment |
| 6 | Finish course lesson 5 | 324 ms | Just mark done to finished panel; no AI wait included |
| 1 | Add pasted Markdown | 316 ms | Visible progress; timed response, not full background enrichment |
| 7 | Finish course lesson 8 | 230 ms | Just mark done to finished panel; no AI wait included |
| 6 | Finish course lesson 4 | 223 ms | Just mark done to finished panel; no AI wait included |
| 7 | Finish course lesson 6 | 217 ms | Just mark done to finished panel; no AI wait included |
| 6 | Finish course lesson 3 | 206 ms | Just mark done to finished panel; no AI wait included |
| 6 | Second live podcast cancellation | 198 ms | Includes 150 ms before Cancel; URL retained |
| 6 | Cancel live podcast | 42 ms | Cancel response latency; pressed 172 ms into import |
| 1 | Finish recall continue | 14 ms | Button dispatch/start only; not recall-feedback completion |

Raw measurements: [timings.jsonl](timings.jsonl). Primary chronological record: [log.md](log.md).
