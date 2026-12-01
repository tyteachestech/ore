# regress3 — round 10

Used the supplied release builds in connected WebKit over December 1–3, 2026, on the Mac scratch library and then the separate iPhone copy. Replayed the applicable F1088–F1101 paths and their neighbors: typed Facts, interrupted drafts, quick Undo, two-window highlight notes, diagrams, Forge, incoming note links, Arabic search, notebook formulas/tables and PDF bullets. **Two confirmed findings:** wrong mathematical answers still suggest Good on both devices, and Mac Forge reopening loses the current page. No confirmed saved-text loss. These were compressed regression visits with one recorded review per device/day, not six full learning sessions. Skipped native app termination, physical iPhone keyboard/gestures, sync, missed days, full goals/bonus laps and new-exercise-limit exhaustion. Phone drawing editing and warm-up are unavailable; its isolated browser library cannot reproduce an external synced writer. Those are limitations, not passes. No product files, other testers' folders or services were changed.

Primary record: [friction log](log.md). [Measured intervals](timings.jsonl), [Mac review audit](mac-audit.json), [phone IndexedDB audit](phone-audit.json), [Mac saved evidence](saved-evidence.json), [phone imported documents](phone-import-evidence.json). Paths below are relative to this folder. Prior-round findings and original reproduction steps informed the checks; this report claims only the live observations below.

## Findings

### 1. Mathematical answers can still lose their meaning and suggest Good

**S2 · Mac and iPhone · F1063's operator-protection gap, beside F1091/F1101.** Each of the three neighboring cases reproduced **2/2 on each device**, using different examples and a reload before each answer. No false Good was recorded. This is the most consequential friction: a learner has to distrust the suggested rating for quantities and short formulas.

From a fresh page:

1. Start review and reveal a due Fact with **No idea**.
2. Open **Edit exercise** (on phone, inside **Exercise actions**). Set a question appropriate to one of the answers below and save that answer. The recorded probes used neutral `Recall the answer: …` questions to isolate matching from AI interpretation.
3. Reload. On Mac, start review again; phone resumes the open review. Enter the corresponding typed response, choose **Think so**, then **Check**.
4. Inspect the emphasized rating. Repeat with the second example in that group.

| Group | Saved answer | Typed response | Observed |
|---|---|---|---|
| Signed number | `-5` | `5` | Good suggested |
| Signed quantity | `-12 °C` | `12 °C` | Good suggested |
| Bare formula | `x / y` | `x * y` | Good suggested |
| Bare formula | `mass * acceleration` | `mass / acceleration` | Good suggested |
| Unit prefix | `5 ms` | `5 Ms` | Good suggested |
| Unit prefix | `8 ms` | `8 Ms` | Good suggested |

**Expected:** a changed sign/operator or meaningful unit prefix must not be certified as a match. Lowercase `m` and uppercase `M` denote different SI prefixes; they are not interchangeable in these quantities. The learner can choose a rating, but the default should not endorse the wrong answer.

**Actual:** each check completed in **50–55 ms**, immediately showing Good as `.rate-3.suggested`, on the AI-free phone as well as Mac. The second-try path was bypassed. By contrast, both `area = width * weight` for `area = width * height` and `total = x + z` for `total = x + y` were rejected; `Minor third` for `Major third` was rejected too. Correct `Retreival practice` for `Retrieval practice` and `neuron` for `Neurons` still suggested Good.

**Screenshots:** signed numbers [Mac 1](Mac-minus-omitted-1.png), [Mac 2](Mac-minus-omitted-2.png), [phone 1](Phone-minus-omitted-1.png), [phone 2](Phone-minus-omitted-2.png); formulas [Mac 1](Mac-bare-fraction-operator-1.png), [Mac 2](Mac-bare-expression-operator-2.png), [phone 1](Phone-bare-fraction-operator-1.png), [phone 2](Phone-bare-expression-operator-2.png); units [Mac 1](Mac-milliseconds-unit-prefix-1.png), [Mac 2](Mac-milliseconds-unit-prefix-2.png), [phone 1](Phone-unit-prefix-1.png), [phone 2](Phone-unit-prefix-2.png).

