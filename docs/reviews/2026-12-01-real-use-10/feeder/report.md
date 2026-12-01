# Feeder — five Feed mornings, December 1–5, 2026

Used the supplied release Mac and iPhone builds in shared WebKit across five forward-only dates on each device. Covered blog/Atom follows, newsletter RSS, a YouTube feed, a four-entry OPML import with a duplicate, Recent/By feed/Later, reading and keeping posts, batch Later, mute words, read/unread, unfollow/refollow, Undo/Redo, failed writes and refresh recovery, real Mac AI teaching hints, and one AI-checked Fact review. **One new S2 finding**, discovered in the saved-file reconciliation and confirmed twice. This was a compressed Feed journey, not five complete 10–60-minute study sessions. Skipped native iOS/networking, real sync between the independent libraries, playback, diagrams (none encountered), full daily review goals, bonus laps, missed-day scheduling and a complete 100 ms first-feedback audit. Reviewed the prior rounds' coverage and relevant known rows; no product file was changed. [Friction log](log.md) · [timings](felt-slow.md).

## Findings

### 1. Canceling a fresh highlight still saves the Feed post

**S2 · Mac · 2/2 isolated confirmations, plus the original day-four occurrence.** A casual text selection followed by Escape leaves an unwanted source in the library, removes it from the ordinary Feed, and starts AI preparation. The learner must clean up something they canceled.

1. From a fresh Mac page, open Feed and follow `https://jvns.ca/` if necessary. A new follow includes five older posts.
2. Open an unkept article. Confirm its reader says **Not saved**. The two confirmation articles were **Some more things about Django I've been enjoying** and **Moving away from Tailwind, and learning to structure my CSS**.
3. Select a paragraph. Leave the new highlight popup untouched: do not type a note or choose a highlight type.
4. Press **Escape** to cancel that selection/highlight.
5. Leave the reader, then open **All sources**. The article is there despite the canceled highlight.
6. Repeat on the other unkept article. Saved files confirm neither has a source note or any active highlight.

**Actual:** Escape removes the new highlight, but the reader keeps **Finish** instead of returning to **Not saved** and shows **Writing prequestions…**. Both articles remain normal sources after leaving. Each annotation log ends with `status: deleted`; neither source has `notes.md`; neither `doc.md` has the `preview` field. The same state was found for the SQLite essay from day four. No loss of an existing saved note was observed, and no generated exercise is claimed from these confirmation articles.

**Expected:** canceling the only tentative selection should leave the post an unsaved preview. Leaving it with no retained work should drop the preview, as D107 says. D15's Escape behavior is explicit in the reader: “Esc cancels … Enter or a click keeps it.”

**Evidence:** [confirmation script](check-cancel.cjs), [saved-file evidence](cancel-evidence.json), [first selection](cancel-1-selected.png), [first after Escape](cancel-1-escaped.png), [first unwanted source](cancel-1-saved-source.png), [second after Escape](cancel-2-escaped.png), [second unwanted source](cancel-2-saved-source.png). The script uses a browser Range and mouseup event to make the text selection; cancellation and navigation use normal UI keys/clicks. It never writes library files directly.

**Suspected cause, supported by inspection:** `apps/desktop/src/Reader.tsx:2432` saves a highlight immediately, while `:3076` cancels it with `remove(false)`. `packages/cli/src/cmd-items.ts:329` promotes the preview on that first highlight; `:69–72` starts enrichment. `packages/core/src/items.ts:399–405` removes `preview` permanently, and `packages/core/src/feeds.ts:703` consequently returns `source` on close without checking whether any work remains.

**Suggested fix:** keep a fresh mouse selection tentative until Enter/click-away commits it, then promote the Feed preview and start enrichment. Alternatively, cancellation must also reverse that promotion when no other retained work exists, without touching a source that was already saved.

## UX misses

- **Keeping one or several posts requires annotation.** I looked in post and multi-selection menus for Keep; the available route was a note/highlight per article. This matches D107, so it is a product choice rather than a second bug. Consider an explicit **Keep as source** action for one post and a selection if saving material before annotating it is wanted. A batch Later action already works.
- **The Mac's refresh route is hard to find.** After the injected whole-refresh error, cached posts stayed visible and the error was stated, but I found no refresh control in the normal Feed/view menu. Leaving and reopening Feed recovered because its cache was stale. I read `Feed.tsx:149` to establish the half-hour automatic check; the screen did not explain it. Consider **Check for new posts** in the view menu, with a retry action on a failed refresh. The phone has pull-to-refresh, and an individual failed feed has Try again.
- **The empty Feed explains only one of two save gestures.** Both devices say only what you highlight is saved, but writing a source note also keeps the post. Change the existing sentence to “Highlight or write a note to keep a post.” No extra standing explanation is needed.

