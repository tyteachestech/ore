# Owner — seven-day learner report

I ran six active Mac days and three iPhone visits over November 30–December 6, with December 4 missed, against release build commit `cc161c16aaa032faedc8d091da3ace190294c90d`. I used Home, review, Continue reading, an article, video, PDF, long EPUB with a short audiobook recording, pasted teaching notes, highlights, Key points, source notes, Finish, real tutor/quiz/Explain grading, filing, pinning, rename/archive, multi-select, keyboard Undo/Redo, and Feed OPML/Later/mute. Two new **S2** findings reproduced twice. Saved ratings, daily minutes and end receipts matched the checks below. Coverage is incomplete for full-book completion, the folded chapter Notes row, Feed AI lines, native phone networking/media, and full PDF fidelity; these are not passed by implication. No repo files changed. All artifacts are in this folder.

## Findings

### 1. Adding an audiobook leaves Undo pointing at an unrelated change

**S2 · Mac · reproduced 2/2 attachment cycles.** This interrupted the reading session: the first Undo removed the newly added book from the active library view; the second undid pinning instead of attaching audio. The book was recoverable with Redo, so this is not reported as permanent data loss.

Steps from a fresh Mac page:

1. Open the imported *Talks To Teachers On Psychology; And To Students On Some Of Life's Ideals*. If it already has audio, use Source actions → Remove audiobook. Use the supplied [EPUB](talks-to-teachers.epub) and [61-second recording](james-preface.wav) for the same case.
2. Pin the book using Source actions → Pin to top, so the preceding undoable action is unambiguous.
3. Choose Source actions → Add audiobook and pick the WAV. Wait for the player to appear; play and pause it.
4. Press Command-Z. Open Source actions again.

**Expected:** Undo removes the just-added audiobook and leaves the preceding pin in place. **Actual:** the book becomes unpinned while the audiobook remains; the menu offers Pin to top and Replace/Remove audiobook. In the first cycle, the preceding action was importing the book, so Undo archived that book and closed its reader instead.

