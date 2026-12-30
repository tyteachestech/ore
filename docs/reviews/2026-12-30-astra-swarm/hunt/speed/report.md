# Ore speed hunt · 30 December 2026 · `653fec9c3`

## 1. Coverage

I started with this week's changes to Review, plans, skill notes and motion, then checked the previous sweeps, decisions and findings. Six helpers independently read three parts in pairs. I traced the code and ran each experiment myself in the supplied WebKit pages against the swarm's 238-source library. I covered launch, return to Home, a source, Learning, Search, Review from the picker through Undo and Leave, note and search input, block moves, highlight creation and edge movement, diagram focus and pan, and reading and stopping in a long book on both platforms. I also tested the Mac filter, Done and diagram editor drag, and iPhone Collected with Reduce Motion. I used No idea and Hard to avoid live AI. I skipped physical devices, native launch and file services, real iOS selection handles, AI grading, stress builds, the full suite and visual judgments. The Mac served the built app with the mock bridge. The iPhone served Vite development code with Strict Mode [`apps/desktop/scripts/sweep.ts:185–194`, `apps/desktop/src/main.tsx:52`]. The measurements describe these pages under concurrent load. Phone costs need a release-build check.

## 2. Findings

**Start with rating by click or tap.** The next question missed the 150 ms goal every time on both pages. A shorter landing kept the dot's final size and cleared the goal every time. The existing Mac speed check takes the faster keyboard path. The largest individual delays I could remove were two separate waits after lifting a finger and returning from Collected.

**How I ranked these.** Frequency is an assumption for a busy study day, since the supplied library gives no usage frequencies. I multiplied assumed uses by the higher applicable baseline median. This ranks exposure to each proven delay. It estimates neither time saved nor actual usage. The searches overlap, the two platforms are alternatives, and saving a reading position is background main-thread work. Do not add the scores.

| ID | Action | Assumed uses × measured ms | Exposure in ms | Independent reports |
|---|---|---:|---:|---|
| [SPEED-01] | Rate by pointer | 20 × 174 | 3,480 | Both Review helpers |
| [SPEED-02] | Check the source after No idea | 20 × 77 | 1,540 | `recall` only |
| [SPEED-03] | Lift after a steady selection | 4 × 318 | 1,272 | Both input helpers |
| [SPEED-04] | Paste a search | 3 × 257 | 771 | Both opening helpers, Mac filter from `navigate` only |
| [SPEED-05] | Stop scrolling near the start of a book | 20 × 33 | 660 | `input` only |
| [SPEED-06] | Leave a long edited note | 1 × 404 | 404 | `input` only |
| [SPEED-07] | Jump from Collected with Reduce Motion | 1 × 343 | 343 | `editing` only |
| [SPEED-08] | Open a broad set of text results | 1 × 257 | 257 | Both opening helpers |
| [SPEED-09] | Confirm a full Review | 1 × 142 | 142 | Both Review helpers |
| [SPEED-10] | Open a wide diagram | 1 × 84 | 84 | `input` only |

The pairs were `launch` and `navigate` for opening and search, `recall` and `session` for Review, and `editing` and `input` for reading and editing. The table credits the cause each independently identified. The trials and numbers are my checks. Prior finding numbers below identify safeguards to preserve. I found no evidence of those old failures returning.

**Reading the proof.** All times are milliseconds, shown as median (minimum–maximum) over five runs per version and platform. [The measurements](measurements.md) contain 655 observations in 131 five-run groups, including all five times, command starts, React root commits, DOM geometry reads and resize entries for every step. The last three are observable proxies for rendering and layout. They cannot count individual component calls or engine layout passes. [The probe](lab.cjs) uses `performance.now()` in the page, then the first animation frame with the requested result and the task immediately after. Interactive targets generally require a center hit. Passive content uses visible bounds. All timings exclude driver polling. The reading-position measurement isolates synchronous work after the scroll frame.