## Known rows seen again

No confirmed recurrence of a fixed row. F982's last-feed Later obstruction did **not** recur on the phone. F1050's command-palette Follow route worked; F1051's quiet-blog backfill worked; F1056's Feed publication dates survived on both devices. F988's date labels agreed with local dates in the sampled posts. The Mac's deliberately delayed Feed retry recovered in 1,326 ms with the current waiting behavior; no new F1057 claim is made. The unchanged specified open rows were not reported.

## Saved-file and day checks

The libraries are independent: these results establish each device's local saved state and comparable imports, **not cross-device sync**. Mac files were read from the assigned scratch library. Phone writes were read from its IndexedDB `ore-phone/files`; its on-disk library is only the seed.

| Day | Mac sources, including six seeded | Mac action/state | Phone sources, including six seeded | Phone action/state |
|---|---:|---|---:|---|
| 1, Dec 1 | 7 | Five subscriptions; sqlite-utils kept by note; Week Progress on Later | 7 | Simon followed; same sqlite-utils note; Week Progress on Later |
| 2, Dec 2 | 8 | Week Progress kept; Quoting muted, undone and redone; one review | 8 | Week Progress kept; Quoting muted |
| 3, Dec 3 | 9 | Newsletter kept; two-post Later Undo/Redo; Simon unfollow Undo | 8 | Illustration article on Later; last feed unfollowed, Later accessible; Simon followed again |
| 4, Dec 4 | 10 | Julia unfollow/refollow; read mark Undo; SQLite essay selected then Escape; source unexpectedly retained | 9 | Julia, newsletter and YouTube RSS followed; newsletter kept |
| 5, Dec 5 | 12 | Read/unread; two failed mark-read writes rolled back; feed retry; two additional canceled-selection confirmations retained sources | 10 | Failed Julia fetch and retry; read Undo; SQLite essay kept by note; pull-to-refresh |

Three ordinary posts were kept by the same note text on both devices: sqlite-utils, Week Progress and the newsletter. The fourth shared article, the SQLite essay, has the same title/date but different intentional interactions: the Mac canceled its highlight and unexpectedly retained the source; the phone saved a note. [Four-source comparison](parity.json) was captured before the two final Mac-only confirmations. The new source ids differ, as expected. The Mac has five subscriptions; the phone has four, without Changelog. OPML names differ intentionally from native feed titles. Muted/read/Later states differ where the journeys took different actions; no unexplained state mismatch was found.

The Mac cache checked dates advanced through all five days. Simon's cached posts declined from 30 on day two to 29, 26 and 24 as older posts aged out; the other four feeds retained five backfill posts each. The live responses offered no genuinely new publication after November 30 during this compressed run, so later-day new-arrival delivery was not demonstrated. The phone's offline restart loses ordinary cached posts by design (D387); Later is retained. That is why the deliberately failed Julia refresh initially had no cached posts to show.

The single new review is `01M8RHE3B4V77SQ20088G1P13Q`, rated **Good** by the learner at **2026-12-02T16:02:55.493Z** with `elapsed_ms: 109015`, Codex `grade@4` provenance, and next due **2026-12-08T16:02:55.493Z**. The session receipt records one review, one kept memory and five days of memory; the settled end screen shows **1 min**, one memory and **+5**, consistent with whole-minute display. Reading-only days did not produce rating records. No new-exercise-limit or phone review claim is made. [Day-two audit](day2-audit.json) · [end screen](d2-review-end-settled.png).

Audits: Mac [day one](audit.jsonl), [day two](day2-audit.json), [day three](day3-audit.json), [day four](day4-audit.json), [day five](day5-audit.json); phone [day one](phone-day1-audit.json), [day two](phone-day2-audit.json), [day three](phone-day3-audit.json), [day four](phone-day4-audit.json), [day five](phone-day5-audit.json). The phone day-two snapshot was taken just after the day-three reload, before its first mutation; saved timestamps establish the day-two writes. The final Mac day-five audit includes both confirmation articles.

## What passed

