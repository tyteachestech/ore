# Work Ore can skip

## 1. Coverage

I checked this checkout at `e8e1250c6`, including the six draft batches on top of `9898cc360`. I started with the last eight days of changes and compared the earlier sweeps, first-wave reports, checks and draft fixes. Calcite and Feldspar independently covered command and screen reads, writes, SQL and parsing. Beryl and Jasper covered React, effects, timers and retained data across 100 source openings and 50 ratings. Topaz and Zircon covered startup imports, native calls and CSS. I read the relevant paths, ran the probes myself sequentially, tried changes in memory or in scratch copies, and checked the answers against the originals. The counts below come from generated libraries, isolated React and DOM runs, controlled command completions and production builds with output writes disabled. I skipped real libraries, AI, network services, browsers, running apps, full test suites, devices and screenshots. Memory counts are reachable entries and array positions. I did not measure process memory, actual frames, native launch time or network transfer.

## 2. Findings

**17 ship candidates, 5 S2 and 12 S3.** No S1 or layout pitches. The Review reread [WASTE-03] came from the second draft batch. I found no other new regression from the six batches. “Ship” means a measured change eligible for a guarded fix in the next round. No app code was changed.

**Reproduction.** Run the following once in a shell at the repository root, then the command on a finding. Run each separately. Logs linked here are from this checkout. Probes that extract functions or rules check the current source and can need retargeting after edits. Paths marked `app/`, `core/` and `cli/` start at `apps/desktop/src/`, `packages/core/src/` and `packages/cli/src/` respectively. Both means the affected code runs on both platforms. File and time measurements were made on the Mac.

```sh
W="$PWD/codex-out/waste"
export ORE_LIBRARY="$W/big" ORE_NO_ENRICH=1 ORE_DEVICE=sample
export BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 TMPDIR="$W/tmp"
mkdir -p "$TMPDIR"
unset ORE_PHONE_LIBRARY ORE_PREVIEW ORE_PHONE ORE_CLOCK_OFFSET_MS ORE_SEARCH_LATER TRIAL STAMP
```

**Command and screen counts.** `sh "$W/inventory.sh"` generates 960 filed sources, 960 due exercises, 3,840 prior ratings, 1,290 highlights, 320 notes and 12 skills. The [command table](inventory.md) and [raw counts by file and statement](inventory.jsonl) cover cold and warm listings, Home, skill, Reader, notes, search, exercise list, preview and rating. Read and write counts cover successful synchronous file calls including lock metadata. Metadata counts stat, existence and directory calls that returned. SQL counts prepared statement calls and rows sent to JavaScript. SQLite internals and operating system caches are outside these counts.

| Mac requests grouped by screen | File reads | File writes | Metadata calls | SQL calls | Rows returned |
|---|---:|---:|---:|---:|---:|
| Home with preview, changing only `today` [WASTE-12] | 1,169 → 1,169 | 0 → 0 | 12,841 → 12,841 | 45 → 43 | 16,990 → 14,110 |
| Skill with preview, changing only `stats --skill` [WASTE-04, WASTE-12] | 195 → 194 | 0 → 0 | 15,270 → 10,789 | 43 → 41 | 15,069 → 14,109 |
| Exercise list for one source, warm [WASTE-02] | 964 → 6 | 0 → 0 | 21 → 981 | 0 → 0 | 0 → 0 |

These are sums of the listed requests, with the measured patched command substituted. A live screen can reuse requests or issue others. Both warm comparisons for each command and the cold membership comparison matched byte for byte. The skill row omits the additional highlight reuse trial below. Independent savings should not be added together.

### [WASTE-01] A closed drawing can replace the one you click

**S2 · Both · Ship · Jasper only**

