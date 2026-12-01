# Regress — round 7

Used the supplied release Mac page and real scratch-library bridge, then the supplied iPhone page, in shared WebKit. Mac visits ran November 30–December 3 at 08:00 Pacific, moving forward with `setSystemTime`; phone visits used the same dates in its separate library. This was a compressed learner simulation, with a short review before reading, saved notes and citations, imports, Feed, drawing paste, Light-page controls, and return visits. Reviewed earlier reports and known findings to avoid duplicate reports. No product files, personal library, installed app, other tester folders or servers were changed. Native iOS keyboard/selection, actual iCloud sync, a missed calendar day, exhausting the new-exercise allowance, a full daily goal and bonus laps were not tested. F1053 is a test-clock defect, not an action available to a learner.

## Findings

### 1. Equations and code still match after grouping or negation changes their meaning

**S2 · Mac and iPhone · adjacent to F1063.** The original division/addition regression is fixed, but the answer checker still suggests a successful recall for a different computation or the opposite condition. This was the largest learning risk in the run; no automatic rating was recorded.

1. From a fresh Mac page, start Review. Reveal a due Fact with **No idea**, then choose **Edit exercise**.
2. Set the question to `Write the grouped expression for multiplying the sum of x and y by z.` and the answer to `v = (x + y) * z`. Save, reload, and start Review again without rating it.
3. Type `v = x + y * z`, choose **Think so**, and Check. If confidence was retained, leave that choice selected.
4. Reload and repeat with `v=x+y*z.`.
5. For the code variant, edit the question to `Write JavaScript that runs run() only when ready is true.` and answer to `` `if (ready) run();` ``. Reload and answer `if (!ready) run();`.
6. On iPhone, the same editor is under **Exercise actions → Edit exercise**. Repeat the code variant with taps.

**Expected:** removing grouping or adding negation must not count as the same answer. `(2+3)*4` is 20; `2+3*4` is 14. `!ready` reverses `ready`.

**Actual:** **Good** is suggested in all four observations. The first equation check completed in **45 ms**, without an AI check. The second equation included no spaces and a trailing full stop. The phone has no AI, and also suggests Good for the reversed condition.

**Reproduction:** grouping **2/2 Mac**, including a fresh reload; negation **1/1 Mac + 1/1 iPhone**. These share the same sign-stripping cause. Test edits were restored through the app. The later chosen Again ratings contain the typed test strings in the history; no false Good was accepted.

**Screenshots:** [Mac grouping](d2-grouping-wrong.png), [fresh reload](d2-grouping-repeat.png), [Mac negation](d2-code-wrong.png), [iPhone negation](phone-d2-code-wrong.png).

**Suspected code:** `apps/desktop/src/fact-check.ts:6–16,31–34`. `signs()` keeps only `= + - * / ^ < >`, discarding parentheses and `!`; `norm()` also removes them. Keeping the remaining operators cannot distinguish these answers. The existing F1063 tests cover changed arithmetic operators but not grouping or Boolean negation. The same matcher is used on both devices.

## Known rows seen come back

**F-new-end-under-a-minute — S3, served Mac build.** Day 3's 248 ms and Day 4's 45,760 ms reviews both ended on an empty ring and **0 min**, while Home showed **<1**. The Day 4 accessible count also said `0 minutes today`. Reproduce with a fresh day's review lasting under one minute, choose a rating, Leave review, and let the ending settle. Expected: acknowledge the positive time consistently with Home. Observed twice on separate days with Reduce Motion enabled. [Day 3](d3-end.png), [Day 4](d4-end.png), [saved times](reconciliation.json). This row is already marked fixed in #649; current `Review.tsx` and `Lap.tsx` contain the under-one-minute fix. This is evidence about the supplied built artifact, not proof that the current source fix is defective. Do not file a second new row.

No exact recurrence of F1050–F1065 was established. F1054 was checked only on Mac; phone drawing clipboard behavior was not certified. F1059 and F1060 were checked on Mac only. Phone imports of those web/media sources, phone feed latency and an exhaustive cross-device popup matrix remain unverified. The new answer-check finding is a neighboring case of F1063.

