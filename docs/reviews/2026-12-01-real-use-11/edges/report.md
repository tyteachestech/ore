# Edges — Settings and the edges, three Mac days

Used the supplied release Mac app in connected WebKit on **December 1–3, 2026**, starting each day at 08:00 Pacific and moving forward only. Day 1 was entirely keyboard-driven: Home, review and its ending, Add, reading, a highlight, ⌘K and Settings. Days 2–3 covered every Settings section and each available control class, persistence, failures, narrow windows, a real tutor reply, a small saved diagram and Quick Quiz. **One new S3 finding, with both its slow-read and failed-read paths reproduced twice.** No confirmed data loss or recurrence of a fixed finding. These were compressed visits, not three full-length human study days. Native notification delivery, login startup, Finder, global shortcut registration, actual audio output and PDF-reader installation/removal cannot be certified here; provider and per-job changes were disabled by ORE_AI. No iPhone, full new-limit exhaustion, missed calendar day, long Explain answer, or exhaustive permutation of every shortcut binding. Earlier report summaries, relevant full reports and findings through F1111 were checked for duplicates. Checkout: `b27c47e4ad9351207a73a3819022524d3c381442`.

[Friction log](log.md) · [All timings](felt-slow.md) · [Saved-file reconciliation](audit.json) · [Persisted device preferences](preferences.json)

## Findings

### 1. Settings hides the daily controls while loading, then offers no retry if the read fails

**S3 · Mac · slow read 2/2, failure 2/2.** The learner trying to change a goal or reminder sees a convincing but incomplete Review tab. A temporary failure requires discovering that Settings must be closed and reopened. This is one missing read-state/recovery flow, not two independent findings.

Steps from a fresh main page using bridge 1777:

1. Open Settings with ⌘comma, choose **Review**, then close it. This remembers the section.
2. Set the documented test hook `window.__ORE_SLOW = { settings: 2500 }`.
3. Open Settings again. Look at Review after 1.2 seconds, then wait for its daily-goal controls.
4. For the failure variant, close Settings, clear the slow hook and set `window.__ORE_FAIL = { settings: "Test: library unavailable" }`. Reopen Settings.
5. Clear the failure hook while Settings remains open. Switch to General and back to Review. Look for a recovery action.
6. Close and reopen Settings to recover. Repeat from a reloaded page.

**What happened:** During loading, Review showed only the Quick Quiz shortcut, menu-bar and login controls. Minutes a day, Weekdays only, New exercises a day, the routine, reminder and Remix were absent. There was no loading text or placeholder explaining their absence. They became available after **3,108 ms** and **3,118 ms**, including the injected 2,500 ms delay. In the failed-read variant, the error appeared above the same partial form. Clearing the fault and changing tabs left it incomplete; there was no Retry button or instruction to reopen. Reopening recovered both times.

**Expected:** Say that saved settings are loading; if they cannot be read, explain how to retry without leaving the sheet. Never make the partial form look like the whole Review section.

**Evidence:** [Day 2 loading](d2-settings-loading.png), [fresh-page repeat](d3-settings-loading-repeat.png), [failed read](d3-settings-read-failure.png), [failed-read repeat](d3-settings-read-failure-repeat.png). Timings use `performance.now()` from opening Settings to the goal group becoming visible; the screenshot was taken during each wait. These are controlled delay/failure tests, not claims that ordinary settings reads always take three seconds.

**Suspected location:** `apps/desktop/src/Settings.tsx:101` starts with null data; `:110–118` reads once and stores only an error on failure; `:403–404` omits the daily sections while data is absent. Section changes do not trigger a new read.

**Suggested fix:** Give the settings read explicit pending and failed states, show a short loading indication when it takes time, and provide Try again beside a failed read. Keep the device-only controls usable while clearly identifying the settings that are still unavailable.

## UX misses

- **Keyboard-only Settings traversal was hard to understand in this WebKit configuration.** Plain Tab reached the selected section, goal groups and routine field, but skipped switches and ordinary buttons. A bounded 45-press Option-Tab attempt did not produce a complete traversal either. I read `Trap.tsx` to learn about WebKit's Tab/Option-Tab distinction. I expected a clear route through the settings. Verify this on the native Mac with Full Keyboard Access both off and on; if the same behavior occurs, put a concise explanation in keyboard help. **Not a confirmed product defect:** browser keyboard mode was not controlled, and the focus never demonstrably escaped a still-open Settings sheet. The failed field-typing attempt in the log was a tester navigation mistake, not saved-text loss.
- **Unsupported 500 px layout is cramped enough to lose controls.** With the reader's note open, the toolbar overlaps and the source becomes a very narrow column; source titles and list columns truncate severely. [Reader](d2-reader-500.png), [All sources](d2-all-sources-500.png). The native Mac window's minimum is **720 px** (`apps/desktop/src-tauri/tauri.conf.json`), so this is a requested stress observation, not a supported-window finding. If smaller windows become supported, collapse a pane before the reader reaches this width. No change is requested to the current minimum.

