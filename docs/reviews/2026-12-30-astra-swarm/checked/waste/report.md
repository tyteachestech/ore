# Waste check · 30 December 2026 · `a2c05cbdd`

**Keep 5, drop 11 as S4, leave 1 elsewhere.** Two S2, three S3, no S1 or pitches. Fix the wrong drawing and the skill read first. **Do not ship the proposed exercise cache as written.** It hid a readable exercise in both tests with a busy original. The extra fallback below restored it. Neither release change earns its risk.

All 16 in-scope claims reproduced in two fresh runs. I found no intervening fix or decision requiring the wasted work. S4 means the work was real but the daily benefit did not justify the change. I compared the checked reports, decisions, findings, comments, tests and string history against `git log --oneline 9898cc360..HEAD`. The master fixes [`671605ff2`, F3393, F3405] cover unfiled highlights and the availability of live Undo. They leave the repeated reads and closed session references below.

## Verdicts

Run from the checkout root after `. codex-out/check-waste/env.sh`. Each Bun and Node command below ran under `timeout 54`. The scripts run sequentially. For commands with `$r`, I used 1 then 2. Arrows compare current code with a scratch trial. Paired times separated by a slash give runs 1 and 2 in milliseconds. The large files used for replay are regenerated as described at the end.

| ID | Verdict | Severity | Route | Why | Command and observed result |
|---|---|---|---|---|---|
| WASTE-01 | Kept | S2 | Ships | A late drawing read can make a click open a different revision from the preview. | `bun "$W/jasper/diagram.ts"`, `bun "$W/jasper/early.ts"`, `node "$W/live.cjs" mac "$r" scene` · 2/2 “Current” opened “Earlier”. Guard opened 202 instead of 201 and left 0 of 100 closed scenes. |
| WASTE-02 | Kept | S3 | Ships with guard | Answering a question or opening a try waits for all exercises. Warm selection can save about a frame. | `bun "$W/calcite/item.ts"`, `sh "$W/inventory.sh"`, `sh "$W/measure.sh" bench-item calcite/duplicate guarded-item` · 2,400 → 4 file reads. Bench with fallback 23.2 → 6.7 / 21.4 → 6.7. Busy original plus copy returned 5 → 4 → 5. |
| WASTE-03 | elsewhere | — | — | Under repair elsewhere. | Skipped as requested. |
| WASTE-04 | Kept | S2 | Ships | An unrelated busy note can blank a skill’s stats. Even healthy opens pay for search. | `bun "$W/feldspar/skill-index.ts"`, `bun "$W/calcite/skill.ts"`, `sh "$W/measure.sh" calcite/busy bench-db` · 984 → 24 folder lists. Busy note error → healthy answer 2/2. Learning 56.6 → 27.5 / 58.2 → 26.7. |
| WASTE-05 | Dropped | S4 | Drop | Only the 5,122-line sample saved substantial time. The bench contains no such block. | `bun "$W/beryl/code.ts"`, `timeout 54 node "$W/code-web.cjs"` · 7,336,960 → 0 copies on the largest block. WebKit paired savings 0, 0, 0.2, 9 at 17, 162, 642, 5,122 lines in each run. Ranges matched. |
| WASTE-06 | Dropped | S4 | Drop | Deferring the editor shifts delay to the first skill and can lose keyboard focus. | `sh "$W/bundle.sh"`, `node "$W/release.cjs" mac "$r" time`, `node "$W/release.cjs" phone "$r" time`, `node "$W/key.cjs" mac "$r" key` · startup JS −465,579 / −453,094 bytes (Mac / phone). Early N left focus on the sidebar 2/2 in the trial. |
| WASTE-07 | Dropped | S4 | Drop | Window history retains closed Review snapshots, but no material memory pressure or lost Undo was shown. | `bun "$W/beryl/history.ts"`, `sh "$W/extras.sh"` · 50 snapshots, 148,775 stress or 28,275 bench-sized queue positions → 0. All 50 Undo and 50 Redo commands matched. |
| WASTE-08 | Dropped | S4 | Drop | A hidden skill’s isolated update changed no text and fetched nothing. | `bun "$W/beryl/covered.ts"`, `bun "$W/jasper/covered.ts"`, `sh "$W/measure.sh" beryl/hidden` · 50 → 0 commits and listener swaps, under 0.09 per rating before. One read on return showed Q50. |
| WASTE-09 | Kept | S3 | Ships | Every visible Mac window repeatedly calls commands absent from its native handler. | `bun "$W/topaz/appearance.ts"`, `bun "$W/zircon/appearance.ts"`, `sh "$W/bundle.sh"` · 303 → 0 simulated calls per ten visible minutes. Mac startup copies of `system_dark` 1 → 0. Phone stayed at 303, hidden ticks 0. |
| WASTE-10 | Kept | S3 | Ships | A late Feed reply creates a new timer after the learner has left. | `bun "$W/beryl/feed.ts"`, `bun "$W/jasper/feed.ts"`, `node "$W/live.cjs" mac "$r" feed` · Home acquired 1 interval and 12 extra commands 2/2. Guarded probes 1, 3 or 12 → 0 after close. Live lines still arrived. |
| WASTE-11 | Dropped | S4 | Drop | The large visit count overstates the cost of starting a normal review. | `bun "$W/feldspar/measure.ts"`, `sh "$W/measure.sh" bench-db` · 184,320 → 12,288 exercise visits and 92,160 → 8,064 rating visits in the 24-skill test. Bench opening progress saved 0.37 / 0.31. |
| WASTE-12 | Dropped | S4 | Drop | Reusing source rows saves little. The narrower missing-path query alone was slower. | `bun "$W/feldspar/measure.ts"`, `bun "$W/calcite/skill.ts"`, `sh "$W/inventory.sh"`, `sh "$W/measure.sh" bench-db highlight-time` · 2 → 1 source queries, 280 → 120 highlight reads in the linked fixture. Combined SQL saved 0.35 / 0.42 Mac and 0.75 / 0.76 with the phone adapter. |
| WASTE-13 | Dropped | S4 | Drop | Six history reads are real. The ordinary finish saved about 2 ms after a month, once per session. | `bun "$W/calcite/end.ts"`, `sh "$W/measure.sh" calcite/session-time`, `sh "$W/extras.sh"` · 144 → 24 monthly reads, 185 → 50 exercise reads at two years. Paired savings 1.84 / 2.01 after one month. Same receipts and bytes after reopen. |
| WASTE-14 | Dropped | S4 | Drop | Empty sets contain no Reader callbacks. Skipping them saved about 0.004 ms per write. | `bun "$W/beryl/followers.ts"`, `sh "$W/measure.sh" beryl/cost` · 100 → 0 empty sets, 5,100 → 100 comparisons across 50 writes. Notifications unchanged. |
| WASTE-15 | Dropped | S4 | Drop | Requires a skill-note index refresh. Even one note for each bench skill barely changes the cost. | `bun "$W/feldspar/skill-index.ts"`, `sh "$W/measure.sh" bench-db` · 50 → 3 YAML reads for 48 notes after a rename. All titles matched. Fourteen lookups saved 0.60 / 0.60. |
| WASTE-16 | Dropped | S4 | Drop | The learner asks for one history at a time. | `bun "$W/feldspar/measure.ts"`, `sh "$W/measure.sh" bench-db` · 600 → 200 immediate forecasts per 50 histories. Same history, paired saving 0.065 / 0.049 per exercise. |
| WASTE-17 | Dropped | S4 | Drop | A production-only CSS filter adds regression risk with no repeatable Home improvement. | `sh "$W/bundle.sh"`, `sh "$W/release.sh"`, `sh "$W/challenge.sh"` · 443 Mac and 55 phone rules removed. Fresh stylesheet parsing saved at most 1.4. All 8 Home image pairs matched byte for byte. |

