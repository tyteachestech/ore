# Regressions in the 14 Astra patches

## Coverage

Six helpers independently reviewed three groups of patches through `d9eff9228` against `4e4f32f9b`. We traced shared callers, saved state, delayed and refused commands, navigation, history, test gaps and unused code. I checked each case against the code, earlier hunts, verdicts and findings, then ran the proofs below. Tests use the supplied WebKit pages, isolated components or core functions on generated libraries. Controls use Git source or reinstate the relevant base behavior in memory. No live AI, native device, actual cloud transfer or full suite. **Claim check incomplete** — `bun run claims` was blocked at api.github.com by the sandbox. I also searched the available remote-tracking findings diffs from the last eight days. Live PRs may contain additional claims.

## Findings

**20 findings across 10 patches** — 1 S1, 14 S2 and 5 S3. Both reviewers identified 12, and one reviewer identified each of the other 8. The last finding concerns test coverage only. All are candidates for a tested fix. No layout pitches.

Run serially from the repo root with `P=codex-out/newbugs`. For paired runs the base control should pass and HEAD should fail, except for the explicitly planted test defect. The Mac browser controls reinstate the relevant base condition in the supplied build in memory. App paths start at `apps/desktop/src/`.

### NEWBUG-01 · Asking for a hint in Review can erase an unfinished Quick Quiz answer
**S1 · Mac · 11-attempts · Ship with a regression test · Both Ash and Birch**

Run `bun $P/birch/hint-race.ts base`, then `bun $P/birch/hint-race.ts` and `bun $P/ash/hint-overwrites.ts`. Open the same exercise in both windows. Type in Quick Quiz and take a hint in Review before the 300 ms draft write. Reopening shows an empty answer or previous words in 2/2 cases, versus 0/2 on base. Five more controlled offsets from 1 to 298 ms lost the answer on HEAD only. A hint after the storage event preserved it. No rating is needed. This brings the lost words from [F3415, STATE-07] to Hint.

At `Review.tsx:552` and `review-drafts.ts:56–61` the new hint gives the stale window's whole draft a newer timestamp. The merge in `util.ts:151–168` then discards the actual typing. Base changed only the displayed hint. Keep the cue independent of writes to answer text or merge a cue-only update into the latest words at flush. Exercise the two independent stores in the regression test. The hint test at `apps/desktop/test/review-drafts.test.ts:19–22,155` shares one store.

### NEWBUG-02 · After a failed draft, Ore says the note is done and skips it on retry
**S2 · Mac · 14-waste · Ship a local drafting fix with a test · Fir only**

Run `bun $P/fir/note-draft.ts base`, then `bun $P/fir/note-draft.ts`. The fixture has an existing exercise, a readable Finder copy and a placeholder for its original. Draft from a new note with a validated fixture answer. Restore the original and retry. Base produced one exercise. HEAD refused the first attempt, cleared the error on retry and produced zero [1/1]. The note survived. The safe outcome is to retry the unwritten exercise as soon as the original is available.

The new guard at `packages/core/src/cards.ts:201–206` can throw after `packages/core/src/ai/enrich.ts:499–506` records the note as drafted, during the reads at 510 and 513, before creation at 532. Preflight that guarded read under the same lock before marking the work complete and reuse its result. Preserve the refusal to write a substitute. No sync, file format or prompt change.

### NEWBUG-03 · Add waits for unrelated feed requests before saving an article
**S2 · iPhone · 5-add · Ship with a regression test · Both Fir and Oak**

Run `bun $P/oak/ordinary-article.ts --base`, then omit `--base`. Repeat with `bun $P/fir/ordinary-add.ts base` and without `base`. Both use local replies. Even after a successful article preview, tapping Add on `/atom/basics` or `?utm_source=feed` sent zero inbox writes while discovery was held, against one each on base [2/2]. The atom case made eight additional fetches in the stub, including seven guessed paths. Releasing discovery saved each link exactly once. The control `?utm_source=letter` saved immediately on both.