**Suspected cause:** `apps/desktop/src/fact-check.ts:23` does not classify a negative standalone quantity or letter-only arithmetic expression as strict. At `:40`, normalizing prose drops their signs and lowercases unit symbols; `:48` accepts the resulting identical strings before the numeric guard. Even the strict path compares lowercased words, so unit case needs its own treatment. This is a gap in the same protection as **F1063**, not evidence that its original `F = m * a` case or F1091's changed-variable examples reverted.

**Suggested fix:** preserve numeric signs and mathematical operators before prose normalization, including expressions without an equals sign or numeral. Preserve meaningful unit-symbol case while keeping ordinary prose typo/case tolerance; this narrows the current blanket case-insensitivity rule and needs an explicit quantity exception.

### 2. Mac Forge reopening sends the learner back to the skill page

**S3 · Mac · neighbor of F1099 · empty/list path 2/2, plus draft and next-day reflection cases.** Writing survives, but returning to it repeatedly requires retracing the route. The phone now preserves the Forge/try location.

From a fresh Mac page:

1. Open **Learning → Forge**. Wait until the Forge content is visible.
2. Reload the page.
3. Observe the main Learning page, with **Your note** and **Trying now**, instead of Forge.
4. Reopen Forge and repeat. For a writing example, add an action through **+**, or open a saved try, choose **I did it**, and leave a reflection unfinished before reload.

**Actual:** two settled list reloads returned to Learning. One measured reload reached that wrong destination in **948 ms**. An unsent action needed **Forge → +** to retrieve it. The next-day reflection needed **Forge → the try → I did it**; its exact text remained available.

**Expected:** reopen the active Forge or try page when it still exists, as the fixed phone behavior does. No claim of lost draft text.

**Screenshots:** [first return](d1-mac-forge-return-1.png), [second return](d1-mac-forge-return-2.png), [recovered next-day reflection](d3-mac-forge-draft.png). Phone controls: [Forge restored](d1-phone-forge-restored.png), [try restored](d1-phone-try-restored.png).

**Suspected cause:** `apps/desktop/src/App.tsx:177` restores only status and skill; `:200` initializes the Forge/try subpage to null; `:449` saves only status and skill. The back/forward history has the subpage, but relaunch storage does not.

**Suggested fix:** save and restore the active skill subpage alongside its skill, using the same existence check as the phone. Fall back to Forge when a saved try is gone.

## UX misses

- **A short answer can consume much of a short visit.** Checking `Minor third` took **8.045 s** on Mac before the second try appeared; the Day 2 prose answer took **12.441 s** before revealing the saved answer with manual ratings. The latter matches the code's 12-second fallback and its saved rating has no AI result. Expected a short, predictable handoff when checking cannot finish. Consider making the manual-reveal route explicit during that wait. These are wait costs, not proven silent-wait bugs: first visual acknowledgement was not sampled continuously.
- **Mac Forge's missing return place** is accounted for in finding 2, not filed again as a separate UX issue.
- The notebook author metadata remained absent from its header, and the Mac note's collapsed toggle reopened expanded. Both were already described as UX misses in round 9; they are not new findings here.

## Round 9 replay ledger

“Holds” means the stated sample passed. It is not certification of every related path or native-device behavior.