`bun "$W/jasper/diagram.ts"` · [results](jasper/diagram.log). Open a source note containing a drawing, destroy its preview, then resolve the read. With each platform flag, **100/100** late replies still invoked the preview renderer and put 100 scenes holding 1,200 elements back into memory. The trial left **0 calls, 0 scenes and 0 elements**. A live preview still drew once and released its entry. On reopening the same skill drawing, deliver the new reply before the old one. Clicking visible scene 202 opened 201 before and 202 after, 1/1 per flag. This second case uses deliberately reordered replies. Mac requests can overlap. The iPhone serializes commands at `app/phone/core.ts:368–377`, so only the late close is established for normal iPhone use. The probe uses the real view and click handler with a stand-in SVG renderer.

`app/editor/NoteEditor.tsx:1419,1441–1446,1514–1523,1548–1553` deletes the shared entry at destroy, then the pending continuation writes it back. The check for `gone` comes after preview generation. Check it immediately on resolution, before touching `lastRead`, fitting or rendering. A closed view must leave the next view's scene alone.

### [WASTE-02] Listing one source’s exercises opens every exercise in the library

**S2 · Both · Ship with cache recovery guards · Calcite only**

`bun "$W/calcite/item.ts"` · [results](item.log) · `sh "$W/inventory.sh"`. On 600 sources with 2,400 exercises, **4/4** warm selections including suffix and state/skill filters read **2,400 → 4 exercise files**, plus one membership read. Ordered answers matched. Five alternating warm comparisons of the command body on this Mac gave median **47.4 ms** (45.5–50.6) → **12.7 ms** (11.9–13.0). These exclude process launch and drawing the list. On the separate 960-source CLI run, YAML parses fell **961 → 2** for one exercise, twice.

There is a cost. Building membership still read all 2,400 files, statted each and wrote one 791,823-byte cache. Warm selection still made 2,400 stats and read 828 exercise bytes plus that cache, up from 501,160 bytes for these short exercises. The win is in file opens and parsing. A first open can cost more.

`app/Reader.tsx:294`, `Questions.tsx:70`, `app/skill/TriesView.tsx:109` and `Exercises.tsx:38` ask for one source. `cli/cmd-study.ts:121–130` resolves it but filters only after `listCards(lib)`. Pass the resolved ID to the existing scoped reader at `core/cards.ts:125–127,163–193` and keep the missing-source fallback. In the disposable cache, reuse only entries with metadata and a matching `fileStamp(stat)` including the phone disk stamp. Bare reuse omitted one exercise after a temporary read error (3 vs 4) and one after a same-size reassignment with phone-shaped file metadata (4 vs 5). The guarded trial matched full reads in both, plus duplicates, renames, restored modification times, a broken cache and a deleted source directory. This is the read-only list path, separate from filing [F727].

### [WASTE-03] Editing an exercise or dropping a bad version asks twice for its next dates

**S2 · Both · Ship · Lead only · Introduced by Review [batch 2, `6bb3e31a7`]**

`sh "$W/forecast.sh"` · [interaction results](forecast.log) · [CLI reads](forecast.jsonl). Replay real CLI replies through the Review handlers, session and forecast effect with a fixed clock. On **3/3** same-day edits, the checked answer immediately lacked its dates and `card set` was followed by `card show --review`. The trial showed the existing dates immediately, **2 → 1 commands**. Each extra Mac read cost **8 files, 1,998,370 bytes and 3,840 JSON parses → 0**. Dropping a bad version also fetched the original twice, **3 → 2 commands** in 1/1 run, saving 9 reads, 1,999,254 bytes and 3,842 parses. Histories matched. Advancing a day still caused one fresh read in every edit case.

`cli/cmd-study.ts:29–39,156–161,176–188` already supplies history. `app/Review.tsx:689–692,728–730` replaces the displayed exercise with a fresh object. The day map at `app/review-session.ts:467–485` only recognizes objects from the opening or session loader. The effect at `Review.tsx:283–285` refetches while `:928` has no dates. Register history on the object returned by either command, using the local day **at request start**, before publishing it. Keep the refresh for unknown or stale objects, including an answer restored overnight [DAY-19].

### [WASTE-04] Opening a skill checks every source for search updates

**S2 · Both · Ship · Calcite and Feldspar**

