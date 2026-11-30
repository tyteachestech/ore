# Feeder — five mornings in the Feed

Used the supplied Mac release page and iPhone build in shared WebKit across **November 30–December 4, 2026**, with one owned context, two continuing pages, 1280×800 / 390×844 viewports and 2× screenshots. Covered a 15-entry OPML import, Recent/By feed/Later, selections and Undo, muted words, follow/unfollow, ten kept sources across the independent libraries, unannotated previews, phone swipes/pulls, one Fact review and injected fetch/close failures. **One confirmed S2 finding:** unfollowing the last phone feed makes saved Later posts inaccessible. Read runs 7/8 and F930–F979; avoided their long-book/tutor/quiz coverage and the specified open issues. AI teach lines and real Mac day rollover could not be assessed because the supplied bridge did not exhibit the promised configuration. Native iOS, iCloud sync, media playback, full articles/books, full daily review goals, missed-day scheduling and visual taste were not assessed. No product files were edited.

[Main friction log](log.md) · [live journey notes](journey-log.md) · [file audit](audit.json) · [all timings](felt-slow.md)

## Findings

### FEEDER-1 — Unfollowing the last feed hides posts deliberately saved for Later

**S2 · iPhone · reproduced 2/2, on days 2 and 3, with a reload before the second.** No post data was deleted; access was lost until a subscription was restored. This cost the most learner effort across the mornings: stopping a noisy subscription also blocked the separate reading choices I wanted to keep.

1. From a fresh phone page with no subscriptions, open the drawer → Feed → Follow.
2. Follow `https://simonwillison.net/atom/everything/` (or another feed with posts).
3. Swipe a post fully left, or long-press → Read later. Open the view selector → Later and verify it is there.
4. Long-press a post from that sole feed and choose **Unfollow Simon Willison’s Weblog**.
5. Try to reach Later. Repeat after restoring/following the feed and reloading the page.

**Expected:** Later remains available and lists the posts personally selected, even with no followed feeds. D385 explicitly preserves Later posts after unfollowing; D387 carries that model to the phone.

**Actual:** Feed becomes the first-use Follow screen. The view button disappears, so there is no route to Later. On day 2 it hid **sqlite-utils 4.2.2**; on day 3 it hid that post and **sqlite3_rsync: Database Remote-Copy Tool For SQLite**. The phone's saved `feeds.yaml` contains `feeds: []`, while its Later log still contains one and two active marks respectively. Undo restored access on day 2. Following the same URL again restored both posts on day 3; the final submission took **550 ms**, in addition to opening Follow and re-entering the URL. With another feed still followed, unfollowing Cloudflare on day 5 left its Later post accessible, which isolates the zero-subscription condition.

**Screenshots:** [day 2 hidden Later](d2-phone-lastfeed-unfollow.png), [day 2 restored](d2-phone-later-restored.png), [day 3 posts before](d3-phone-later-before.png), [day 3 hidden Later](d3-phone-lastfeed-unfollow.png), [day 3 following restores both](d3-phone-refollow-restores-later.png), [day 5 other-feed control](d5-phone-later-unfollowed.png).

**Saved evidence:** `later_unfollow_evidence` in [audit.json](audit.json), [day 2 phone files](d2-unfollow-phone-files.json), [day 3 phone files](d3-unfollow-phone-files.json).

**Suspected code:** `apps/desktop/src/phone/Feed.tsx:251` renders the view selector only when `feeds.length` is nonzero; `:260` chooses the no-feeds empty state before `:267` can render Later. `packages/core/src/feeds.ts:643` independently appends stored Later posts, so storage already preserves them. The Mac has a similar no-feeds body branch, but this run did **not** remove all twelve Mac subscriptions; no Mac reproduction is claimed.

## Known rows seen again

No confirmed recurrence of a fixed row. **F976 was only partially exercised:** an injected `feed close` failure reported its reason and the note survived. The note already kept its source, so this is not a full regression check of retrying a failed unannotated-preview close. Specified open visual issues were not promoted into findings.