## Fixed rows confirmed and what passed

| Row | Observed result |
|---|---|
| F1050 | Mac blog URL leads with Follow; article URL leads with Add as a source; neither offers Ask. Phone blog Search offers Follow and Add; article Search leads Add as a source. Phone network capture and feed following were not certified. |
| F1051 | Following Julia Evans shows five older posts, September 26 through May 3, despite no posts in the recent two-week window. |
| F1052 | Escape from Follow and Add opened via the palette returns focus to `DIV.reader-scroll`, not body. |
| F1053 | Not a learner-facing case; test-clock change not rerun. |
| F1054 | Twice pasted actual copied drawing boxes with ⌘V while a new drawing read was delayed 1,500 ms. Opening appeared; no raw clipboard JSON reached the note. A saved one-box drawing and surrounding prose survived reopening. |
| F1055 | Chart article has all four loaded images, including Sunburst, on initial import and Reimport. All four have intrinsic width 1,160 px. Canonical Markdown retains four image references. |
| F1056 | sqlite-utils opened from Feed and kept with a source note retains `published: 2026-11-29T22:28:22.000Z`; its reader shows Nov 29 on return. |
| F1057 | First Feed read shows Opening your feeds; both delayed retry trials show Trying again. Usable endpoints: 4,316 / 3,399 / 3,385 ms, each with a deliberately injected three-second delay. |
| F1058 | Mac Light footnote, outline, return chip, highlight popup, source menu and Finish are readable. Phone Light footnote, Sections, return chip, source menu and Find are readable, including a later-day footnote revisit. Mac footnote text is rgb(42,44,49) on white. This is the set of controls reached, not an exhaustive certification of every possible popup. |
| F1059 | Audio-only Oxford episode imports `source.mp3`, `transcript.vtt`, and 17 timed paragraphs covering 00:00–08:48. Player accepts Play and Pause. It no longer saves just the blurb. This is not an accuracy audit of the transcript. |
| F1060 | GPS explainer contains 61 explicit interactive-figure notices in canonical Markdown. The missing interactive content is disclosed where it belongs. Figure rendering itself remains the stated limitation. |
| F1061 | ZIP path refused twice with supported-format/copy-text advice; Keynote path refused with PowerPoint export instructions. `/api/v2/users.json` is retained as intentional text. |
| F1062 | Review's real chat answers a why question linked to another named source and correctly retrieves the cobalt heron note: Sunburst/Rose, Thursday 09:20. No false claim that the note or source was absent. |
| F1063 | `F = m / a` receives a second try; `F = m + a` gets no successful suggestion. ` f=m×a. ` is accepted, with Hard on the second attempt. Grouping and negation remain the new finding above. |
| F1064 | A real tutor citation opens the source note and hides both floating and docked tutor configurations; ⌘J restores the chat. |
| F1065 | After deleting the cited highlight through Collected, each of two old-citation presses says “That highlight was removed, so there is nothing to open.” The second press was after the first toast expired. |

- Source notes, drawing link, kept Feed post, intentional slash-led text, podcast and GPS source survived later-day reads.
- The real tutor retrieved a saved highlight note with its exact values and result before that highlight was deliberately removed.
- Mac Finish saved recall, presented real feedback with editable marks, and marked the sample source Done on December 3.
- No crash, lost note, duplicate rating, or wrong simulated-day write was established.

## Saved days and counts

Mac canonical review journals contain exactly one chosen Again per day. Each session receipt has one review and zero kept; all four rated exercises are scheduled for the following day at the rating's time. Each morning began at zero review credit. Days 2–4 captured Today responses match the saved elapsed credit exactly and report zero new exercises used; Day 1's 70,208 ms matches the later week's saved count and Home's one-minute display. Reading and imports did not advance review credit. The ten-new allowance was not exhausted. We checked returned due times against saved review history, not an independent FSRS implementation or exhaustive queue completeness.

