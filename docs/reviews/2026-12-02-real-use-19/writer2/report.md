# Writer2 — five days writing notes

Used the supplied release Mac app in connected WebKit at 1280×800 across **December 2–6, 2026**, then recreated the same text notes through the separate iPhone page at 390×844 with touch over the same five forward-only dates. Covered source and skill notes, headings, nested lists, toggles, callouts, internal links and backlinks, ⌘K Follow/Add, HTML and Markdown paste, a diagram and its cross-note copy, five-step Undo/Redo, leaving mid-edit, reload recovery after a failed write, and overlapping edits during a delayed save. **No confirmed new functional bug; one repeated navigation UX tradeoff.** These were compressed writing visits, not five full human study sessions. Skipped native Mac/iOS keyboard and clipboard integration, sync, phone drawings, AI Explain/tutor/Finish, long-book footnotes, goal/bonus-lap saturation, new-exercise limits, and the unrelated round-18 cell/feed/Dig fixes F1189–F1191. Checkout: `48392ca433a4eafb1cff9c8ea70b7984dd97ad50`. [Chronological log](log.md).

## Findings

**None met the twice-reproduced threshold for a new bug.** No product-caused note loss, doubled writing, broken note link, failed fold restoration, or lost diagram copy was confirmed in these paths. This is bounded coverage, not a claim that every editor operation is bug-free.

## UX misses

### Returning to Mac source-note writing requires reopening the source

**Mac · 2/2 controlled reloads, plus earlier encounters on Days 1 and 3.** The phone returned directly to its open note. On Mac I initially had to establish whether the writing was retained, then reopen the source to continue.

1. From a fresh Mac page, open **The Testing Effect: Why Retrieval Beats Rereading** and its source note.
2. Write at the end of the note. The controlled trials added “Return 1: keep working from the note I left.” and the equivalent Return 2 sentence.
3. Reload after the note has had time to save.
4. Observe Home instead of the note. Open the source under Continue reading to resume.

**What happened:** Home became usable in **325 ms** and **316 ms**, with no source-note editor mounted. Both sentences remained in the canonical file. Resuming required **one additional source-opening press per return**, not retyping. Ordinary Home → source navigation did retain the long note's scroll position: **819 px before and after**, measured separately on Day 4.

**What I expected:** return to the writing context I had deliberately left open, as the supplied phone page did. **Suggested change:** consider restoring an open source note after relaunch, or give the latest writing a direct resume action. This requires revisiting the intentional Home default in **D28/D58**; it is **not a regression or a request to change that decision silently**. `App.tsx:179` restores the tab/skill/subpage, not the open source; `App.tsx:247` starts the place at Home. Reading this code explained the behavior; no data-recovery instructions were needed once the source reopened.

Evidence: [trial 1 before](d5-return-1-before.png), [trial 1 Home](d5-return-1-home.png), [trial 2 before](d5-return-2-before.png), [trial 2 Home](d5-return-2-home.png), [phone direct note return](phone-d5-source-settled.png), [final saved text](final-audit.json). [Bounded reproduction script](mac-lastchecks.cjs).

### Previously reported friction encountered again

**Start review still asks for the same skill selection each morning.** Four Mac review visits took **eight Start presses**: one to open the picker, one to start. This is the existing UX observation in `docs/reviews/2026-12-01-real-use-10/dayrunner/report.md`, not a new finding. A direct start using the previous selection, with selection changes available separately, would remove the repeated step. No numbered fixed row is claimed to have regressed.

## Known rows seen come back

**None confirmed.** Relevant repaired paths that held in this run:

- **F999/F1013:** the injected failed source-note save offered **Try again**; reload retained the draft, and reopening saved it. [Failure](d3-save-failed.png), [recovered](d3-draft-recovered.png).
- **F1153:** pasted exact-title bracket links resolved to source/skill links on the Mac. Phone copies used those saved Markdown destinations.
- **F1154/F1170/F1171:** the source's closed toggle and the second of two skill toggles named Example retained their folds after reopening on both platforms. [Mac next-day note](d2-map-saved.png), [settled phone note](phone-d5-skill-settled.png). Movement across namesakes, F1181, was not exercised.
- **F1100:** phone skill-note **Linked from** showed the source note's heading and sentence; tapping opened that source note. [Settled backlink](phone-d5-skill-settled.png).
- **F1001:** Back from the phone skill-note link returned to that open skill note. [Return](phone-d5-back-restored.png).
- **F991/F1108:** copying the skill note brought its drawing into Teaching; Duplicate → Done → reopen retained Undo. Both final drawings contain 12 elements with the same six labels. No relaunch-between-copy-and-paste claim is made.
- **F1119:** two formatted paragraphs inserted within a table cell left its neighboring value, “Before retrieval,” intact. This was a caret insertion, not a rectangular cell-selection test.