## What passed

- OPML: **12 unique public feeds**, plus one duplicate, one dead URL and one HTML non-feed, in [feeds.opml](feeds.opml). Blogs, the Latent Space newsletter, Computerphile, 3Blue1Brown and the Changelog podcast were included. Cmd-O imported; drop and Cmd-N reimported without duplicates. The two invalid entries were named in the result. Batch import Undo was not exercised.
- Recent and By feed both listed posts; Mac imported names/order and phone's native feed titles were preserved. A followed feed with no recent posts remained visible in By feed.
- Mac selected two posts with Command-click and moved both using Shift-Command-L; Undo/Redo restored/reapplied the selection's Later state.
- A Later post survived five visits and became a source when highlighted; keeping it cleared its Later mark on both devices.
- Muting `deals` in Ars and `WAF` in Cloudflare hid matching ordinary posts. The deliberately Later-marked WAF post remained. Unfollow Undo restored Cloudflare's mute list.
- Phone Follow by URL worked through the network relay; drawer → Feed was usable every day. The day-1 annotation note survived all reloads.
- Phone partial gestures returned without committing. Final full right-swipe/Undo and left-swipe/Undo each passed **2/2** with the correct toast awaited; [read state evidence](swipe-verification.jsonl). Early probes with ambiguous toast timing are excluded from this claim.
- Phone pull-to-refresh fetched both followed URLs without opening Search; [network evidence](d5-pull-network.json). Earlier daily pulls were exercised but not individually instrumented to network completion.
- Five Mac sources and five phone sources were kept through reading/highlighting or a source note. Unannotated previews were removed; kept text/annotations remained after later reloads.
- Injected Feed read failure exposed the reason and Try again; retry restored rows. Injected close failure exposed its reason and preserved the saved source note.
- The one review's explicit **Good** rating, answer, confidence, 27,664 ms and next due date agree between its request and saved review. The settled ending's **1 memory kept / +5 days** agrees with its session receipt.

## Daily file checks and setup limits

[Audit script](audit.py) reads only captured files. [audit.json](audit.json) contains source identities, subscription/mute state, active Later marks, the rating and session receipts. The phone's writes were read from IndexedDB; its on-disk seed is not where browser changes are saved. The two supplied libraries are independent, so no cross-device transfer is expected here. Real iCloud sync remains untested.

| Morning | Mac sources, total | Phone sources added in this run, cumulative | Active Later: Mac / phone | Kept that morning |
|---|---:|---:|---|---|
| 1 · Nov 30 | 7 | 1 | 1 / 1 | Illustrations article on both |
| 2 · Dec 1 | 8 | 2 | 1 / 2 | Search for Agents on Mac; Three LLM inflection points on phone |
| 3 · Dec 2 | 9 | 3 | 1 / 1 | Data Contracts note on Mac; SQLite remote-copy highlight on phone |
| 4 · Dec 3 | 10 | 4 | 2 / 2 | Probing DNS on both |
| 5 · Dec 4 | 11 | 5 | 1 / 1 | sqlite-utils on both |

Both seeds began with six sources. The Mac retained **eight exercise files throughout**; no new AI exercises were generated. The final remaining Later post is Cloudflare's ruby2shell post. The first phone highlight's note and Mac Data Contracts note are present verbatim in saved files. Datasette mute persisted day 1→2, was lost by a disclosed tester Undo after day-3 refollowing, and was restored in the final verification; that intermediate state is not reported as app data loss.

**Mac clock limit:** only `page.clock.setSystemTime` was used, moving forward each day. The review request carried `now: 1796140899880` (December 1), but the bridge saved it at `2026-11-30T15:15:38.106Z`; source and feed writes likewise used November 30. Its next due is `2026-12-06T15:15:38.106Z`, consistent with that saved rating. Therefore this run cannot establish Mac daily resets, future due admission, a new-exercise limit, missed-day behavior or correct moved-day goal accounting. Phone saved timestamps did advance with the page. No further Mac reviews were made after this discrepancy was established. It is reported as a supplied-runner limitation, **not a recurrence of F739**.

