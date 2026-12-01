# Linker — three days of linked notes

Used the supplied release Mac page on December 1–3, 2026, and the separate iPhone library on Day 3. Covered source↔skill links, typed `[[` and picker selection, pasted Markdown links and bracket text, backlinks, source/skill renames, deletion and Undo, two simultaneous Mac note editors, callouts, toggles, a pasted image, Reader Notes folds, distant footnotes and the way-back chip, and ⌘K Follow/Add. **One confirmed S2 finding: the iPhone skill note omits backlinks.** Two lesser UX misses are separate below. These were compressed note-focused visits with one short Mac review per day, not three full study sessions. Skipped native iOS keyboard/selection and app lifecycle, sync between the independent seeds, diagram creation (none encountered), full-goal/bonus-lap endings, new-exercise limits, missed days, and further AI-quality/error-injection sweeps already covered in previous rounds. No product files or shared services were changed. [Friction log](log.md) · [saved-file verification](verification.json).

## Findings

### 1. The iPhone skill note never shows which notes link to it

**S2 · iPhone · reproduced 2/2: first visit and reload.** This blocks the reverse half of everyday note navigation: from a skill, I cannot find the source note that explains why I connected it. The forward link and saved writing remain intact.

1. From a fresh phone page on the supplied seed, open **Learning → Your note**. Type `Check the evidence: [[Testing`, then choose **The Testing Effect: Why Retrieval Beats Rereading**.
2. Follow that link. Open **Note** in the source and append `Apply in [[Learning`; select **Learning** and finish the sentence.
3. Follow the inserted Learning link, then open **Your note**.
4. Look below the note for **Linked from**. Reload the same page and inspect the reopened skill note again.
5. As a control, return to the source note: its **Linked from → Learning notes** row exists and opens the skill note correctly.

**Actual:** Learning's skill note has no Linked from section, before or after reload. I waited more than seven seconds on the first visit; this was not a late list. IndexedDB contains the reverse link, `Apply in [Learning](ore:skill/learning).`, in the source's saved `notes.md`. Both directions' file contents are in [phone-notes.json](phone-notes.json). The corresponding Mac source→skill backlink displayed correctly.

**Expected:** each source and skill note shows incoming links with the linking note, heading and sentence, as D39 specifies. A tap should open that quoted note.

**Screenshots:** [first missing list](d3-phone-missing-skill-backlink.png), [repeat after reload](d3-phone-missing-skill-backlink-repeat.png), [saved source-side link](d3-phone-source-link.png), [working opposite-direction backlink navigation](d3-phone-backlink.png).

**Cause supported by inspection:** `apps/desktop/src/phone/PhoneApp.tsx:423–426` renders only `NoteBody` inside `SkillNote`. The Mac's `apps/desktop/src/SkillPage.tsx:271` also renders `LinkedFrom`. No matching known row was found; F312/F313 concern stale or deleted backlink entries, and F522/F1001 concern opening/returning from existing links.

**Suggested fix:** render the shared `LinkedFrom` component beneath the phone skill note and preserve its “open the quoted note” navigation. Guard a source→skill link followed by opening/reopening the phone skill note, including tapping the backlink.

## UX misses

### Collapsed note toggles reopen expanded

**Mac, Learning → Your note.** I collapsed “Why recall feels harder,” then returned after reload and after Home → Learning. It expanded both times (2/2), requiring another collapse to keep the note concise. The text and toggle markup remained intact. [Reopened note](d1-note-reopened.png), [second return](d1-fold-repeat.png).

`apps/desktop/src/editor/NoteEditor.tsx:1344–1356` explicitly makes collapse view-only, toggling a DOM class. This is an existing behavior, not a serialization/data-loss defect. **Suggested change:** remember each note's folded blocks as local view state, at least for the current app session; Markdown need not change. Reader footnote folds are different: D386 deliberately closes them when reopening a source, which is not reported as a miss.

### Pasted bracket links look like unfinished commands

**Mac and iPhone notes.** Pasting `See [[Teaching]] for a lesson plan.` on the Mac and `See [[Teaching]] too.` on the phone leaves literal brackets, with no destination or picker. Typing `[[` and choosing a target works; ordinary pasted Markdown links with `ore:` IDs also work. The two valid-title cases reproduced on both platforms. A further Mac `[[Learning]]` paste happened after Learning was renamed, so it is not counted as a valid-title reproduction.

I expected pasted note links to resolve like the typed linking flow. D39 explicitly promises the picker, rather than arbitrary wiki syntax, so this is a UX miss rather than a broken documented import format. **Suggested change:** recognize an unambiguous existing title in pasted `[[Title]]`, or offer a small conversion action; ask for a target when a title is ambiguous. [Mac](d1-note-reopened.png), [phone](d3-phone-links.png).

## Known rows seen again

No fixed row was confirmed to recur. F1001 passed twice: Back returned from a linked source to the open phone skill note. F522's source backlink opened its quoted skill note. F739's moved dates matched the Mac's saved review timestamps. F1070 passed visually on Day 3: the short session ended with a lit dot and `<1 min`. The excluded known-open rows were not re-reported.

A first Mac skill-backlink inspection ran before the source-note write had settled; the backlink appeared on return. The log corrects that early observation. It is not a finding. One Undo while focus remained inside the source editor did not restore the deleted skill; Undo from the reader did. This was not reproduced independently and is not promoted to a finding.

## What passed