| Row | Mac | iPhone | Neighbor checked |
|---|---|---|---|
| **F1088** saved drawing cleared, closed, reopened | **Holds 2/2:** Undo restored the saved 10-element map, including Coffee, Recall, Memory and both relation labels | **Unavailable:** phone block menu has no Diagram editing | Mac note navigation/Undo also passed; no new drawing recovery failure |
| **F1089** warm-up draft | **Holds:** text survived reload and the next day | **Unavailable:** no Warm up/Start control on phone skill or skill-note screen | Forge action/reflection and phone source-note drafts survived |
| **F1090** fast second-window note correction | **Holds 2/2:** correction and local thought both retained without a focus refresh | **Not reproduced:** no shared live writer/sync between this phone's in-memory core and Mac scratch library | Phone source-note text survived reload/day change; this is not a concurrency claim |
| **F1091** wrong formula identifier | **Holds 2/2:** height/weight and y/z rejected | **Holds 2/2:** same examples | Bare operators, signs and units fail as finding 1 |
| **F1092** RTL palette title | **Holds:** Arabic-first mixed title computed `rtl` | **Holds:** same Arabic search | Reader and palette inspected; Hebrew not separately replayed |
| **F1093** notebook inline math | **Holds:** rendered equation, initial and next-day open | **Holds:** initial and next-day open | `$5`, `$10` and inline `$HOME` remain literal |
| **F1094** notebook HTML table with text twin | **Holds:** one structured table with West/2.5 and East/1.5 | **Holds:** same result on two days | Rich-output table compared with saved doc; no cell-exercise generation tested |
| **F1095** PDF symbol-font bullets | **Holds:** Short gaps first / Longer gaps later are separate list items, including later visit | **Holds:** same two list items on two days | Phone basic extraction and Mac background page reader both inspected |
| **F1096** Undo during skill-note Back | **Analogous path holds 2/2:** immediate Home → Cmd-Z restores the note | **Holds 2/2:** rename → note edit → Back → immediate Cmd-Z restores note and retains rename | Existing toggle and text survive both inverses |
| **F1097** interrupted review cue | **Holds:** unsent `walking the dog` survived reload | **Holds 2/2:** `walking the dog`, then `after my morning walk` | Esc discards retained drafts as expected |
| **F1098** toggle tap target | Center click folded the toggle; phone-only expanded target not applicable | **Holds:** repeated settled taps 15 pt below arrow center fold/unfold; exact center also works | Initial moving-screen tap excluded; no repeated stable miss |
| **F1099** Forge/try reopening | **Neighbor fails:** finding 2 | **Holds:** Forge list, new-try draft route, saved try and next-day return | Reflection retained, revealed with I did it |
| **F1100** skill-note incoming links | **Holds:** Learning lists the linked source note | **Holds:** Learning and Habits list it; source note lists Learning; tapping backlink opens quoted note | Neighboring skill and opposite link direction checked |
| **F1101** Major/Minor false match | **Holds:** Major/Minor rejected, one live sample | **Holds:** same rejection, one sample | Typo, plural and lowercase controls accepted; mathematical neighbors fail |

Evidence for passing imports: [Mac notebook](d2-mac-notebook-reopen.png), [Mac bullets](d2-mac-bullets.png), [phone notebook](d3-phone-notebook.png), [phone bullets](d3-phone-bullets.png). Passing drafts/notes: [Mac warm-up](d2-warmup-retained.png), [Mac conflict 1](d1-conflict-1.png), [Mac conflict 2](d1-conflict-2.png), [phone immediate Undo](d1-phone-fastundo-2.png), [phone cue](d3-phone-plan-retained.png), [settled phone backlink](d3-phone-backlink.png).

## Known rows seen again

No exact **F1088–F1101** fixed example was confirmed to recur on an available path. Finding 1 identifies a remaining **F1063** operator-protection path and adjacent numeric/unit cases. Finding 2 is the Mac sibling of **F1099**, whose phone fix held. Neither is assigned an invented F-new identifier. Excluded open rows were not refiled.

**F1070** held visibly on the phone: [Day 3 ending](d3-phone-end.png) shows a lit progress dot, `<1 min`, and one missed exercise. Mac ending receipts were checked against reviews; the Mac Day 2 screenshot is still in its entrance/count animation, so its final minute numeral is not certified.

## Saved-day reconciliation

Only the app changed the libraries. Mac checks read canonical files; phone checks read its IndexedDB overlay, not the unchanged seed directory. Dates advanced with `page.clock.setSystemTime` before reload, without installing/fixing timers. All six recorded reviews were previously seen exercises (`state_before.reps = 1`), and none consumed a new-exercise place. The new-exercise cap was not exhausted or independently proven.

