# Pocket4 — five phone days, round 18

Used one retained iPhone page in the supplied WebKit at 390×844, dark, 2× screenshots, over December 1–5, 2026. Completed 12 effective ratings, including a manually marked Explain, Later, missed exercises and rating Undo/Redo. Imported an original Markdown file, attempted a public link, imported a controlled link, followed an original controlled feed, used Feed Later and Keep, highlighted and edited notes, finished a source, moved Learning up/down and between collections, and recovered an injected failed note save through reload. **No new twice-reproduced functional bug; one new UX miss.** These were compressed learning visits, not five ten-minute study sessions. No Mac page or AI was used. Native keyboard, native selection handles, swipe/shake undo, iCloud sync, large-backlog/bonus-goal boundaries and a meaningfully overflowing ending were not certified. No diagram was encountered; the phone's Add a block menu offered no diagram. [Friction log](log.md), [measurements](felt-slow.md), [saved-data reconciliation](reconciliation.json).

## Findings

**None confirmed.** No new S1/S2/S3 functional defect met the twice-reproduced standard. The misleading Feed message below is a UX miss: saved content remains intact and accessible in Sources.

## UX misses

### Saved Feed posts disappear from “All,” with an incorrect explanation

**iPhone · observed on two days, 2/2; a third visit confirmed it.** After saving the three recent posts, Feed → Recent · All said **“No posts in the last two weeks.”** All three were dated December 2, and the observations were December 4 and 5. I expected All to help me find something I had just read. Instead I had to know that saving moves it out of every ordinary Feed view and into Sources. The empty state names age as the cause and supplies no route to the saved reading.

1. From a fresh phone page, follow a feed with three recent posts. This run used the original RSS/HTML responses in [feed.cjs](feed.cjs), at `https://pocket4.example/feed.xml`.
2. Keep post 2 via Read later → Later → open → Keep as source. Add post 3's URL through Add a source. Highlight and note post 1, then go Back.
3. In Feed's view sheet choose Recent and All. Observe the empty-state wording.
4. Reload on the next day, reopen Feed, and then open Sources. The same message is shown, while all three posts are in Sources.

**Evidence:** [first empty Feed](d4-feed-all-empty.png), [next-day repeat](d5-feed-all-empty-repeat.png), [saved posts in Sources](d5-saved-feed-posts-in-sources.png), [third visit](d5-feed-third.png). Each visit to Sources takes two navigation taps. No recovery duration was measured.

**Expected/change:** when recent posts were kept as sources, say “Saved posts are in Sources” and provide a Sources action, or use an accurate neutral empty state such as “No more posts here.” Preserve the deliberate separation between Feed previews and saved sources. Suspected wording: `apps/desktop/src/phone/Feed.tsx:281–289`; the deliberate removal of kept URLs happens in `packages/core/src/feeds.ts:640–662`. The Mac has similar wording at `apps/desktop/src/Feed.tsx:489`, but its behavior was not tested here.

### Existing phone limitations still cost extra steps

- **Review Later:** two taps through Exercise actions; no visible Undo. I had to rely on the earlier report/code explanation of native shake/three-finger undo. This is the known **F161** design and the browser cannot certify its native route; no new row requested. A one-time gesture cue would explain recovery.
- **Equivalent Fact wording:** “Difficulty and stability” for “Stability and difficulty” received “Not a match. One more try.” I used Show answer and chose my rating. This was one observation, in the known no-AI matching boundary discussed in **F1106**, not a new twice-reproduced bug. Wording that distinguishes inability to verify from a wrong answer would reduce needless doubt.
- **Ask:** absent from phone Review, as intended while AI runs on the Mac. This prevents the requested long-wait-message retest; no claim that the fix failed.

## Round 17 retests and known rows

