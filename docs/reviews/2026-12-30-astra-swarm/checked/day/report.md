# Astra check · A week on the Mac

Checked the day report from `653fec9c3` against `9898cc360`. **16 kept** (3 S1, 11 S2, 2 S3), **4 refuted** and **4 full repeats**. The preview finding [DAY-12] also contains a repeat. No layout pitches. Start with the three ways a learner can lose their own words [DAY-01, DAY-03, DAY-04].

## Results

Run from the repo root with `d=codex-out/check-day`. Each `$t` stands for two separate invocations, first `light`, then `dark`. Each `$r` stands for `hard` and `good`. The column gives the command and result for the named assertion. A script may have other assertions. A red assertion prints FAIL and exits 1. The [WebKit driver](proof.cjs), [connection setup](walk.cjs), [core cases](logic.ts), [memory slices](steps.ts), paired logs, requests and captures are beside this report. “Ships” means eligible for a tested fix.

| ID | Verdict | Severity | Route | Reason | Command and result |
|---|---|---|---|---|---|
| DAY-01 | Kept | S1 | Ships | Undo of a quotation erased a line already saved to the source note [D164]. | `node $d/proof.cjs ask $t` · 2/2 both texts on disk → empty note. |
| DAY-02 | Repeat of DATA-03 | — | — | Undo of a use and changed plans or reflections. | Skipped as assigned. |
| DAY-03 | Kept | S1 | Ships | Undo during a resize took the saved note instead [F481]. | `node $d/proof.cjs resize $t 1` · 2/2 one paragraph left, note absent through Redo. |
| DAY-04 | Kept | S1 | Ships | Delete-line in the tutor submitted the quiz behind it. | `node $d/proof.cjs keys $t` · 2/2 tutor draft unchanged, `after: no idea` in doc.md. |
| DAY-05 | Kept | S2 | Ships | Home after “Source finished” skipped drafting and left Undo targeting the Key point. | `node $d/proof.cjs leave $t 1` · 2/2 done, mark removed, zero enrich requests. `node $d/proof.cjs done $t` · 2/2 one request, Undo restored Reading and kept the mark. |
| DAY-06 | Refuted | — | — | Start review now saves the reflection against the existing use [8c7ae95a0, F3287]. | `node $d/proof.cjs debrief $t` · 2/2 same timestamp, one use, both fields saved, no draft to resubmit. |
| DAY-07 | Refuted | — | — | Back clears only the pause and retains the short session [2fa413a8c, D365]. | `node $d/proof.cjs short $t` · 2/2 same exercise, rating visible, zero new starts, Good ended review after the time jump. |
| DAY-08 | Kept | S2 | Ships | A reading starter omitted the selection. A typed question after dragging sent the old words [D380]. | `node $d/proof.cjs ask $t` · 2/2 no selected argument, chip pending. `node $d/proof.cjs drag $t` · 2/2 three words sent, full sentence saved. |
| DAY-09 | Kept | S2 | Ships | A running Ten minutes asked again after Review’s “Not yet” [D456, F2301]. | `node $d/proof.cjs again $t` · 2/2 same plan, same day, two prompts despite the recorded ID. |
| DAY-10 | Repeat of DATA-24 | — | — | A retry consumed the explanation comparison. | Skipped as assigned. |
| DAY-11 | Kept | S2 | Ships | The receipt said the abandoned recall was saved. The learner’s words were absent from both files. | `node $d/proof.cjs finish $t` · 2/2 failed save, explicit bypass, false receipt. Home also left the source done after Undo. |
| DAY-12 | Overlay refuted · stale list repeat of STATE-25 | — | — | Home replaced the three-question hover menu with one question [2fa413a8c, D484]. | `node $d/proof.cjs end $t` · 2/2 hover then click, no preview over Review or exit. Stale list skipped. |
| DAY-13 | Kept | S2 | Ships | Selecting Counterexamples reopened Retrieval until Esc, even through the new Overview [21137ad5e]. | `node $d/proof.cjs switch $t` · 2/2 guided Retrieval first, Counterexamples only after Esc. |
| DAY-14 | Repeat of STATE-22 | — | — | Identically named sections shared a result. | Skipped as assigned. |
| DAY-15 | Repeat of STATE-23 | — | — | The recall menu had a stale comparison. | Skipped as assigned. |
| DAY-16 | Kept | S2 | Ships | Recap claimed a use after the file and Undo toast agreed it was gone. | `node $d/proof.cjs recap $t` · 2/2 use count 1 → 0 → 1 → 0, still “Logged” at first Undo. |
| DAY-17 | Kept · same as MOTION-04 | S2 | Ships | The second recovery lands lower than the miss [D479]. | `ORE_NO_ENRICH=1 ORE_LIBRARY="$PWD/$d/sim-$t-$r" bun $d/logic.ts $r` · 4/4 height 0.53 → 0.269. `node $d/proof.cjs memory $t` · 2/2 below miss. |
| DAY-18 | Refuted as reported | — | — | The post-rating “Held” label was replaced with added strength [b65943e7e, D491]. | `ORE_NO_ENRICH=1 ORE_LIBRARY="$PWD/$d/sim-$t-$r" bun $d/logic.ts $r` · 4/4 “+4 days” for strength 1 → 5. Grouped gap still 2. |
| DAY-19 | Kept | S2 | Ships | After midnight Again promised today. The saved next due date was tomorrow. | `node $d/proof.cjs night $t` · 2/2 wrong at 00:01. `node $d/proof.cjs sleep $t` · 2/2 wrong after returning next morning with an answer in progress. |
| DAY-20 | Kept · share fix with DATA-26 | S2 | Ships | A second pass 14 minutes after a miss earned Explained [D480]. | `ORE_NO_ENRICH=1 ORE_LIBRARY="$PWD/$d/sim-$t-$r" bun $d/logic.ts $r` · 4/4 history, skill and session gave 1 instead of 0. |
| DAY-21 | Kept | S2 | Ships | Archived-only work was promised for tomorrow on three successive days [D173]. | `ORE_NO_ENRICH=1 ORE_LIBRARY="$PWD/$d/sim-$t-$r" bun $d/logic.ts $r` · 4/4 due 0, waiting 1, unarchive due 1. `node $d/proof.cjs archive $t` · 2/2 false Home line. |
| DAY-22 | Kept | S2 | Ships | Show restored Note. The newly added source was in Reading [D109]. | `node $d/proof.cjs add $t` and `node $d/proof.cjs add $t 1` · 4/4 zero visible titles on Note, one in Reading. |
| DAY-23 | Kept | S3 | Ships | The accessible progress image contradicted its adjacent heading [F1070]. | `node $d/proof.cjs end $t` · 2/2 “0 of 10 minutes today” and “<1 of 10 min”. Hiding the image left one heading. |
| DAY-24 | Kept in Review | S3 | Ships | The last reflection was missing before Yes. Overview and Ten minutes already show it [D465]. | `node $d/proof.cjs again $t` · 2/2 missing in Review, present elsewhere. `node $d/proof.cjs yes $t` · 2/2 shown only after uses rose from 1 to 2. |