**Reproducing.** From the repository root, prefix each script below with `node codex-out/speed/`. For example, run `node codex-out/speed/pointer.cjs phone`, then `node codex-out/speed/pointer.cjs phone trial`. Run one command at a time on the supplied services. Unless specified, append `trial` to try the change and use `phone` for the iPhone. With no filename, scripts print results. To save new samples, pass a new filename ending in `.jsonl`. Browser patches are temporary and some match the built JavaScript at this revision. The scripts use the supplied scratch libraries, including real rating and undo commands there. `node codex-out/speed/summary.cjs` checks the recorded series and rebuilds the appendix offline. Source paths below are relative to `apps/desktop/src/` unless rooted at `apps/` or `packages/`. **Ship** means a candidate for the check and test-first fix rounds. Nothing was merged or changed in product code. No layout pitches.

### [SPEED-01] The next exercise waits for the dot after a click or tap · S2 · Both

**Proof** — `pointer.cjs` and `pointer.cjs phone`. Start Review, accept all skills, choose No idea, then click or tap Hard. Wait for a visible question with a different ID and undo between samples. Trusted pointer events missed the bench guide's under-150 ms goal in **5/5 on each platform**. The trial passed **5/5 on each**.

| | Supplied | Shorter landing | Median commands / commits | Geometry reads |
|---|---:|---:|---:|---:|
| Mac | 166 (161–168) | 116 (115–129) | 2 / 5 either way | 19 → 15 |
| iPhone | 174 (171–177) | 120 (119–136) | 2 / 4 either way | 19 → 13 |

**Cause** — `DayLine.tsx:95,127` sets 140 ms for landing and 120 ms for the drop. `Review.tsx:603–612,933` skips the wait for keys or reduced motion. `review-session.ts:736–739` waits for both persistence and landing. The trial shortened the wait to the 100 ms motion token and the drop to 80 ms. The dot reached radius 3 in all ten trials.

**Ship** — Use the shorter pair, keep the save barrier, immediate keyboard response, reduced motion, slide-to-rate feedback and double-tap guard [D467, F3053, F2427]. Check the motion on a device before merging. The `session` helper alone also flagged `apps/desktop/scripts/bench-ux.ts:149,182–183`. Its `button.click()` has detail 0. The same activation in `review.cjs` took 88 (86–90) on Mac, close to 86 (85–90) with the actual 2 key in `pointer.cjs key`. Cover a pointer activation separately so the bench catches this.

### [SPEED-02] The source arrives after the rating buttons · S2 · Mac

**Proof** — `review.cjs`, rows `reveal` and `passage`. Choose No idea on the first exercise. Hard appeared in 15 (14–16), but the source caption took **77 (68–90) → 29 (18–31)**. In 5/5, the source request started on reveal. In 5/5 trials the existing request was consumed instead. Commands during reveal went from one to zero and commits through the caption from four to three. Hard itself still took 16 (14–17).

**Cause** — `Review.tsx:409–419,469,1262–1292` calls `show` when checking the answer. `packages/cli/src/cmd-items.ts:400–411` returns the source including its body and annotations. Even the 1,344-character body in this run required the round trip. The trial started that one read while the question was visible, with at least 160 ms before reveal. It moved the read earlier and kept the passage hidden until the answer.

**Ship** — Keep at most one pending source read for the current exercise. Consume it only if the item, annotations and turn are still current. Drop it on pause, change or leave, and retry a failed read on demand. Keep the answer private until reveal [D59]. Check memory for book-sized sources and the immediate-answer case.

### [SPEED-03] Lifting a finger starts a second wait for the same words · S2 · iPhone

**Proof** — `reader.cjs phone`, then `mark.cjs phone`. Select words, hold still for 540–550 ms and release. Time lift to the highlight bar, with an additional check for an actionable Keep button on five different words. The bar took **318 (314–320) → 15 (9–18)**. For new selections, Keep took **315 (311–316) → 14 (7–15)**. Each group reproduced 5/5. No bar appeared while held. The words stayed selected. Both versions used zero commands, two commits and six geometry reads. Tapping Keep itself took 32 (31–34) versus 32 (31–32). The selection and lift were simulated with a DOM range and touch events. Keep used a Playwright tap.

**Cause** — `Reader.tsx:3990–4014` waits 300 ms for stability. When the finger is still down at expiry, `waiting` becomes true. The final lift calls `settle()` and schedules the full 300 ms again. The trial ran just that second callback on the next task.

**Ship** — When the last stability period has elapsed and the range is unchanged, revalidate and show the bar on the task after lift. Reset readiness on movement, scroll or selection change. Exercise cancellation, low words and moving handles on iOS. Keep the protection against the lifting finger hitting a bar that appeared underneath it [F2374].

