# Offline — three days when things fail

Used the supplied Mac release page in WebKit at 1280×800 and 2×, with the real CLI and Codex, on **November 30–December 2, 2026**, advancing each morning to 08:00 Pacific without freezing timers. Reviewed, read and annotated the testing-effect source, added a neural-network video and a short script-rehearsal source, finished the latter, and met its new exercise the next day. Tested missing AI, timeouts, 60-second response delays, malformed replies, full-disk command failures, actual read-only permissions, and recovery in the same session. The phone network checks used one continuing 390×844 touch page on November 30–December 1, after closing the Mac context. **Two S2 findings; no observed lost writing, duplicate rating, or unrecoverable view crash.** These were compressed failure-heavy sessions, not three full daily goals. Skipped native app lifecycle, iCloud sync, real disk exhaustion, phone AI execution, diagramming, visual taste, and broad AI-quality assessment. Background enrichment immediately after Add cannot be faulted by the page's command hook; its initial real success was observed, and failures were applied to exercise drafting after finishing that added source. [Friction log](log.md) · [all retained timings](felt-slow.md).

## Findings

### 1. A malformed drafting reply removes retry and falsely says exercises were drafted

**S2 · Mac · 2/2 retries, with two malformed shapes.** A third trial with a paragraph also treated the result as “no exercises,” rather than an unexpected reply. This caused the most recovery work: Undo Finish, reopen the source, Finish again, then Done.

1. From a fresh Mac page, add a short text source, let its initial prequestions arrive, and mark a passage as a **Key point**. This run used **Recall before a script rehearsal**.
2. Set `window.__ORE_FAIL = { enrich: "codex: command not found" }` before finishing. Finish the source through Done. Its exercise-drafting error offers **Try again**.
3. Clear the failure hook. Route POST `http://localhost:1774/ore` requests whose `args[0]` is `enrich` to HTTP 200 with JSON `{}`. Other calls continue normally.
4. Press **Try again**. Observe the messages and check the source's exercises in the library.
5. For the repeat, Undo Finish, reopen the source and Finish again with `enrich: "ETIMEDOUT"`. Clear the hook and answer its retry with `{ "answer": "Not an enrich result" }`.

**Happened:** both retries showed **“No exercises came … mark a Key point to draft some”** and **“Exercises for … drafted.”** The error and its Try again disappeared. The source already had a Key point; no exercise file referenced this source at either failed retry. Its original text, saved recall, annotations and finished status remained intact.

**Expected:** reject the malformed result, retain the failed-drafting state and Try again, and say that the reply was unexpected. Do not announce that exercises exist when nothing was created.

**Recovery:** after removing the route substitution, Undo Finish → reopen → Finish → Done ran real enrichment successfully. Three exercise files were created. One appeared as **New** on December 2 and could be answered and rated normally. This needed no restart, but the screen did not reveal the recovery route.

**Evidence:** [empty JSON](d2-enrich-empty.png), [wrong-fields repeat](d2-enrich-wrong-repeat.png), [paragraph](d2-enrich-paragraph.png), [preceding recoverable failure](d2-enrich-timeout.png). Canonical source: `items/2026/recall-before-a-script-rehearsal-01M8S5H025VZMN3B08G12VSS76/`; its annotation revision 2 has `intent: card`. The three eventual exercise IDs begin `01M8S5SG7`; see [Day 2 audit](audit-d2.json).

**Suspected cause:** `apps/desktop/src/Finish.tsx:220` accepts any fulfilled result, and `:225` returns success even when it found no cards. The retry handler at `:80` turns that success into “drafted.” `apps/desktop/src/ore.ts:67` rejects null AI results but does not validate the shape of a non-null result.

**Suggested fix:** validate the drafting response before clearing its pending retry. Treat malformed output as an error; distinguish a valid no-work result from an actual successful draft and word the confirmation accordingly.

**Boundary:** these are malformed **CLI/bridge results**, deliberately injected as requested, not evidence that a live model bypassed core's validation. The missing UI guard is confirmed at that boundary.

### 2. Common command failures leave technical codes instead of a usable recovery instruction