## Saved notes and daily reconciliation

The daily audits read only this tester's canonical files: [Day 1](d1-audit.json), [Day 2](d2-audit.json), [Day 3](d3-audit.json), [Day 4](d4-audit.json), [Day 5](d5-audit.json), [final](final-audit.json). The phone audit reads its **IndexedDB overlay**, not its unchanged seed directory: [phone saved notes](phone-final-audit.json).

- The testing-effect note grew from **637 bytes** after Day 1 to **807, 1,847, 1,930, and 2,287 bytes** after the following days. Final navigation checks and a table wording correction left **2,379 bytes**. Headings, lists, nested list items, callout, toggle body, link destinations, rich emphasis, and the ordered list beginning at **3** remain readable Markdown.
- The eight Rehearsal paragraphs and five separate Revision additions occur once each. The interrupted sentence, failed-save sentence, and both overlapping-save sentences remain present. The original Big idea and both original bullet points remain.
- Learning's note retains both Example bodies and its valid `diagrams/retrieval-loop.excalidraw` reference. Teaching's copy owns its own drawing file and retains the extra next-day sentence. Both drawings contain Recall, Gaps, Feedback, reveals, guide, and improves. The untouched Habits note kept its SHA-256 across all audits.
- ⌘K Follow produced `feeds.yaml` with Simon Willison's Weblog. ⌘K Add imported **Here’s how I use LLMs to help me write code**, opened it, and saved its short note linked to Learning and AI. Import/subscription completion was checked later, not continuously timed. The article was not finished in this run.
- The phone recreated the Mac's Day-1 Learning text and Day-2 source text through its editor. Later phone edits were intentionally different. Both notes persist with their headings, nested lists, callouts and links; its interrupted sentence appears once. No phone reviews were created, and no AI was available there.

[Verification](verification.json) checks all four Mac rating transitions against `ts-fsrs` with retention **0.92**, no fuzz, and no learning/relearning steps: **zero differing state fields**. These were previously introduced seed exercises; this does not test the new-exercise allowance or entire queue ordering. The seed's December 1 Pacific review is excluded.

| Local day | Rating | Saved review time | Next due, Pacific | Session receipt |
|---|---|---:|---|---|
| Dec 2 | Good, hypercorrection | 46.625 s | Dec 8, 08:02:03 | 1 reviewed, 1 kept |
| Dec 3 | Again, one-week testing advantage | 0.345 s | Dec 4, 08:00:45 | 1 reviewed, 0 kept |
| Dec 4 | No review | 0 | No rating or ending written | None |
| Dec 5 | Good, workflow patterns | 29.659 s | Dec 15, 08:00:31 | 1 reviewed, 1 kept |
| Dec 6 | Again, one-week testing advantage | 31.630 s | Dec 7, 08:00:32 | 1 reviewed, 0 kept |

The missed item was still available after the reading-only day. Home reset to zero on each new review day. Total saved review credit is **108.259 seconds**; it includes time the exercise stayed visible during tool operation, so it is not a measure of human thinking. Day 2's rapid reveal/rate is a persistence check, not a meaningful learning-duration sample. `review-session.ts:435` starts the exercise clock; core caps each rating's credit at three minutes. No clock jump happened while a rated exercise was active.

The Day-5 ending visibly showed **<1 min** and **1 missed**, matching the saved event. Earlier ending screenshots include entrance/typewriter animation and do **not** certify every settled numerical result; their session receipts do each match one actual rating. No note-editing time was added as a rating.

## Where the minutes went

Reading/writing was not continuously timed. Tool/code inspection and automation delays are not reported as learner minutes. Action measurements overlap the activities and must not be added to saved review credit.

