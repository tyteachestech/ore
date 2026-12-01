# Stretcher — real-use round 8

Across three compressed visits, November 30, December 1 and December 2, 2026 (08:00 Pacific starts, forward-only clock changes), I imported and revisited 300-character titles, emoji, Arabic/Hebrew mixed with English, Chinese/Japanese, a 40-column table, 500 code lines, heavy math, symbols without words, an empty file, and a 400,000-word source. I used the Mac release bridge and the separate iPhone IndexedDB library, reviewed real Mac-generated exercises, renamed skills and collections to 300 characters and emoji, and inspected Home, Sources, Reader, skills, Review/endings, Settings and search. Mac layouts included 800×600, 1280×800 and 2560×1440; phone was 390×844. Reduced motion was enabled, light/dark reading pages were checked, and the app’s reading size was raised to 26 px. Two reproduced content issues and one recovery UX miss remained; no crash or text loss was observed. This was a content-focused sample, not every possible source × screen × size × theme combination. Native iOS keyboard/simulator, OS-wide large text, sync delivery, missed days, goal/bonus laps, injected failures and diagrams were not exercised; no diagram was encountered. Phone AI was unavailable as specified. No repository files or live user library were changed.

## Findings

### 1. Inline math in an imported Markdown file stays raw — S2, Mac and iPhone

**Learner cost:** on both reading days, the formula explaining the rendered equation remains markup. Understanding why required reading code and importing a repaired companion. The displayed body is intact but is not ready to learn from.

1. From a fresh Mac page with the supplied bridge scripts, open Add and enter the absolute path to `codex-out/stretcher/inputs/math.md`. On iPhone use Add → Choose a file or photo and select that file.
2. Open **Memory models and heavy mathematics**. Read “Retention is …” and the matrix’s explanatory paragraph. The input contains `$R(t)=e^{-t/S}$`, `$S$`, `$t$` and `$0.8+0.2=1$` inline, and double-dollar display equations.
3. Leave the source, reload the page, and reopen it on the next simulated day. The problem remains.
4. As a comparison, import `inputs/math-native.md`, which uses Ore’s double-dollar inline form. Its inline formulas render.

**Actual:** inline dollar delimiters, exponent syntax and braces show as text; display equations and matrices render. **Expected:** normalize supported imported mathematical notation into Ore’s internal form, preserving formulas and ordinary currency. The user should not have to rewrite imported material.

**Reproduction:** 2/2 openings per platform, across Days 2 and 3; the companion rendered on both. This is an actual file import, unlike F126’s demo seed that bypassed import. It is not the open PDF extraction issue F148.

**Screenshots:** [Mac small/light/large text](shots/d2-math-800-light-large.png), [Mac repeat](shots/d3-math-raw-repeat.png), [phone initial](shots/phone-d2-math-raw.png), [phone repeat](shots/phone-d3-math-raw-repeat.png), [phone double-dollar comparison](shots/phone-d2-math-native.png).

**Suspected location:** `packages/core/src/ingest/index.ts:70` (`markdownFile` returns the math unchanged, through line 86); `apps/desktop/src/math-md.ts:12` intentionally disables single-dollar parsing. Web imports already have `inlineMath` in `packages/core/src/ingest/web.ts:264`, used at line 580.

**Suggested fix:** normalize unambiguous inline math at Markdown intake using the established import normalization, with currency and fenced-code guards. Keep D38’s internal double-dollar convention; do not globally turn dollar prices into formulas.

### 2. Arabic/Hebrew source titles keep a left-to-right base direction — S2, Mac and iPhone; residual F286 coverage gap

**Learner cost:** a source’s mixed-language title changes reading order at the top of an otherwise correctly directed article. The English suffix is presented on the right of the leading Arabic/Hebrew phrase, reversing the title’s expected progression.

1. From a fresh page import `inputs/arabic.md` and `inputs/hebrew.md` through Add, using a file path on Mac or the phone file chooser.
2. Open **التعلم بالتذكر — Retrieval 2026**. Compare its title with the Arabic body and numbered list.
3. Open **למידה וזיכרון — Recall 2026** and make the same comparison.
4. Leave, reload and reopen each source. The mixed title order is unchanged.

**Actual:** both title elements inherit `direction: ltr`; the leading RTL phrase is on the left and the English suffix on the right. Body paragraphs and list numbers correctly use RTL. **Expected:** the title’s base direction follows its own first strong character; the English phrase still reads internally left to right.