**S2 · Mac · repeated across Add, rating, editing and AI.** Link and video each reproduced twice; full-disk rating and title-edit failures each reproduced twice.

1. From a fresh Mac page, open Add and enter a link.
2. Set `window.__ORE_FAIL = { add: "getaddrinfo ENOTFOUND example.com" }`, then press Add.
3. Repeat the press; then repeat with a YouTube URL and the corresponding hostname.
4. Separately, reveal a review answer, set `{ review: "ENOSPC: no space left on device" }`, and press Good twice.
5. For the editing variant, rename a source with `{ edit: "ENOSPC: no space left on device" }` and press Enter twice.

**Happened:** Add displayed raw `getaddrinfo ENOTFOUND …`; a rating showed raw `ENOSPC: no space left on device`; title edits likewise retained the technical error. Tutor/Ask retries receiving `ETIMEDOUT` displayed that word alone beside Try again. The retained input and retry mechanisms generally worked, but the learner had to infer what failed, what to fix, and whether to repeat the action.

**Expected:** “Couldn't reach this site. Check your connection, then try Add again”; “Your disk is full. Free some space, then rate again. Nothing was recorded”; or “The AI took too long. Try again.” The source or answer should remain in place, as it did here.

**Recovery:** clearing hooks let the rating save exactly once and the title save without retyping. The video imported with a readable transcript. The example.com retry reached a different, useful refusal explaining that its page had too little text; it was not saved as a bogus source. AI retries retained their original question/answer and could complete.

**Evidence:** [link](d1-link-offline-settled.png), [link repeat](d1-link-offline-repeat.png), [title edit](d2-title-full.png), [title repeat](d2-title-full-repeat.png), [tutor timeout](d2-tutor-timeout.png), [library question timeout](d2-library-timeout.png).

**Suspected cause:** `apps/desktop/src/util.ts:27` translates malformed replies but otherwise returns the error string. Review's failure path at `apps/desktop/src/review-session.ts:581` passes that straight to the toast. `packages/core/src/fsutil.ts:120` provides useful permission guidance, but no equivalent full-disk mapping.

**Suggested fix:** translate common network, timeout, missing-AI and full-disk failures at the shared boundary, then add the affected action's recovery instruction. Preserve technical details for diagnostics rather than making the code the only explanation.

**Boundary:** raw strings were injected through the supplied hooks, which bypass core error formatting. This does **not** show that every real network or missing-executable failure has this wording. In particular, actual read-only failures already gave clear Finder permission instructions, and actual phone network failures usually gave a connection instruction. Real disk exhaustion was not attempted.

## UX misses

- **A minute-long AI wait still estimates ten seconds.** The tutor continued to say “A reply takes about 10 seconds” around 42 seconds into the delayed source question. Ask your library said the same at **51.5 and 72.0 seconds**. The first delayed tutor reply took **90,089 ms**, and the library question **76,161 ms**, each including an injected 60 seconds. Stop remained available, and reading elsewhere worked. Expected an acknowledgement that the wait is longer than usual. Change the late message after the estimate passes to “Taking longer than usual. You can keep reading or stop this reply.” Source: `Tutor.tsx:868`, `Working.tsx:12`. [72-second wait](d2-library-slow-72s.png).
- **Phone imports say “try again” but offer only Remove.** After an offline article failed, Coming in said to check the connection and try again, followed by “Your Mac will try it.” There was no way to retry on the phone. Retrying took **Remove → Add a source → paste URL → Add**. The offline video had the same Remove-only control, with “Load failed.” Both retained the link safely for the Mac. Offer Try again while keeping the queued copy until success; keep Remove as a separate action. Source: `apps/desktop/src/phone/AddLink.tsx:235`. [Article](phone-d1-link-offline-repeat.png), [video repeat](phone-d1-video-offline-repeat.png).
- **A whole Mac feed-refresh command failure has no retry control.** With `{ "feed --refresh": "getaddrinfo ENOTFOUND jvns.ca" }`, entering Feed twice kept all five cached posts but offered only the error toast. Clearing the fault and leaving/reopening Feed retried successfully. Expected Try again on that failure. Source: `apps/desktop/src/Feed.tsx:139`. This is the whole-command catch path, not the ordinary per-feed download-error path: the phone's real offline refresh correctly offered Try again. [Mac failure](d2-feed-offline-repeat.png), [phone recovery](phone-d2-feed-recovered.png).

