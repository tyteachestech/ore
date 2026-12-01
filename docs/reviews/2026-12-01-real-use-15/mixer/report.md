# Mixer — tutor, Dig, import and phone, round 15

Used the supplied Mac release build across **December 1–4, 2026**, plus four short visits on the separate phone page at 390×844 with touch and dark mode. Covered real tutor replies and citations, two failed-save chats and unsent drafts across reload, interrupted Dig questions, generated PDFs, a named-author notebook, typed numeric Facts, fresh highlights closed with Esc, phone selection, import retry, empty-file refusal and drawer Undo. **One S1 finding reproduced 2/2, plus one related UX miss reproduced 2/2.** These were compressed visits with inspection between actions, not full human study sessions. Skipped native iOS/keyboard/sync, a missed day, saturating the new-exercise allowance, full review goals/bonus laps, unrelated screens and diagrams (none encountered). Checked the findings registry and earlier report claims before testing. No implementation, shared findings, Git history, installed app or personal library was changed. [Friction log](log.md) · [Saved-data reconciliation](reconciliation.json).

## Findings

### 1. F1145 returns when the app reloads during Dig questions

**S1 — loss of submitted and unfinished writing · Mac · 2/2 independent Digs on Day 4.** The Esc fix works, but a restart without first pressing Esc still loses the answers. The original explanation and the questions remain.

From a fresh Mac page:

1. Open **Learning**, whose goal is “Explain retrieval practice to a beginner and use it in a workshop”. It has enough Key points for two questions.
2. Open **Dig**, write a short explanation from memory, press **Done**, and wait for the questions.
3. Answer the first question and press **Answer**. The second question appears, acknowledging the first submission.
4. Type an answer to the second question. Reload the app **without pressing Esc or Close first**.
5. Open Learning → Dig again. Inspect the skill note and its canonical `skills/learning/digs.json`.

**Actual:** Dig opens at a blank initial explanation. Neither follow-up is in the note, and neither question has an `answer` property in the saved Dig. Both runs lost the first answer after an explicit Answer press, plus the current draft: **276 characters altogether**. Getting to these questions took **22,963 ms** and **17,914 ms**. Starting another Dig does not recover the prior answers.

**Expected:** Answer saves the submitted words as it acknowledges them; the answer being typed survives reopening. The next visit should recover the interrupted work or expose it in the dated note.

**Evidence:** [first before reload](d4-dig-reload-1-before.png), [first after](d4-dig-reload-1-after.png), [second before](d4-dig-reload-2-before.png), [second after](d4-dig-reload-2-after.png), [exact answers and saved asks](dig-reload-evidence.json), [compact Dig records](dig-summary.json). The records are `01M90ZZ89J7AP64D6EKEFN73ZM` and `01M90ZZZFH5F8DSP63GGP2GPX5`. [Bounded reproduction](dig-reload.cjs) ran both cases with real AI and closed its browser context afterward.

**Suspected code:** `apps/desktop/src/Dig.tsx:50` holds follow-up answers in component state; `:104` sends them only after the last Answer. `:60` marks unmount but does not save the draft; the new protection at `:119–130` runs through the explicit close path. Unlike the initial explanation draft at `:44–45`, follow-up writing has no durable draft.

**Suggested fix:** persist each submitted answer before advancing, and retain the current question/draft as it changes. Restore that interrupted state after reload; do not depend on the learner pressing Close before the app exits.

## UX misses

### Esc keeps Dig answers on disk, but “in your note” does not lead to them

**Mac · 2/2 separate Digs, Days 1 and 2.** I submitted one follow-up, typed the next, and pressed Esc. The toast said **“Dig kept, in your note under today’s date.”** On return, Dig was blank and the skill note held only the initial explanation. Both follow-up answers were present in `digs.json`, so this is **not data loss through Esc**. I had to inspect files and code to discover that my writing had survived; the app offered no route back to it.