**AI limit:** zero Feed responses advertised `teaching`; no `feed-teach` log/cache appeared; hover produced no line, and the reader's attempted prequestions returned no usable AI reply. The promised real/background AI behavior was unavailable. The runner was asked to enable its existing bridge flags; no service was restarted. Teach-line usefulness, accuracy and arrival time, and real Explain/tutor quality, remain untested. Absence of lines is not a product finding under D384's no-AI rule.

**Phone network limit:** the provided no-Tauri shim left public requests subject to browser CORS. After the first refusal, Playwright relayed unchanged external HTTP responses with a CORS header. No feed bodies or app state were fabricated. Swipes and holds used synthetic touch events, as the repository's WebKit harness does; taps and double taps used Playwright touch input. Both pages shared one touch/mobile-capable context to honor the one-context limit; the Mac retained its desktop build and viewport. Native keyboard, browser chrome and iPhone scrolling/gesture physics are not certified.

## Where the minutes went

Reading and choosing were not continuously timed. The table gives measured endpoints and activity counts, **not invented human-session totals**. Waiting overlaps adding/reading; do not sum the columns. Automation inspection time is excluded. Review credit is `sum(min(elapsed_ms, 180000))` from saved ratings, as `packages/core/src/study.ts:145` counts it; source reading does not count.

| Day | Review credit added during visit | Reading | Adding/following, measured | Reliable UI completions over 1 s | Lost / detour |
|---|---|---|---|---|---|
| 1 | 0 | Illustrations + discarded short posts; untimed | OPML backend 1.227 s; phone follow 0.843 s | 1.528 s | CORS workaround; AI unavailable; duration not measured |
| 2 | 0:27.664, saved on Nov 30 | Search for Agents / inflection points / quote; untimed | Later selections; no timed new follow | 1.327 s | One Later post hidden after last unfollow; Undo needed |
| 3 | 0 | Data Contracts / SQLite remote copy / quote; untimed | OPML reimport 1.323 s; recovery follow 0.550 s | 4.401 s | Two Later posts hidden; re-entered feed URL; failed-close check |
| 4 | 0 | DNS + Ladybird; untimed | Cloudflare follow 0.650 s; OPML 0.849 s | 3.997 s | No new confirmed app detour |
| 5 | 0 | SQLite release + Select Styling; untimed | No new subscription | 0.000 s | Corrected/repeated ambiguous automation Undo probes; excluded from learner loss |

## Felt slow

The slowest valid measured UI endpoint was **Data Contracts opening in 1,861 ms**. No repeated blank wait over one second or unanswered press over 100 ms was isolated. Opening/completion time does not establish the timing of first visible feedback. AI waits could not be measured.

Every recorded UI interval follows, slowest first. Gesture totals include deliberate finger travel. Invalid endpoints remain labeled rather than being silently treated as app latency. [Full ledger](felt-slow.md) also lists **all bridge measurements**, separately because they overlap the UI measurements.