## Settings control coverage

Changes were made through the app. Local preferences were checked again in a fresh page in the same context; library settings were checked in this tester's `skills.yaml`.

| Section / control | What was exercised and what was verified |
|---|---|
| General / Skill tags | Icon and name → Icon only; source lists changed to icons and the choice survived reopening. |
| General / Diagram style controls | At the pointer → Always shown; persisted as `panel`, and selecting the saved map showed the style panel. |
| General / Library folder | Show in Finder pressed. Native opener is a no-op in the bridge; actual Finder reveal unverified. |
| General / Sound effects, Mole's voice | Both switched off and stayed off after a fresh page. Actual sound output not tested. |
| Reading / Width | Narrow, Wide and Medium exercised; final Wide persisted and affected the reader. |
| Reading / Text size | Bigger, Smaller and Default exercised; final 18 persisted. |
| Reading / Line spacing | Tight, Loose and Normal exercised; final Loose persisted and affected reading/sample text. |
| Reading / Page and font | Light/Dark and Geist/Charter exercised; final Light and Charter persisted. Light reader controls remained readable at supported widths. |
| Review / Minutes a day | Keyboard 10→5→10, later 5; saved. Injected full-disk rejection rolled 10 back to 5 with a plain-language error; successful 10 followed by Undo returned to 5. Home used the saved goal. |
| Review / Weekdays only | Enabled and persisted. These three dates are weekdays; actual weekend behavior was not exercised. |
| Review / New exercises a day | Set to 0 and persisted. All later rated exercises had prior review records; no first review was recorded. A full queue/exhaustion test was not performed. |
| Review / When you review | Enter saved `morning coffee`; Home displayed the cue and it survived both day changes. |
| Review / Reminder | Off→08:30, later Off→08:30 again. Saved `reminder: 08:30`; device reminder preference matched. Native scheduling/delivery unverified. |
| Review / Quick quiz shortcut | Recorded Ctrl-Option-X, turned it off, recorded the default Ctrl-Option-Q again. UI and local preference changed. Native registration unverified. |
| Review / Show in menu bar | Enabled; `ore.tray: on` survived a fresh page. Native tray display unverified. |
| Review / Open at login | Pressed; bridge returns null for the native request, so it returns off. This is a harness limitation, not evidence of a failed native save. |
| Review / Remix exercises | Changed on and off during the run; final false persisted. No long-term remix-generation claim. |
| AI / Provider | Correctly said **Set to codex by ORE_AI in the app's environment**; provider choices disabled. |
| AI / Model | Menu offered Codex models; GPT-6.2-Sol saved under `models.codex`. Real tutor log confirmed `gpt-6.2-sol` and `tutor@22`. |
| AI / PDF reader | Installed status displayed. Remove was tested only with `tables --remove` explicitly failed before reaching the CLI; error shown and installed state retained. Actual Remove/Download/Cancel skipped because the model is a shared Mac installation outside this tester's folder. |
| AI / By job | Tutor, Checking answers, Writing exercises, Ask your library all visibly disabled under ORE_AI; not forced enabled. |
| Keyboard shortcuts | Search by name and by keys; record, remove, per-binding reset, conflict Replace and Reset all. Ctrl-Option-H actually revealed a review hint and more on the next press. Final keymap reset to defaults. Not every individual binding was rebound. |

## Known rows seen come back

**None confirmed.** F1002's wrong-provider model menu did not recur. The Quick Quiz recorder accepted a changed combination (F147); no delayed-focus recurrence was established. Settings preference changes staying off Undo are the settled F275 behavior, not a new bug. Goal changes did support Undo.

The forced `Math.random = () => 0.1` used for the cart ending also caused duplicate IDs in an initial diagram. That drawing's repeated labels were a **test artifact**. I reopened the main page without the override, cleared/rebuilt the map through the app, and confirmed Coffee → Retrieval → Memory saved and reopened correctly. The `d3-diagram-*` images are invalid as product evidence; use `d3-valid-diagram-*`. No F-number is assigned to this artifact.

## What passed

- Keyboard-only Day 1 reached Home, Add, reader, a saved highlight, review, ending, command palette and Settings without mouse or programmatic focus.
- Enter started review; No idea and a rating key worked; Escape ended and left the session.
- Pasted multiline source added in 821 ms and saved intact; real background prequestions and skill suggestions arrived.
- The one highlight and the new source survived both day changes.
- Settings persistence and effective reader/list changes passed for the options listed above.
- Failed goal save reverted its optimistic choice and explained disk space; retry and Undo worked.
- Quick Quiz used the `quiz` window label and `quiz-open` event at the native 640×460 size, preserved its interrupted draft, recorded two ratings and stopped at the goal.
- Quick Quiz's goal ending had reachable Keep going and Done; no next-question flash was observed at the ending.
- The main Review and ending worked after the daily goal; bonus progress showed on the ring.
- A small diagram saved, reopened and retained its three ideas and two link labels with normal randomness.
- Home, All sources, empty Feed, Reader with note, floating tutor, Learning, all Settings tabs, Add, command palette, Review question/answer and ending were checked at 900, 720, 700 and 500 px; no new twice-confirmed obstruction at 720 px or above.
- Real tutor reply arrived with a visible wait state, and its saved model matched Settings.
- Five ratings and their session receipts reconciled with the scratch library; no rating was lost or duplicated.