Evidence: [first wrong Undo](d4-audiobook-undo-wrong-change.png), [second attachment](d4-audiobook-second-attached.png), [Undo unpinned the book](d4-audiobook-undo-unpinned.png), [first file audit](d4-audio-undo-files.json), [repeat file audit](d4-audio-repeat-files.json). The log records both interruptions. Suspected cause: [Reader.tsx:3646](../../apps/desktop/src/Reader.tsx#L3646) only notifies after `addAudiobook`; it does not register Undo. Removal does register a change at line 3656. This is after attachment completed, distinct from the pending-write race described in F481.

### 2. Undo of an OPML import reports success when every unfollow fails

**S2 · Mac · reproduced 2/2 injected-failure attempts.** The learner receives false confirmation and keeps subscriptions they thought they removed.

Steps from a fresh Mac page:

1. In Feed, ensure the two feeds in [feeds.opml](feeds.opml) are not followed; unfollow them through the app if needed.
2. Press Command-N, enter the OPML file path and Add. Wait for “Following 2 feeds”; open Feed and verify posts from Simon Willison and Latent Space.
3. Set the documented hook: `window.__ORE_FAIL = { "feed unfollow": "Owner test: cannot write feed subscriptions" }`.
4. Press Command-Z. Inspect the toast and subscriptions. For the second attempt, Redo the import and press Command-Z again while the failure remains set.
5. Clear the failure hook afterward.

**Expected:** Undo reports that it could not unfollow, retains a recovery path, and does not claim success. **Actual:** “Undone: Following 2 feeds” appears; both feeds and their posts remain; there is no error. Files confirm neither subscription was removed. This tests write failure, not offline feed fetching.

Evidence: [first attempt](d4-opml-undo-failed.png), [repeat](d4-opml-undo-failed-repeat.png), [repeat state](d4-opml-repeat-state.json), [first files](d4-opml-failed-files.json), [repeat files](d4-opml-failed-repeat-files.json). Suspected cause: [App.tsx:825](../../apps/desktop/src/App.tsx#L825) catches and discards every error in the OPML Undo/Redo loop; the Undo callback at line 828 therefore resolves successfully.

## Known rows seen again

No fixed row was confirmed to have returned. I did not promote the listed open exclusions or synthetic seed content into findings. F965's long-source tutor context held: “Explain this part simply” on XI. ATTENTION produced a chapter-specific answer with four quotes from that chapter, rather than claiming its text was unavailable. The long Finish wait was visible as “Leaving that out…”, not the misleading generic save state described in F735. F739's date advancement held for the daily counts checked here.

## Where the minutes went

The review column is **recorded credit**, including deliberately advanced thinking time (130 seconds per later exercise; earlier sessions used the 180-second cap). It is not wall-clock reading effort. Most seed exercises used No idea → Hard to exercise scheduling; this run is not an assessment of the learner's knowledge. Day 7 included a typed real Explain answer, AI feedback, a corrected key-point mark, and a self-chosen Good rating.

| Day | Mac ratings / first reviews | Mac review credit | Mac shown | iPhone ratings / first reviews; credit | New exercise files created on Mac | Mac due count after session |
|---|---:|---:|---|---|---:|---:|
| 1 · 2026-11-30 | 4 / 0 | 12:00.000 | 12 min | — | 65 | 158 |
| 2 · 2026-12-01 | 4 / 0 | 12:00.000 | 12 min | 5 / 1; 11:07.529 | 47 | 164 |
| 3 · 2026-12-02 | 5 / 1 | 10:51.470 | 11 min | — | 14 | 162 |
| 4 · 2026-12-03 | 5 / 1 | 10:51.667 | 11 min | 5 / 1; 10:51.582 | 28 | 162 |
| 5 · 2026-12-04 | 0 / 0 | 0:00 | Missed | — | 0 | Not opened |
| 6 · 2026-12-05 | 5 / 1 | 10:51.775 | 11 min | 5 / 1; 10:51.809 | 22 | 160 |
| 7 · 2026-12-06 | 5 / 1 | 11:33.340 | 12 min | — | 5 | 160 |

New files include background drafting for seeded sources, not just that day's new import. The baseline snapshot held 290 exercise files; the final snapshot held 471. All 181 added files recorded vendor, model and prompt version. “First reviews” counts exercises first introduced into review, not all draft files. No rating occurred on the missed day. Home ended at **6 of 7 days met**; [final Home](d7-home-final.png).

| Day | Reading | Adding: measured UI completion | Waiting: notable service time | Lost / repeated work |
|---|---|---|---|---|
| 1 | Retrieval article, selected-text tutor; minutes not separately timed | 1.825 s article | 20.670 s recall feedback; 39.027 s background drafting | Extra palette navigation; no saved text lost |
| 2 | Neural-network transcript; phone teaching paragraph; not separately timed | 4.397 s video; 0.154 s phone text | 42.457 s key points; 17.114 s feedback | Phone Follow unavailable in harness |
| 3 | Transformer paper; not separately timed | 2.889 s PDF | 50.914 s key points; 19.272 s feedback | One retry to recover injected note failure; words retained |
| 4 | James attention chapter/audio; phone paragraph; not separately timed | 0.883 s EPUB; 1.353 s OPML; 0.208 s phone text | Long-book scope still waiting after 60 s; interrupted | Two wrong audiobook Undos and two falsely successful feed Undos; recovery time not separately timed |
| 5 | Missed: 0 | 0 | 0 | 0 |
| 6 | Demo paragraph; resumed phone recall; not separately timed | 0.839 s Mac text; 0.509 s phone text | 16.144 s key points; 18.503 s feedback; 33.769 s background drafting | Phone recall resumed without retyping |
| 7 | New example paragraph; book revisit; not separately timed | 0.848 s Mac text | 15.110 s Explain grade; 17.618 s key points; 14.102 s feedback; 35.540 s background drafting | Rewrote book recall after its unsaved multi-day draft expired; not a twice-reproduced defect |

These waits can overlap; adding service durations would overstate time lost. Reading minutes and total recovery minutes were not continuously measured, so they are explicitly unrecorded instead of estimated.

## Felt slow

[Every successful measured UI action and every CLI wait of at least one second, slowest first](felt-slow.md). The raw measurements are [timings.jsonl](timings.jsonl) and [backend-timings.jsonl](backend-timings.jsonl). The longest completed key-point waits were **50.914 s** on the paper and **42.457 s** on the video. The interrupted book scope wait exceeded **60 s**, but lacks a completed timing and is kept separate. These are friction observations with visible progress, not additional confirmed bugs.

Action measurements sometimes end when a click is dispatched and sometimes when a specified UI condition is met; the helper scripts identify the condition. They do not measure first-paint latency. For example, Day 7 Check showed answer/rating controls in 46 ms while grading continued for 15.110 s. The later 7.375-second wait only measured the remainder of that same call, not a second grading delay. Wrong-selector timeouts, an already-finished Done wait, and stale-article open measurements are excluded from conclusions.

## Saved-file checks

- [audit.json](audit.json) replays effective ratings, including Undo, rather than treating exercise frontmatter as the latest review state. Every active Mac day's credited milliseconds and first-review count matched the returned Today data.
- 946 returned due-date entries with a matching saved review state were compared; **0 mismatches**. This checks dates of returned entries, not exhaustive queue completeness or ranking.
- All six Mac end receipts matched replay for reviews, kept memories and summed stability gains:

| Day | Reviews | Kept | Memory gain | Saved vs calculated |
|---|---:|---:|---:|---|
| 1 | 4 | 4 | +52 days | All three match replay |
| 2 | 4 | 4 | +18 days | All three match replay |
| 3 | 5 | 5 | +39 days | All three match replay |
| 4 | 5 | 5 | +97 days | All three match replay |
| 6 | 5 | 5 | +53 days | All three match replay |
| 7 | 5 | 5 | +48 days | All three match replay |

- Phone receipts matched the phone's own review logs: Day 2 five kept / +53 days; Day 4 five kept / +20 days; Day 6 five kept / +56 days. [extra-audit.json](extra-audit.json) contains the calculations. The phone and Mac libraries were independent; this is not a sync test.
- Five new Mac sources finished: article, video, PDF, Day 6 paragraph and Day 7 paragraph. The James book remains Reading; its Day 7 recall and leave-out instruction eventually saved, but its whole Finish quiz was not completed. Phone Day 2 and Day 6 paragraphs finished; Day 4's interrupted paragraph finished on Day 6.
- Highlight/Key point changes, source notes, rename, pin, archive/restore, bulk archive/restore, filing, Later and mute words were checked against the owned library snapshots. Original media stayed in the scratch library. The final full metadata snapshot is [final-settled-files.json](final-settled-files.json); the phone snapshot is [d6-final-phone-files.json](d6-final-phone-files.json).

## What passed

- Home reset today's minutes on the next active date and retained prior completed days across the missed day.
- Daily goals remained reachable with a backlog; review continued beyond the goal without blocking.
- The cart ending and bonus minutes agreed with saved review credit; six Mac and three phone receipts matched replay.
- Article, video transcript, PDF and EPUB imported through the app; real drafted exercises appeared in later daily review.
- Selected-text tutor and the long book's current-chapter tutor context answered from the relevant text.
- Real quiz grading displayed feedback; the learner could change marks. Explain grading did not set the recorded rating.
- Rating Undo/Redo restored effective review state; note and Key point Undo/Redo worked in the tested paths.
- A failed source-note save retained words, exposed retry and saved after recovery; a further edit also saved.
- Rename, pin and archive Undo/Redo worked; multi-select archive Undo restored both sources.
- A stepped mouse drag filed a source under Teaching, confirmed by the saved edit command and frontmatter.
- Feed OPML imported both subscriptions; Later and mute changes survived their tested Undo/Redo paths.
- Phone review and text capture worked without AI; interrupted recall survived a later phone visit.
- Same-day close/reopen and reload retained the replacement long-book recall draft.

## Limits and reproduction notes

The test used the supplied WebKit connection and ports, one owned context/page at a time, 1280×800 Mac and 390×844 touch phone views, screenshots at 2×. The phone's IndexedDB/local storage was restored between phone visits rather than keeping a second page alive all week; each daily phone journey used one page. Mac clocks advanced forward, including Day 5 without a session. Phone contexts opened directly at the next scheduled phone visit's date. No extra server, browser or watcher was started. The owned context was closed at the end; shared services were left running.

The short audiobook was synthesized locally from the book's public-domain preface to exercise attachment and playback. It does not establish whole-audiobook alignment quality. The PDF's background cleanup was visible, but a formula-by-formula or full-document fidelity audit was not performed. The phone EPUB was queued for Mac; there was no successful long-book phone reading journey. Native phone HTTP/media are unavailable through the supplied rejecting Tauri stub, so Feed network completion and native playback were not judged. The folded chapter Notes control and Feed AI line remain unverified.

The multi-day book recall expiry is logged because it cost retyping and required reading code to understand. It was not promoted: the second close/reload test preserved the text, and the implementation intentionally keeps unsaved drafts for one day. The long wait did not reproduce at the same duration on Day 7 (scope completed in 6.139 s). No claim of permanent data loss is made.

The [friction log](log.md) is the primary record. [runner.cjs](runner.cjs), [helpers.cjs](helpers.cjs), [review.cjs](review.cjs), [finish.cjs](finish.cjs) and [late.cjs](late.cjs) preserve the controls used; successful late palette navigation waits for the exact source option, excluding the earlier helper's Ask-option mistake. [requests.jsonl](requests.jsonl) records bridge replies for file/receipt comparison. No repository tests were run because this was a findings-only UI run, and no fix or findings-registry edit was made.
