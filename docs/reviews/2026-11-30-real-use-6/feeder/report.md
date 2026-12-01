# Feeder — four mornings of feeds and newsletters

Used the supplied release Mac app in WebKit at 1280×800, 2× screenshots, with the real bridge and AI, moving forward through **November 30–December 3, 2026** at 08:00 Pacific. Followed a personal blog, Substack, an Atom URL, a YouTube channel and a podcast; tried a site without a feed, duplicate and tracking-tagged links; read two posts on each subsequent day and kept/finished one with a highlight and recall. Covered read marks, batch dismissal, rename, unfollow/refollow, Undo/Redo, failed reads, failed refreshes and slow reads/retries. Checked the separate phone seed with touch, then four matching subscriptions through a disclosed network relay. **Three confirmed findings** follow from [the friction log](log.md). No product files changed. Skipped native app/iCloud behavior, media playback, review sessions, full daily goals, AI-content scoring, and excluded visual issues. Julia Evans’ discovered feed was Atom rather than the requested personal-blog RSS; Substack and Changelog supplied RSS coverage. The requested ⌘K route has no Follow action; continued through the documented ⌘N route after checking two URLs. Prior reports from rounds 1–5 and relevant findings through F1049 informed the scope.

## Findings, most consequential first

### 1. The chart article loses its Sunburst illustration without warning

**S2 · Mac · reproduced 2/2: first import and Reimport.** It removes one of the four examples the post is teaching, so the learner cannot compare the chart types inside Ore.

1. From a fresh Mac page, open ⌘N and follow `https://simonwillison.net/atom/everything/`.
2. Open Feed → Recent → All. Open **datasette-charts-pie 0.1a0**, whose article URL is `https://simonwillison.net/2026/Nov/28/datasette-charts-pie/`.
3. Read the illustrated examples. Highlight the paragraph about testing new chart types to keep it.
4. Open Source actions → Reimport, wait for completion, reopen and inspect the illustrations again.
5. Compare with the original page. If the live feed has aged out, add that article URL directly to reach the same importer.

**Expected:** Pie, Donut, Sunburst and Rose all remain in the article, or a clear message identifies a missing illustration.

**Actual:** only **Pie, Donut and Rose** appear, both before and after Reimport. The original saved HTML has four `<img>` elements with those four labels. `doc.md` has three image references and no Sunburst reference, warning or placeholder. The original Sunburst image successfully loaded in the same WebKit context at **1160 px** intrinsic width. The other three saved images also loaded. This is missing content, not an image still downloading. Reimport answered successfully in **739 ms** and retained the omission.