| Day | Review credit | Reading / writing | Adding | Measured waits / actions | Lost or repeated effort |
|---|---:|---|---|---|---|
| 1 | 0.777 min | Source + skill notes; phone copy; unmetered | Text blocks and links | Fact check 12.420 s; phone launch 1.234 s | Extra Start confirmation; Mac note reopened after reload; no product data loss |
| 2 | 0.006 min | Rich paste, links, fold checks; unmetered | Diagram attempt excluded for harness contamination | Phone reload 526 ms, link 140 ms | Extra Start confirmation; harness drawing repair excluded |
| 3 | 0 | Long editing, five-step Undo/Redo, failed-save recovery; unmetered | One feed, one article, valid diagram | Follow/Add dispatch 30/54 ms; phone reload 521 ms; full network waits unmetered | One injected save failure recovered; no lost draft |
| 4 | 0.494 min | Note/diagram copy, Duplicate/Undo, interruption; unmetered | Teaching note copy | Fact check 46 ms; long-note round trip 404 ms | Extra Start confirmation; no lost edits |
| 5 | 0.527 min | Table paste, overlapping edits, final returns; unmetered | No new source | Phone Back 814 ms; Mac relaunch 325/316 ms; injected 1.8 s note-response delay | Two extra source-opening presses in controlled relaunch checks; extra Start confirmation |

## Felt slow

Every retained `performance.now()` measurement, slowest first, is below and in [the timing ledger](felt-slow.md). These end at the scripted DOM condition. Phone controls may already exist while the slide is still finishing, so these are not uniformly complete animation/paint timings. No twice-confirmed silent wait over one second or unacknowledged press over 100 ms was established. The 12.420-second Fact check had a waiting state and was the largest real interruption.

| Day | Action | ms |
|---|---|---:|
| 1 | Fact check to rating controls | 12,420 |
| 1 | Phone launch to Home controls | 1,234 |
| 5 | Phone Back to skill-note editor | 814 |
| 2 | Phone reload skill note | 526 |
| 3 | Phone reload source note | 521 |
| 1 | Mac launch to Home | 512 |
| 4 | Leave and return to long source note | 404 |
| 1 | Reopen source from Home | 326 |
| 5 | Mac relaunch from writing, trial 1 | 325 |
| 2 | First diagram save — contaminated harness trial, excluded | 323 |
| 5 | Mac relaunch from writing, trial 2 | 316 |
| 5 | Reopen note after overlapping edits | 242 |
| 2 | Phone follow skill-note link | 140 |
| 4 | Phone backlink opens source note | 108 |
| 1 | Phone open Learning | 102 |
| 5 | Leave note during injected slow response | 94 |
| 5 | Open review picker | 66 |
| 3 | Palette Add dispatch, not import completion | 54 |
| 4 | Fact check to rating controls | 46 |
| 3 | Palette Follow dispatch, not subscription completion | 30 |

## What passed

- Source and skill writing stayed in readable Markdown across five dates.
- Nested lists, callouts, toggles and rich pasted formatting survived reopening.
- Source/skill links and reciprocal backlinks opened the expected notes.
- Closed duplicate toggles retained their separate states on Mac and phone.
- Five typing groups undid and redid exactly after trimming only trailing editor whitespace.
- Leaving mid-sentence, reload after a failed save, and typing during a delayed save retained the intended words.
- The long Mac source note retained its 819 px scroll position on a navigation round trip.
- A whole-note copy brought its drawing; reopening Duplicate retained Undo.
- Follow and Add from ⌘K reached saved subscription/source results.
- Phone notes remained readable at 390 pt, and Back restored the open linked skill note.
- Four saved ratings and session counts agreed with independent scheduling calculations.

## Execution limits and cleanup

Only `codex-out/writer2/` was written directly. Library mutations used the app; no source code, shared findings registry, other tester resource, live library or installed app was changed. No commit/push, server, watcher or browser launch. One owned context at a time: Mac, then phone, then a fresh Mac context for two final return checks; at most one page at a time. All were explicitly closed. The disconnected driver's stdin kept its process alive after EXIT, so that owned process alone was terminated with Ctrl-C.

The optional `Math.random = () => 0.1` cart hook also made drawing element IDs identical (`draw/model.ts:98`). The first diagram and attempted iframe-based restoration are therefore **harness-contaminated**, not product findings. The diagram was rebuilt through the UI on Day 3 with nonconstant randomness, checked on disk for unique IDs/complete labels, copied on Day 4, and the final Mac checks used a new page without the override. The corrupted intermediary was not copied into the phone or promoted as a bug.

Other excluded harness issues: unsupported Mac End-key assumptions placed early text at the wrong caret; those edits were repaired through the editor. One table paste likewise landed inside the intended word and was subsequently reworded. Initial phone shots caught navigation mid-slide; the settled Day-5 images are the visual evidence. Locator errors, the seed's legitimate Did you try it? prompt, and a module-resolution correction are not app failures. Clipboard events exercised the app's handlers, not OS clipboard delivery. Phone typing/Undo used keyboard APIs, so native software-keyboard behavior is untested.