## Saved days and counts

All dates below are Pacific. The page clock was moved with `setSystemTime`, never installed/frozen. Quick Quiz's clock was copied forward from the main page, then the main page moved forward to match it. No direct library mutation was used.

| Day | Ratings | Counted review | End receipt / checks |
|---|---:|---:|---|
| Dec 1 | 1 Again | 27,961 ms | Receipt: 1 review, 0 kept. Due moved to Dec 2 at 08:00:57; it was correctly not yet due at the next day's 08:00 opening. Home later showed <1 minute. The first ending screenshot was early in its animation, so its final ring is not claimed verified. |
| Dec 2 | 1 Good | 52,870 ms | Receipt: 1 review, 1 kept, 1 rescued, 24 depth days, Teaching cut. Next due Dec 21. Home showed <1 of 5. |
| Dec 3 | 2 Good in Quick Quiz, 1 Hard in main | 353,302 ms | Quick receipt: 2 reviews/2 kept/2 rescued, 33 depth days; main: 1 review/1 kept/1 rescued, +2 depth days. Quick goal ring was accessible as 6 of 5 minutes; main ending showed 6 and the bonus dots. Next due Dec 7, Dec 24 and Dec 5 respectively. |

Counting caps each rated exercise at 180,000 ms (`packages/core/src/study.ts:145`). Quick Quiz's raw 202,407 + 170,699 ms therefore counted as **350,699 ms**; main added 2,603 ms. After the goal, `Ring.tsx:73` rounds minutes, so both 350,699 and 353,302 ms display as **6**. Before the goal it uses whole minutes, with `<1` for nonzero time below a minute. The 330 seconds explicitly advanced in Quick Quiz were simulated thinking time, not real wall time.

All five rated exercises had one earlier saved review, consistent with the zero-new setting after Day 1. The entire ranked due queue and total due counts were not independently recomputed; this is a check of the exercised schedules and receipts, not a claim about every seed exercise. Two interrupted Quick Quiz/main sessions ended with zero ratings and correct zero-review receipts. The new source remained Reading; its prequestions and enrichment metadata saved. No Finish/exercise-drafting completion is claimed for it.

## Where the minutes went

These buckets are deliberately not added together: app review time includes simulated thinking; UI waiting overlaps the activity. Reading/configuration time was not separately instrumented, so a full human-time budget cannot be reconstructed.

| Day | Review | Reading / configuration | Adding | Measured waiting | Lost / recovery |
|---|---:|---|---:|---|---|
| 1 | 0.466 min | Read short cue/retrieval text; highlight; keyboard Settings/navigation, not separately timed | 0.821 s to usable reader; typing unmeasured | No confirmed silent wait over 1 s captured | One mistaken Tab sequence; 45-press bounded Option-Tab attempt. Recovery time unmeasured; no saved work lost. |
| 2 | 0.881 min | Every Settings section, narrow windows, tutor; not separately timed | None | Tutor bridge 12.095 s with progress; injected Settings openings 4.814 s and 3.108 s | Incomplete Settings form; no data loss. |
| 3 | 5.888 min, including simulated thinking | Persistent settings, small diagram, remaining widths; not separately timed | Diagram through note, time unmeasured | Injected Settings read 3.118 s; Quick ending 0.815 s; main next exercise 0.356 s | Two failed Settings reads needed close/reopen. Initial map rebuilt due to deterministic-random test setup, excluded from product cost. |

## Felt slow

[Every recorded interval, sorted slowest first](felt-slow.md) includes raw key-dispatch timings as well as meaningful completion waits. The longest natural measured operation was the **12,095 ms tutor bridge request**; its backend log records **11,885 ms** for the same request, with visible progress. The slow Settings readings were injected; the absence of loading/retry feedback is the finding.

The earlier 8,415 ms tutor observation and 6 ms Custom Hint timer had invalid completion endpoints and are explicitly excluded. Selector failures, a native-API no-op, and keys sent faster than the destination screen mounted are not app-latency findings. No repeated >100 ms silent key press was isolated; measuring a Playwright key call alone does not prove first-paint latency.

## Boundaries and cleanup

One browser context, at most two pages; Quick Quiz closed after its journey. Both owned pages and the context were closed, and the Node client exited. Shared WebKit and the supplied servers were left running. No repo source, registry, installed app or other tester folder was changed. No commit or push: this was findings-only. All authored output is in `codex-out/edges/`, below 200 KB excluding PNGs. Screenshots are 2×; the contact sheet is an inspection aid, not primary pixel evidence.
