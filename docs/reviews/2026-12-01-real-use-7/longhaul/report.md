# Longhaul — 21-day Mac learner run

Played November 30–December 20 in the supplied release WebKit app on the big scratch library: 17 review days, one reading-only day, three consecutive missed days, a ten-minute day, a 61.5-minute day with bonus laps, eight source additions, a morning interruption and evening return, one session crossing midnight, a failed rating and retry, saved answer restoration, and a page timezone change. Recorded 103 ratings and 13 first ratings of new exercises. Twelve real Explain checks ran across six days, alongside typed Facts and a completed reading quiz. The other review days did **not** receive an Explain check each day. Skipped iPhone, native Mac lifecycle/timezone propagation, exhaustive AI quality judging, and visual taste. The synthetic seed’s generic answers were not treated as product-generated misinformation. Findings below come from [the log](log.md); full daily accounting is in [daily.md](daily.md).

## Findings

### 1. A review shorter than a minute ends with an empty ring and “0 min”

**S3 · Mac · 3/3 observed endings across two days; confirmed on a freshly reloaded next day.** This was the repeated confusing moment: after doing a quick review, the ending looked like no time had counted. Returning Home was necessary to confirm that the work was saved.

1. Open a fresh Mac page at `http://localhost:1761/`, with bridge `1762` and the supplied Tauri mock initialized in the prescribed order. Use a day with zero review minutes and a ten-minute goal.
2. Start review, answer one exercise, and rate it after about 20–30 seconds. To repeat this run, use a forward `page.clock.setSystemTime` jump, never `clock.install`.
3. Leave review and wait at least nine seconds for the ending to settle.
4. Compare the end ring with Home and that day’s effective `elapsed_ms` in the scratch review log.

**Expected:** the ring retains visible partial progress, and the time label agrees with Home’s “<1”. **Actual:** the settled end ring has **zero lit dots** and says **0 min**, while Home says **<1 of 10 min** and the file retains positive time. Day 14’s first ending followed **30,302 ms** of review; its second followed **31,791 ms total**. The fresh Day 15 repeat saved **20,655 ms**, still had zero lit dots after **8.5 seconds**, and immediately showed **<1** on Home. No time or rating was lost.

Screenshots: [Day 14 first ending](d14-end-1.png), [Day 14 repeated ending](d14-end-2.png), [Day 15 settled ending](d15-short-end-settled.png), [Day 15 Home](d15-short-home.png). Supporting timestamps and durations: [ratings.tsv](ratings.tsv).

Suspected cause: `apps/desktop/src/Lap.tsx:14` converts the day’s elapsed time to whole minutes; `apps/desktop/src/Review.tsx:1829` switches the ring from the actual elapsed fraction to `lap.min / plan.goal` when the animation reaches its final stage. For less than one minute that becomes zero. The label at `Review.tsx:1824` also uses whole minutes, while Home’s `minutesText` supports “<1”. This concerns visible partial progress, not increasing credit or marking the goal met. It is adjacent to F877’s whole-minute goal rounding, not a demonstrated recurrence of that fixed premature-goal case.

## Known rows seen come back

No confirmed exact recurrence of a fixed row. F739’s forwarded dates worked. F184’s midnight day accounting held. A typed answer survived a same-question reload; the exact older Explain-draft case in F909 was not repeated. The explicitly excluded open visual cases were not refiled.

## Checks and limits

- **103/103** rating actions match saved timestamp/rating/due records, and **103/103** returned due dates match those records. Independent ts-fsrs replay of the canonical history agrees with all **103** due dates.
- **21/21** daily rating counts and capped active-minute totals reconcile to files. The daily goal is review-only: the timed reading-only day saved **zero** review minutes; timed reading on Days 10 and 20 added none.
- **26/26** captured session receipts match their effective review count and first-answer-per-exercise memories kept. A relearned miss is deliberately not a new kept memory in that same session. The last Day 14 source session’s receipt was captured, but its automatic ending was closed before the ring was inspected.
- Main queues with enough scheduled material place new exercises at **5, 10, 15…**. Owed retries shift those positions, as documented. No day exceeded the main queue’s new allowance in this run; exhausting all ten places was not tested. Source-specific review intentionally bypasses that allowance.
- Home’s open-day due counts equal scheduled due plus eligible new exercises, with **one extra owed retry on Day 12**. Sidebar/Home skill levels did not drop after the missed days. This is not a complete independent replay of every skill-strength statistic or memory-depth reward.
- The hour day saved **3,692,670 ms** and displayed **62 of 10 minutes** with bonus centers. The midnight ending used the new day’s **179,127 ms**, not yesterday’s total; the next morning matched it.
- New rated counts are exact. New exercises merely displayed but not rated were not exhaustively recorded, so the log gives a **lower bound** for new exercises seen. This does not claim complete visual exposure counts.
- The page changed from Los Angeles to New York on Day 18; subsequent visits were at 08:00 Eastern and advanced UTC time. The bridge forwards epoch time but not the browser timezone. The Mac process retained its host timezone, so **native zone changes and New York midnight are unverified**. Due-next forecasts consistently mean 08:00 Pacific, three hours after those final Eastern opens.
- Study intervals were compressed with forward-only clock changes. Saved review durations include actual time the visible exercise remained open and the documented three-minute cap. They are not three weeks of uninterrupted human observation. Most routine end captures waited 4.5 seconds; some were still animating. The finding’s fresh-day repeat and final ending waited 8.5 seconds.

## Where the minutes went