| Device/day | Effective rating | Saved elapsed time | Next due, Pacific | End receipt: reviews / kept |
|---|---|---:|---|---|
| Mac Dec 1 | Again | 8,295 ms | Dec 2, 08:02:08 | 1 / 0 |
| Mac Dec 2 | Good | 74,686 ms | Dec 21, 08:01:15 | 1 / 1 |
| Mac Dec 3 | Good | 368 ms | Jan 16, 2027, 08:00:02 | 1 / 1 |
| Phone Dec 1 | Again | 1,077 ms | Dec 2, 08:01:31 | 1 / 0 |
| Phone Dec 2 | Again | 283 ms | Dec 3, 08:00:56 | 1 / 0 |
| Phone Dec 3 | Again | 283 ms | Dec 4, 08:00:03 | 1 / 0 |

No false-match Good from the controlled mathematical probes was recorded. The edited exercises' original wording was restored. Mac/phone Day 1 retain the final controlled typed response alongside the deliberately selected Again; editing the wording does not replace that response. Mac Day 3's Good was a manual rating, not an AI endorsement. Repeated edit/reload probes produced empty session receipts on phone; they contributed no ratings or time.

At 08:00 the next day, the preceding day's Again exercise was **not yet due** at the timestamp shown above. A different first exercise therefore agrees with storage. Home's new-day reset and the dated rating files agree; this is not a full reimplementation of FSRS or an audit of every backlog item.

Review credit is the sum of recorded `elapsed_ms`, capped at three minutes per exercise (`packages/core/src/study.ts:142–145`). The review session pauses its clock while hidden or reading a source (`apps/desktop/src/review-session.ts:425–453`). The very short scripted ratings are accounting probes, not human learning-speed measurements. Day 2 Mac's 74.686 seconds includes controller/inspection time and the Fact check; do not treat it as pure recall time.

Saved evidence also confirms the Mac's conflict note retains all four thoughts, the diagram has 10 elements with the expected labels, and the source note contains its stable `ore:skill/learning` link. Phone notes contain links to both Learning and Habits, the reverse source link, and the interrupted source-note sentence. Notebook/table and PDF-list structure were checked in both saved document forms.

## Where the minutes went

Reading/composition and recovery were not continuously timed. Unknown time is left unknown. Measured waits can overlap credited review and must not be added to it as separate elapsed time.

| Day | Review credited, Mac / phone | Reading / writing | Adding | Waiting measured | Lost or repeated effort |
|---|---:|---|---|---|---|
| Dec 1 | 0.138 / 0.018 min | Notes, warm-up, map, concurrent correction, phone Forge; unmetered | Mac notebook 0.811 s and Markdown 0.803 s to title; PDF unmetered | Mac review open 1.334 s, Major/Minor 8.045 s; phone launch 1.097 s | Wrong numerical suggestions in Mac/phone probes; two Mac Forge returns; no retained writing lost |
| Dec 2 | 1.245 / 0.005 min | Reopen imports, links, toggle, Forge action; unmetered | Phone PDF 0.854 s to list, Markdown 0.067 s; notebook timing excluded after wrong endpoint | Mac Fact 12.441 s; phone opens 0.084 / 0.123 s | Mac action draft required two navigation clicks; source-note interruption retained |
| Dec 3 | 0.006 / 0.005 min | Reflection return, note Undo, saved links/imports; unmetered | No new source | Mathematical checks 0.053–0.055 s on Mac | Four more Mac wrong suggestions; reflection required three navigation clicks; no saved text lost |

## Felt slow

The table below contains every retained `performance.now()` interval, slowest first. These measure action completion, not first paint. The 206 ms toggle probe includes a deliberate 200 ms observation interval; it is not a UI latency claim. Import timings end at the named title/list endpoint, with reading structure checked separately. Failed selectors, the driver's oversized terminal line, and unmeasured waiting are excluded rather than converted into product delays.