### [SPEED-04] A pasted query waits for another keystroke · S2 · Both

**Proof** — `search.cjs` and `search.cjs phone`. Type `a`, then replace it with `durability` using `insertFromPaste`. Wait for a visible text snippet containing the query. All three paths delayed their single text search in 5/5. The trial removed only the search timer for the paste. Mac and phone kept the first 16 text results in the same order in 5/5. The Mac filter retained 92 rows in 5/5.

| Search surface | Supplied | Start on paste |
|---|---:|---:|
| Mac Search | 237 (231–240) | 89 (81–91) |
| iPhone Search | 257 (231–258) | 102 (86–135) |
| Mac All sources filter | 227 (226–229) | 107 (106–109) |

**Cause and ship fix** — `Palette.tsx:362–386` waits 150 ms, and `App.tsx:1348–1364` waits 120 ms. Mark the specific value produced by a completed paste and schedule its search immediately. Keep the delay for continued typing, handle composition, cancel stale results and preserve the pending-search guard before Ask [F1007]. The extra command sometimes visible on the Mac filter was an inbox poll.

### [SPEED-05] Remembering a reading position scans thousands of later paragraphs · S2 · Both

**Proof** — `reader.cjs book` and `reader.cjs phone book`. The supplied sources were short, so the page received a synthetic 646,781-character book with 8,000 paragraphs and 1,000 headings. After the book was ready, stop at 340, 480, 620, 760 and 900 px from the top. The first scroll frame was fast. After 150 ms idle, locating the last visible block synchronously occupied **33 (23–34) → 0 (0–0)** on Mac and **20 (20–21) → 0 (0–1)** on iPhone, rounded to milliseconds. The candidate set fell from 9,000 to 171 and median geometry reads between the first frame and save from 9,004 to 175 on both. The saved end offset matched in **5/5 per platform**.

**Cause** — `Reader.tsx:2630–2645,3463–3485` calls `blocksOf(...).findLast(...)` from the far end of the document. `Focus.tsx:11–12` queries the full article. `slabs.ts:244–251` still obtains a rectangle and child index for a block in an offscreen section. This work competes with the next interaction, even though the first frame has already appeared.

**Ship** — The trial searched only unparked sections for this flat fixture. In the fix, start at the section intersecting the bottom reading edge and walk earlier as needed. Retain a fallback for folds, unsplit text and missing geometry. Compare offsets at boundaries and across folded matter [F968, D468]. Keep saved files and sync unchanged.

### [SPEED-06] Closing a saved note rebuilds the same Markdown up to ten times · S2 · Both

**Proof** — `note.cjs` and `note.cjs phone`. Use the simulated 800-paragraph Learning note. Add Z to the last paragraph, allow 1.29 seconds for autosave, then choose Home on Mac or Back to Skills on iPhone. Mac took **105 (95–123) → 63 (44–65)**. iPhone took **404 (398–444) → 327 (322–331)** including the page transition. Every close rebuilt the Markdown and allocated an 801 × 801 comparison matrix eight times on Mac and ten on iPhone. The same eight or ten reads needed zero rebuilds on close in **5/5 each** with the trial. The Mac write stub saw one autosave per edit and 48,690 characters including the final Z. The phone used a substituted library response.

**Cause** — `Notes.tsx:129–133,184–190,365–387` and `editor/NoteEditor.tsx:346,384–385` pull text repeatedly during cleanup. The parse cache [F923] is still useful. Each pull still serializes and calls the longest common subsequence comparison in `editor/preserve.ts:70–74,127–137`.

**Ship** — Memoize the last successful pull by ProseMirror's immutable document identity inside the reader that captures this editor's original and baseline. Recompute on document change and discard on replacement or unmount. Keep the final synchronous pull, pending edit, merge and retry paths. Test a last keystroke followed immediately by close as well as a settled autosave.

### [SPEED-07] Collected waits for a slide that Reduce Motion has disabled · S2 · iPhone

**Proof** — `phone.cjs phone`. With reduced motion on, open the Retrieval-augmented source, then Collected. Activate “The key idea behind” and wait until the popup's note field can receive input. **343 (339–349) → 40 (36–41)**. In 5/5 the pane reported a `0s` transition but the jump still scheduled one 320 ms timer. The trial ran that callback on the next task. The field was usable in all five trials.