## What to fix together

Paths below start in `apps/desktop/src/` unless marked otherwise. The month-of-use judgments are estimates. Counts and file changes come from these runs.

### Reader, Tutor and notes

**Undo a quotation without deleting other writing [DAY-01].** In `Tutor.tsx:455–465` the first read supplies the text for Undo. The later append includes a line saved during that read. The file exactly matches Undo’s base, so even a correct three-way merge discards the line. Delaying the reply made that race repeatable. [Before and after, both themes](reader.jpg) · [file contents](ask-light-proof-1800712804397.json)

Have `packages/core/src/notes.ts:173–185` return the actual previous text from inside the append lock alongside the new text and `added`. Type the CLI answer and use that pair for the quotation, updating it on Redo. A duplicate must create no removable step. Preserve the stdin path for long notes [F929], the base check for edits **after** append, the open editor’s draft and refresh, existing headings and other append callers including recall. The ordinary quotation journey covers a clean Undo only.

**Undo the visible resize first [DAY-03].** `Reader.tsx:2905–2913` paints the range before resolving the ID and saving it. The learner can already close the popup and undo. The newest history entry is still the note. The eventual resize entry clears its Redo. [Light revisions](resize-light-resize.json) · [dark revisions](resize-dark-resize.json)

Register the quiet resize step as soon as it appears, hold its inverse on ID resolution and the write, then use `hl.spanStep` for that ID. Reuse the pending-write and failure handling in `history.ts:85–113` [D82]. Test Undo before releasing `annotate`, Redo, a failed save and two quick moves. Keep both paragraphs and the note on Undo, the short range and note on Redo, later marks, temporary IDs, drag, keyboard and phone Undo. The current highlight journey waits for the save.