## Fix together · exercise lists and skill stats

Both commands enter through `packages/cli/src/cmd-study.ts`. Keep their tests separate so one improvement cannot mask the other.

### One source’s exercises [WASTE-02] · Mac and iPhone

**Cause.** Lines 121–130 resolve the item and then filter a full `listCards(lib)`. The scoped path already serves filing [F727, `ab87d6cf2`]. Users hit this read from Questions, Tries, figure zoom and Edit exercises [`Questions.tsx:70`, `skill/TriesView.tsx:109`, `Reader.tsx:294`, `Exercises.tsx:38`]. A normal Reader open alone does not trigger it.

**Smallest safe change.** Pass the resolved ID to `listCards` for the filtered list. Keep the missing-folder full-ID fallback, unscoped list, suffix resolution, ordering, state and skill filters. In `packages/core/src/cards.ts:163–193`, reuse membership only with readable metadata and a matching `fileStamp(stat)` [`fsutil.ts:9`]. Old entries without the stamp must rebuild. A temporary read error and a same-size reassignment with a changed phone disk stamp each hid one exercise under bare reuse.

**The trial still failed.** Put a duplicate under a second source, warm membership, then make the ID-named original briefly unreadable. The trial chose the original before checking readability. The full reader picked the surviving copy. On duplicate IDs fall back to the ordinary full selection for this read, or read all contenders before choosing the winner. [First run](run1/duplicate.log) · [second run](run2/duplicate.log). Keep the stricter filing, import, cell, enrichment and Undo protections [F852, F1893, `source-card-reads.test.ts`]. Never write through a substitute copy.