| Day | Mac saved review credit | Mac receipt | Reading / adding |
|---|---:|---|---|
| Nov 30 | 70.208 s | 1 reviewed, 0 kept | Charts, source note, citations, drawing; follow blog; path refusals |
| Dec 1 | 28.728 s | 1 reviewed, 0 kept | Equation/code checks, own-note Ask, Feed date, sample text, audio-only episode |
| Dec 2 | 0.248 s | 1 reviewed, 0 kept | GPS, Light controls, highlight note and removed citation; podcast playback |
| Dec 3 | 45.760 s | 1 reviewed, 0 kept | Operator controls, Finish/quiz, saved Feed date, chart Reimport |

Phone IndexedDB journals also contain one chosen Again each day: **597 / 27,151 / 233 / 151 ms** credited, respectively. Every nonempty phone receipt has one review and zero kept, and all four next due dates fall on the following day at the rating time. Several zero-review sessions came from reopening the chooser; they did not add ratings or time. The phone's sample source is Done on December 2 and its saved recall survives December 3. The next-day source-review message explicitly explains that the Mac must draft exercises. See [phone reconciliation](phone-reconciliation.json) and [saved phone source](phone-source-audit.json).

The very short review intervals are scripted checks, not claims of meaningful study duration. Reloads used to repeat answer checks created session starts without ratings; the table counts recorded ratings only. See [reconciliation](reconciliation.json), [source audit](mac-source-audit.json), and the phone day audit files.

## Where the minutes went

These are measured components, not fabricated whole-day totals. Waiting overlaps review, reading and adding; columns must not be summed. Reading/composition and investigation were not continuously metered.

| Day | Review | Reading | Adding | Waiting | Lost / detour |
|---|---|---|---|---|---|
| 1 | Mac 70.208 s; phone 0.597 s credited | Chart/note/drawing; untimed | Chart 2.303 s; follow 0.859 s | Review Ask 20.147 s; tutor call 8.711 s; injected drawing reads 1.5 s each | No confirmed lost data; added time to inspect citations |
| 2 | Mac 28.728 s; phone 27.151 s credited | Feed/date and equation comparison; untimed | Path refusals and imports; partly timed | Own-note Ask 10.808 s; Feed waits 4.316/3.399/3.385 s | Wrong Good suggestions required checking meaning; duration unmetered |
| 3 | Mac 0.248 s; phone 0.233 s credited | GPS, podcast, highlight/citation; untimed | GPS; untimed | Tutor highlight reply 10.325 s | Short-review ending understates progress; no saved-time loss |
| 4 | Mac 45.760 s; phone 0.151 s credited | Sample Finish and revisits; untimed | Reimport 0.816 s | Key-point preparation 26.307 s; answer check 16.943 s | Short-review ending repeats; no saved-time loss |

## Felt slow

All retained measured intervals, slowest first, are in [felt-slow.md](felt-slow.md). Real AI waits showed working states. The deliberately slowed Feed paths showed feedback. No repeated silent wait over one second was established. First visual acknowledgement within 100 ms was not comprehensively instrumented, so this report does not certify every press against that threshold. A 248 ms Review-chat measurement was submission only and is excluded from answer-completion claims; failed selector waits are harness errors, not learner delays.

## Scope and evidence limits

Screenshots use device scale 2. Mac viewport is 1280×800; phone is 390×844 with touch. Mac days 3–4 and phone later days use Reduce Motion. Controls were exercised through UI; library files were read only. Phone state is audited from IndexedDB rather than treating its unchanged disk seed as the write destination. Browser keyboard entry stands in for native keyboard input. Mac text highlighting used a real mouse drag over measured text bounds. Phone gesture mechanics and cross-device sync are not certified.

Both owned pages/contexts were closed and the driver exited, disconnecting its client without stopping shared WebKit. Only the owned page/context was used at a time; the Mac page/context was closed before creating the phone context. No extra browser or server was started. The report concerns the served artifact; checkout HEAD at inspection was `be81412680f02aa038930ad591ce45e0c27ce30d`, which does not establish the build's commit. Non-screenshot output remains below 200 KB.