**Send what the Reader selected [DAY-08].** The starter calls `send(s)` at `Tutor.tsx:958`. Lines 735–741 tie sending and consuming the selection to typed input. The comment about attachments predates the selection feature [a4145b554, 73e188fd4]. The decision expressly addresses “explain this” [D380]. Let a reading starter consume the visible selection once. Keep the typed draft, files, queue rules and unrelated canned replies intact.

Dragging is independent. The popup keeps its ID while the text changes, so `Reader.tsx:982–988` never republishes it. Depend on the normalized words as well as the ID and publish a rollback too. Avoid resurrecting a dismissed chip on unrelated edits. Keep the brief handoff to the tutor field and explicit × removal. Test the outgoing argument, attached chat text and next empty selection. [Starter](ask-dark.log) · [drag request and file](drag-light-drag.json)

### Finish and navigation

**Give shortcuts to the focused field [DAY-04].** The chat now sits beside the quiz [fc070fb3e]. Opening it deliberately after Finish still lets its keystrokes reach the window listener in `Finish.tsx:466–490`. That calls `check(true)` at 299–314. The overlap test [F2568] covers opening Finish with chat already open. [Answer before and after](keys.jpg) · [saved source](keys-dark-saved.json)

Ignore handled or composing keys and events from the tutor or another independent editing surface. Keep shortcuts in the quiz’s own answer field, confidence numbers outside typing, panel navigation, and the tutor’s own Esc and ⌘J. Check floating and docked chat. Blocking all textareas would break the normal quiz.

**Make Finish own its Undo and drafting [DAY-05].** A learner can see “Source finished” and reasonably leave. `Finish.tsx:378–389` commits status there. Only `finishNow` at 331–353 starts drafting and reaches the Undo registration in `App.tsx:2485–2496`. Home unmounts the panel first [F482]. [Four exit shots and failed recall](finish.jpg) · [Home](leave-light-undo.json) · [Done control](done-light-undo.json)

Give the status write one history entry, held while saving. Separate that entry from closing the Reader. Use one guarded completion path for Done, navigation and a successful save landing after unmount. Draft once after any feedback, including on exit, while retaining the optional closing line and retry behavior. Avoid drafting an undone or failed finish. Preserve Keep reading, another source opened meanwhile, skip without waiting on AI and the iPhone’s handoff to the Mac. Zero immediate requests does not establish that later catch-up can never draft.

**Make the receipt tell the truth [DAY-11].** `Finish.tsx:282–292` reports a failed write and offers a deliberate way out. The closing list at 710–712 tests only whether words were typed. The error and “saved” are visible together. I kept this unusual failure because the typed recall is missing, the persistent draft is cleared on Done and the final assurance can cost the learner the chance to copy it. The bypass itself was deliberate. [Light](finish-light-bypass.json) · [dark](finish-dark-bypass.json)

Show the line and count it for the list only when this recall was successfully stored. Keep prior saved recalls separate from new unsaved wording. Check successful retry, restored drafts, empty input and a list with only highlights or questions. AI feedback is optional and cannot prove a save, especially on iPhone [F2533, F3144].

**Make Show reveal the actual addition [DAY-22].** `App.tsx:569–576` sets the list cursor and status but `skill/SkillDesk.tsx:63` restores Note. I opened Context windows from Note with ⌘K, since Overview replaced its reading tile [D497]. Starting on Reading can conceal this fault. [Show and the subsequent Reading list](check-review-1.jpg)

On explicit Show request Reading once and reveal, select and focus the returned ID when the list loads. Clear only filters or subviews that hide it. Handle a mounted desk as well as a remount. Retain the reading position if Show is ignored, ordinary Back, Done versus To read, unfiled sources, the last successful item in a batch and import Undo.

### Guided practice, Review check-in and Tries

**Skip a question answered elsewhere [DAY-09].** In `skill/recall-run.tsx:105–117,139–144,166–181`, starting Ten minutes freezes the steps. The shared asked-today record updates correctly during Review. Returning to the running session still offers Your try. The existing journey checks starting again later [F2301]. [Same ID and both prompts](again-light-again.json)

Remove an ineligible **pending** step from the strip and Next path. Check the active plan, setting, day and three-day rest at entry, skipping to Recap if needed. Never hide a form already open when its own `markAsked` fires. Preserve drafts, Skip, focus, a changed plan and next-day eligibility on both devices.