| Day | Action | ms | Qualification |
|---|---|---:|---|
| 3 | D3 Mac open Data Contracts | 1,861 | action to named endpoint |
| 2 | D2 Mac read Search for Agents | 1,802 | DOM ready while source pane was hidden; not usable-screen latency |
| 1 | Phone launch | 1,793 | includes a deliberate 1,500 ms wait for a nonexistent selector; not launch latency |
| 1 | Phone open illustrations article | 1,528 | action to named endpoint |
| 1 | Mac open sqlite blog post | 1,361 | DOM ready while source pane was hidden; not usable-screen latency |
| 4 | D4 Mac read and drop Ladybird | 1,340 | action to named endpoint |
| 4 | D4 phone read and drop Ladybird | 1,329 | action to named endpoint |
| 4 | D4 Mac open Probing DNS | 1,328 | action to named endpoint |
| 2 | D2 phone open Three LLM inflection points | 1,327 | action to named endpoint |
| 3 | D3 OPML duplicate reimport via drop | 1,323 | action to named endpoint |
| 3 | D3 phone read SQLite remote copy from Later | 1,217 | action to named endpoint |
| 4 | D4 phone open Probing DNS | 989 | action to named endpoint |
| 1 | Phone full left gesture to Later | 940 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 3 | D3 phone open and drop a quote | 862 | action to named endpoint |
| 1 | Phone right swipe read and Undo | 851 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 4 | D4 OPML Cmd-N already-following result | 849 | action to named endpoint |
| 5 | D5 Mac read and drop Select Styling | 845 | action to named endpoint |
| 1 | Phone follow Simon with network relay | 843 | action to named endpoint |
| 2 | D2 phone reload Feed | 831 | action to named endpoint |
| 5 | D5 phone read and drop Select Styling | 830 | action to named endpoint |
| 2 | D2 phone dropped quote | 828 | action to named endpoint |
| 1 | Phone open quote for a quick read | 827 | action to named endpoint |
| 5 | D5 Mac open sqlite-utils from Later | 823 | action to named endpoint |
| 5 | D5 phone open sqlite-utils from Later | 812 | action to named endpoint |
| 5 | D5 verified right swipe 1 | 759 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 5 | D5 verified right swipe 1 | 746 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 3 | D3 phone reload Feed | 742 | action to named endpoint |
| 3 | D3 phone read swipe and Undo | 738 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 5 | D5 verified right swipe 2 | 737 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 5 | D5 verified right swipe 1 | 731 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 5 | D5 verified left swipe 1 | 731 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 5 | D5 verified left swipe 2 | 725 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 4 | D4 phone follow Cloudflare | 650 | action to named endpoint |
| 3 | D3 phone refollow to recover Later | 550 | action to named endpoint |
| 1 | Phone partial left gesture | 539 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 3 | D3 phone partial right gesture | 499 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 5 | D5 phone pull refresh | 491 | gesture includes deliberate finger travel and/or Undo; not first-feedback latency |
| 5 | D5 Mac Home reload | 339 | action to named endpoint |
| 1 | Mac launch to Start review | 326 | action to named endpoint |
| 2 | D2 Mac reload Home | 325 | action to named endpoint |
| 2 | D2 rate Good | 297 | action to named endpoint |
| 3 | D3 failed keep/close error on leave | 227 | action to named endpoint |
| 4 | D4 Mac Feed ready | 216 | action to named endpoint |
| 1 | Mac highlight in preview | 205 | action to named endpoint |
| 2 | D2 retry Feed fetch | 187 | action to named endpoint |
| 2 | D2 Fact check feedback | 46 | action to named endpoint |
| 2 | D2 start short review | 30 | dialog appeared; not first exercise ready |
| 1 | Mac two posts Later | 26 | action to named endpoint |
| 2 | D2 failed Feed fetch to visible error | 15 | action to named endpoint |


## Boundaries and cleanup

Checkout: `79e5e1fec2ea11836a933e61a653fcb782b8cdd6`. Only `codex-out/feeder/` was written directly. Library changes went through the app. No repository source, findings registry, tests, builds, Git commit, installed application, live library, other tester folder or service was changed. The owned context and both pages were closed, and the driver exited; the supplied browser and servers remain running.

Scripts preserve the staged journey and interactive helper; they are not a one-command replay against a fresh seed. Reproduction steps above and saved snapshots are the finding's replay specification. The raw harness-errors log includes wrong selectors, premature readiness assumptions, the unsupported Touch constructor, a truncated terminal input and an attempt to inspect a row after Mark read correctly removed it from Unread; none is a product finding.