**Reproduction:** both language fixtures on Mac Day 1 and phone Days 1 and 3 (2/2 independent titles per platform; phone repeated after reload). No characters were lost.

**Screenshots:** [Mac Arabic](shots/d1-arabic-ready.png), [Mac Hebrew](shots/d1-hebrew.png), [phone Arabic repeat](shots/phone-d3-arabic-repeat.png), [phone Hebrew repeat](shots/phone-d3-hebrew-repeat.png).

**Suspected location:** `apps/desktop/src/Reader.tsx:4167`–4173: the source-title `h1` has no `dir="auto"`, unlike the rendered article’s directional blocks.

**Suggested fix:** apply automatic text direction to the source title, including its editing field where appropriate. Add coverage for mixed RTL/English titles to the existing language journey. F286’s body/list fix still works; this report identifies its uncovered title case, not a demonstrated regression of that guard.

## UX misses

### Empty phone imports promise a Mac retry even when the cause is already known

**Where:** iPhone Add and Home’s Coming in list, Days 2–3. Choose the zero-byte `inputs/empty.md` twice through Add → Choose a file or photo. Each attempt says “Couldn’t read empty.md here. Your Mac will try it.” Home then has two pending rows saying “Found no text to read in that. Your Mac will try it.” Both persist after the next-day reload. The Mac refuses the same file with a next step instead (2/2 attempts).

**Expected:** distinguish a phone limitation from an empty input. I should replace the file or paste its text, rather than expect another device to recover nonexistent content. **Suggested change:** do not enqueue a known zero-byte/no-text Markdown file for retry; show the permanent error and recovery action immediately. Preserve Mac handoff for formats the phone truly cannot read. The actual Mac sync worker was not run, so this observation concerns misleading guidance and pending clutter, not a demonstrated endless retry loop.

**Evidence:** [first phone attempt](shots/phone-d2-empty-refused.png), [second attempt](shots/phone-d2-empty-repeat.png), [two pending rows next day](shots/phone-d3-coming-in.png), [Mac refusal](shots/d2-empty-repeat.png), `phone-audit.json` (two inbox entries). Relevant UI: `apps/desktop/src/phone/PhoneApp.tsx:734`, `apps/desktop/src/phone/AddLink.tsx:235`.

### Long-source highlighting has a noticeable pause

**Where:** Mac, final paragraph of the 400,000-word source. Double-clicking near the final marker took **978 ms** and **2,317 ms** to show the highlight popup. This is a 9,734-character sentence because the generated paragraph has no punctuation; sentence selection is intentional under D224. A note saved with the second selection remained intact. The phone’s double-tap reached its popup in **105 ms**.

**Expected/change:** keep selection feedback immediate, then finish persistence work without delaying the popup. Profile this case before changing the implementation; the timings alone do not isolate parsing, anchoring or rendering. First-feedback timing was not separately captured, so this is a measured hesitation, not a confirmed multi-second blank state. [Mac saved selection](shots/d3-big-final-highlight.png), [phone selection](shots/phone-d2-big-highlight.png).

## Known rows seen again

- **F286:** title-specific direction gap above; the original body paragraphs and numbered lists work correctly. No claim that its existing guard regressed.
- **F126:** similar raw formula symptom, but the failing path here is Markdown file intake. Its demo-seed fix was not retested.
- **F1036 passed:** Review this source on a new phone source says it has no exercises and explains that the Mac drafts them after Finish. [Screenshot](shots/phone-d3-no-exercises.png).
- No recurrence established for the explicitly excluded open rows, or for the fixed F982–F1074 cases reviewed before this run. This is not a full regression certification.

## What passed