**Cost.** The original guarded trial saved 23.4 / 18.5 paired on warm bench reads. Including duplicate detection saved 16.6 / 14.7 and cost 4.1 / 3.7 extra with cold membership. It still stats 1,056 files. The phone discards this cache at relaunch [`phone/fs.ts:183–194`]. No first-open or hardware speed claim.

### Opening Learning [WASTE-04] · Mac and iPhone

**Cause.** `cmd-study.ts:278–281` opens the full index before deciding which stats to return. The full pass stats unrelated notes and drawings and lists highlight logs [`core/src/db.ts:112–146`]. Deferring search construction alone still scans them. `SkillPage.tsx:498–521` clears stats on rejection. The earlier busy-note fix covered Home and Review [F2074, `600103812`].

**Smallest safe change.** Use the existing review-scope opener [`db.ts:898`] for a single skill only, exposing it through core as needed. Pass the opened index through once and close it in the existing cleanup. Keep full-library stats and search on the full path. Keep the skill’s own evidence, all priority and history checks, review-index lock fallback and unknown-skill errors.

**Guard.** Make an unrelated note throw `EBUSY` during stat, then compare the skill’s answer with the healthy result. Edit 30 unrelated notes and check all 30 through the next search. Both checks passed with the narrower scan [run 1](run1/busy.log) · [run 2](run2/busy.log). Retain refresh after rating, retirement, Undo and incoming changes, as well as rename, deletion, archived sources and offloaded-file behavior [F562, F563, F2090, `session-start-work.test.ts`, `search-later.test.ts`]. Do this independently of [WASTE-12].

## Fix together · UI work that outlives its screen or device

### A drawing opens the previous revision [WASTE-01] · Mac and iPhone

**Cause.** Destroy removes the shared entry, but the pending read writes it back before testing `gone` [`apps/desktop/src/editor/NoteEditor.tsx:1419,1441–46,1514–24,1548–53`, `aa6bc6fda`]. The Mac skill page really opened “Earlier” over a preview saying “Current” after Learning → Home → Learning, with the old response delivered last [light](run1/scene.log) · [dark](run2/scene.log). This requires differing revisions. No lost save was demonstrated.

**Smallest safe change.** Return immediately on a destroyed view in the first resolved continuation, before caching, fitting or generating SVG. Leave a newer entry alone. Keep the live preview’s cache, save redraw, resize, rename and Undo, Enter/Space and click, and waiting for the first read. Test draft recovery and revision conflicts [`Diagram.tsx:119–136`, F1014, F1107, F2367]. Keep old drawing files and the phone viewer [D103, D235].

**Device check.** Mac requests can overlap. Phone commands usually serialize [`phone/core.ts:368–377`]. With replies in order, a closed view’s late answer still let a press on the new loading placeholder open 201 immediately. The guard waited for 202 on both flags [ordered control](run1/early.log). This does not assume out-of-order native iPhone replies.

### Appearance polling [WASTE-09] · Mac