`phone/AddLink.tsx:145–160` uses the URL heuristic in `packages/core/src/feed-link.ts:14` even after identifying an article, then awaits discovery in `packages/core/src/feeds.ts:316–352`. Closing the app during that wait puts an unqueued link at risk [D227.1]. Skip discovery for confirmed articles, retaining the direct-feed and early-submit cases. Test before resolving the feed request. The comment about the shared write queue is outdated after `phone/core.ts:372,400`.

### NEWBUG-04 · Back from a second source skips the skill and resumes Review
**S2 · iPhone · 4-lists · Ship with a regression test · Both Cedar and Elm**

Run `node $P/elm/review-link.cjs`. Check an exercise, open its passage, follow a source note link to Learning, open a different source from Reading and tap Back. WebKit left Learning inert behind Review [1/1]. With the base Open in source callback, Learning was active. Also run `VITE_PHONE=1 bun $P/links.ts 4e4f32f9b`, then replace the revision with `HEAD`. The same break occurs through a link in the skill note [1/1 on HEAD, 0/1 base, F1001 returns]. The first skill link itself opened correctly [PHONE-09]. Cedar also flagged a reload on that linked skill. `node $P/reopen-skill.cjs` restored the active skill with the base callback and put Review over it on HEAD [1/1, PHONE-10 returns one hop further]. At `phone/PhoneApp.tsx:741` the pause is saved only with an open source. Preserve the return path in the existing saved place while visiting a linked skill.

`phone/PhoneApp.tsx:1119–1126,1321–1337` consumes the review pause for any source without a previous source on the stack. Keep the linked skill above the paused session when it opens another source. Back should return to the skill where the source opened, then unwind to the original note before resuming Review.

### NEWBUG-05 · Review offers four ratings for the exercise just retired
**S2 · iPhone · 4-lists · Ship with a regression test · Both Cedar and Elm**

Run `node $P/cedar/retire.cjs` and `node $P/elm/review-retire.cjs`. Check a live exercise, open its passage, retire it under Edit exercises, then go Back. HEAD displayed the retired exercise and four enabled ratings [2/2]. It was absent from both a fresh due query and a reopened editor. Tapping Again produced “This exercise was retired elsewhere” and discarded the rating [1/1]. With the base Open in source callback the old session ended and a new Review showed a different exercise [1/1].

`phone/PhoneApp.tsx:1335–1338` now pauses the session. `review-session.ts:576–582` listens for exercise changes, but `packages/cli/src/answers.ts:160–162` publishes an exercise ID for edits only. Remove a locally retired exercise from the paused session and its prefetched question on return, respecting Restore. Keep the outside-retirement fallback [F828] and scheduling intact.

### NEWBUG-06 · A failed Finish or highlight resize can erase an earlier Undo or Redo
**S2 · Both, exercised on Mac · 1-words · Ship with a regression test · Birch found Finish, Ash found resize and also flagged Finish**

Run `bun $P/birch/finish-redo.ts base`, then omit `base`. Undo a Key point, press Just mark done and refuse the status save. Redo worked on base [1/1] and disappeared on HEAD [1/1]. The unchanged source should leave the old Redo available. Run `bun $P/ash/refused-edge.ts` for the second path. When moving a highlight edge fails, the text rolled back but the prior Redo disappeared. With 50 steps and none undone, 49 could still be undone on HEAD against 50 on base [both cases reproduced once, D82].

`Finish.tsx:281–284` and `highlights.ts:364–369` register a step before saving. `Toast.tsx:117–128` calls `history.ts:145–151`, clearing Redo. Forgetting the failed step does not restore that branch. Preserve displaced history for a pending step and restore it on failure only if no later action superseded it. Keep Undo available during the save.

### NEWBUG-07 · Going back a step in Ten minutes strands an unfinished reflection
**S2 · Both, exercised on Mac · 2-review · Ship with a regression test · Both Ash and Birch**