## Known rows seen come back

None confirmed. An early log entry called the highlight failure a recurrence of F616. Screenshot and source inspection corrected that: **“Highlighted” was a quiet accessibility announcement, not a visible success toast**. No screen-reader listening test was performed, so that is not promoted as a regression.

The sampled recoveries covered F999's note retry, F329/F330's malformed-reply handling, and F1070's under-one-minute ending. F1013's failed-draft persistence across a forced reload was not re-tested. No excluded open visual row was reported.

## Saved files and daily accounting

The audits retain changed-file hashes and the new canonical review/session records: [baseline](audit-baseline.json), [Day 1](audit-d1.json), [Day 2](audit-d2.json), [Day 3](audit-d3.json). Phone writes were read from its **IndexedDB file store**, not the unchanged seed folder: [phone audit](phone-audit.json).

| Mac day | Ratings saved | Review credit | Ending / receipt | Next due dates |
|---|---:|---:|---|---|
| Nov 30 | 2 | 200,067 ms (3.334 min) | 3 min, 2 memories kept, +33 days | Dec 13 and Dec 15 |
| Dec 1 | 1 | 27,189 ms (0.453 min) | <1 min, receipt 1 kept, +3 days | Dec 5 |
| Dec 2 | 2, in two sessions | 70,421 ms (1.174 min) | First receipt: 1 kept, +23 days. Final screenshot: 1 min for the day, 1 memory kept for that session; final receipt +2 days | Dec 20 and Dec 4 |

- Exactly **five Mac ratings** were added. Failed submissions added no review lines. The December 2 new exercise has `finishing: true`; the four earlier ratings were already-introduced exercises.
- Day 1's Explain AI suggested Easy (`ai_rating: 4`); the stored human rating is Good (`rating: 3`), with `codex / gpt-6.2-sol / grade@4` provenance.
- The three recovered drafts were created December 1; source-specific review presented one with **New** on December 2. This checks next-day availability, not the full ten-new-exercise limit, which was not saturated.
- The seed already contained a November 30 Pacific review at `2026-12-01T07:24:28.066Z`. It was excluded from this tester's rating totals; it carries no elapsed time. Treat the seed's introduction count separately from this run.
- Review minutes follow the per-exercise visible wall clock, capped at three minutes (`review-session.ts:430`, `:457`; `packages/core/src/study.ts:142`). These recorded minutes include failure inspection and AI waiting while Review stayed visible. They are not a claim of pure thinking time. No manual clock jump occurred mid-review.
- Recovered source-note sentences, the title change and both newly kept testing-effect highlights were present on Day 3. Failed exercise edits preserved their fields, then saved after permissions returned.
- The phone's offline rating appears **once**, with 513 ms, Good, and next due December 7. Its receipt says 1 kept and +5 days. The phone also wrote a short empty session before the effective one; no extra rating or time was credited. This was not independently reproduced as a learner-facing problem.
- The phone article imported to a 25,666-character `doc.md`. The online video retry produced a named source with `Your Mac` transcript guidance, not a completed local transcript. These phone writes were never claimed to have synced to the Mac.

## Where the minutes went

The categories overlap: waiting in Review also contributes to review credit. Reading and adding were not independently timed throughout, so no total study-session duration is invented.

| Day | Review | Reading | Adding | Waiting | Lost / recovery work |
|---|---|---|---|---|---|
| 1 Mac | 3.334 min credited | Testing-effect text, note, highlight; separate time not recorded | Link refusal, recovered video import; total not recorded | Reword 70.534 s; delayed grade still pending at 61.320 s and complete by 84.392 s | Repeated rating, note, highlight and edit attempts; no lost text |
| 2 Mac | 0.453 min credited | Script rehearsal, recall and finish quiz; separate time not recorded | Short text source; total not recorded | 354.499 s across the nine measured long AI commands, **overlapping**, including 180 s of injected delays | Two malformed-retry results removed the recovery control; re-finishing required four further actions each time |
| 3 Mac | 1.174 min credited | Reopened saved note/highlights and newly drafted exercise | None | Real grade retry 13.724 s | Permission-failed edit/highlight retried; no lost data |
| 1 phone | None | No extended reading | Article and video offline attempts; article recovered by 11.895 s observation | Article time is an upper bound, not exact | Remove/re-add required; browser-only CORS relay needed |
| 2 phone | 0.009 min credited | Opened recovered video source | Video recovered to Mac-transcript-pending source | Feed recovery 0.361 s | Cached posts and queued links preserved |