**Cause.** `main.tsx:10` imports `phone/PhoneApp.tsx` in both builds. Lines 57 and 69 start appearance tracking and a first-pointer listener on import. Tauri detection is true on both devices. Only the phone registers the three commands [`apps/phone/src-tauri/src/lib.rs:846`, `apps/desktop/src-tauri/src/main.rs:760`]. The Mac swallows every rejection.

**Smallest safe change.** Guard both startup statements with the phone build flag. Keep Mac Auto and window styling in `theme.ts`. Keep phone launch, visible two-second polling, hidden suspension, return and delayed Bold Text refresh, reader bars and first-touch motion tokens including Reduce Motion [D311, D331, F409, F410, `bold-text-follow.test.ts`, `ca7206324`, `7c6afe05f`]. Reject a change that slows the phone poll. The unsupported calls are the fault. No battery saving was measured.

### Feed keeps asking after close [WASTE-10] · Mac

**Cause.** A delayed opening or refresh reply marked `teaching` calls the Mac callback [`feed-actions.ts:189–192,204–207`] after `Feed.tsx:182–195` cleared the old interval. The existing live check protects the site refresh only. In the full window, Feed → Home → release the reply left a new ten-second timer on Home [light](run1/feed.log) · [dark](run2/feed.log).

**Smallest safe change.** Track whether the timer’s effect is mounted, set it on every setup, clear it and the timer on cleanup, and decline to arm `awaitLines` after cleanup. Test both late replies and a fresh mount. Keep active polling through completion or 12 ticks, including when reading beside Feed. Preserve background teaching, the app’s independent periodic check, iPhone behavior, and the merge of teaching lines alone so a later reply cannot undo Read, Later or mute [D384, F2245, `43a8e0347`, `600103812`].

## Release decisions

**Keep the editor bundled for now [WASTE-06].** The change moves JS to another chunk. Total emitted JS fell by only 2,090 bytes on Mac and grew by 125 on phone. The first source or skill requests its note even when the learner has no intention of editing [`Reader.tsx:1070`, `skill/SkillDesk.tsx:52`]. The skill’s main action also waits for the note [`skill/SkillHome.tsx:265–278`].

| WebKit median, ms | Mac run 1 | Mac run 2 | Phone layout run 1 | Phone layout run 2 |
|---|---:|---:|---:|---:|
| Navigation to usable Start review, eager → deferred | 308 → 267 | 273 → 246 | 1,138 → 1,129 | 1,106 → 1,087 |
| Learning click to editor mounted, eager → deferred | 74 → 92 | 69 → 83 | 274 → 275 | 255 → 273 |
| Navigation to usable Start review, full → filtered CSS | 308 → 295 | 273 → 274 | 1,138 → 1,139 | 1,106 → 1,153 |

The Mac entry response itself arrived 23 / 15 ms sooner through Playwright’s file delivery. How much of that carries over to local app assets is unknown. A failed first import recovered via Try again on both layouts. **Holding the editor chunk for 550 ms exposed a regression.** Pressing N about 220–235 ms after choosing Learning focused the current editor. With the trial, the note became visible but focus stayed on the sidebar button [run 1](run1/early-key.log) · [run 2](run2/early-key.log). `SkillDesk.tsx:87–106,259` tries to focus on the next frame only. Pressing after readiness worked. Any future split must preserve pending focus without stealing it back, selected quotes, serialized writes, drafts, Undo, drawing events, restored phone screens and offline chunk loading [F1032, `Notes.tsx:278–322`]. The smaller entry is not worth this trade.

**Skip the CSS split [WASTE-17].** Mac 384,538 → 348,569 bytes, phone 401,584 → 396,364. Parsing unique copies in WebKit saved 1.4 / 0.8 on Mac and 0.2 / 0.2 on phone. Home speed varied in both directions. I inspected the paired [Mac](run1/mac.jpg) and [phone](run1/phone.jpg) images in both themes and checked the [second Mac](run2/mac.jpg) and [phone](run2/phone.jpg) pairs. Same text, spacing, colours and controls. This covers Home only. A production selector filter could silently strip a shared rule, a portal style or later reuse of the phone class. Keep mixed lists, cascade order, preview modes, dark and reduced-motion rules, Dynamic Type and Bold Text [F1268]. The separate 17 obsolete rules left after the old skill page [`ca1792b2f`] save just 1,238 / 1,342 bytes. Leave mixed rules at `retro.css:124,372` intact. Do not add the two savings.