Run `node $P/ten.cjs base`, then omit `base`. In Ten minutes choose Skip to Your try, type a reflection and go Back to Recall a part. With the base step rules the strip kept all four steps and the same reflection reopened. HEAD went from four to three steps and offered zero routes back to Your try [1/1]. The draft still existed. No second session or submitted reflection was involved.

`skill/recall-run.tsx:123–127,160` records that this run asked, then treats that record like a check-in in another session. Let the same run resume its unfinished form for this try ID. Continue to suppress new prompts after an answer or Not yet elsewhere [D442, D456, DAY-09].

### NEWBUG-08 · Renaming an exercise file to lowercase blocks filing its source
**S2 · Mac · 14-waste · Ship with a regression test · Oak only**

On a case-insensitive volume run `bun $P/oak/filing.ts --base`, then omit `--base`. Lowercase the filename of the only exercise, then file its source under Learning. The probe checks that both spellings resolve to the same inode. Base filed the source and exercise. HEAD reported “The original exercise … could not be read” and left both unfiled on the cold and warm attempts [2/2].

`packages/core/src/skills.ts:654` calls `packages/core/src/cards.ts:201–206`. The original exists through either spelling, but the guard compares paths literally. Recognize a successfully read case variant when its device and inode match the original. Retain the check for a distinct unreadable original.

### NEWBUG-09 · Reading still shows words removed from the source note
**S2 · iPhone · 8-find · Ship with a regression test · Oak only**

Run `node $P/oak/reading-back.cjs`. Search for a unique note word in Learning → Reading, open its result, replace the word, wait for the save and go Back twice. A fresh search had zero hits, yet Reading displayed the old snippet and source [1/1]. Changing and restoring the query cleared it. The base phone ranker produced zero rows for this word.

`phone/PhoneApp.tsx:1410–1411,1775–1789` keeps the new search mounted behind the Reader. `source-rows.ts:243–265` only rechecks the query, source IDs and readiness. Invalidate the affected text results after a note or highlight change when returning to the same search. The stale-query test changes the words in the search field, missing this unchanged-query path.

### NEWBUG-10 · Reading opens an unrelated note instead of the matching highlight
**S2 · iPhone · 8-find · Ship with a regression test · Both Fir and Oak**

Run `bun $P/fir/reading-label.ts base`, then omit `base`. Run `bun $P/oak/reading-labels.ts` too. For “notes”, base Reading returned only the matching title. HEAD added Wildlife without a matching word, and tapping Habitats opened a source note saying “South for the winter” instead of the highlight “Field notes from Spain” [1/1]. The updated global Search chose the correct highlight. In a separate one-source index, all three generated labels produced false Reading matches [3/3], and the real word “acorn” still worked.

This brings [PARITY-09] into the new Reading path [PARITY-07]. `phone/PhoneApp.tsx:1410,1789` and `source-rows.ts:249` request `--sources --within`. `packages/core/src/db.ts:366,570–575` checks for words in the note or highlight only on folded or single-source requests. Apply that filter before selecting one place per source here too, retaining real titles and the snippet limit.

### NEWBUG-11 · A late skill save opens its page over the screen chosen after Cancel
**S2 · iPhone · 7-reading · Ship with a regression test · Both Cedar and Elm**

Run `node $P/create.cjs`. In Search create a skill, hold the response, cancel Search, move to Sources and release the save. With the old creation callback Sources remained active. HEAD opened the new skill and left Sources inert [1/1]. The jump from [F1482] returns through Search. The save itself should still succeed.

`Palette.tsx:459–462` calls back after dismissal and `phone/PhoneApp.tsx:1191–1200,1880` assumes the user stayed. Pass the opening dialog's actual mounted state to `madeSkill`, just as in Skills, retaining immediate insertion and Undo [PARITY-03].

### NEWBUG-12 · The live region says “Finished” before a save that fails
**S2 · Both, exercised on Mac · 1-words · Ship with a regression test · Ash only**