Review is saved credit, not wall-clock test duration. AI waits can overlap review credit; these columns must not be added. Reading rows name only timed intervals. Day 10 also had **39.883 s** of background enrichment and **20.132 s** of background key-point generation, during which other work was available. Driver mistakes, code inspection, and orchestration are excluded from learner time. No permanent data loss was observed.

| Day | Review credit | Reading | Adding | Measured foreground AI wait | Lost / extra work |
|---:|---:|---|---|---|---|
| 1 | 10.061 min | 0 | 0.000 s | unmeasured first Fact grade | No measured loss |
| 2 | 61.544 min | 0 | 0.000 s | 11.688 s | No measured loss |
| 3 | 0.000 min | 10 min timed | 0.000 s | 0.000 s | No measured loss |
| 4 | 0.000 min | 0 | 0.000 s | 0.000 s | No measured loss |
| 5 | 0.000 min | 0 | 0.000 s | 0.000 s | No measured loss |
| 6 | 0.000 min | 0 | 0.000 s | 0.000 s | No measured loss |
| 7 | 6.369 min | 0 | 0.000 s | 0.000 s | No measured loss |
| 8 | 1.015 min | 0 | 8.191 s / 8 sources | 0.000 s | No measured loss |
| 9 | 5.239 min | not separately timed | 0.000 s | 24.645 s | No measured loss |
| 10 | 1.270 min | 2 min timed | 0.000 s | 32.905 s | No measured loss |
| 11 | 1.518 min | 0 | 0.000 s | 0.000 s | No measured loss |
| 12 | 4.007 min | 0 | 0.000 s | 0.000 s | No measured loss |
| 13 | 0.665 min | 0 | 0.000 s | 0.000 s | 1 retry after injected failure; no lost rating |
| 14 | 2.923 min | not separately timed | 0.000 s | 30.148 s | 1 Home verification visit; time not isolated |
| 15 | 0.344 min | 0 | 0.000 s | 0.000 s | 1 Home verification visit; time not isolated |
| 16 | 3.029 min | 0 | 0.000 s | 0.000 s | No measured loss |
| 17 | 3.359 min | not separately timed | 0.000 s | 25.886 s | No measured loss |
| 18 | 1.693 min | 0 | 0.000 s | 0.000 s | No measured loss |
| 19 | 2.955 min | 0 | 0.000 s | 21.836 s | No measured loss |
| 20 | 1.858 min | 4 min timed | 0.000 s | 21.801 s | No measured loss |
| 21 | 3.198 min | not separately timed | 0.000 s | 25.359 s | No measured loss |

## Felt slow

The longest measured operation was background enrichment (**39.883 s**). Foreground recall feedback took **17.703 s**; the slowest measured Explain check took **14.448 s**. These AI operations showed checking/working states. Every measured endpoint, including short ones and explicitly marked service-only samples, is listed in [felt-slow.md](felt-slow.md).

The same five controls were timed on Days 1, 7, 14 and 21. Values below are the first valid measurement of each named control that day, in milliseconds; they are not all from one uninterrupted benchmark session.

| Same press → endpoint | Day 1 | Day 7 | Day 14 | Day 21 |
|---|---:|---:|---:|---:|
| Home Start review → picker | 81 | 127 | 125 | 246 |
| Picker Start → exercise | 822 | 1,337 | 1,337 | 2,359 |
| Rate Good → next exercise | 180 | 172 | 251 | 601 |
| Leave review → ending | 46 | 829 | 837 | 842 |
| End Done → Home | 215 | 293 | 270 | 419 |

Some later opens felt slower. Day 15’s review start took **2,918 ms** and Day 21’s first start took **2,359 ms**, versus **822 ms** in the Day 1 comparison. However, Day 21’s next start was **1,334 ms**, a Good in the next session took **172 ms**, and Done was **258 ms**. This establishes intermittent slower visits, **not a monotonic three-week regression or a proven silent wait**. The shared Mac’s load and differing next-exercise work were not controlled. No additional speed finding met the twice-confirmed cause standard.

## What passed

- Ratings, due dates, daily minutes, and captured receipt counts stayed consistent through 21 dates.
- Three missed days retained prior progress and skill levels, with no streak, reset, or guilt message observed.
- Main review continued beyond the goal; the long day showed bonus progress.
- Missed exercises returned within sessions and across later bursts.
- Eight distinct local study sources saved through Add and remained searchable; one was read, quizzed, finished, and later reviewed.
- Real Explain checks returned visible feedback; learner-selected ratings persisted, including Good after a stricter AI judgment.
- Morning ratings survived closing the page and returning that night; a fresh same-question reload on Day 19 restored its typed answer.
- An injected rating-write failure showed an error, retained the answer, and saved exactly once after retry.
- Reading and finishing a source did not increase the review-only goal.
- A review spanning midnight produced the new day’s ring and matching next-morning minutes.

## Evidence and cleanup

[Daily file reconciliation](daily.md) · [ratings](ratings.tsv) · [session receipts](receipts.tsv) · [all timing samples](timings.tsv) · [verification](verification.md).

Only `codex-out/longhaul/` received tester-authored files. Scratch-library mutations went through the app. No repository edits, commits, personal-library/app access, server starts/stops, extra browsers, or other tester folders/ports. At most one context and one page were active; the first context was closed before the timezone replacement opened, and the replacement was closed after Day 21. Inspected checkout: `9ef4df654b27c9436acd00f89981b0febd181f04`; the supplied prebuilt bundle’s exact commit was not independently established. Failed selectors and a terminal-input truncation were driver issues and are excluded from findings and latency measurements.
