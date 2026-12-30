# Astra data hunt · 30 December 2026

## 1. Coverage

I audited the last eight days of changes and gaps in earlier sweeps at `653fec9c3`, including skill and source writes, exercises, hand edits, interrupted saves, Undo, history, queue order, schedule and stats replay, and two clients using Ore Sync. Four independent pairs reviewed the code. I checked the causes and ran 41 scripts in 43 serial runs on scratch libraries, including randomized probes for the 26 promises in the first two tables in `docs/reviews/promises.md`. The newest commit touching `packages/core/src/sync` here was the December 27 reading-place change [#972, `eb59cb740`]. I found no December 30 changes to that directory in this checkout. I used saved pages, injected failures, simulated iCloud placeholders, in-memory transports and headless app logic. I did not start an app, browser or server, touch a real library, call a model or live site, or run the full suite. Live device continuity, server account isolation, current site coverage, model quality, native quit and power-loss behavior and screen timings remain unverified.

## 2. Findings

**12 S1 · 23 S2 · 2 S3.** I would check the overwritten note during restore [DATA-01], lost edits after Undo [DATA-02, DATA-03] and blocked daily review [DATA-09] first. **Ship** means eligible for a subsequent fix with a failing test and review. **Report only** marks Sync and file-format work outside the swarm's remit. No fixes or pitches are included.

**Evidence.** Run from the repository root with the dependencies already installed. Each proof below gives the arguments to `ore_data_probe`. For instance, `ore_data_probe pine-files.ts delete`. Run one at a time. A nonzero exit is expected for a reproduced failure. Several scripts check more than one case, so match the named counters. [Captured output](runs.txt) includes passing controls. Fractions describe generated cases and specific event orderings. They cannot estimate how often this happens in daily use.

```sh
ore_data_probe() {
  local d="$PWD/codex-out/data" script="$1"
  shift
  HOME="$d" TMPDIR="$d" ORE_LIBRARY="$d/empty" ORE_SYNC_HOME="$d/settings" \
    ORE_NO_ENRICH=1 TZ=America/New_York BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 \
    timeout 52s bun "$d/$script" "$@"
}
```

Paths below use `core/` for `packages/core/src/`, `app/` for `apps/desktop/src/` and `cli/` for `packages/cli/src/`. Platform means the affected code path. Both means Mac and iPhone share it. Pair credits identify independent discovery, including when one reviewer spotted the cause and the other wrote the reproducer.

| Pair | Reviewers | Both found | One found |
| --- | --- | --- | --- |
| Writes | Pine and Beech | 07, 10, 12, 14, 32 | Pine 11, 30, 31, 33 and independently 03, 04 |
| Undo | Elm and Maple | 02, 03, 19 | Elm 04, 05, 06, 20, 21, 34 · Maple 08, 22, 29 |
| Queue and replay | Oak and Cedar | 09, 23–27 | Oak 13 · Cedar 28, 35 |
| Sync | Ash and Birch | 01, 15, 16 | Ash 17, 18, 37 · Birch also found the Undo variant of 15 |

I measured Home’s file reads [DATA-36] separately and wrote additional probes for startup [DATA-30] and history [DATA-34]. The second Sync reviewer stopped early after writing two scripts. I ran both, including their controls.

### [DATA-01] Restoring deleted files overwrites a note just saved on the Mac

**S1 · Mac · Report only, Sync · Both Sync reviewers**

`ash-restore.ts` and `birch-restore.ts`. Recreate a missing note under the library lock while an earlier file in the batch is downloading. Restore overwrote the new draft in 6/6 skill-note batches and 6/6 source notes in a separate batch. A note already present at the start was safe. Restore deleted files should skip anything that has returned.

`core/sync/mac.ts:174–176` checks absence once. `core/sync/restore.ts:35–43` then accepts the newly written bytes as the expected previous value. Carry the original expectation of absence through the locked write and count a returned file as skipped. The 11-file batch also fetched the version list 12 times. Reuse the batch's selected versions.

### [DATA-02] Undo of a merged note erases the other writer’s line

**S1 · Both · Ship · Both Undo reviewers**

`elm-notes.ts`, merge case. Change the first line while another writer appends, flush, leave the editor and use app Undo. Both edits were saved before Undo. In 9/9 cases Undo restored the entire opening text, dropping the appended line. Only the first line should revert.

`app/Notes.tsx:100–110,156–163` pairs the original opening text with the merged result. Build the inverse by reversing the local change on the merged text. Refuse an ambiguous inverse and preserve the file.

### [DATA-03] Undo of “Yes, I used it” deletes a later use or plan

**S1 · Both · Ship · Both Undo reviewers and Pine**

`maple-uses.ts`, `elm-tries.ts` and `pine-tries.ts`. Log a use, write another reflection or plan elsewhere, then undo the first use. Maple lost 8/8 later reflections and 8/8 later plans. Elm lost 7/7 of each. Retrying after the first half of the inverse had run disturbed an earlier use 8/8 times. All 8 ordinary Maple controls passed. Undo should affect just the recorded use [D481].

`app/Forge.tsx:163–179` retains the time for Redo and issues two separate inverse operations. `core/tries.ts:190–196` removes the latest use. Check the expected use time, reflection and plan in one locked inverse shared with `app/ReviewCheckIn.tsx:123`. Treat a mismatch as stale.

### [DATA-04] Undo back to an empty plan clears a newer plan

**S1 · Both · Ship · Elm and independently Pine**

`pine-tries.ts`, erase, and `elm-tries.ts`. Begin without a plan, record a use, add “Next time”, replace it elsewhere and undo the amendment. The new plan disappeared 8/8 and 5/5 times. All 8 nonempty inverses detected the change.

`app/Forge.tsx:155` sends an empty plan and an expected plan. `core/tries.ts:189,198–206` skips the check for an empty string but still writes it. Check whenever `input.next !== undefined`, including a clear, and retire the stale step on `PLAN_CHANGED`.

### [DATA-05] Undo of an answer edit overwrites a later correction

**S1 · Both · Ship · Elm only**

`elm-answer.ts`, external. Edit a contribution, correct it again from another window, then undo the first edit. In 3/3 cases the original words replaced the later correction. The hook should leave that correction alone.

`app/Questions.tsx:95–120` and `core/questions.ts:98–101` identify the contribution by timestamp, which survives edits. Pass the text the step expects and compare it under the write lock before replacing it.

### [DATA-06] Undo of a finished question removes a bullet already in the note

**S1 · Both · Ship · Elm only**

`elm-notes.ts`, duplicate. Finish a typed question without a citation using a line already under Recall. Choose Example, then undo using the same note operations as the question screen. The append changed nothing. Undo erased the Recall bullet 3/3 times. An unchanged note should stay unchanged.

`core/notes.ts:36–38` deduplicates the line. `app/skill/QuestionsView.tsx:136–145` always requests removal and `app/Notes.tsx:249–258` removes the last match. Return whether and where the append actually inserted a line. Undo only that insertion.

### [DATA-07] A new highlight can take over an old highlight’s note after a hand edit

**S1 · Both · Ship · Both Writes reviewers**

`pine-highlight.ts` and `beech-anchors.ts`. Move “Spacing” in `doc.md`, put “Drawing” in its old position and highlight Drawing with a note. In 8/8 cases Ore returned Spacing with the new note, leaving no separate Drawing highlight. Beech displaced 12/12 originals. Selecting the moved original also made a duplicate 8/8 times. An older revision remains in the log.

`core/annotations.ts:151–171` tests overlap at saved offsets. Use the current anchored spans as the read path does at `:338–339`, exclude orphaned selections and retain the original revision check for writes.

### [DATA-08] A failed cut removes text and its highlight without an Undo step

**S1 · Both · Ship · Maple only**

`maple-cuts.ts`, broken. Put a file where the Undo directory `.ore/cuts/<id>` should be, then remove a highlighted paragraph. All 8 calls rejected with `EEXIST` after the text and active highlight had gone. All 8 ordinary cuts restored correctly. A rejected cut should leave the source intact.

`core/cut.ts:142–154` changes annotations and the document before saving the recovery record. `app/Reader.tsx:3055–3061` needs a successful return to offer Undo. Prepare the recovery record first and roll back the affected writes on failure.

### [DATA-09] One invalid review date blocks Home and Review across the library

**S1 · Both · Ship · Both Queue reviewers**

`oak-date.ts` and `cedar-queue.ts`. Change the month of one otherwise valid log timestamp to an invalid value, for example `2026-14-05T17:00:00.000Z`. Home and Review threw `Invalid Date` in 5/5 and 4/4 cases. Doctor pointed at `.index/library.sqlite`. Correcting the date restored access. Other exercises should stay available and Doctor should name the offending log and line.

`core/reviews.ts:23,70–71` accepts any timestamp string. `core/db.ts:673` passes it to `core/scheduler.ts:77–78`. Check for a finite parsed date in the fast reader and `core/doctor.ts:176–180`. Skip the unusable entry without rewriting the log or changing FSRS.

### [DATA-10] Editing or filing silently strips hand-written exercise and topic metadata

**S1 · Both · Report only, file formats · Both Writes reviewers**

`pine-files.ts manual`. Add `read_next` to source, exercise and topic frontmatter. All 4 exercise edits removed it from the exercise. All 4 filing changes removed it from both exercise and topic. The source kept it. Unrelated metadata should round-trip.

`core/cards.ts:18,110,259,290` and `core/topics.ts:9,30,57` serialize the stripped parsed object. Preserve unknown fields as `core/items.ts:132–134` already does for sources.

### [DATA-11] Reordering a skill list with duplicate IDs drops one goal

**S1 · Both · Ship, validation only · Pine only**

`pine-skill-notes.ts`, duplicate. Open the list, add a second entry with the same ID and a different goal by hand, then save the old order. In 8/8 cases only “New aim” survived. A reorder should refuse this input and keep both entries intact. Sync can also produce it [DATA-18].

`core/skills.ts:381,393,414–416` builds a map where the last entry wins. Check that every input ID is unique before constructing the reordered list or writing anything.

### [DATA-12] A failed skill removal leaves sources archived and Undo cannot recover their filings

**S1 · Mac · Ship · Both Writes reviewers**

`pine-files.ts delete` and `beech-filing.ts`. Put `.skills.yaml.icloud` beside readable settings. Remove a source’s last skill and archive it. In 8/8 and 5/5 cases the source, exercise and topic changed before the settings write failed. On retry the removal recorded zero affected sources. Undo left the source archived and unfiled.

`core/skills.ts:738–756` reaches the locality check in `core/fsutil.ts:85` too late. Check settings and every destination before the first write and roll back subsequent failures as in `fileItemsUnderLock`.

### [DATA-13] One numeric answer prevents an unrelated session from finishing

**S2 · Both · Ship · Oak only**

`oak-damaged.ts`. Remove the quotes from a numeric Fact answer in an earlier month, then review another exercise. The new rating survived, but in 4/4 cases the skill report and session end threw and no receipt was written. The quoted control worked.

`core/then-now.ts:30` calls `trim` on every historical answer before checking eligibility. Both `core/sessions.ts:285` and `core/study.ts:368` call it. Ignore non-string answer text for comparisons, retain the valid rating for scheduling and have Doctor identify the line.

### [DATA-14] Accepting a suggested skill can fail after consuming the suggestion

**S2 · Both, iCloud case on Mac · Ship · Both Writes reviewers**

`pine-files.ts accept` and `beech-filing.ts`. Damage the topic frontmatter or leave the exercise’s iCloud placeholder beside it. Accept partly filed the source and created the skill, then rejected. Retry could no longer find the suggestion. Reproduced in 8/8 and 5/5 bad-topic cases and 5/5 placeholder cases. The failure from [F1842] returns later in the write sequence.

`core/skills.ts:446–471` commits the new skill and source before finishing the dependent writes. Read and validate all destinations first, consume the suggestion last and roll back earlier changes on error.

### [DATA-15] A lost upload reply duplicates a line or brings back an undone edit

**S2 · Both · Report only, Sync · Both Sync reviewers**

`birch-pair.ts lost` and `ash-sync.ts reply`. Let the server accept line A, lose just the reply, then add B and sync twice. Both devices ended with A, B, A in 24/24 and 12/12 cases. In `birch-pair.ts undo`, returning the file to its original contents instead brought A back 24/24 times. Birch found that variant. The doubled line from [F2410] returns without an app shutdown.

`core/sync/client.ts:476–483` records success only after the response. At `:375–376` and `core/sync/merge.ts:94–95` the next round still uses the older base. Keep the exact pending upload identity and its base until acknowledged. If the remote version matches that upload, use it as the base for the later local change.

### [DATA-16] Restore reports success before the next sync undoes it

**S2 · Mac · Report only, Sync · Both Sync reviewers**

`birch-pair.ts stale` and `ash-sync.ts stale`. Delete or replace a file on the phone and upload. On the Mac, before pulling, restore the listed previous version whose bytes still match the Mac copy. Restore returned success. Next sync removed or replaced the file on both clients in 24/24 and 12/12 cases. All 18 remote deletions appeared as replacements on the stale Mac.

`core/sync/restore.ts:26–27,35–43` uses stale local knowledge of the head. `core/sync/client.ts:375–376,413–415` sees no new local bytes to upload. Check the remote head before labelling or applying a restore. Require a refresh on a mismatch so success means the chosen version will persist.

### [DATA-17] Renaming a source folder strands offline notes and highlights on both devices

**S2 · Both · Report only, Sync · Ash only**

`ash-rename.ts`. Rename the source folder in Finder while the offline phone writes a note and highlight. In 4/4 trials across both sync orders, `notes.md` and `annotations.iphone.jsonl` remained in the old folder and `doc.md` in the new one. Neither client showed the additions or warned. The bytes were still on disk.

`core/sync/client.ts:340–345,442–445` reconciles paths independently. `core/items.ts:356–358` opens the folder containing the document. Detect a unique moved document by source ID and reconcile its companions. Surface a recoverable conflict if the match is ambiguous.

### [DATA-18] Offline reorder and rename create two skills with the same ID

**S2 · Both · Report only, Sync · Ash only**

`ash-layout.ts`. Move one skill to the end on the Mac and rename that same skill on the phone. Merge the three actual YAML versions, then load the result. All 12 merges reported conflict but yielded a readable list with both old and new names under one ID. Later writes can lose a goal [DATA-11].

`core/sync/merge.ts:37,90–99` treats a move as removal plus insertion. Validate unique skill IDs before accepting a line merge. If it fails, keep the two complete versions available through the existing conflict path.

### [DATA-19] Quick Redo after a refused Undo records a rating twice

**S2 · Both, shared history · Ship · Both Undo reviewers**

`elm-history.ts`, duplicated, and `maple-rating.ts`, stale. Rate, leave Review, rate the same exercise elsewhere, then request Undo and Redo before the first operation settles. Undo correctly refuses. Redo still appends the original rating a second time in 8/8 and 6/6 trials. The 6 ordinary rating controls worked. Only the two deliberate ratings should remain.

`app/history.ts:87–100,117–125,171–175` runs the queued inverse after handling the predecessor’s rejection. `app/review-session.ts:759–764` then logs a new rating. Require the corresponding Undo to succeed before its Redo can run. Drop both when the step is stale.

### [DATA-20] A delayed failure puts an old action ahead of a newer one in history

**S2 · Both · Ship · Elm only**

`elm-history.ts`, wrongNewest and resurrected. Start undoing A, do B, then fail A. The next Undo named A instead of B in 9/9 trials. Fail a pending Redo after B and the cleared Redo returned in 7/7 trials. B should stay newest and its new branch should stand.

`app/history.ts:117–135` pushes failed steps back on top of whatever stack exists when the failure arrives. Restore the original position for a failed Undo and discard a failed Redo if intervening work cleared that branch.

### [DATA-21] Removing and restoring an answer makes the previous Undo unreachable

**S2 · Both · Ship · Elm only**

`elm-answer.ts`, edit and add. Add or edit a piece of an answer, remove it, then undo twice. The first Undo restored the piece with a new timestamp. The second kept looking for the old one in 5/5 edits and 4/4 additions. The failing step stayed in the way of older work, a recurrence of [F824].

`app/Questions.tsx:95,120–125,339–343` updates only the removal step’s timestamp. `core/questions.ts:92–106` locates pieces by time. Restore with the original timestamp when free, or rebind earlier steps to the restored identity. Retire a permanently stale step.

### [DATA-22] Undo refuses an immediate cut when another lesson repeats the paragraph

**S2 · Both · Ship · Maple only**

`maple-cuts.ts`, repeat. Put the same three paragraphs under several lesson headings. Cut the highlighted middle paragraph from one lesson and immediately undo. In 8/8 trials Ore said it was already back or the source had changed. The chosen occurrence and highlight stayed missing. All 8 single-occurrence controls restored.

`core/cut.ts:271–277` searches the entire document for the same text and surrounding words before checking the exact gap. Prefer a verified gap at the recorded position when the document is still in its post-cut state. Keep the protection against duplicating text restored separately [F821].

### [DATA-23] Travelling makes earned explanations disappear

**S2 · Both · Ship · Both Queue reviewers**

`oak-travel.ts` and `cedar-replay.ts`. Earn explanations across two New York calendar days, view unchanged logs in London and return. The count went 5 → 0 → 5. With Kolkata as another stop, 8 → 0 → 0 → 8 on Home and the skill. All 13 earned explanations should stay earned [D480].

`core/then-now.ts:21–22` and `core/today.ts:61–65` use the viewing time zone for historical dates. Use each review’s recorded offset to reconstruct its local day. Fall back to current handling for old records without an offset.

### [DATA-24] Ending a session between a miss and its retry earns a false “Then and now”

**S2 · Both · Ship · Both Queue reviewers**

`oak-comparison.ts` and `cedar-receipts.ts`. After an Explain answer at least 180 days ago, miss today, finish, restart and answer Good minutes later. The end screen compared the retry to the old answer in 4/4 split sessions and 6/6 independent cases. The skill excluded it. That comparison then suppressed a valid one the next week. Zero of 4 continuous sessions showed the false comparison [D483].

`core/sessions.ts:244–245,284–285` selects the current session’s first answers. Intersect these with first recalls across the entire log, as in `core/study.ts:368`, before selecting or recording a comparison.

### [DATA-25] A second miss across midnight creates a third try after closing Review

**S2 · Both · Ship · Both Queue reviewers**

`oak-midnight.ts` and `cedar-queue.ts`. Rate Again shortly before midnight and Again on the same session’s retry just after midnight. Finish caught up. Home immediately offers the exercise again despite the next scheduled day. Reproduced 4/4 and 12/12 across four zones. Zero of 4 noon controls did this.

`core/study.ts:211–218,245` loses the preceding miss when the day changes and the session closes. Include the earlier same-session miss when deciding whether the new day’s first rating already used the retry [D21]. Leave the schedule unchanged.

### [DATA-26] A Hard retry hides a recent miss and earns Explained too soon

**S2 · Both · Ship · Both Queue reviewers**

`oak-proof.ts` and `cedar-retries.ts`. Miss before midnight, rate the retry Hard, then answer Good when due after midnight but less than six hours from the miss. Home, the skill and the receipt awarded Explained in 4/4 and 6/6 cases. The six-hour exclusion still applies [D480].

`core/then-now.ts:18–22` remembers only the immediately preceding rating. Track the last miss per exercise separately from the last answer’s local day.

### [DATA-27] The end screen promises the wrong return dates after offline reviews merge

**S2 · Both · Ship, display calculation only · Both Queue reviewers**

`oak-ahead.ts` and `cedar-receipts.ts`. Add earlier reviews from a second device before ending the session. The forecast agreed with the queue before the merge. Afterwards it still showed September 19 or 23 for 8/8 exercises due September 29 through October 18. The second probe found 6/6 mismatches, including January 14 versus February 1 [D467].

`core/sessions.ts:208–211` reads the session’s saved `state_after`. `cli/cmd-study.ts:106` sends that forecast to `app/EndScreen.tsx:214`. Look up the replayed due dates for those exercise IDs. Leave FSRS and historical entries intact.

### [DATA-28] Fact answers inflate the confidence result for Explain answers

**S2 · Both, graded Facts originate on Mac · Ship · Cedar only**

`cedar-queue.ts`, calibration. In one controlled 40-answer history, 20 Sure Facts passed by AI produced a 100% result with zero Explain answers. Adding 20 failed Sure Explain answers produced 50% across 40. The defined result is 0% across 20 typed Explain answers [D69, D165]. The learner’s own ratings stayed intact.

`core/stats.ts:63–65` counts all AI-graded answers outside in-head mode. Facts can now be checked from `app/Review.tsx:448–451,640`. Filter to typed Explain answers and applicable remixes using exercise metadata at `cli/cmd-study.ts:105,299` before aggregation for `app/EndScreen.tsx:237`.

### [DATA-29] A late grade can vanish during Redo of a rating

**S2 · Mac · Ship · Maple only**

`maple-rating.ts`, late. Rate before the check lands, leave Review, undo and redo. Deliver the grade after the Redo write but before its reply. All 6 ratings kept the learner’s choice but lost the AI check. All 6 normal controls kept both. This reopens the missing-grade symptom [F2306] without quitting.

`app/review-session.ts:744–752,763–764` has already copied the Redo arguments while the late grade still targets the old timestamp. Queue that grade until the new timestamp arrives and attach it once, preserving the learner’s rating.

### [DATA-30] A library with only skill notes can reopen as empty

**S2 · Mac · Ship · Pine, with lead startup probe**

`startup.ts` and `pine-skill-notes.ts`, lostSkills. With Sync off and only a skill note saved, rename `skills.yaml` to `skills 2.yaml`. Discovery missed the library 8/8 times. Replaying startup initialized empty settings 6/6 times, hiding the skill despite its note remaining on disk. All 6 libraries with a source were protected.

`core/library.ts:21–27` and `app/ore.ts:159–176` miss the skill-note directory when deciding whether initialization is safe. Treat existing skill notes as evidence of a library and surface the missing settings before initialization.

### [DATA-31] A new skill can inherit the deleted skill’s iCloud note

**S2 · Mac · Ship · Pine only**

`pine-skill-notes.ts`, eviction. Remove a skill, represent its evicted folder as `.<skill>.icloud`, create another with the same name, then bring the directory back. In 8/8 trials the new skill reused the ID and displayed the old note. Zero of 8 resident-folder controls failed. This is [F245] with a placeholder.

`core/skills.ts:220` and `core/skill-path.ts:44–50` miss the unavailable folder during ID selection. Use the existing strict locality lookup before reusing the ID and wait or reserve a different ID.

### [DATA-32] Doctor can mark a highlight repaired while leaving the old position active

**S2 · Mac · Ship · Both Writes reviewers**

`pine-highlight.ts`, doctor, and `beech-anchors.ts`. Move a passage, hold the library lock for an edit and call the repair function used by Doctor. It wrote inside that lock in 8/8 and 6/6 trials. One trace ended with revisions 1, 2, 2, start 13 instead of 61 and a hash marked current. Repair should leave one ordered revision on the current words.

`core/doctor.ts:138` calls the repair at `core/annotations.ts:352–355` without protecting the complete operation. Reread the body and latest revisions, repair and update the hash under one library lock.

### [DATA-33] Simultaneous pastes split one source across two files

**S2 · Mac · Ship · Pine only**

`pine-paste.ts`. Paste the same text into two skills concurrently. In 6/6 overlaps Ore created two files, one under each skill. All 6 serial controls kept one source with both filings. Future highlights and exercises should share the same source.

`core/ingest/index.ts:1093–1101` checks for a duplicate before the create lock. Recheck with the `already` callback at `core/items.ts:235–241` and keep the winning source under both skills, following `core/ingest/index.ts:885–892`.

### [DATA-34] A requested history snapshot can say nothing changed while a save is pending

**S2 · Mac · Ship · Elm, with lead lock probe**

`saves.ts`. Change a note and request a forced snapshot while a writer holds the library lock. In 8/8 cases the operation reported no commit and no pause, the CLI combination for “nothing changed”. Immediately after release, with no other edit, the same request committed. A requested backup should say when it could not run.

`core/history.ts:65–70` returns the same outcome for contention and a clean tree. Distinguish a busy lock for explicit requests at `cli/cmd-study.ts:471–473`. Automatic snapshots can remain best effort.

### [DATA-35] Restarting after consecutive misses postpones later retries

**S2 · Both · Ship · Cedar only**

`cedar-retries.ts`, restart. Miss two to four exercises in a row, close and start again with enough due work. In 9/9 trials the numbers of intervening reviews were 3, 4 for two misses, 3, 4, 5 for three and 3, 4, 5, 6 for four. With those sequences every retry can land after three intervening reviews [D144, daily session rule 4].

`core/queue.ts:96–113` calculates gaps against the original queue, then earlier insertions displace later retries. Insert in increasing target position, counting already placed retries toward each gap and preserving priority for ties.

### [DATA-36] Home reads hundreds of annotations it cannot group under any skill

**S3 · Both · Ship, measured read reduction · Lead**

`opening.ts`. One seeded warm library had 600 sources, 2,400 exercises and 307 unfiled sources, including 98 with uses. Home read annotation data **802 times, 214,398 bytes**. Filtering unfiled sources only inside `shownTries` in memory reduced this to **397 reads, 106,128 bytes** with a deeply equal Home result. Review opening made zero annotation reads. The probe counted reads and bytes without measuring elapsed time.

`core/today.ts:84–94,347` scans logs before grouping uses by skill. Skip sources with no skill before looking up their log names.

### [DATA-37] Sync uploads unfinished media left by an interrupted copy

**S3 · Mac · Report only, Sync · Ash only**

`ash-parts.ts`. Stage the actual temporary filenames for source video and audiobook copies, then enumerate and sync the folder. All 6 partial files were uploaded, totalling 16,211 bytes. Zero of 6 hidden atomic-write temporary files were sent. Only completed media belongs on the second device.

`core/items.ts:277–278` and `core/audiobook.ts:258–263` stage visible `.part` names accepted by `core/sync/folder.ts:120–123`. Use the hidden temporary naming convention or exclude those exact staging patterns.

## 3. Leads

- The December 30 Sync changes described in the brief could not be matched to this revision. The six Sync findings still need comparison with those changes if they are on another revision.

## 4. What held

- `material.ts` preserved the title and closing text of 5 saved site samples. All 16 shuffled HTML articles retained headings, image references, table values, code and ending. All 16 refusal cases gave a next step.
- `pine-paste.ts` retained 12 Markdown inputs and refused 12 unsupported cases. `pine-files.ts two` kept both concurrent title and author changes 8/8 times.
- `saves.ts` injected 8 partial temporary writes. Each left the old note whole and the complete retry was captured in history.
- `devices.ts` preserved both disjoint note edits in 16 rounds, recovered from 11 dropped requests before acceptance and handled 16 pause and resume cycles.
- `devices.ts` stopped safely for 6 disappearing directories and 6 session changes. No unexpected uploads followed. The mock checked the session on 165 requests and found no exposed sample text in uploads. This tests the client boundary only.
- `ash-sync.ts checks` passed 12 rounds of wrong-key refusal, unavailable-file recovery, missing-library protection and conflict recovery. `birch-pair.ts control` recovered the other note after simulated restart in 24/24 cases.
- `places.ts` kept the latest reading position through 30 out-of-order merges of compacted logs sharing a device name. The retained list stayed at 100 [D468].
- `drafts.ts` recovered 50/50 half-typed answers after the quit flush, including 34 failed first writes.
- `maple-rating.ts` advanced and saved the learner’s rating before the later history operations in all 18 trials.
- `oak-weeks.ts` reached all 60 exercises over 28 simulated days with a 16-day gap, 329 ratings, 43 retries, 64 late grades and 14 rating undos. All 26 tested openings and 8 mix checks held.
- `cedar-replay.ts` reached 54/54 exercises in 36 sessions over 56 days with a 16-day break. The return queue, retry membership, 14 backlog and 27 mix checks held. All 324 schedule replays matched across six time zones despite the separate progress defect [DATA-23].
- `cedar-queue.ts` kept the learner’s choice and replayed schedule in all 40 deliberately disagreeing AI grades.
- `answers.ts` ran 10 randomized canned draft and grade cases. Malformed drafts and unsupported quoted evidence were filtered. Simulated provider failures preserved the original sources, answers, 10 ratings and session end. Semantic quality still needs real evaluations.