## Felt slow

All retained measurements, sorted slowest first, are in [felt-slow.md](felt-slow.md), including short command reads and the observation basis. The consequential waits were:

| Operation | Time | What remained usable |
|---|---:|---|
| Exercise drafting | 107,751 ms, includes 60 s injection | Other screens; three exercises eventually saved |
| Source tutor | 90,089 ms, includes 60 s injection | Stop, reading, queued follow-up |
| Ask your library | 76,161 ms, includes 60 s injection | Stop and the retained question |
| Exercise reword | 70,534 ms, includes 60 s injection | Review; reply saved after closing its panel |
| Find key points for finish | 24,024 ms | Waiting state and source |
| Recall feedback | 18,370 ms | Source and finish flow |
| Queued tutor follow-up | 17,128 ms | Retained chat |
| Day 3 real Explain retry | 13,724 ms | Answer and check state |
| Three finish-question checks | 7,408 / 6,880 / 6,688 ms | Source passage and next controls |

The Day 1 delayed grade was not instrumented end-to-end; its **61.320–84.392 s observation interval** is not reported as an exact duration. One enrichment observer raced before the command began and returned 40 ms; the report uses the actual command's 107,751 ms instead. The 107,261 ms tutor observer includes the queued follow-up, not just the first answer. No silent wait over one second was confirmed; waits showed a status, although the estimate could become misleading.

## What passed

- Actual read-only library: note, highlight, rating and exercise edit all refused safely and worked after `chmod -R u+w`, without restarting.
- Full-disk hooks: note text, review state and edited title remained recoverable; retry saved once.
- Explain checks: missing AI, timeout, empty object, paragraph, 5 MB malformed string and wrong-length marks retained the answer and offered manual marking/retry.
- Tutor and Ask your library: missing AI, timeout and malformed responses retained messages; real retries completed in the same session.
- Reword: missing AI, timeout and malformed output retained the request; real delayed reply persisted after the chat panel closed.
- Finish: missing AI and timeout preserved source text, recall and Key point and offered a persistent retry.
- Mac video: network-hook removal allowed successful import with transcript in the same Add flow.
- Phone feed: two offline failures preserved five cached posts; reconnect plus Try again recovered.
- Phone review: rating and session receipt saved offline in IndexedDB.
- Day advancement: saved review timestamps, next-day draft availability and daily minute reset followed November 30 → December 1 → December 2.
- No observed loss of saved source content, note writing or a committed rating.

## Run limits and cleanup

Checkout inspected: `18fdc24a6d7ffec168a348ad6a9810e87d0d83ea`. Used the supplied served builds; did not rebuild or infer their commit solely from the checkout. Prior report headings and relevant failure reports from rounds 1–7, plus findings F982–F1074 and the excluded rows, informed scope.

All Mac permission faults were restored immediately after their checks, including the library root, `.ore` and note files. No product files were edited, committed or pushed. All artifacts are under `codex-out/offline/`; the final size check excludes screenshots. Used one context at a time and one page in it. Both owned contexts/pages were closed; no supplied server or browser process was stopped.

`context.setOffline(true)` in the phone browser also blocks lazy JavaScript from localhost. The first cold importer therefore reported a module-load error; that was not promoted to a native-app bug. Browser CORS also blocked ordinary external imports online. Recovery checks relayed **real remote response bytes** for ncase.me, the Julia Evans Atom feed and YouTube, without fabricating source content; routes were absent during the corresponding offline failures. The phone's native video-player failure under the no-Tauri shim is likewise a harness limit. No claim is made about playback, sync, or physical iPhone keyboard behavior.