- Typed `[[` plus picker inserted stable source and skill IDs on Mac and iPhone.
- Mac source and skill backlinks showed their linking sentence; clicking navigated correctly.
- Existing links opened the renamed source and renamed skill; saved display labels retained their original wording.
- A deleted skill link explained that the skill was gone and offered edit/remove guidance, twice; reader-level Undo restored the skill and its intact note.
- Two rounds of edits to different paragraphs from two Mac pages were combined in the canonical note; reopening showed all four additions.
- Source-note originals, callout text, toggle text and the relative image link survived reopening and later edits.
- The pasted image rendered after reload; the saved PNG is 3,328 bytes with its SHA-256 recorded in verification.json.
- Reader Notes opened/closed; a distant footnote unfolded its note and the way-back chip returned to the original passage (49/40 ms action completions).
- ⌘K Follow subscribed to Simon Willison's Weblog, verified in feeds.yaml. ⌘K Add dispatched the example.com URL and surfaced its insufficient-content refusal; it did not create a bogus source.
- The two authored sources were saved. The workshop showed “Writing prequestions…” and the longer journal later displayed real prequestions.
- Phone skill→source→Back worked twice, and the source's backlink opened the skill note.
- Human review choices were recorded on all three simulated dates; the Day 1 AI suggestion did not replace my Good rating.

## Saved files and daily accounting

The final Mac note retains the original retrieval-note prefix plus its Learning link. The Learning note contains both source links, the callout, the picture, the toggle, `First-window observation 1/2` and `Second-window feedback 1/2`. `verification.json` records the relevant notes and session receipts; `day1-files.json`, `day2-files.json`, `day3-files.json` and `final-files.json` record the review/due checks. Phone writes were checked in IndexedDB, **not** in its unchanged seed directory. There is no claim of Mac–phone sync.

| Day | Saved rating / exercise | Credited review time | Next due in saved review state | Session receipt |
|---|---|---:|---|---|
| Dec 1 | Good / hypercorrection | 86,263 ms | Dec 7, 08:02:19 PST | 1 review, 1 kept, 1 rescued, +5 days; longest recall 8 days |
| Dec 2 | Again / one-week testing advantage | 379 ms | Dec 3, 08:00:29 PST | 1 review, 0 kept |
| Dec 3 | Again / workflow patterns | 1,822 ms | Dec 4, 08:00:21 PST | 1 review, 0 kept |

Day 1's settled screen text matched its receipt: one memory kept, +5 days and the eight-day message. Its screenshot was captured during entrance animation, so it does not establish the final ring numeral. Day 3's screenshot shows `<1 min`, matching the 1,822 ms credit. Day 2's end screenshot was also early; its receipt is verified, its final pixels are not. Home showed zero when each new day opened. Reading did not create additional review events. The Day 2 exercise was not yet due at Day 3's 08:00:19 review start (its due time was 08:00:29), so its absence from the first slot is consistent with the file.

Review timing starts at the shown exercise, pauses when hidden or reading its source (`review-session.ts:425–453`), and caps each rating's contribution at three minutes (`packages/core/src/study.ts:142–145`). These short visits include automation/inspection time and are not a measure of human learning speed. I did not independently replay the entire queue, verify the new-exercise cap, or test a missed day.

## Where the minutes went

Unrecorded time is named rather than estimated. Measured action time overlaps reading/adding and is not all idle waiting.

| Day | Review credited | Reading / writing | Adding | Recorded action completions | Lost / repeated effort |
|---|---:|---|---|---:|---|
| 1 | 1.438 min | Retrieval article; source and skill notes, links, image, toggle, callout. Minutes not continuously recorded | Workshop source 0.798 s; image 0.207 s; Follow duration unrecorded | 3.353 s | Two re-collapses; pasted bracket link needed conversion; first backlink look was too early |
| 2 | 0.006 min | Renames, concurrent edits, saved-note checks. Minutes not continuously recorded | Linking journal saved; import-to-open probe used the wrong endpoint, so duration excluded | 0.289 s | No saved writing lost; note text labels retained old names |
| 3 | 0.030 min | Distant footnote/return, deleted-link recovery, phone link loop and backlink checks. Minutes not continuously recorded | None | 2.964 s | Two phone returns about 1.16 s each; missing incoming-link list forced source hunting and code inspection |

## Felt slow

All retained measurements are in [felt-slow.md](felt-slow.md), slowest first, including short actions. The slowest completed actions were phone Back to skill note **1,156 / 1,155 ms**, starting the selected Mac review **802 ms**, adding the workshop **798 ms**, and initial Mac Home **369 ms**. The deleted-link measurement includes an explicit 200 ms observation interval. First visual acknowledgement was not continuously sampled, so these numbers do not prove silent waits or a 100 ms feedback violation. The Day 1 AI response showed “Reading your answer…”; its full latency was not captured and is not invented. Failed selectors and the oversized terminal input are harness errors, excluded from product findings and wait totals.

## Boundaries and cleanup

All direct writes stayed in `codex-out/linker/`; library changes used the app. Git status remained clean; no commit/push was made for this findings-only task. The active Mac context was closed before opening the phone context, and the phone context was closed at completion. No test loop, server or watcher was started.

**Harness cleanup limitation:** the first runner was accidentally started without a TTY. Its stdin closed while its idle WebKit connection remained, so the subsequent controlled runner temporarily violated the one-context limit. That startup page only opened Home. The active runner closed cleanly. Process inspection (`ps`, `pgrep`) was unavailable, and exact-name cleanup with `pkill -f '^node codex-out/linker/runner.cjs$'` failed with “Cannot get process list.” The original tool session **8897** remains an unclosed idle connection; its PID could not be verified safely. No other tester's process was targeted. This exception should be cleared by the external runner owner before another load-sensitive run.