Run `bun $P/finish-live.ts base`, then omit `base`. Hold Just mark done, then fail its write. On HEAD the polite live region already said “Finished ‘Recalling’” and retained that success text alongside the disk-full alert [1/1]. Base left it empty both times. This measures the rendered accessibility text. Native VoiceOver speech was not tested.

`Finish.tsx:281–284` reserves Undo via a quiet notification. `Toast.tsx:134,380–387` puts quiet messages in the live region immediately. Reserve history without announcing success and publish completion only once the save succeeds.

### NEWBUG-13 · Contents does nothing on a heading with an equation or a link containing parentheses
**S2 · iPhone · 4-lists · Ship with a regression test · Both Cedar and Elm**

Run `VITE_PHONE=1 bun $P/contents.ts`. The real note editor renders four headings. The two revisions' phone jump handlers targeted sections 1, 2, 3, 4 on base and 1, nowhere, nowhere, 4 on HEAD. Both failures are new [2/2]. An inline square exponent renders as KaTeX text, and a Wikipedia-style link leaves a trailing parenthesis in the label.

`SkillPage.tsx:230–252` now requires the text match in `skill/Margin.tsx:14–26`. Match the saved and drawn heading through the same inline representation, retaining the exclusion of quoted headings [PARITY-16]. Include the editor's rendered math and escaped link destinations alongside the color and underline tests [PHONE-11].

### NEWBUG-14 · Start review from Search appears to do nothing while Today loads
**S2 · iPhone · 7-reading · Ship with a regression test · Both Cedar and Elm**

Run `node $P/elm/review-cold.cjs`. Start in Sources without cached Today, choose Search → Start review and hold the Today reply. With the base callback Review was on screen. On HEAD, after an imposed 2.3 s hold, Sources remained with zero dialogs and zero status indicators [1/1]. Releasing the reply opened What to review. The delay was injected to test the wait state.

`phone/PhoneApp.tsx:1275–1306,1838–1846` stores “loading” but excludes it from the picker. Show a cancellable Working state for the pending decision as required by the desktop working agreement, preserving the choice of skills [D80]. The journey at `apps/desktop/e2e/journeys/phone-search.ts:431–452` starts after Today has loaded.

### NEWBUG-15 · Tapping the match count twice issues two reads and opens the group anyway
**S2 · iPhone · 8-find · Ship with a regression test · Both Fir and Oak**

Run `node $P/expand.cjs base`, then omit `base`. Search for a phrase appearing in a source and its note, hold further searches and tap the match count twice. With the original request both matches arrived together. The two taps opened and closed the group with zero further reads. HEAD stayed collapsed with no feedback after the imposed 2.2 s hold, had two pending reads after the second tap, then expanded on release [1/1, repeated with `node $P/oak/search-double.cjs`].

`Palette.tsx:381–385,496–511,633–642` now fetches extra places on demand and commits the open state only after the response. Set the intended state at the tap, show progress, share the pending read for this query and source, and honor a second tap to collapse even when the first request finishes late.

### NEWBUG-16 · Returning to Questions opens a blank editor after a delayed save
**S3 · Mac · 10-question · Ship with a regression test · Both Ash and Birch**

Run `node $P/question.cjs base`, then omit `base`. Submit a question in Learning, return to Overview before the held save succeeds, then open the Questions list. HEAD opened and focused New question 2/2 times. With the old success callback it happened 0/2 times. Waiting for success before leaving also kept the editor closed.

`Questions.tsx:541–544` skips closing after unmount, leaving the parent's asking flag true at `skill/SkillDesk.tsx:73,404`. Clear that flag when leaving the pane, preserving any separately opened editor. The patch's `question-note.test.tsx` supplies an always-open editor, so this return to a closed list is untested.

### NEWBUG-17 · One Escape no longer closes Finish while its close hint is showing
**S3 · Mac · 1-words · Ship with a regression test · Birch only**