`bun "$W/feldspar/skill-index.ts"` and `bun "$W/calcite/skill.ts"` · [960 sources](skill-index.log) · [600 sources](skill.log). With 48 skills, 960 sources and 1,920 exercises, **3/3** warm reads of one skill listed **984 → 24** source folders and read **58 → 9** files with identical answers. The independent 600-source test isolated just narrowing the scan, **2/2**. Folder listings fell **880 → 280**, 600 note stats and 600 highlight-log stats each fell to zero. After editing 30 unrelated notes it read **30 → 0** of them. The next actual search still found all 30.

`app/skill/SkillDesk.tsx:58` and `app/SkillPage.tsx:156,513` request one skill. `cli/cmd-study.ts:278–281` opens the full index. `core/db.ts:125–146,757–758` checks search-only notes, drawings, annotations and topics even when search construction is deferred. Open the existing review scope [`core/db.ts:895`] for single-skill stats, retaining the full path for library stats. The skill should still read its own evidence from the files. A later full search owns refreshing unrelated text.

### [WASTE-05] Colouring a code block copies the same ranges millions of times

**S2 · Both where CSS highlights are supported · Ship · Beryl only**

`bun "$W/beryl/code.ts"` · [results](code.log). Both JSON blocks used the actual tokenizer, text nodes and range creation up to the paint boundary. For 128 rows (7,994 bytes), references copied from earlier ranges fell **114,304 → 0** and arrays published into the map **768 → 3**. For 1,024 rows (66,307 bytes), those counts fell **7,336,960 → 0** and **6,144 → 3**. All token kinds and ordered range endpoints matched in **2/2** cases. This work runs on the reading thread when a named code block appears [D300].

`app/Code.tsx:37–44,62` spreads the entire earlier array on each token. Append to a private array per kind and publish the finished map once, preserving the text nodes shared by Find and highlights.

### [WASTE-06] Home loads the note editor before a note is requested

**S3 · Both · Ship after first-note checks · Topaz and Zircon**

`sh "$W/bundle.sh"` · [sizes](sizes.log) · [Mac before](mac-base.json) / [after](mac-editor.json) · [iPhone before](phone-base.json) / [after](phone-editor.json). One paired production build per target. The startup graph included Milkdown, ProseMirror and the editor on **2/2** targets. Deferring the editor reduced Mac JavaScript **2,456,275 → 1,990,699 bytes** and iPhone **2,497,155 → 2,044,100 bytes**. The editor still had a loadable chunk in both. These are uncompressed emitted bytes from the static entry dependencies, including iPhone’s explicit startup imports of main and core [`app/phone/start.ts:6–11`]. The builds used an empty sound fixture. Most bytes move to the first note, so this measures work deferred from Home.

`app/Notes.tsx:8,291–304,382` imports the editor eagerly. `app/skill/SkillDesk.tsx:8` and `app/skill/useDrawingFocus.tsx:4` also reach it for the event name at `app/editor/NoteEditor.tsx:1415`. Move that name to a tiny shared module, keep type imports erased, and start importing the editor alongside the first queued note read. The trial gated readiness on both results. Check first-note delay, pending N and focus [F1032], import failure/retry and release CSP before shipping. I could verify the chunk graph only.

### [WASTE-07] Closed Review keeps all 50 old queues and checked answers

**S3 · Both · Ship · Beryl and Jasper**

`bun "$W/beryl/history.ts"` · [results](history.log). Start with 3,000 due exercises, rate 50, finish and unmount. In the real session and app History with scripted command replies, the first app Undo could still reach **50 queue snapshots, 148,775 array positions and 50 checked answers → 0 of each** through the closed session. Positions can share exercise objects. Both versions retained 50 live snapshots before close. After close, all 50 Undo and 50 Redo commands and all 100 notifications matched.