- **Notification versus Done, #669:** Done was hit-testable and a normal touch tap left the ending with Rating/Undo still showing: **two compact no-kept endings** on Days 3 and 5; **three full-results endings** on Days 1, 2 and 5. Evidence: [Day 1](d1-ending-notification.png), [Day 2](d2-long-ending-toast.png), [compact first](d3-short-ending-toast.png), [compact repeat](d5-short-ending-toast.png), [full repeat](d5-full-end-toast.png). Done's sampled top was approximately 666–762 pt; its center hit Done, not the toast. Some toast screenshots catch the entrance animation; settled Day 2 and Day 5 screenshots separately confirm usable final layout.
- **After scrolling:** not certified. At this viewport the full endings had only 1–2 pt of overflow. I did not fabricate a long ending, shrink the phone, or use mouse/keyboard scrolling. A genuinely long result that requires a touch scroll remains a retest gap.
- **Ask's long wait, #669:** unavailable on this phone build. `Review.tsx:1383–1384` gates that UI off for PHONE; no artificial AI route was substituted.
- **Checked answers after interruption, F1183 / #667:** the Day 1 Fact and Day 5 Story Spine Fact reopened checked. The interrupted FSRS answer also returned checked when that exercise came back after the other due question; its draft was not lost. [Day 1](d1-check-retained.png), [Day 5](d5-check-retained-repeat.png), [returned FSRS answer](d5-checked-fsrs-returns.png).
- **F1142:** drawer Undo for moving Learning was visible and worked without closing the drawer. [Evidence](d3-drawer-undo.png).
- No numbered fixed bug was confirmed to have returned. The supplied open exclusions were not promoted as new findings.

## Saved days, ratings and endings

Phone writes were inspected as virtual Markdown/YAML files in IndexedDB over the assigned read-only seed. The snapshots are `d1-audit.json.gz` through `d5-audit.json.gz`; [reconcile.cjs](reconcile.cjs) reads them without modifying the library. All **18 rating writes** independently match `ts-fsrs` for every stored state field, including due date, using the exercise's skill/source retention. Six undos leave **12 effective ratings**. All six nonempty session receipts match their saved rating and first-attempt-kept counts.

| Day | Effective ratings / first reviews | Credited review time | Receipt: reviews / kept / memory days |
|---|---:|---:|---|
| Dec 1 | 2 / 0 | 1:06.834 | 2 / 2 / 36 |
| Dec 2 | 3 / 2 | 0:27.551 | 3 / 3 / 24 |
| Dec 3 | 1 / 0 | 0:08.946 | 1 / 0 / 0 |
| Dec 4 | 3 / 1 | 0:54.397 | 3 / 3 / 12 |
| Dec 5 | 3 / 0 | 1:47.605 | Short: 1 / 0 / 0; final: 2 / 2 / 12 |

Total credit is **4:25.333**, using `min(elapsed_ms, 180000)` per effective rating. No rating reached that cap. The final Day 5 ring says **1 min**, with **2 memories kept / +12 days** for its final session, matching the records. Home says “All caught up, so today counts”; the full ring is the caught-up rule, not ten elapsed minutes. Day 2's settled display shows **<1 min / 3 kept / +24 days**. Day 4's final pixels were not retained: the driver pressed Leave after the queue had already ended, so only its receipt is certified. Other screenshots that catch entrance animation are not treated as settled numeric evidence.

The Day 2 Later wrote no rating; the same hypercorrection question returned on Day 3. The Day 3 miss returned on Day 4. The Day 5 miss returned during review before its next calendar due date, consistent with same-day relearning. The later successful rating moved that exercise to December 7. Other reviewed exercises' saved due dates run from December 6 to December 23. New exercise counts were **0, 2, 0, 1, 0**; this small seed never tested the new-exercise limit. Every day moved forward before reload; no missed calendar day was simulated.

Persistence checks:

