# Feeder friction log

Five simulated mornings, November 30–December 4, 2026. This is the friction-only index of the live [journey notes](journey-log.md) and [raw measurements](timings.jsonl). Measurements use performance.now; no elapsed time is invented for untimed reading or investigation. Setup failures are identified separately from app findings.

- Day 1 · 6 Read / follow · OPML import spent 1,227 ms in the bridge before reporting twelve followed feeds and two named failures; the duplicate was ignored. Progress was shown. This is backend time, not separately measured usable-screen time.
- Day 1 · 6 Read / follow · Phone Follow initially refused Simon Willison because the supplied browser build had no native network relay and CORS blocked the response. The error gave a retry instruction. Relay of unchanged public responses through Playwright enabled the task; setup issue, not an Ore finding. Original refusal latency was not measured.
- Day 1 · 6 Read · Mac prequestions failed instead of arriving. No teach-line job appeared after the import/refresh. Read the bridge/background code to establish the supplied service was not exposing the promised AI behavior; this does not establish a product AI bug.
- Day 1 · 6 Read · Phone illustration article took 1,528 ms from tap to the first paragraph endpoint, with Opening available during fetch.
- Day 2 · 2 Open · Later and the day-1 annotations survived reload. Hover-line evaluation remained unavailable: no feed response advertised a teach job and no teach cache/log existed.
- Day 2 · 6 Read / Later · Unfollowing the only phone feed hid the one post saved for Later and removed the view selector. The screen said to Follow, without explaining where the chosen post went. Undo recovered it. First reproduction of FEEDER-1; detour time not measured.
- Day 2 · 6 Read · Phone Three LLM inflection points took 1,327 ms to its first paragraph.
- Day 2 · 6 Read / failure · Injected failed Feed fetch showed its reason in 15 ms; Try again restored rows in 187 ms. This was a deliberate failure-path check.
- Day 2 · 3 Review / 5 Close · One Good rating sent at page time December 1 saved with a November 30 timestamp. The end showed 1 memory kept and +5 days, consistent with the record; daily rollover cannot be judged through this bridge. Requested runner correction; did not restart its service.
- Day 3 · 6 Read / Later · After a fresh reload, unfollowing the sole phone feed again hid Later, now containing two posts. Had to follow the feed again: Follow, enter URL, Follow; final submission-to-view took 550 ms. Second reproduction of FEEDER-1. Code inspection explained the hidden route: zero feeds takes precedence over saved Later posts.
- Day 3 · 6 Read / adding · Dropping the same OPML took 1,323 ms to Already following; no duplicate subscriptions were added.
- Day 3 · 6 Read · Data Contracts on Mac took 1,861 ms to its first paragraph; the phone SQLite remote-copy article took 1,217 ms including switching to Later and tapping its row.
- Day 3 · 6 Read / failure · Injected feed-close failure appeared 227 ms after leaving the note-bearing post. The source note remained saved. This check does not prove the unannotated-preview retry path of F976.
- Day 4 · 6 Read · Mac Probing DNS took 1,328 ms; the dropped Ladybird article took 1,329 ms on phone and 1,340 ms on Mac. Opening feedback was present in exercised fetch paths; no repeated blank wait was established.
- Day 5 · 6 Read · No valid measured UI completion exceeded one second. Hover still produced no AI line; no teach job/cache was recorded, so line quality and arrival latency remain untested.
- Day 5 · verification · Earlier swipe scripts could tap an already-present Undo before the swipe's delayed action; one such probe undid the newly added datasette mute. This is harness error. Restored the mute and repeated each full swipe/Undo twice, waiting for that action's own message. Read/unread and Later state restored correctly. Native finger motion remains outside this browser run.

All shorter measurements and backend intervals are retained in [Felt slow](felt-slow.md). No isolated ignored press over 100 ms or silent wait over one second was confirmed; completion time alone does not prove either.