**Cause and ship fix** — `Reader.tsx:2602–2606,5241` always waits after switching to the source. `styles.css:3558` supplies the slide and `styles.css:2872–2874` removes it under Reduce Motion. Take the existing reduced-motion branch used elsewhere in the app and run the jump after the state change commits. Preserve the normal slide and the unobscured field [D461]. This is a runtime wait independent of the earlier test fix [F2924].

### [SPEED-08] Search builds 189 results before showing the first seven · S2 · iPhone

**Proof** — Compare `search.cjs phone` with `search.cjs phone batch`, keeping the 150 ms timer in both. In 5/5, only seven of the 189 mounted text rows were visible. Mounting the first 16 groups and appending the rest after two animation frames gave **257 (231–258) → 184 (174–210)** for the first matching snippet.

I ran a separate comparison with `full.cjs phone`, then with `batch`, then with `batch trial`. The last variant combines [SPEED-04] and [SPEED-08]. All 189 row identities and their order matched the supplied version **5/5 for both changes**, with one search each.

| Separate five-run comparison | First visible match | All 189 mounted | Commits / geometry reads through all |
|---|---:|---:|---:|
| Supplied | 226 (219–256) | 226 (219–256) | 6 / 22 |
| Stage the first 16 | 177 (173–201) | 244 (233–252) | 8 / 45 |
| First 16 plus immediate paste | 27 (23–52) | 87 (77–104) | 8 / 45 |

**Cause** — `Palette.tsx:368,475,603–634` requests up to 500 hits on iPhone, groups them and builds every row together. Rendering in stages alone made the entire list ready **18 ms later** in the second comparison. It brought the first usable screen forward. The two search improvements share the same wait.

**Ship with a guard** — Start with the paste fix. For broad results, bound subsequent batches, discard stale work and keep all results reachable in their original order [D401, D428]. Check arrow navigation into later groups, selection, VoiceOver and scrolling during append in a release build. Avoid a permanent result cap or a single large second render if it blocks the next key.

### [SPEED-09] Start review reads a preference after the picker closes · S2 · Mac

**Proof** — `review.cjs`, row `confirm`. Leave the all-skills picker open for at least 650 ms and confirm. First question **142 (141–143) → 89 (87–90)**. In 5/5, `settings` started after confirmation and finished before `session start` began. In 5/5 trials the picker had already read the setting. The confirmation still started a real session. Seven commits either way. Incidental inbox polling contributes to the command totals.