`app/review-session.ts:747,780–792` saves each previous queue and answer. The callbacks kept by `app/history.ts:7` retain the session but use only the log after unmount. Clear `undos` on final `gone()` at `review-session.ts:352–360` [`Review.tsx:247–250`] and guard against late additions. Preserve live and paused Review, the end screen and app history. The 51st live step [STATE-27] is separate.

### [WASTE-08] A skill hidden behind Review renders on every rating

**S3 · Both · Ship · Beryl and Jasper**

`bun "$W/beryl/covered.ts"` and `bun "$W/jasper/covered.ts"` · [key effects](beryl/covered.log) · [session run](jasper/covered.log). With the real opening hook and each platform’s keyboard effect in an isolated React owner, **50/50** ratings produced **50 → 0** hidden commits, **50 → 0** key listener removals and **50 → 0** registrations per platform. No displayed text changed and neither version fetched while hidden. Returning read exactly once and displayed question 50. The independent session probe reproduced 50 → 0 commits twice. These counts isolate this one reason for a render.

The page stays mounted at `app/App.tsx:1517,2531–2544` and `app/phone/PhoneApp.tsx:1608–1641`. `app/skill/SkillHome.tsx:39–49` updates state before testing whether the page is blocked. `skill/SkillDesk.tsx:64,254–272` and `SkillPage.tsx:139–153,266` replace key listeners on each commit. When blocked, invalidate the last-read ref only. Subscribe with the current blocked flag and update state only when visible. The existing effect can then read once on return. The earlier finding [STATE-25] is separate.

### [WASTE-09] The Mac asks for iPhone appearance settings every two seconds

**S3 · Mac · Ship · Topaz and Zircon**

`bun "$W/topaz/appearance.ts"` and `sh "$W/bundle.sh"` · [calls](appearance.txt) · [visibility and first press](zircon/appearance.log) · [release build](mac-appearance.json). In **3/3** runs, launch invoked `system_dark`, `bold_text` and `light_bars`, then 300 simulated visible ticks invoked `system_dark` again. That is **303 → 0** unsupported native calls per Mac window over ten simulated minutes. The iPhone control stayed at 303. A second probe saw no hidden polling and **2 → 0** style reads on first Mac pointer press. The Mac startup graph contained **1 → 0** instances of `system_dark`. Ticks and the native bridge were simulated.

`app/main.tsx:10` imports `app/phone/PhoneApp.tsx:58,70` on Mac. Its top-level code starts `app/phone/appearance.ts:10–30` for any Tauri window. Only iPhone registers the commands [`apps/phone/src-tauri/src/lib.rs:846` vs `apps/desktop/src-tauri/src/main.rs:760`]. Guard both startup statements with the phone build flag. Keep Mac appearance in `app/theme.ts` and the iPhone polling cadence intact [F410].

### [WASTE-10] A late Feed reply restarts polling after you leave

**S3 · Mac · Ship · Beryl and Jasper**

`bun "$W/beryl/feed.ts"` and `bun "$W/jasper/feed.ts"` · [late initial and refresh replies](beryl/feed.log) · [different completion times](jasper/feed.log). Unmount before an opening read or refresh returns `teaching: true`. In **2/2** paths, a scripted busy response caused **1 → 0** intervals and **12 → 0** further `ore feed` requests, one per simulated ten-second tick until the cap. The second probe saw **1, 3 and 12 → 0** after close for different completion times. Both kept the visible Feed updating until the lines arrived.

`app/feed-actions.ts:189–192,204–207` can still call the Mac teaching callback after `app/Feed.tsx:182–195` has cleared the timer. Track whether that effect is mounted, reset the flag on setup, and decline to arm `awaitLines` after cleanup. Leave background teaching itself alone [D384].

### [WASTE-11] Starting Review scans the full history separately for every skill

**S3 · Both · Ship · Feldspar only**

`bun "$W/feldspar/measure.ts"` · [results, start](measure.log). With 960 sources, 3,840 due exercises, 3,840 ratings and 24 skills, every tenth source filed twice, **3/3** Review openings returned the same queue and progress. The two exercise filters visited **184,320 → 8,448** rows, plus 3,840 for grouping (**12,288 total**). The rating loop visited **92,160 → 4,224**, plus 3,840 for grouping (**8,064 total**). Those are loop visits to the named input arrays, excluding map and set operations.

