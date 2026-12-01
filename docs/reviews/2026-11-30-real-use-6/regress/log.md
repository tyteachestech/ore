# Regress friction log

Four simulated dates, November 30–December 3, Los Angeles time. Mac first, phone second; a final Mac comparison stayed on day 4 at 09:00. These are compressed visits, not four timed ten-minute learning blocks. Lines below retain actual friction and diagnostic corrections; successful regression routes are in coverage.md. Some short timings were reconciled from timings.jsonl afterward. Completion time does not imply the whole interval was silent.

## Mac

- Day 1 | 3 Review → 5 Close | Rated Again and pressed Escape while the write was delayed | Needed 1,828 ms to finish leaving, including a 1,200 ms injected delay. One Escape was sufficient; the rating survived. F1012 held.
- Day 1 | 6 Read | Pressed N while the note loaded so I could write the example | Editor ready/focused after 1,790 ms including 1,500 ms injection; full sentence entered. No lost shortcut, F1032 held.
- Day 1 | 6 Read | Asked the tutor to quote my Copper compass source note | 11,895 ms to the recorded reply-completion boundary; bridge portion 11,494 ms. Reply quoted and cited the note. Waiting feedback was available; first-100-ms feedback onset was not measured.
- Day 2 | 6 Read | Closed the drawing after adding a box | Saving feedback stayed up; closure took 1,771 ms including 1,200 ms injection. No second press needed.
- Day 2 | 6 Read | Filed a source from a scrolled list under AI | Drag gesture and observed drop took 926 ms; the canonical source gained AI. No failed drop.
- Day 3 | 2 Open | Home load failed, then I retried while the read was delayed | Trying again acknowledged the action within the 291 ms sampled interval; full recovery time was not captured. Home recovered. This is not a 291 ms load claim.
- Day 3 | 6 Read | Finished Linked Notes then tried to move it back to To read | First menu still offered Finish source; reloading exposed Move to To read. Not reproduced a second time; not promoted to a finding. Subsequent Mac and phone moves did not crash.
- Day 4 | 3 Review | Typed a Fact, then chose No idea while AI was reading | Grader finished in 10,243 ms; overlapping observation after No idea lasted 10,169 ms. It did not change the revealed answer or reopen a second attempt. F1044 held.
- Day 4 | 3 Review | Checked an Explain answer and corrected my rating | Grading calls took 13,932 and 12,184 ms. Completed feedback and my answer survived Good → Cmd-Z → Hard. An earlier apparent blank-answer observation was a body-text snapshot omitting the textarea value; withdrawn, not a loss finding. The 49 ms and 4 ms samples are not grading latency.
- Day 4 | 6 Read | Followed a book link and tried to read its footnote on Light | “Back to where you were” and the footnote were almost unreadable, rgb(42,44,49) on rgb(40,40,40), about 1.06:1. Each checked twice, including reopening. Lost reading/return effort was not timed. Screenshots d4-light-return-1/2 and d4-light-footnote-1/2.
- Day 4 | 6 Read | Asked Home's tutor for my Copper compass note | 13,754 ms to recorded reply completion; overlapping bridge interval 12,687 ms. Correct note quoted and cited; no false “not found.”

## iPhone

- Day 1 | 2 Open | Opened the big library | Home usable after 2,028 ms. First visible feedback onset was not separately measured; not evidence of a silent two-second interval.
- Day 2 | 3 Review | Started a short review | Home and chooser to question took 896 ms across two taps.
- Day 2 | 6 Read / capture | Added my Phone recall journal as text | Reader usable after 151 ms. Finishing explained that AI drafts exercises on the Mac. Source review explicitly said there were no exercises yet.
- Day 3 | 3 Review | Started a short review | Home and chooser to question took 1,478 ms across two taps; no repeated silent-wait defect established.
- Day 3 | 6 Read | Opened Linked Notes and compared Light reading controls | Return control and footnote now used white backgrounds. The registry had gained the float fix, #648, during this run. This is a passing phone comparison, not recurrence of the earlier Mac failure.
- Day 4 | 3 Review | Started from the review chooser | Question usable after 128 ms. Typed an alternative answer; without AI the app revealed the reference answer and let me choose Hard. It did not force a “not a match” step. The anticipated AI-error locator was wrong, not app latency.
- Day 4 | 6 Read | Followed Index → Rivers and immediately left | Reopening retained Rivers at y=44.09 px. Footnote still readable on Light. Source review on the journal again explained the Mac drafting step.

## Final Mac comparison, still day 4

- Day 4 | 6 Read | Opened a fresh Mac page and selected Light again | Footnote still dark on dark. Served CSS index-CrcqrYVw.css lacks the Light --bg-float override now present in source. This is the known pre-fix release behaviour, not evidence that #648 regressed.
- Day 4 | 6 Read | Asked Teaching's tutor to quote my skill note | 10,367 ms until Stop disappeared; text animation finished later, not timed. Exact exit-ticket sentence and Teaching citation appeared. Skill-note context held.

## Accounting and rejected observations

- Each Mac day's effective rating time matched the saved journal and captured Today response: 17,401; 16,641; 14,786; 174,592 ms. Two undone Good ratings on day 4 were excluded; the final Hard remained. New-exercise count was 0/0/0/1, consistent with the one effective first review marked finishing. The limit of ten was not exhausted.
- Phone's written journals record 456; 418; 442; 25,226 ms on the four dates, and end receipts of one rating each. The first three fast phone ratings tested the exit/save path, not realistic reading speed.
- Reading, importing, source notes and drawings were not credited as review time, as intended. No missed date or bonus lap was simulated.
- Several attempted selectors targeted a collapsed panel, a hidden Contents heading, or an empty-chat disabled New chat button. Those timeouts and an expired old Undo toast were test-operation errors, excluded from findings and latency totals.
- Source inspection was used to check guards/accounting and resolve test selectors. No repeated learner-facing case requiring code to discover the next necessary action was established.