**Honor a new section choice [DAY-13].** `SkillDesk.tsx:228–234` hides the guided run on Reading. `fresh()` in `skill/recall-run.tsx:81` drops held entries but leaves live `ten` ahead of `partAt` at 164–209. Clear the mounted guided state and reading phase on an explicit fresh start, without triggering Stop’s focus return. Retain separate drafts and resumption after an ordinary source visit. Esc should leave the chosen part once and restore focus on Mac and the phone sheet [D441, D442, F2255]. [Chosen part, then Esc](skill.jpg)

**Follow the saved use through Undo [DAY-16].** `skill/recall-run.tsx:195–196` sets `run.tried` only on initial success. `PartRecall.tsx:402` treats even an empty string as a logged use. Pass a callback for this run and this use through `Forge.tsx:279–283` to the existing change’s `show(on)`. Use undefined on Undo and restore the exact text or empty string on Redo. Keep the failure rollback, other recap lines, other uses, and any newer run untouched. Do not infer identity from identical reflection text. [Undo and Redo revisions](recap-dark-recap.json)

**Show the last reflection before asking for a commitment [DAY-24].** The broad claim that another use is the only way to see it is false. Overview has it [D497]. In Review, `ReviewCheckIn.tsx:158–163` mounts `Did` only after Yes has committed a use. The previous words are needed when deciding whether it happened again [D465, F2771]. Immediate saving is intentional [D481]. [Before and after Yes](yes-light.log) · [light and dark check-in comparisons](use.jpg)

Reuse the last nonblank reflection lookup from `Forge.tsx:492–505` on the ordinary question. The in-page trial put that one line before the choices and kept all three visible in both themes. Show it once per phase, omit it on a first use, and preserve the separate habit question, voluntary answers, opt-out, Undo, text wrapping and phone reachability.

### Review dates, progress and memory

**A recovery should stay visible [DAY-17].** In `memory.ts:43–44`, only the first success after a miss inherits a minimum height. The next Good can fall below the miss. The motion fixture also failed with Hard. In both themes the last solid dot visibly falls below the hollow miss beside a positive “+3 days”. Its SVG y positions were 15 at the miss, 13.4 on recovery, then 18.62. The trial ends at 13.4. [Light original](memory-light-base.png) · [trial](memory-light-trial.png) · [dark original](memory-dark-base.png) · [trial](memory-dark-trial.png)

Keep the recovery minimum on subsequent successes while held is below the historical best. Use the existing miss height plus its existing lift as a floor, or compute once from full history before cropping. Simply carrying the previous **visible** dot fails when the miss falls outside the view. `bun $d/steps.ts` and `bun $d/steps.ts trial` twice each showed the original fall in the eight- and four-point views, and an inconsistent 0.216 start in the two-point view. All three trial pairs were 0.53 → 0.53. Guard the ordinary and compact chips and Timeline, true new bests, repeat misses, no invented gains, actual FSRS slopes, dotted future and reduced motion. Change only drawing, never stored history or scheduling [D479, D491].

**Refresh the forecast when the date changes [DAY-19].** `Review.tsx:256–282` keeps a started answer across a return. `review-session.ts:401` refreshes today’s minutes while `DayLine.tsx:109` computes labels from the old `history.next`. In the [light run](night-light-result.json) the Jan 14 forecast was for Jan 15 at 23:59 local. Again at 00:01 Jan 15 scheduled Jan 16 at 00:01. A relearn pass is a separate matter. [Overnight return](sleep-dark.log)

Invalidate the prefetched forecast at rollover. Refresh the open exercise’s history using the existing review read. Hide dates until current, reject stale responses for another ID or turn, and revalidate restored Later/Undo state. Preserve typed words, phase, focus, elapsed time, grading, other-device rating warnings and the actual scheduler. Test quick review and phone, including local time across daylight saving. Moving all dates by 24 hours would be unsafe.

**Give the end header one reading [DAY-23].** `EndScreen.tsx:196–210` floors the ring’s minutes while the heading uses `minutesText`. Give just this redundant Ring `label={null}` [`Ring.tsx:34–46`]. Hiding it in WebKit left the heading alone. Preserve the fractional arc, other named rings, no-goal state, midnight wording and reduced motion. [Tree before and after](end-light.log)

### Core eligibility and Home

**Apply the six-hour rule after any number of retries [DAY-20].** `packages/core/src/then-now.ts:17–22` replaces the last miss with the first pass. Across midnight `today.ts:60–65` then accepts the next Good. Again at 23:50, Good at 23:57, Good at 00:04 is possible with deliberate early practice. The ordinary queue also offered the third answer with **Hard** at 23:57. This gives unsupported skill credit and consumes the first genuine milestone [D480]. [Good with early practice](logic-light-good.log) · [Hard with ordinary queue](logic-dark-hard.log)