- Mac command-palette Follow and OPML import: three new feeds, one already-followed entry, no duplicate subscription.
- RSS newsletter, Atom blog, YouTube feed and podcast feed arrived on Mac; phone followed Atom, newsletter RSS and the direct YouTube feed through the disclosed relay.
- Quiet-blog backfill, Recent/By feed/Later and sampled local-day labels worked.
- Three source notes on each device survived later-day reloads with matching wording, titles and publication dates.
- Looking up an already-kept article URL on Mac opened the existing source and note instead of creating another source.
- Mac batch Later, Undo and Redo; mute Undo/Redo; read Undo; read/unread; unfollow Undo and explicit refollow worked in the checked states.
- Phone last-feed unfollow preserved access to Later; refollow preserved it.
- Two injected Mac mark-read failures exposed the reason and left the post unread; no failed mark was written to the read log.
- Failed refreshes exposed an error; Mac retained cached content, and phone's named-feed Try again recovered.
- Phone pull-to-refresh showed Checking; no AI teaching hint was expected there.
- Real Mac teaching hints appeared without reopening Feed; the SQLite hint was relevant and did not claim to have read more than its supplied summary.
- Real Fact grading took 11,104 ms, showed Reading your answer, suggested Good, and recorded the learner's chosen Good on the correct moved date.

## Where the minutes went

Reading, thinking, inspection gaps and cleanup were not continuously timed. These are action intervals and saved review time, **not invented full-session totals**. Waiting overlaps the other columns. The timing ledger omits failed locator waits, which are automation mistakes, not learner waits.

| Day | Review | Reading | Adding/following | Waiting | Lost/detour |
|---|---|---|---|---|---|
| 1 | 0 | One short post on each device; open 0.814 / 0.859 s | OPML 1.308 s; phone follow 1.358 s | Those measured actions; initial public-feed refusal untimed | Save route required a note; phone harness required a network relay |
| 2 | 1:49.015 Mac; none phone | Week Progress on each; open 0.832 / 0.824 s | None | AI grade 11.104 s, inside the review time; phone reload 0.695 s | First Check needed confidence selected; extra press, not a grading failure |
| 3 | 0 | Newsletter on Mac, open 1.316 s | Phone refollow 0.648 s | Mac cached Feed usable in 0.198 s; refresh still running | Mac refresh recovery required leaving/reopening; untimed discovery |
| 4 | 0 | SQLite essay Mac 0.818 s; newsletter phone 0.867 s | Mac refollow 0.837 s; phone successful follows 2.632 s total | Those actions | First canceled highlight nevertheless saved a source; phone channel URL needed its direct feed URL |
| 5 | 0 | SQLite essay phone 0.226 s; two Mac confirmation previews listed in timing ledger | Two unwanted Mac sources from cancellation | Mac delayed retry 1.326 s (1.2 s injected); phone retry 0.304 s | Three unwanted sources across days 4–5 require cleanup; no saved user writing lost |

## Felt slow

[Every retained measured interval, slowest first](felt-slow.md). The longest observed blocking operation was **11.104 s** for a real AI grade with visible feedback. Ordinary measured Feed opens were 0.196–1.316 s; following/importing generally took 0.327–1.358 s in the retained measurements. The 1.326 s retry includes an intentional 1.2 s delay. The 44 ms palette measurement is acknowledgment only, not completed following; the 198 ms refresh-recovery measurement is cached rows ready, not network completion.

No twice-confirmed invisible wait over one second was isolated. This run did not continuously measure first paint after every action, so it cannot certify the requested 100 ms acknowledgment threshold everywhere.

## Execution limits and cleanup

One owned context at a time; at most one owned page at a time. Mac setup initially used touch-capable context options, then switched to a proper desktop context before hover/keyboard evaluation. The phone retained one page across all five days. An extra Mac-only confirmation context stayed on day five at 08:30, moving time forward. All owned contexts/client connections were closed; supplied servers/browser stayed running.

The phone browser refused direct public requests because of CORS. Its relay fetched the requested HTTP responses unchanged and added only the CORS header; no feed contents or library state were fabricated. The YouTube channel homepage still failed, but its official feed URL followed. Phone navigation/choices used touch taps; long-press menus used a contextmenu event, and pull used synthetic touch events. Native gesture physics and networking are not certified.

Checkout: `668961f3578d966bb499935eaf9c3b9f494be356`. All direct writes are inside `codex-out/feeder/`; library writes went through the app. No source edits, commits, pushes, installed-app changes, live-library access or other testers' resources were made. The three unintended saved sources were left in the assigned scratch library as evidence.
