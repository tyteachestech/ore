# Midnight — ten selected learning days

Used the supplied release Mac app and connected WebKit on the big scratch library across ten selected dates, December 1–10 and March 10–12, with four days away and a 90-day gap. Covered a session begun at 23:52, the daily goal reached at 23:58 followed by review after midnight, next-morning counts, quick quiz and reading over midnight, a timezone change, an answer left open across four days, returning after three months, and an add-only block begun at 00:05. The companion phone journey covered the timezone change, the same 90-day gap, short-session recovery and next-day review. Recorded 22 Mac ratings, four phone ratings, two new text sources, one real AI answer check and background enrichment. Most seed exercises were self-rated after reveal; this is not a broad evaluation of AI teaching quality. No diagram was encountered. Native sleep, native timezone propagation, full new-exercise-limit exhaustion and visual taste were not tested. Findings derive from [log.md](log.md).

## Findings

**No new twice-confirmed product defect or confirmed recurrence of a fixed row.** No rating, note or source loss was observed. The saved data checks below distinguish successful behavior from remaining harness limits; they do not establish that everyday use is bug-free.

## UX misses

### A midnight ending mixes two time spans without naming them

**Where:** Mac review ending, observed after the first midnight crossing and after the final midnight exit. The ring visibly says only **min**, while the memory results underneath describe the whole session. After the first crossing, the session saved **494,646 ms** across four ratings, but its ring correctly showed **2 min** for the new day's **147,565 ms**. On the final crossing, one rating before midnight followed by Leave after midnight showed **0 min** beside **1 memory kept**.

**Expected as a learner:** a clear reason the apparent session time is smaller than the work just done. Understanding it required checking the time-counting code. This is correct accounting, not lost credit and not F1070 returning.

**Suggested change:** when a session spans dates, change the ring's visible unit to **min today**. Keep the session's memory results. Its accessible label already names today; making that distinction visible in this case would remove the need to infer it.

Evidence: [first crossing](d2-midnight-end.png), [zero new-day minutes with a kept memory](d10-host-midnight-no-rating-end.png). Relevant code: `apps/desktop/src/Lap.tsx:12` builds the day's ring; `:73` names today accessibly while the visible unit remains “min”.

## Known rows seen come back

None confirmed. F184's midnight goal reset, F365's ending after midnight without another rating, F739's date forwarding, and F1070's under-a-minute ending all held in the conditions this harness can establish. [Mac under a minute](d9-mac-short-end.png) and [phone under a minute](d6-phone-end.png) both have a lit dot and “<1”. The listed excluded open rows were not refiled.

## Saved-data checks

- **22/22 Mac ratings** match the selected value, saved timestamp and returned due date. Every due date also matches independent ts-fsrs replay of the exercise's complete effective history.
- **4/4 phone ratings** match independent ts-fsrs replay using the phone seed plus its saved IndexedDB review files. The phone's on-disk seed alone does not contain its browser writes.
- **58/58 captured Mac Today responses** match the canonical review history's active-time total at the request time.
- **10/10 captured Mac session receipts** match the history's review count and memories kept, counting only the first response to each exercise in that session. No independent claim is made for every depth/skill statistic.
- Each Mac day's opening due total matches a file-derived scheduled count plus the eligible new allowance and any owed retry. The D4 and D6 pre-rating calculations were reconstructed afterward from the history; the others were recorded during the journey. D1's nearby Today capture precedes its file audit by 40 seconds, with unchanged counts.
- The D8 full session displayed **New** at exercise five; that rating was saved as its first review. D9 reset the new count to zero. This does not test exhausting all ten daily new places.
- The source note contains both paragraphs written on either side of midnight. Reading added zero review time. Both add-only sources retain their complete submitted text, titles, capture times and real Codex enrichment provenance.

Schedules are derived from the canonical review JSONL, **not stored as due fields in card Markdown**. Replay reads each card's skill/source retention, disables fuzz and learning steps as Ore does, and never opens or writes the disposable index. Evidence: [verification.json](verification.json), [every verified Mac rating](verified-ratings.json), [phone ratings](phone-ratings.json), [Mac file audits](audits.jsonl), [phone file audits](phone-audits.jsonl). The script is [verify.cjs](verify.cjs).

### Mac day table