**Cause** — The optional plan check [#987] added a settings read at `ReviewCheckIn.tsx:38–46`. `ReviewPick.tsx:123–133` already requests plans and the opening queue while the picker is up [#918]. This new dependency is absent from that work. The previously fixed queue and plan sequence [F2327] remained fixed.

**Ship** — Request the setting alongside the existing reads when the daily check is still possible. Reuse `ahead.ts:12–30` with explicit invalidation on settings changes as well as day, wake and library changes [F2328]. Keep a live read when there was no picker or the prefetch failed. Preserve the choice to skip plans and show any eligible check-in before opening the actual session.

### [SPEED-10] A wide diagram tests label sizes that cannot fit · S3 · Mac

**Proof** — `diagrams.cjs`. After a warm-up, open a synthetic 26 × 8 grid of 208 boxes with 208 labels through the skill note's diagram-open event. Wait for the visible drawing and all 416 elements. **84 (81–104) → 41 (39–48)** with two commits and no commands either way. Canvas width measurements fell from **66,616 to 16,817** every time. The generated SVG contents matched the unmodified warm-up byte for byte in 5/5. This measures opening an already loaded scene. The phone uses the raw scene.

**Cause and ship fix** — `skill/DiagramFocus.tsx:233–240` asks for readable labels at the fit scale. `skill/legible.ts:16–21,28–62` wraps and measures every half-point step before rejecting oversized text. Even one line cannot exceed the inner height [`draw/model.ts:116–120`]. For plain childless rectangles, start at the first existing half-point step at or below `(height − 6) / lineHeight`. The trial simulated that bound on uniform 164 × 48 boxes with line height 1.25. Apply it per label, leaving other shapes, nested boxes, wrapping and collision checks alone.

## 3. Leads

- **Mac Undo** — Both Review helpers. `review.cjs` gave 129 (127–131) → 65 (64–76) by reusing the first exercise, but `history` differed from a fresh read 5/5. Reject that shortcut. Test returning fresh exercise data with Undo [`review-session.ts:822–842`, `Review.tsx:341–355`, `packages/cli/src/cmd-study.ts:241–243`].
- **Mac Leave review** — Both Review helpers. Overlapping the Dig and Try reads gave 262 (258–272) → 267 (255–272). The receipt and fresh Today still run in sequence. Isolate snapshot cost before changing anything [`review-session.ts:561,578–587`, `packages/cli/src/cmd-study.ts:400–402`].
- **Reopening a source** — Both opening helpers. `nav.cjs` skipped a no-op `opened` within ten minutes, reducing source-related commands through settling from 6 to 3 on Mac and total starts from 10 to 5 on iPhone. The Mac paragraph took 95 (90–115) → 108 (91–111). No proven frame win [`reader-source.ts:80–81`, `packages/core/src/items.ts:824–830`].
- **One slow Mac key sample** — The initial listener missed the rating command and recorded 86 (84–548) across five key presses. The early capture listener counted both commands and gave 86 (85–90). The cause of the 548 ms sample remains unknown [`pointer.jsonl` and `keyboard.jsonl`].
- **Short iPhone drag target** — One simulated edge move from “version” to adjacent “is” timed out. Five moves to longer words succeeded. Check hit testing around the knob with a real finger before treating this as an app failure [`Grab.tsx:92–115`].

## 4. What held

- **Launch and Home** — Navigation to usable Start review with local storage cleared took Mac 221 (217–226), iPhone 521 (513–523). Saved Today gave 170 (167–174) and 287 (285–352). Returning in the app took 55 (42–63) and 57 (39–64). These are web page launches with potentially warm caches.
- **Open a source or skill** — The article paragraph appeared in 95 (90–115) on Mac and 89 (86–95) on iPhone. Learning's note editor appeared in 123 (101–130) and 82 (61–100). Both opening helpers saw repeated catalog work. Collapsing four phone scans to one gave 79 (62–84), too small to recommend.
- **Search and typing** — Search opened in 22 (22–24) on Mac and 35 (27–40) on iPhone. A local one-letter result took 9 (8–9) and 20 (18–27). Removing background list work did not provide a 30 ms gain.
- **Review** — Picker feedback took Mac 42 (34–52), iPhone 40 (39–49). Phone confirmation took 59 (57–59), Undo 25 (25–31), Leave 40 (39–41). Sharing the Mac Done reads identified by `launch` and `recall` saved a command but gave 19 (15–22) → 18 (16–21).
- **Rating remount** — The `session` helper's proposed guard against briefly mounting the old question gave Mac 166 (161–168) → 165 (162–166) in `pointer.cjs gate`. It did not explain the landing delay.
- **Note editing** — The 800-paragraph note displayed a typed character in 3 (3–16) on Mac and 4 (3–16) on iPhone. Mac's insertion line took 20 (20–22), phone Move up 3 (2–4). Both input helpers flagged repeated geometry reads. The ten-step Mac auto-scroll trial cut 24,090 to 8,130 reads but took 165 (164–166) → 166 (162–167).
- **Typing in a highlight or label** — In `typing.cjs`, the five letters of “learn” appeared in the highlight field in Mac 6 (4–17) and iPhone 8 (6–16). In `typing.cjs diagram` the Mac label took 15 (4–59), with the slowest sample on the first letter. Diagram focus on the phone has no Edit action [`skill/DiagramFocus.tsx:346`].
- **Highlight movement** — Mac creation reached the popup in 15 (12–21). Five synthetic edge moves to changed words took Mac 9 (7–17), iPhone 10 (9–15). The phone series targets longer words as described above.
- **Long scrolling** — First changed offset took Mac 2 (1–14), iPhone 1 (1–2). At 80% the `editing` helper's heading scan trial cut median first-frame reads from 848 to 55 on both. The original frames already took 5 (5–8) and 3 (2–3). Mac still indicated Chapter 802 on the flat fixture.
- **Diagrams** — Pan took 10 (9–11) on Mac and 11 (10–12) on iPhone. Restricting connected-box work in the Mac editor, suggested by `editing`, removed 208 width measurements per move but gave 15 (6–19) → 16 (6–16).