| ms | Day | Device | Action / endpoint |
|---:|---:|---|---|
| 12,441 | 2 | Mac | D2 live coding real check |
| 8,045 | 1 | Mac | Mac major minor rejected |
| 1,334 | 1 | Mac | Review chooser to exercise |
| 1,097 | 1 | iPhone | Phone Home |
| 950 | 1 | Mac | Initial Mac Home |
| 948 | 1 | Mac | Mac Forge reload |
| 854 | 2 | iPhone | Phone import Retrieval practice |
| 811 | 1 | Mac | Import notebook |
| 803 | 1 | Mac | Import التعلم بالتذكر — Recall 2026 |
| 450 | 1 | Mac | Initial Mac Home |
| 206 | 1 | iPhone | Phone toggle repeat 15pt below |
| 123 | 2 | iPhone | Phone open التعلم بالتذكر — Recall 2026 |
| 84 | 2 | iPhone | Phone open Retrieval practice |
| 67 | 2 | iPhone | Phone import التعلم بالتذكر — Recall 2026 |
| 55 | 3 | Mac | Mac bare fraction operator 1 |
| 54 | 3 | Mac | Mac bare expression operator 2 |
| 54 | 3 | Mac | Mac milliseconds unit prefix 1 |
| 53 | 1 | Mac | Mac typo accepted |
| 53 | 1 | Mac | Mac unit case |
| 53 | 3 | Mac | Mac milliseconds unit prefix 2 |
| 52 | 1 | Mac | Mac singular accepted |
| 52 | 1 | iPhone | Phone singular accepted |
| 51 | 1 | Mac | Mac minus omitted 2 |
| 51 | 1 | iPhone | Phone minus omitted 1 |
| 51 | 1 | iPhone | Phone minus omitted 2 |
| 51 | 1 | iPhone | Phone bare fraction operator 1 |
| 51 | 1 | iPhone | Phone unit prefix 1 |
| 50 | 1 | Mac | Mac minus omitted 1 |
| 50 | 1 | iPhone | Phone typo accepted |
| 50 | 1 | iPhone | Phone bare expression operator 2 |
| 50 | 1 | iPhone | Phone unit prefix 2 |
| 48 | 1 | Mac | Mac second variable rejected |
| 47 | 1 | Mac | Mac formula variable rejected |
| 46 | 1 | iPhone | Phone second variable mismatch |
| 45 | 1 | iPhone | Phone variable mismatch |
| 42 | 1 | iPhone | Phone major minor mismatch |

No repeated >1-second **silent** wait or 100 ms acknowledgement failure was established. Two slow semantic checks are measured friction; the rest of the wrong-match checks were fast but wrong.

## What passed

- All available original round-9 examples sampled above held; unsupported and untested counterparts are explicit in the ledger.
- Formula identifier rejection and Major/Minor rejection work on both devices without sacrificing the sampled typo/plural controls.
- Warm-up, plan, action and reflection drafts survived the tested interruptions; Esc discarded the plan draft.
- Saved drawing deletion can be undone after closing/reopening; saved shapes and labels match the file.
- Both quick second-window highlight-note corrections were retained alongside local thoughts.
- Immediate note Undo restored the latest note edit on Mac and phone without undoing the earlier phone rename.
- Phone toggle taps 15 pt below the arrow work after the screen settles.
- Notebook math/table, PDF bullets and mixed Arabic search passed on both builds.
- Phone skill→source and source→skill incoming links appear, open the quoted note, and survive the next day.
- Canonical rating dates, due timestamps and end receipts agree on all six recorded sessions.

## Execution limits and corrections

One browser context at a time; at most two pages (the Mac conflict test). All owned pages/contexts and the bounded controller process were closed. No server, watcher or browser process was started or stopped. Only this folder received direct file writes. The scratch libraries changed solely through their app UIs. No repository tests, commits, pushes or fixes were made, as this was findings-only.

The optional constant `Math.random` ending hook caused duplicate diagram IDs in an initial map, so that map is excluded from diagnosis. I removed that constant override, recreated a proper 10-element map through the editor, then repeated clear/close/reopen/Undo twice; the final screenshots and saved evidence are those valid runs. One phone toggle tap was aimed during the incoming note animation; settled and reloaded repeats passed, so it is not F1098 recurring. Some passing-path screenshots caught navigation animation; the settled Day 3 backlink image replaces those for visual verification. Controller selector errors are not learner friction.

These checks used the already-served builds. The checked-out source identifies suspected causes; I did not rebuild or independently identify each served bundle's commit. Browser reload covers page-state persistence, not native process termination. The phone's separate test library and lack of real sync prevent a claim about F1090 on an actual synced iPhone.