Share one fix with [DATA-26]. Track the last miss separately from the previous local answer day per exercise. Evaluate against the prior miss before recording a new one, including misses on excluded attempts. Retain the inclusive six-hour boundary, first answer per day, midnight without a miss, unrelated exercises, Applied, historical comparisons and session receipts. Extend `packages/core/test/shown.test.ts` beyond a single retry. Keep FSRS and the queue unchanged.

**Count only eligible unseen exercises [DAY-21].** `packages/core/src/today.ts:284` counts every unseen nonretired exercise before subtracting today’s drafts. `study.ts:242` excludes archived-only exercises from normal review. Home’s `waiting()` converts the difference into a daily promise. An archived skill can stay parked for months. [Three days and unarchive](logic-light-hard.log) · [rendered message](archive-dark-home.png)

Apply the same `archivedOnly(c.skills, selected.skills)` exclusion to the unseen count. Preserve unfiled and old unknown IDs, mixed active and archived assignments, today’s new work, daily limits including zero, explicit source or skill review, unarchiving, full exercise totals and past progress. Check Home, opening and end receipts on both devices [D173, D65, F2575].

## How the checks were isolated

- I read the supplied images before the authors’ explanations. In the paired memory strips the lower version kept the last dot above the miss. In the reader shots a typed line vanished with the quotation. A still showing an overlay could not establish who owned the keystroke. I used the current app’s request, focus and file evidence for that call. I compared my own light and dark captures locally. [Reader](reader.jpg) · [Finish](finish.jpg) · [Review](check-review-0.jpg) · [additional controls](controls.jpg)
- Six helpers divided the day findings and checked decisions, the findings ledger, comments, tests and history including `git log -S`. I alone ran scripts, sequentially. Each browser process had a 56.5-second cutoff, a fresh WebKit context and one Mac page at 1280 × 800, 2×. I used the existing ports 1760–1762 and only the assigned big test app. App actions persist through its bridge. I read those files for verification. The library was not globally reset between scripts. Paired cases used fresh contexts and separate source IDs, exercises, plans or clock days, with the same eligible plan deliberately revisited for [DAY-09, DAY-24]. No app code changed.
- For a fresh equivalent seed, run each named case as `node $d/proof.cjs CASE $t` in both themes before the next case. Reader setup was `add`, then `add` with a trailing `1` after the theme for a second title. Next came `keys`, `resize` with `1`, `ask`, `drag`, `leave` with `1` and `finish`. Wait for prequestions on the added sources. For the skill cases I ran `node $d/proof.cjs setup $t` (two note sections and a new plan per skill), then `switch`, `recap`, `debrief`, `again` and later `yes`. Undo left zero uses before each debrief. These are stateful sequences. Core cases require a **new** scratch directory per invocation. Use fresh suffixes for another run because the captured directories already exist.
- The tutor reply was a controlled Playwright response. The selection requests were captured before answering. Quotation, annotation and quiz writes went through the app. The disk error was injected for `recall` only. The motion test supplied history and a rating reply, with positive strength values for the current API. `node $d/proof.cjs memory $t 2` repeated the same fall under reduced motion. The [archive render](archive-light-home.png) fed Home the [actual isolated Today result](sim-light-good/archived.json) in the big shell. Visual trials were in-page only.
- Additional controls with eligible plans used `node $d/proof.cjs short $t 68`, `node $d/proof.cjs full $t` and `node $d/proof.cjs end $t 72`. Both Back routes preserved the revealed answer. The old preview never covered the plan field. [Short return](short-dark-68.log) · [full return](full-light.log) · [plan field](end-dark-72-under.png) · [single saved use](debrief-light-result.json)
- For [DAY-18], `stepsOf` still groups the 23:55 miss with the 00:05 retry and measures to the next morning from the **first** timestamp. The [log](logic-dark-good.log) shows gap 2. This may affect Timeline’s detail at `Timeline.tsx:97–100`. The claimed rating message no longer exists. No change to grouping is included in the memory drawing fix.
- This batch was Mac-only. I inspected shared callers for phone risks but did not run an iPhone, listen to VoiceOver, measure real-world frequency or test native shell behavior. Advice about fixing the code is unimplemented. The trials check individual effects only.