**Evidence:** [import evidence](import-evidence.json), [reader before Reimport](d3-chart-three-images.png), [reader after Reimport](d3-chart-end.png), [original Sunburst figure](original-sunburst.png), [original article](https://simonwillison.net/2026/Nov/28/datasette-charts-pie/).

**Suspected location:** `packages/core/src/ingest/web.ts:558` passes the page to Defuddle, then accepts its Markdown at `:559–563`. The missing figure is also the page's `og:image`. That is a useful lead, **not an isolated root cause**; no importer code was executed separately or changed.

### 2. Opening dated Feed posts drops their publication dates

**S2 · Mac · reproduced on two distinct kept posts, and persisted after Reimport.** Dates are useful for deciding whether software-release material is current; Ore knows the date in Feed but loses it when the learner keeps the source.

1. From a fresh Mac page, follow Simon Willison’s feed through ⌘N.
2. Open **sqlite-utils 4.2.2** from Feed; note its date in the row. Highlight its body, Finish it and reopen it.
3. Repeat with **datasette-charts-pie 0.1a0**. Compare its original page and the saved `doc.md`.
4. Reimport the second source and inspect the metadata again.

**Expected:** a post's known publication date survives as the source's `published` field, alongside its title and author.

**Actual:** both saved sources have title, author and `captured_at`, but **no `published` field**. Their dates are also absent from the imported body. Feed records retained their publication timestamps. The originals visibly date sqlite-utils November 29 and the chart post November 28; the latter appears November 27 in Feed in Pacific time because its UTC publication time was early November 28. That local-date difference is correct and is **not** this finding. The newsletter is a control: its publication timestamp was preserved.

**Reproduction:** 2/2 Mac sources; the phone sqlite-utils preview also showed no date, but that extra observation is not a native-phone certification.

**Evidence:** [metadata comparison](import-evidence.json), [sqlite reader](d2-sqlite-reader.png), [chart reader](d3-chart-three-images.png), [phone reader](phone-post.png), [sqlite original](https://simonwillison.net/2026/Nov/29/sqlite-utils/), [chart original](https://simonwillison.net/2026/Nov/28/datasette-charts-pie/).

**Suspected location:** `packages/core/src/feeds.ts:672–677`: `openPost` finds the cached post, but forwards only feed skills to `addSource`; it does not supply the known publication timestamp. `packages/core/src/ingest/web.ts:563` takes only the extractor's date. This differs from F987's podcast-specific fallback; it is an ordinary article opened from a feed.

### 3. Feed loading and retry look idle while the read is pending

**S3 · Mac · initial load 2/2, retry 2/2.** A learner cannot tell whether Feed opened or whether Try again accepted the press. Both come from the initial/read-again path having no pending presentation; the separate refresh path does show Checking.

1. From a fresh Mac page with subscriptions, remain on Home.
2. Set the supplied hook `window.__ORE_SLOW = { feed: 3000 }` and open Feed with ⌘3.
3. Observe the screen after 150 ms and again after about 1.1 s. Repeat by leaving for Home and opening Feed again.
4. For retry, leave Feed; clear the slow hook and set `window.__ORE_FAIL = { feed: "Network unavailable (feeder test)" }`. Open Feed and wait for the error.
5. Clear the failure hook, set `{ feed: 3000 }` on `__ORE_SLOW`, and press Try again. Observe after 1.1 s. Repeat the failure/retry cycle.

**Expected:** a visible pending state during initial loading and a changed/disabled retry control while retrying. Existing data or the error can remain if the in-progress action is made clear.

**Actual:** initial loading shows only the Recent heading and a blank body. Retry leaves the old error and unchanged **Try again** button visible. Initial read took **3,175 ms** in the mock log; the repeated usable-screen endpoint took **3,451 ms**. Retry completed in **3,500 ms** and **3,491 ms**. These deliberately include a three-second injected delay. Saved subscriptions and read marks survived; the finding is missing feedback, not loss or an assertion that real networking normally takes three seconds.

**Evidence:** [initial 150 ms](d3-feed-slow-150ms.png), [initial 1.1 s](d3-feed-slow-1s.png), [repeat initial](d3-feed-slow-repeat.png), [retry](d3-feed-retry-silent.png), [retry repeat](d3-feed-retry-silent-repeat.png), [refresh with feedback](d4-refresh-working.png).

**Suspected location:** `apps/desktop/src/Feed.tsx:92–104` reads without setting pending state; `:449–458` leaves the existing error on screen or renders `null` when there is no data. Refresh separately uses `checking`.

## Known rows and candidates not promoted

- **F742 symptom, once:** the first short post's Finish ended with “prequestions changed while feedback was running” after **14,052 ms**, as background enrichment supplied prequestions. The charts post and newsletter subsequently returned feedback successfully (**14,123 ms**, **19,622 ms**). This was **1/3**, so it is an unconfirmed recurrence, not a twice-verified finding. The first failed message was read in the UI/tool output before leaving, but no screenshot was captured while it remained visible. Recall text and finished status were saved.
- **F988 did not recur in checked rows:** Nov 29 posts read Yesterday on Nov 30 and Nov 29 on Dec 1. Feed and saved timestamps agreed in Pacific time.
- **F708 behavior passed:** the newsletter dated Nov 30 at 22:03 UTC was cached but absent at 08:00 Pacific that morning; it appeared on Dec 1. No future-dated post was mislabeled as already published.
- No confirmed recurrence of another fixed row. F982's last-subscription removal was deliberately not repeated; the previous feeder already covered it.
- ⌘K offering Ask for pasted URLs is a task-entry mismatch with D107's documented ⌘N route, not promoted as a defect. No visible manual refresh or Mark all control was found on Mac; daily auto-refresh and range-selection dismissal supplied those operations. This is recorded as discoverability friction, not a speculative new feature request.
- Add's discovery had no checking label during roughly 1.3–1.8-second waits; a failed Syntax URL silently remained an ordinary link. Explicit Follow gave a useful refusal. No second confirmed discovery-failure case was pursued.

## What passed

- Five unique Mac subscriptions; duplicate and tracking-tagged Julia URLs both said Already following and created no extra subscription.
- Explicit Follow of `example.com` refused twice, retaining the input and suggesting an email-to-feed service.
- Julia's no-recent-post state was understandable; Recent and By feed listed the available newsletter, Atom, YouTube and podcast entries.
- Two posts read per later morning; three highlighted sources retained and finished; unannotated previews removed on exit.
- Mac highlight Undo/Redo, batch read Undo/reapply, rename Undo/Redo and unfollow Undo/refollow worked in the checked settled states.
- Dismissed posts stayed read across daily reloads and refollows. Kept sources left Feed, including All. Thirty-five distinct read marks remained at the end.
- Slow refresh showed Checking; failed refresh showed its reason and retained cached content. Returning to Feed after recovery refreshed it.
- Mac captures, highlights, recall, finishes and generated exercise timestamps followed the advanced page dates. Reading did not advance the review-only daily goal.
- The Substack import kept its title, Ethan Mollick attribution, publication timestamp, six Markdown headings, eight saved pictures and the final paragraph. No fenced code existed in that post; code-heavy fidelity was not established by these selected articles.
- Phone, with relay: four matching subscriptions, Recent/By feed/Later, readable date labels, one unkept preview, read marking on open, Later via a simulated hold menu, and its Undo worked without AI.

## Day-one follow results

| Link / category | What Feed showed that morning | Discovery / Follow |
|---|---|---:|
| `https://jvns.ca/` — personal blog | No posts in the last two weeks; discovered `/atom.xml` | 1,315 / 802 ms |
| `https://www.oneusefulthing.org/` — Substack | No visible post yet; the cached Nov 30 afternoon post appeared the next morning | 1,296 / 1,299 ms |
| `https://simonwillison.net/atom/everything/` — Atom | Recent entries from Nov 18–29, beginning with Lenny's Podcast and sqlite-utils; Nov 30 Week Progress waited for its date | Discovery timing invalid due to a harness locator; Follow 829 ms |
| `https://www.youtube.com/@Computerphile` — channel | Java4Shell Exploit, Nov 24 | 1,292 / 1,299 ms |
| `https://changelog.com/podcast/feed` — podcast RSS | Warp bets on the software factory; A seminal moment in computing; Orbin' with Amp | 1,806 / 1,809 ms |
| `https://example.com/` — no feed | No subscription; clear refusal and next step in explicit Follow | 1,318 / 1,297 ms for the two refusals |

The rejected `https://syntax.fm/rss` attempt preceded the successful podcast URL. Follow's advertised post counts describe the feed payload, not the two-week list: for example Changelog said 1,022 posts, while three qualified for Feed. No claim is made that all 1,022 should be visible.

## Saved-file reconciliation

Compact read-only snapshots: [day 1](d1-audit.json), [day 2](d2-audit.json), [day 3](d3-audit.json), [day 4](d4-audit.json). Counts of annotation log lines in those snapshots are **history entries**, not live-highlight counts. `audit.cjs` reads only the supplied Mac scratch library. Phone changes were checked from IndexedDB in [phone-audit.json](phone-audit.json), not its unchanged on-disk seed.

| Day | Sources retained, total | Exercise files | Distinct feed read marks | Kept that day |
|---|---:|---:|---:|---|
| Nov 30 | 6 | 8 | 0 | Setup only |
| Dec 1 | 7 | 14 | 35 | sqlite-utils 4.2.2 |
| Dec 2 | 8 | 21 | 35 | datasette-charts-pie 0.1a0 |
| Dec 3 | 9 | 27 | 35 | The Organizational AI Gap |

All three new sources end in `status: done`, with recall text and highlights retained. New exercise files carry Codex provenance and the simulated capture days. There are **12 pre-existing review rows and 2 pre-existing session receipts throughout**, unchanged; no rating or review ending was produced by this feeder journey. Consequently no FSRS due transition, new-exercise daily limit, review ending count or bonus lap is certified. The saved existing due dates stayed unchanged. Home remained **0 of 10 min** after the reading-only mornings.

Final Mac cache: Julia 0 recent posts; One Useful Thing 1; Simon 29; Computerphile 1; Changelog 2. The earlier Simon 30 and Changelog 3 became 29 and 2 as November 18 material passed out of the rolling window. There were no genuinely new live arrivals on days 3–4 in the fetched feeds, so “nothing new missed” is supported by the first rollover and the observed cache, not a fabricated stream of later posts. After day-two batch dismissal, later mornings required All to choose further reading; no unread pile needed another batch dismissal.

## Where the minutes went

Reading and inspection time were not continuously timed. These are measured action intervals and activity counts, **not invented full-session totals**. Adding includes discovery plus following; waiting overlaps adding/reading. AI durations are backend durations. Do not sum the columns.

| Day | Review | Reading | Adding / following | Waiting observed | Lost / detour |
|---|---|---|---|---|---|
| 1 | 0 | Setup; none | 18.580 s measured | Discovery 1.292–1.806 s; follows 0.802–1.809 s | Two ⌘K URL attempts, switch to ⌘N; failed Syntax URL replaced by Changelog; untimed |
| 2 | 0 | Two posts, one kept; untimed | 3.111 s refollow path | Open 1.391 s; recall 14.052 s then failure | Feedback lost to prequestion change; original-date check required |
| 3 | 0 | Two posts, one kept; untimed | 3.139 s refollow path | Opens 1.891/1.932 s; feedback 14.123 s; delayed load/retries 3.451/3.500/3.491 s | Missing image and date; successful reimport still omits image; blank waits |
| 4 | 0 | Two Mac posts, one kept; one phone preview; untimed | 5.751 s recorded Mac follow checks; phone follows listed in ledger | Slow feed read+refresh 7.026 s; newsletter open 1.843 s; feedback 19.622 s | Phone network relay required; YouTube unavailable there; harness waits excluded from learner loss |

## Felt slow

[Every measured UI interval and captured bridge interval, slowest first](felt-slow.md). Longest captured jobs were background enrichments at **67.348 s, 39.823 s and 34.153 s**; those were not blocking reading. Longest explicit reading feedback was **19.622 s**, with a waiting label. The clearest repeated unanswered state was Feed's roughly **3.5-second** slow-load/retry path above. A 41 ms second-post timing read the previous document, and a 49 ms phone retry reused an existing error; both are explicitly invalid and excluded from conclusions.

## Phone and run limits

The phone seed had no follows; it is an independent copy, not live Mac sync. The supplied no-Tauri browser could not fetch Simon directly. After recording that limitation, a Playwright route fetched the requested public responses and added only an `Access-Control-Allow-Origin` header. No feed/post bodies or library state were fabricated. This enabled Simon, Julia, the newsletter and podcast. YouTube still reported it could not be reached, so its phone feed was not validated. This is not reported as a production iPhone bug. The Later menu used synthetic touch-hold events; navigation and choices used `page.tap()`. Native gesture physics, keyboard and sync remain outside this result.

One context existed at a time: the Mac context was closed before creating the phone context. At most two pages were open; the second was a short original-article comparison and was closed. Owned contexts/pages and the WebKit client connection were closed; the interactive driver was then stopped. Supplied browser and servers were not started/stopped. All direct writes stayed inside `codex-out/feeder`; no live library, installed app, other tester folder, product code, Git commit or push was touched. Non-screenshot output remains below 200 KB.