- All 12 accepted Mac source bodies match input text; every original file matches its input bytes. The empty file produced no Mac source. See `source-verification.json`.
- All 12 phone source-body hashes match the inputs after reload, including the complete 400,000-word source. See `phone-source-verification.json`.
- The large source reopened to visible text in **249 ms Mac / 298 ms phone**; Find reached its final unique marker in **21 ms / 23 ms** once the document was drawn.
- Programmatic scroll-to-end proxies completed in **15 ms Mac / 24 ms phone**; phone outline navigation to Section 100 took **57 ms**. These are not native scrolling frame-rate benchmarks.
- A final-paragraph highlight with a note persisted on both devices. The earlier untouched Mac highlight was correctly cancelled by Esc, not lost after save.
- All 40 table columns remained reachable in a local horizontal scroller; covering the final cell and making its exercise worked on Mac. Phone final-column cover also worked.
- All 500 code lines were retained; Find reached line 500 in **514 ms Mac / 265 ms phone**.
- Display equations, matrices, long fractions and double-dollar inline math rendered; wide math scrolled inside its own container.
- Arabic/Hebrew body text and numbered lists kept RTL ordering; Chinese, Japanese and emoji bodies stayed intact.
- 300-character source, skill and collection names persisted; skill and collection emoji renames survived reopening. Mac sidebar/search and phone drawer contained the names without hiding their controls. A very long Mac reader title took 638 px with the note panel open at 800×600; this required scrolling but was not classified as clipping.
- Mac Fact answer **40** was saved with Good. A real Explain grade recognized both key points, showed a waiting state, and stored vendor/model/prompt metadata. The learner’s Good rating remained the recorded rating even though AI suggested Easy.
- One Mac exercise was rated from each content category: long title, Arabic, Hebrew, Chinese, Japanese, emoji, table, code, native math, symbols-only and large source. The unrepaired math copy remained a reading comparison.
- Phone reviews of seeded exercises saved across all three dates. New phone imports correctly explained the absence of AI exercises.
- The sampled Home, Sources, Reader, skill, Review/end, Settings and search layouts remained usable with reduced motion, narrow/wide Mac windows, light/dark reading pages and 26 px reading text. No modal became impossible to dismiss in these visits.

## What the files say about the days

Mac records are in `audit-final.json`; phone records are in `phone-audit.json`, read from that page’s IndexedDB because it is the active phone filesystem. The on-disk phone seed is not the page’s saved state.

| Day | Mac ratings / new exercises / active review | Phone ratings / new exercises / active review |
|---|---|---|
| Nov 30 | 1 / 0 / 21.773 s | 1 / 0 / 0.105 s |
| Dec 1 | 1 / 1 / 49.480 s | 1 / 0 / 0.094 s |
| Dec 2 | 10 / 10 / 52.737 s | 1 / 0 / 10.064 s |

The Mac Day 1 Again scheduled that exercise for Dec 1 at 08:02:20.190. Day 2’s table Good scheduled it for Dec 4 at 08:01:11.849. Day 3’s Explain Good scheduled it for Dec 5; the nine new Again ratings scheduled those exercises for Dec 3. The phone’s repeated seed Again ratings advanced its due date from Dec 1 to Dec 2 to Dec 3. No rating appeared on the wrong simulated date. The Mac’s Day 3 count reached the configured ten new exercises; exceeding the cap was not attempted.

Endings matched their sessions: one miss after Again, one kept after Good. Each platform’s daily review time stayed below one minute; Home/end displays were consistent with that. The first two phone ratings were automated immediately for layout coverage, so their subsecond duration must not be treated as a human learning session. These visits did not meet the ten-minute goal or test the bonus lap.

Time counting was checked against `packages/core/src/study.ts:142`–145 (sum rated elapsed time, capped at three minutes per exercise) and `apps/desktop/src/review-session.ts:429`–457 (time away and time reading an opened source are excluded). Reading/importing time does not fill the review ring. Grade waiting is inside the active exercise interval.

## Where the minutes went

A complete wall-clock diary was not captured. The table gives verified active review time and **lower bounds from timed operations**, not fabricated reading dwell times. “Reading” excludes human dwell, screenshot inspection and debugging; adding excludes unmeasured imports and background enrichment. Waiting overlaps these categories and must not be added again. Lost time was not separately timed; no saved content was lost.

| Day | Review | Reading operations (dwell unknown) | Adding operations | Waiting included above | Lost / friction |
|---|---:|---:|---:|---|---|
| Mac 1 | 0.363 min | 0.0003 min | 0.031 min | review picker 0.831 s; long-title import 0.809 s | RTL title order; long-title scroll, untimed |
| Mac 2 | 0.825 min | 0.030 min | 0.024 min | highlight 0.978 s; source review 0.819 s | understanding raw math and creating comparison, untimed |
| Mac 3 | 0.879 min | 0.039 min | none measured | grade 8.217 s within review; highlight 2.317 s | math still raw; no saved-data loss |
| Phone 1 | 0.0018 min | 0.0007 min | 0.0072 min | emoji import 0.143 s; review open 0.111 s | mixed title ordering, untimed |
| Phone 2 | 0.0016 min | 0.0125 min | 0.0151 min | big import 0.543 s; reopen 0.298 s | two useless empty-file queue entries; raw math |
| Phone 3 | 0.168 min | 0.0004 min | none measured | scroll proxy 0.024 s | both content issues and pending empty files persisted |