## Other checks behind the drops

- **Reader and Review [WASTE-05, 07, 08, 14].** The code test used the real tokenizer and WebKit ranges up to paint. Keep existing text nodes and Find, Listen and highlight ordering [D300, F331, F339]. History holds 50 steps [D82]. The snapshots share objects and clearing them leaves the current session reachable. Preserve live, paused and end-screen Undo, late saves and checks [F159, F3403–5]. The hidden skill test times an isolated hook, not the whole page. Keep one fresh preview on return after writes or Undo [D497, `147aa36bb`]. Only remove a subscription set if it still owns its key. Keep separate write counters and stale-read protection [`store.ts:61–62,138–146`].
- **Study and search [WASTE-11, 12, 15, 16].** A filtered review still needs whole-day progress, merged order, multi-skill membership and retired exercises in the peak [D63, `session-start-work.test.ts`]. The bench has no exercise-linked highlights or skill notes. Simulating links to existing Key points on 67 Learning sources raised the combined stats saving to 2.98 / 3.83. That pairing is hypothetical. Preserve archived tries, deletion and visibility distinctions, missing-source warnings including preview exclusions, and renamed or removed skill titles [F562, F563]. Share nothing across writes, Undo or day changes. Keep later forecasts, fitted parameters, old UTC logs, local days and the learner’s rating [D21, D22, D419, D491].
- **Session end [WASTE-13].** The bench has no past sessions. I varied 28 completed sessions per month with 30 ratings at finish, then repeated the hunt’s 24-month, 50-rating case. The ordinary finish saved 3.69–4.16 ms at a year and 6.25–6.38 at two years. These are the locked receipt step only. No wrong receipt or noticeable daily stall was established. A future change must keep raw reopen timestamps after a clock rollback, stacked quick quiz IDs, first-answer counts, comparison spacing, offloaded-log errors and checks that run after append [D76, F851, F1877, `sessions.ts:80–100,175–179,240–324`].

## Evidence and limits

[Run 1](run1/) · [Run 2](run2/) · [CLI counts](run1/inventory.md) · [production builds](run1/bundle.sh.log) · [bench measurements](run1/bench-db.log). The hunt supplied no visual pairs. The only visual comparison here is the CSS trial.

- I ran `sh "$W/prove.sh"` for the original probes twice in fresh processes. All generated libraries and transformed files stayed under this output directory. Six helpers checked intent, history and callers read-only. I ran every probe. Zircon read the newly built Mac entry. I used `sh "$W/bench.sh"` to seed twice because the supplied big library has 238 sources. Each standard ×4 bench had 953 sources, 1,056 exercises, 4,447 ratings, 14 skills and 590 due. Timings are local medians after warm-up in alternating order. “Paired saving” is the median of within-pair differences. They exclude process launch unless stated.
- For replay, run `prove.sh`, `bench.sh`, the listed `measure.sh` probes and `extras.sh` in that order from the root using `sh "$W/<script>"`. Run `timeout 54 bun "$W/prepare.ts"` before the code-colouring browser test. The UI wrappers are `release.sh`, `challenge.sh` and `live.sh`. The early-key challenge uses `key.cjs` separately. Compare Home images with `sh "$W/shots.sh" 1 2` and summarize timings with `python3 -B "$W/results.py"`. Process limit 54 seconds each. Large generated libraries and emitted app files can be regenerated from these scripts.
- I connected to the supplied WebKit with one context and one page at a time. Release tests used current Vite outputs with empty sound fixtures, reduced motion, Mac 1280×800 and touch phone 390×844 at 2×. Playwright fulfilled requests locally with recorded bench CLI answers on Mac and an in-page bench snapshot on phone. The Mac policy allowed the mock bridge in addition to the release connect list. The Feed interval callbacks were advanced manually. The release script policy was unchanged. Timing used 9 Mac and 5 phone samples per variant per run. The browser checks do not measure installed app launch or physical iPhone storage. Native appearance calls, drawing revisions, busy files and teaching replies were controlled. No AI, real account, installed app or live feed was used.