Dates and saved totals use the Mac bridge's **America/Los_Angeles** calendar. On D7–D9 the page used New York; daytime dates agree. “Due” includes the offered new allowance, not every waiting draft. Minutes are exact saved credit rounded here to three decimals. Most end captures settled for 9.5 real seconds.

| Day / date | Due at open, files = Today | Home at open | Ratings that day | Saved min | Ring / ending / next morning |
|---|---:|---|---:|---:|---|
| D1 · Dec 1 | 174 | 0 of 10 | 3 | 5.785 | Began at 23:52; continued into D2, no D1 ending |
| D2 · Dec 2 | 170 | 2 of 10 | 4 | 11.459 | Midnight ending: 2 min, 3 kept / 1 missed across both dates. Morning agrees. Goal met at 23:58; continued into D3 |
| D3 · Dec 3 | 167 | 2 of 10 | 2 | 2.631 | Post-goal midnight ending: 2 min, 4 kept. Morning agrees. Quick quiz began at 23:58 |
| D4 · Dec 4 | 167 | 3 of 10 | 1 | 3.000 | Quick ring reset to 0 before a new rating; Esc dismissed directly and saved. Morning 3 min. Reading crossed into D5 |
| D5 · Dec 5 | 167 | 0 of 10 | 1 | 0.338 | Midnight reading left zero review minutes. Morning rating saved; next typed answer left open |
| D6 · Dec 9 | 174 | Review remained open | 1 | 3.000 | Four-day clock-only return: answer survived; ending 3 min, 1 kept / 1 missed across the two-date session |
| D7 · Dec 10 | 176 | 0 of 10 at 08:00 ET | 1 | 0.507 | “<1” with one lit dot; one kept |
| D8 · Mar 10 | 215 | 0 of 10; “Two minutes is plenty today.” | 6 | 3.729 | First short ending 2 min / 1 kept; later full-session ending 3 min / 4 kept / 1 missed |
| D9 · Mar 11 | 210 | 0 of 10 | 3 | 0.433 | Short ending “<1”; final session continued over Pacific midnight |
| D10 · Mar 12 | 208 | 0 of 10 | 0 | 0.000 | Leaving after midnight, with no new rating: 0 min / 1 kept. Add-only Home remained 0 |

D6 is four days after D5; intervening days received forward clock advances and no ratings or reload. D8 is 90 days after D7, also advanced one day at a time. No clock moved backward. The last D9 session used a replacement Pacific context so the page and bridge shared the midnight boundary.

### Phone companion table

The same phone's saved browser state was carried into the replacement New York context, including IndexedDB. The phone journey stayed open across the 90-day gap. These are its own ratings, separate from the Mac copy.

| Day | Zone / open | Due from files | Home | Ratings | Saved min | End ring |
|---|---|---:|---|---:|---:|---|
| D6 | Dec 9 evening, Pacific | 180 | 0; two-minute offer | 1 | 0.342 | <1 |
| D7 | Dec 10 00:05, Eastern; review at 08:00 | 179 at zone-change open | 0; yesterday's partial day retained | 1 | 0.341 | <1 |
| D8 | Mar 10 08:00, Eastern | 216 | 0; two-minute offer | 1 | 2.024 | 2 |
| D9 | Mar 11 08:00, Eastern | 215 | 0 | 1 | 0.174 | <1 |

The phone's due figures are file-derived; I did not independently capture its internal Today command replies. Visible Home minutes and endings agree with its saved logs. [Timezone Home](d7-phone-new-york-midnight.png), [90-day return](d8-phone-90-days.png), [short ending](d8-phone-short-end.png).

## Where the minutes went

Review is saved, capped credit under compressed clock movement, **not ten days of actual human study**. Real orchestration time while an exercise stayed visible also contributes to that credit. Reading includes the explicitly simulated four-minute midnight block; time spent inspecting automation is excluded. Wait totals sum measured action completions and can overlap review credit; do not add these columns. Zero lost means no observed permanent data loss, not zero overhead.