- Four new sources remain: the finished Markdown file, two kept Feed posts and the separately added controlled article. Their source text, headings and originals are present.
- The Markdown highlight retains its original full paragraph and its updated Day 5 note; its recall remains in the source note. [Edited note reopened](d5-highlight-edited-again.png).
- The article's lunch-plan note survived the next day. [Evidence](d4-note-reopened.png).
- The Feed highlight retained its paragraph and note. [Evidence](d4-feed-highlight.png).
- Learning moved to Life on Day 3 and back to Ty Teaches Tech on Day 5; the saved layout agrees. Its recovered skill note contains the exact sentence typed during the injected refusal.
- The public W3C link remains queued with Try again and an explicit Mac fallback. No successful public-site fetch is claimed. Controlled network responses prove the phone's capture/Feed/save paths, not general browser-network compatibility.
- None of the six original source bodies was overwritten in the overlay. No AI exercise was generated for the four new sources.

## Where the minutes went

These are measured components, not invented human study durations. Review is saved credit and includes inspection while Review stayed visible. Reading, composition and organization dwell were not continuously timed. Waiting sums sampled whole actions and overlaps those activities; do not add it to review time. Locator errors and the driver's investigation are not learner wait measurements.

| Day | Review | Reading / writing | Adding / organizing | Measured action time | Lost or extra work |
|---|---:|---|---|---:|---|
| 1 | 1:06.834 | Markdown, highlight note, recall; dwell unmeasured | File picker → Home → reader | 1.326 s | Ask unavailable; no lost writing |
| 2 | 0:27.551 | Feed Later post; dwell unmeasured | Public URL attempt, controlled feed follow and Keep | 2.918 s | Live link queued; Later undo not visible |
| 3 | 0:08.946 | Controlled article and source note; dwell unmeasured | Skill up/down, Life move/Undo, link capture | 2.059 s | No confirmed loss |
| 4 | 0:54.397 | Reopened note, Feed highlight/note; dwell unmeasured | Feed All | 2.305 s | Saved posts look absent; two taps to Sources |
| 5 | 1:47.605 | Reopened/edited highlight, skill note; dwell unmeasured | Move Learning back; failed-save recovery | 6.412 s | Same Feed ambiguity; equivalent Fact answer needs Show answer; no lost draft |

## Felt slow

[Every measured interval, slowest first](felt-slow.md) retains all 123 samples. The slowest was **1,303.9 ms** from skill-note edit to injected autosave-error feedback, including debounce. The controlled link reached its source row in **841.9 ms**. Remaining recorded endpoints were below 406 ms. These measurements include Playwright waiting for moving controls to settle and do not establish silence in the first 100 ms. A separate [response probe](response-probe.json) found the drawer already moving at 101 ms and the Feed text changed by 100 ms. No twice-confirmed silent wait over one second was established. The file-import timing attempt waited for automatic reader opening, which this flow does not do, so its timeout is excluded.

## What passed

- Five forward-only phone days; daily dates, review credit, saved ratings and due-state calculations reconciled.
- Two checked Fact reloads retained answers and rating controls; an interrupted second try returned checked later.
- Explain exposed manual key-point marks and saved the learner's chosen Good without an AI rating.
- Review Later deferred without recording a rating; missed exercises returned.
- Rating Undo/Redo preserved effective counts and schedules.
- Done remained reachable with a notification on compact and full-results endings.
- Original Markdown file, controlled link and Feed posts imported with their text and headings.
- Touch highlighting, key-point conversion, notes, recall, Finish and later editing retained writing.
- Feed Follow, Later, Keep as source and first-highlight saving worked.
- Skill up/down, collection movement and drawer Undo saved; the collection persisted across days.
- Injected skill-note write refusal stayed visible with Try again; reload recovered and saved the draft.

## Boundaries and cleanup

Only `codex-out/pocket4/` was written. No repo source/finding/decision edits, commits, push, personal library access, installed-app access, server startup/shutdown or other testers' ports/folders. One owned context/page was used throughout. Interactions used touch taps, with text filled after tapping fields; holds used synthetic touch events, so native long-press delivery is not certified. No mouse or keyboard navigation was used. The script received EXIT and requested context/browser-connection closure, then its lingering process was terminated with Ctrl-C; shared services were left running. Full audit snapshots are compressed to keep the entire non-image output below 200 KB.