I expected the dated note to contain what the message said was kept, or a way to resume the interrupted questions. Append the questions and answers to that same dated note, or provide a clear resume action. The smallest repair is to make the existing note contain the saved work. This is adjacent to F1145; the fixed Esc persistence itself held.

Evidence: [Day 1 before leaving](d1-dig-before-leave.png), [Day 2 return](d2-dig-return.png), [second before leaving](d2-dig-before-leave.png), [second return](d2-dig-return-repeat.png), [saved answers](dig-summary.json). Suspected locations: `Dig.tsx:84` appends only the initial explanation; `:127` promises the note; `:46` initializes the reopened Dig to null. `SkillPage.tsx:289` opens a new popup without a prior Dig.

## Known rows seen come back

**F1145: restart path, 2/2.** Its explicit Esc path passed in two other Digs. No other confirmed recurrence. The remaining UI-access problem after Esc is listed above, rather than claiming that its saved answers disappeared.

## What passed

- **F1146:** two unsent questions survived next-day reloads; two conversations whose `chat` saves were forced to fail recovered into `chats/*.json`, with their replies, citations and Codex/model/prompt provenance. The second recovered conversation reopened visibly. [Restored draft](d4-draft-restored-repeat.png), [reopened chat](d4-saved-chat-open.png).
- **F1156:** a real “+1” pill showed both passages by pointer. Keyboard Enter → Down → Enter opened the second quoted passage once the list had taken focus. Early automation key presses before the focus transition were excluded. [Pointer list](d1-citation-pointer.png), [keyboard passage](d2-citation-keyboard.png).
- **F1148:** generated six-page cooling PDF retained the repeated teaching sentence on all **6/6 pages**, before and after background page processing and later reopening. [Settled PDF](d3-pdf-settled.png).
- **F1149:** the generated inline-formula PDF settled to **eight rendered formulas**, including omega membership, mean and variance, with no raw single-dollar formula markup. [Rendered formulas](d3-inline-settled.png).
- **F1152:** the notebook displayed and saved **Mara Lindqvist, Jo Chen** from `metadata.authors`; its two formulas, table, code and literal currency remained. [Notebook](d3-notebook.png).
- All three retained originals match the supplied/generated input bytes. The PDF generators came from the intake fixtures and wrote only into this tester’s inputs folder; the notebook was based on `math-table.ipynb` with explicit authors added.
- **F1135:** `1000` for `1,000`, `1 000` for `1000`, and `1,000` for `1 000` were accepted and saved as Good without AI grading. The first two checks took **69 ms** and **44 ms**. Three existing scratch exercises were edited through the UI for these controlled checks. [Comma case](d4-number.png).
- **F1139:** Check without confidence said **“How sure are you? Pick one to check.”** Choosing Sure then revealed the accepted answer.
- **F1150:** two distinct fresh highlights survived Esc and reopening; both canonical annotations remain open. [Reopened highlights](d4-highlight-reopened.png).
- **F1141:** phone Mark done kept **2 picked** and offered To read, twice on different days; no repicking was needed. [Phone selection](phone-d4-selection-kept.png).
- **F1144:** empty file refused immediately in the phone Add sheet, **2/2**, with no inbox entry. [Refusal](phone-d4-empty-refused.png).
- **F1143:** phone Try again retried a failed request, retained useful recovery after another failure, then imported after the mocked connection recovered. The imported content reopened two days later. [Failure](phone-d2-retry-failed.png), [later reading](phone-d4-recovered-reading.png).
- **F1142:** collection deletion’s Undo was above the open phone drawer and restored the collection **2/2**, in **128 ms** and **96 ms**. [Undo in front](phone-d4-drawer-undo.png).

## Saved days, due dates and endings