Run `node $P/escape.cjs base`, then omit `base`. In Finish, hover Close quiz until its hint appears. With the original key guard one Escape closed the hint and the quiz. HEAD closed only the hint, leaving Free recall visible until a second Escape [1/1].

`Finish.tsx:519` now returns on any prevented key. Use `escTaken` from `Hint.tsx:38–41` for Escape, keeping the guards for composition, Tutor and other handled keys.

### NEWBUG-18 · Scrolling a long skill note repeatedly scans headings already matched
**S3 · iPhone · 4-lists · Ship with a work-count test · Elm only**

Run `bun $P/elm/heading-work.ts`. One ordinary scroll callback over 250, 500 and 1,000 ordered headings invoked the matching predicate 31,375, 125,250 and 500,500 times respectively. Base invoked it zero times. Both revisions measured the same 250, 500 and 1,000 rectangles and selected the correct current section. Counts come from the actual scroll functions with generated parts and fixed geometry. No device timing is inferred.

`SkillPage.tsx:198–218` now calls `skill/Margin.tsx:25` on scroll. Each `findIndex` starts at zero to skip the entire matched prefix. Begin the forward search at the saved cursor, advancing it only after a match. Retain tests for repeated, missing and quoted headings.

### NEWBUG-19 · Adding recall wording sends a second copy of the previous note
**S3 · Mac · 1-words · Ship with a payload test · Ash only**

Run `bun $P/ash/append-bytes.ts`. With a generated 47,014-byte skill note, compact JSON for the append grew from 48,238 to 96,266 bytes. With the separate read, that is 144,453 against 96,425 bytes in one Add my wording action. The extra 48,028 bytes are the old text plus JSON overhead [one deterministic count]. The probe checks that removing the added field recovers the base implementation.

`packages/core/src/notes.ts:184` returns the previous note for every append and `packages/cli/src/cmd-items.ts:705–712` forwards it. Tutor needs that locked snapshot. `Notes.tsx:222–243` already reads the note and ignores this field. Limit the extra response to callers that consume it, keeping Tutor’s safe Undo.

### NEWBUG-20 · The keyboard test still passes when End stops on result 40 of 189
**S3 · iPhone with keyboard · 3-nav · Ship a test change only · Elm only**

Run `bun $P/first-key.ts base`, then replace `base` with `intact` and `broken` in turn. Base renders all 189 results and End reaches 189. Intact HEAD renders 40 initially and also reaches 189. Removing just the synchronous update from `Palette.tsx:724` in memory leaves the patch test passing [1/1]. Pressing End before the deferred rows render in that mutation selects result 40 even after the full 189 appear [1/1].

`apps/desktop/test/fixtures/native-interaction.tsx:304–307` checks that every option has rendered before sending End. Hold the remaining transition, send End on the first batch, then check the last row and Return. The current handler passed this stronger case.

## Leads

- No additional unproved regressions retained. Live PR overlap remains unchecked because the GitHub API was blocked.

## What held

- The independent Quick Quiz draft survived a hint once the storage event had arrived.
- The first link from a review passage successfully opened the skill before the extra source hop.
- Both ordinary headings around the two failing headings still jumped correctly.
- The first End press reached the last result on both unmodified revisions. Only the deliberate mutation failed.
- The unchanged article URL ending in `?utm_source=letter` queued immediately, and both delayed articles queued exactly once after release.
- Global Search excluded generated labels and found the actual highlight. Editing the Reading query refreshed deleted text.
- `node $P/selection.cjs` restored an old Sources place without a segment to To read [13-way]. The highlight bar waited for lift [6-speed].
- At 390 × 844, normal and maximum bold type in light and dark, all 16 highlight button checks hit their targets. Height was 44 pt with zero horizontal overflow [12-touch].
- By inspection, the empty pick bar moves focus only when the body owns it [9-journey-finds]. The Back gesture excludes highlight handles [13-way].
- No additional dead code proved. The earlier Finish date issue is already addressed in the locally tracked follow-up [`072be8309`] and is excluded.