## Felt slow

All valid measured action endpoints are below, slowest first, including fast operations for comparison. Measurements use `performance.now()` around the action, except the separately observed grading-command duration. Import endpoint labels distinguish confirmation from full reader readiness. They do not measure background AI completion. No trace established a silent interval exceeding one second or measured the first visible response to every press. The phone initial-open sample (1,343 ms) crossed a navigation clock reset and is excluded; script locator errors are also excluded.

| Day | Action endpoint | Time |
|---|---|---:|
| 3 | Explain: real grading command completed; Checking your answer was visible | 8,217 ms |
| 3 | 400,000 words: double-click final unpunctuated sentence → highlight popup (note saved) | 2,317 ms |
| 2 | 400,000 words: double-click final unpunctuated sentence → highlight popup (then cancelled with Esc) | 978 ms |
| 1 | Day1 picker to exercise | 831 ms |
| 2 | Day2 table source review opens | 819 ms |
| 1 | Import 300-character title | 809 ms |
| Phone 2 | Phone import big | 543 ms |
| 2 | 500-line code Find last constant | 514 ms |
| 2 | Import big to saved response | 459 ms |
| 2 | Import code to saved response | 321 ms |
| 1 | Arabic import → dialog closed (not full reader readiness) | 305 ms |
| 2 | Import math to saved response | 299 ms |
| 1 | Import hebrew to confirmation | 298 ms |
| Phone 2 | Phone 400000 words reopen to text | 298 ms |
| 1 | Import table to saved response | 283 ms |
| Phone 2 | Phone Find code line 500 | 265 ms |
| 2 | 400000 words reopen to visible text | 249 ms |
| 2 | Import math-native to saved response | 230 ms |
| 1 | Day1 rate Again to next exercise | 208 ms |
| Phone 2 | Phone import math | 202 ms |
| 1 | Import emoji to saved response | 151 ms |
| Phone 1 | Phone import emoji | 143 ms |
| 2 | Empty source refusal repeat | 134 ms |
| Phone 1 | Phone Day1 review opens | 111 ms |
| Phone 2 | Phone big paragraph highlight | 105 ms |
| Phone 1 | Phone import hebrew | 70 ms |
| Phone 1 | Phone import chinese | 64 ms |
| Phone 1 | Phone import arabic | 61 ms |
| 1 | Day1 Start review | 60 ms |
| Phone 2 | Phone outline to Section 100 | 57 ms |
| Phone 2 | Phone import math-native | 54 ms |
| Phone 2 | Phone import code | 54 ms |
| Phone 2 | Phone import wordless | 54 ms |
| 3 | Explain: Check → answer reveal; grading still pending | 49 ms |
| Phone 1 | Phone import japanese | 48 ms |
| Phone 1 | Phone import table | 48 ms |
| Phone 1 | Phone table scroll to column 40 | 43 ms |
| 2 | 400000 words scroll top | 29 ms |
| Phone 3 | Phone big scroll end proxy | 24 ms |
| Phone 2 | Phone 400000 words Find final marker | 23 ms |
| 2 | 400000 words Find final marker repeat | 21 ms |
| 1 | 40-column table scroll to last column | 19 ms |
| 2 | 400000 words scroll end | 15 ms |

## Reproduction material and limits

- `make-inputs.cjs` generates the principal fixtures; `inputs/math-native.md` is the explicit double-dollar comparison. Input files are synthetic and shareable. Large inputs live only under `inputs/`.
- `log.md` is the friction log; `timings.jsonl` retains raw labels. The log/report correct the misleading original “word highlight” labels and distinguish answer reveal from completed grading.
- Source and review audits contain compact summaries, not full library dumps. Screenshots are under `shots/`, at 2× resolution.
- Both devices had one page open for their full three-day journey, one context at a time. Only those owned contexts were closed. No servers or shared browser were started/stopped.
- Phone taps used Playwright tap. The final collection rename used a synthetic touch-start hold to reach the actual menu, then normal UI editing. Native finger-hold recognition, keyboard occlusion and scroll inertia remain unverified.
- Reading size is the app’s own 26 px setting, not an approximation of system-wide Dynamic Type. Large UI text outside the reader was not simulated.
- This run did not independently exercise every source on every screen at both Mac extremes, or every theme combination. Screenshots document the sampled combinations; no blanket claim of all-layout coverage is made.
- Findings only: no fixes, tests, repository changes, commits or pushes. The audit artifacts stay in `codex-out/stretcher/`.