| Day | Mac review min | Phone review min | Reading | Adding | Measured action waits | Lost / extra work |
|---|---:|---:|---|---|---:|---|
| D1 | 5.785 | — | — | — | 1.077 s | No lost work |
| D2 | 11.459 | — | — | — | 3.772 s | Checked mixed scopes on midnight ending |
| D3 | 2.631 | — | — | — | 1.529 s | No lost work |
| D4 | 3.000 | — | First half of midnight block | — | 0.503 s | No lost work |
| D5 | 0.338 | — | Midnight block finished; 4 min simulated total | — | 1.346 s | No lost note text |
| D6 | 3.000* | 0.342 | — | — | ≤16.307 s** | Native sleep credit unresolved |
| D7 | 0.507 | 0.341 | — | — | 3.370 s | Mac zone discrepancy is a bridge limit |
| D8 | 3.729 | 2.024 | — | — | 8.369 s | No lost work or catch-up demand |
| D9 | 0.433 | 0.174 | — | — | 5.714 s | No lost work |
| D10 | 0 | — | Save verification only | 2 text sources; first confirmation 0.847 s | 2.629 s | Checked why zero minutes accompanies one kept memory |

*The visible-page clock jump hit the three-minute cap; it does not verify real sleeping-laptop accounting.

**Includes a 14.803-second upper-bound observation of the real AI check, which visibly said “Reading your answer…”. Background enrichment finished for the added sources, but its completion was not measured with a foreground performance timer.

## Felt slow

The largest foreground wait was the real answer check, observed complete within **14.803 s**, with a visible checking message. The slowest directly measured ordinary start was **1.859 s** from picker Start to a usable exercise. Two other starts took **1.391 s** and **1.357 s**. The slowest Leave-to-end-controls measurement was **1.389 s**. A repeated blank wait over one second or press with demonstrably no feedback at 100 ms was not established; completion latency alone does not prove either.

All **85 valid measurements**, slowest first: [felt-slow.md](felt-slow.md), with [timings.tsv](timings.tsv). Deliberate animation-settling waits, the day poll observation, and automation selector timeouts are excluded from those latency totals.

## What passed

- Twenty-six ratings across Mac and phone match independent scheduling replay.
- Today's minutes reset across ordinary and goal-complete midnight crossings.
- Next-morning Home agreed with the saved time from each midnight continuation.
- Quick quiz's ring reset before another rating after the midnight poll; its dismissal saved both ratings.
- Under-a-minute review shows “<1” and a lit ring dot on both devices.
- Leaving after midnight with no new rating correctly displays zero new-day minutes.
- Reading across midnight preserved both note paragraphs and added no review minutes.
- The four-day open answer remained intact and could be checked and rated without reloading.
- Ninety-day returns offered a two-minute restart, with no streak reset or backlog-clearing demand.
- Short sessions ended at their time threshold; continuing a full session still offered new material fifth.
- Phone timezone replacement retained history and assigned prior progress to the correct local day.
- Two text additions and their enrichment saved; the add-only day retained zero review credit.

## Limits and cleanup

The bridge forwards epoch time **but not browser timezone**. At D7's 00:05 Eastern open it was still Dec 9 in Pacific, so the Mac correctly returned the host day's 3 minutes while the phone showed zero for its new local day. A second Eastern midnight ending retained the Pacific day's “<1”; neither is filed as an app bug. The final midnight exit was repeated in a Pacific context and reset to zero. Native Mac zone changes remain unverified.

A page-clock jump does not emit macOS sleep/visibility events. The four-day visible-page jump saved the 180,000-ms cap on return. `review-session.ts:437` pauses on visibility changes and `:457` otherwise measures wall-clock elapsed time. A real sleeping-laptop check is needed before treating the observed credit as a product defect. The immediate resume path itself worked. Quick quiz's unprompted midnight refresh was observed after a 31-second wait; `useDay` polls every 30 seconds, so no claim of an instant reset is made.

The add block opened at **00:05**; automation selector corrections delayed actual submissions to **00:07:02 and 00:07:03**. The first source opened; adding the second while reading kept the first reader in place. The second was found and reopened through search. Its 60-second automation wait for automatic navigation is excluded from learner time. Other excluded driver issues were radio/button-role assumptions, an initial phone page created without context-level touch, and terminal input truncation. They did not modify library files directly.

Only `codex-out/midnight/` received tester-authored files. Library mutations went through the app. No tracked repository files changed, no commit/push was made, and no server, watcher, personal library or installed app was touched. At most one owned context and two pages were used; replacement contexts were created after closing their predecessor. All owned contexts were closed, leaving the shared WebKit and supplied servers running.