The opening request [`app/HomeNow.tsx:36`, `app/review-session.ts:81`] reaches `core/today.ts:291–297`. Each skill sends every exercise and rating through `skillStanding` at `:136–148`. Group once as the same file already does at `:343–346`. Preserve chronological order, multi-skill membership and retired exercises in the peak [D63]. Deduplicate repeated skill IDs within one exercise.

### [WASTE-12] Home and the skill page ask SQLite twice for the same sources

**S3 · Both · Ship · Both command helpers found the duplicate source query. Feldspar alone found the path queries and Calcite alone the highlight rereads.**

`bun "$W/feldspar/measure.ts"`, `bun "$W/calcite/skill.ts"` and `sh "$W/inventory.sh"` · [row counts](measure.log) · [highlight counts](skill.log). On **3/3** warm reads of each screen’s main command, the full source query ran **2 → 1** times, returned **1,920 → 960** rows and parsed skill/topic arrays **3,840 → 1,920** times. Home’s separate unreadable-source check fetched **1,920 → 0** paths on a healthy library, with **2 → 1** SQL calls. Adding one malformed source still reported it. The CLI totals above include both changes.

`core/study.ts:207,361–370,377` already has all source rows. Pass them to `core/today.ts:84–94,347` when gathering tries, including archived sources. At `today.ts:372` and `db.ts:312–327` let SQLite return only missing paths. Preserve the exclusion of indexed previews and filter nulls in the subquery.

On a separate all-filed 600-source set, **2/2** reads of one skill with 120 sources opened highlight logs **280 → 120** times (75,812 → 32,386 bytes), **162 → 121** JSON parses in strings containing both `intent` and `exact`. `core/study.ts:346–349,386` reads revisions to distinguish the learner’s own words. Reuse those latest revisions for tries in this same request [`core/annotations.ts:84,128`], retaining the existing deletion and visibility rules. Read normally when the first pass did not cover a source. These savings occur even with no unfiled sources [distinct from DATA-36].

### [WASTE-13] Finishing Review rereads every month of session logs six times

**S3 · Both · Ship · Calcite only**

`bun "$W/calcite/end.ts"` · [results](end.log). End a session with 50 rated exercises (45 kept, 5 missed) after 672 sessions across 24 monthly logs. Both an ordinary finish and a reopened session with the clock moved back reproduced it, **2/2**. Exercise reads fell **185 → 50**, monthly file reads **144 → 24**, and parsed session lines **8,070 → 1,345** or **8,082 → 1,347** respectively. The returned receipt and saved bytes matched, each appended once and cleared the open marker. The reopened end still landed after the earlier reopen.

`core/sessions.ts:175–179,223,231,250–264,284,295,301–312` and `core/study.ts:272–273` independently recover session history for the queue, previous comparisons, return date, next ending time and open IDs. Inside the existing end lock, read events once, derive receipts once and pass those values through. Keep raw reopen events for the timestamp. Share successful exercise lookups by ID during receipt construction only.

### [WASTE-14] Each closed source leaves an empty subscription for every later write to check

**S3 · Both · Ship · Beryl and Jasper**

`bun "$W/beryl/followers.ts"` · [results](beryl/followers.log). Open and close 100 distinct sources through `readerSource` with scripted show, opened and list replies. **100/100** left an empty entry, **100 → 0** after the trial. With two active keys, the next 50 review writes made **5,100 → 100** key comparisons. All 100 opening notifications, 100 row refreshes and 50 review notifications still arrived.

`app/reader-source.ts:52–53,94–98` unregisters the callback, but `app/store.ts:61–62,138–146` leaves the set for the write loop to visit. On unsubscribe, delete an empty set only if that key still points to it. Preserve live listeners and the separate write counters used to reject stale reads. This counts empty sets only. No retained Reader views were measured.