Five Mac ratings were saved: two Again and three explicitly chosen Good. Each rated session’s ending receipt matches its rating count and kept count. The first observed ending said **1 missed**; the final observed ending said **1 memory kept**, matching their receipts. The intermediate endings were passed through but not fully visually audited. All daily totals are under one minute; no full goal or bonus lap claim is made.

| Local day | Saved ratings | Saved review time | Next due, Pacific |
|---|---|---:|---|
| Dec 1 | Again ×2 | 23.624 s | Dec 2, 08:00:19 and 08:03:53 |
| Dec 2 | Good, answer `1000` | 26.765 s | Jan 15, 2027, 08:01:44 |
| Dec 3 | Good, answer `1 000` | 0.344 s | Dec 13, 08:00:04 |
| Dec 4 | Good, answer `1,000` | 57.294 s | Dec 7, 08:01:46 |

The two missed exercises were not yet due at Day 2’s 08:00 start, consistent with the different exercise shown. New morning Home states reset to zero. These timings include time spent inspecting an open exercise; the 0.344-second numeric probe is a matching/persistence check, not evidence of a human learning session. `review-session.ts:432–459` measures active exercise time and pauses while away or reading a source; saved credit is capped at three minutes per exercise (`:694`). No rating reached the cap. No missed day or new-exercise cap was exercised.

Phone changes were checked in **IndexedDB**, not misattributed to its unchanged seed files: the recovered article exists, the two final selected sources are Done, the collection is restored, and no empty-file inbox entry exists. No phone ratings were submitted. [Phone audit](phone-audit-d4.json).

## Where the minutes went

Measured portions only. Reading/composing were not continuously timed; automation errors and code-inspection gaps are not invented study minutes. Waiting overlaps the activity that caused it.

| Day | Review credit | Reading | Adding | Waiting | Lost / repeated work |
|---|---:|---|---|---|---|
| 1 | 0:23.624 | Cooling PDF, tutor citations, first Dig; unmetered | Repeated-line PDF; completion untimed | Tutor core duration 33.469 s, not press-to-render timing | Esc kept answers, but next-day access required file inspection |
| 2 | 0:26.765 | Returned chat and Dig, inline PDF | PDF 1.851 s | Dig questions 22.932 s | Second Dig’s answers could not be reached from the claimed note |
| 3 | 0:00.344 | Notebook, settled PDFs, second tutor conversation | Notebook 0.840 s | Tutor request 18.593 s until reply controls returned; text animation continued briefly | No confirmed loss |
| 4 | 0:57.294 | Recovered chat, highlights, phone article, two restart Digs | No additional source | Restart Digs 22.963 + 17.914 = 40.877 s | Two submitted answers and two drafts lost, 276 characters |

Phone action measurements were under 0.5 seconds in these samples. Native keyboard and network latency are not certified by the supplied browser setup.

## Felt slow

Every recorded action interval, slowest first, is in [felt-slow.md](felt-slow.md). The main measured waits were **22.963 s** and **22.932 s** for Dig questions, **18.593 s** for the second tutor response controls, **17.914 s** for the other Dig, and **1.851 s** for the inline PDF import. Working feedback was visible. No twice-confirmed silent wait over one second was established. No captured AI wait reached 45 seconds, so the new long-wait wording is unverified here.

## Limits and cleanup

Reload stood in for reopening the app; native macOS Quit was not tested. The phone’s failed/successful webpage responses were controlled using Playwright routes. All normal phone presses used taps; the collection hold used touch events because Playwright has no native long-press API. No phone source was changed through direct file writes.

The interactive drivers encountered selector timeouts, premature readiness checks, and one terminal line-length limit; these are excluded from findings and timings. Initial Mac setup was restarted before any saved learner action. Owned pages and contexts were closed; idle terminal drivers were then interrupted. The final bounded restart script exited successfully. Shared servers/browser were left running. Everything retained is in `codex-out/mixer/`, under 200 KB excluding screenshots. No commit or push was made, as this run explicitly forbids repo changes.