### [WASTE-15] Search rereads the skill list for every skill note

**S3 · Both when search is indexed · Ship · Feldspar only**

`bun "$W/feldspar/skill-index.ts"` · [results, search](skill-index.log). Rename a skill with 48 skill notes present. Re-stamp the same settings for the paired trial. In **3/3** searches, reads of `skills.yaml` fell **50 → 3**, or **139,000 → 8,340 bytes**. All 48 results matched, including the renamed title. This cost applies to a refresh that invalidates the skill notes. The paired runs differed in whether other index state needed writing, so I count only the repeated settings reads.

`core/db.ts:576,594–601,730–733,807–816` looks up a title by loading the entire file inside each note’s indexing call. Load definitions on the first such lookup and share them for that search pass. Let later passes see the next rename.

### [WASTE-16] Each exercise calculates the same four immediate outcomes three times

**S3 · Both · Ship · Feldspar only**

`bun "$W/feldspar/measure.ts"` · [results, histories](measure.log). On **3/3** batches of 50 histories, calls to the immediate forecast helper fell **600 → 200**, or **12 → 4** per exercise. The history objects, dates and exercise-file reads (50) matched. The counter excludes subsequent forecasts at different times.

`core/study.ts:436,444,456,465–469` calls the same `after(rating)` for strength, next date and gem. Reuse the four values within that single history calculation. Keep later predictions, scheduler inputs, FSRS and the recorded rating unchanged [D21, D22].

### [WASTE-17] Each build includes styles its elements cannot use

**S3 · Both · Ship · Topaz and Zircon**

`sh "$W/bundle.sh"` · [paired release builds](sizes.log). In **2/2** platform builds, omitting whole rules that require the other platform’s root class reduced initial CSS. Mac excluded 441 phone-only rules, **383,864 → 348,008 bytes**. iPhone excluded 55 `:root:not(.phone)` rules, **400,910 → 395,690 bytes**. `app/main.tsx:19–20` imports both sheets while `app/phone/env.ts:4–8` sets the exact `phone` class only on iPhone. Use the existing target flag to exclude whole platform-only rules in production. Keep mixed selector lists, shared styles and order.

A separate trial removed **17** whole rules left over from the old skill page [#980]. From the same baselines, Mac CSS fell to **382,626** bytes and iPhone to **399,568**. Do not add those deltas to the platform trial. The obsolete class names such as `skill-card`, `skill-col` and `try-round` had no corresponding elements in the UI source or strings in any emitted JS chunk on either target. Remove only `app/retro.css:99,101–102,106,108,117,125–126,172,327–330,352–354,384`. Leave mixed rules at `:124,372` alone. The evidence is static. Check rendered screens before shipping CSS changes.

## 3. Leads

- `app/ahead.ts:10–31` can keep expired preview promises under different skill keys until consumption, replacement or clearing. I did not establish how many survive normal navigation.
- `app/Hint.tsx:13,46–68` still builds hover helpers on iPhone with opening disabled. A simpler trigger needs a measured trial that preserves refs, keyboard behavior and accessible names.

## 4. What held

- The cached all-source listing made zero library file reads, writes or metadata calls. The second ordinary listing used two housekeeping reads and no YAML parses.
- Reader opening with one row refresh cost 13 reads and two writes for the three listed commands. The separate notes and backlinks pair made no writes.
- The review-log reader [`core/reviews.ts:86–113`] reused history within one `card show --review`. All 3,840 rating lines were parsed once in that command.
- A live drawing rendered once and released its slot on normal teardown. Only delayed completion recreated the closed entry in the tested sequence.
- The covered skill already suppressed preview requests. One request brought it current when Review closed.
- A running Feed stopped on completion and respected its poll limit. Both probes needed the late callback after cleanup to restart it.
- The iPhone appearance timer made zero calls during simulated hidden ticks. Its visible cadence survived the Mac guard.
- In all 50 post-close Undo and Redo pairs the rating arguments survived discarding the screen snapshots.
