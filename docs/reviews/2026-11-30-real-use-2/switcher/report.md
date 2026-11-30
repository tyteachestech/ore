# Switcher — three days of Settings and AI use

Used the supplied Mac release page in WebKit at 1280×800, with 2× screenshots, on November 30, December 1 and December 2. Visited all five Settings sections, changed the daily goal, plan, reminder, new-exercise allowance, remix, weekday counting, sound/voice, reading appearance, skill tags, diagram controls and shortcuts; then reviewed, read, chatted, retried failures and reopened settings. **Two new S2 findings reproduced twice.** Five ratings, two successful tutor answers, two real Explain grades and controlled failures are reconciled against the scratch library. These were compressed visits, not three full human-length study sessions. Provider and By job switching were blocked by the supplied `ORE_AI=codex` environment; native notifications, login startup, Finder and global shortcut delivery cannot be verified through this browser bridge. No phone, imports, missed-day interval, full timed goal/bonus lap, PDF engine installation/removal, or broad AI-quality evaluation. The nine earlier reports and F982–F995 were reviewed; their already-covered paths were not repeated. [Friction log](log.md) · [audit](audit.json) · [all measured waits](felt-slow.md).

## Findings, ordered by learner cost

### 1. The model menu offers the wrong provider’s models and can strand the tutor

**S2 · Mac · reproduced 2/2, including after reload.** Two ordinary menu choices broke the next AI request. The error directed me to a menu that offered no usable model for the running provider. This cost **10.271 seconds in failed replies**, plus settings navigation and test-assisted recovery.

From a fresh page with this run’s initial configuration (`ai: claude` in `skills.yaml`, `ORE_AI=codex` in the supplied bridge):

1. Open Settings → AI. The explanatory line says Codex is forced by the environment; the provider controls and four By job controls are disabled.
2. Open Model. It offers Sonnet, Opus, Fable and Haiku, despite Codex being the effective provider.
3. Choose **Haiku**, close Settings, open the tutor and send a question. This run changed the model during an existing tutor conversation; the current request finished successfully, but the next turn failed.
4. Read the error and inspect `skills.yaml` read-only: the value is **`models.codex: haiku`**.
5. Reload, choose **Opus** from the same menu, and send another tutor question. The saved value becomes **`models.codex: opus`** and that request fails too.

**Expected:** Model choices belong to the provider that will actually run. An unavailable model error should lead to a usable recovery choice.

**Actual:** Codex rejects both offered aliases: “The 'haiku' model is not supported when using Codex with a ChatGPT account” and the equivalent for Opus. Errors arrived in **5,868 ms** and **4,403 ms**, respectively. After the reload the menu offered no Codex default or Codex model. This is a product defect exposed by the supplied environment override, not evidence that ordinary unforced provider switching fails.

**Evidence:** [initial AI settings](d1-ai-environment.png), [Haiku failure](d1-invalid-model-error.png), [wrong menu after reload](d1-wrong-model-menu-repeat.png), [Opus failure](d1-opus-error-repeat.png), `d1-invalid-model-files.json`, `requests.jsonl`. Both failed model runs are also in the copied canonical `.ore/logs/tutor.jsonl` inside `final-files.json`.

**Suspected cause:** `apps/desktop/src/Settings.tsx:332` selects the stored vendor and `:345` chooses `models[data.ai]`. `packages/cli/src/cmd-study.ts:301–306` chooses the effective environment vendor for model reads/writes while returning the stored vendor in `ai`. Thus the menu and write use different providers.

**Recovery and scope:** To continue testing, I used the supplied `__ORE_EDIT` hook on the settings **read response only**, replacing displayed `ai` with `ai_env`, selected **Codex default through the app**, then removed the hook. No library file was edited directly. This restored later real grading and tutoring. It is explicitly **not** a normal-UI recovery pass. Provider and By job switching remained untested; I did not clear their disabled state or alter the server environment.

### 2. A completed plan save erases words typed after it started

**S2 · Mac · reproduced 2/2, with a reload before the second attempt.** The saved plan survives, but a new unsaved revision disappears from an editable field. I had to retype the revision.

From a fresh page:

1. Open Settings → Review → **When you review**.
2. Set the documented delay hook: `window.__ORE_SLOW = { goal: 2000 }`.
3. Enter **breakfast** and press Enter.
4. Before that save completes, click back into the still-editable field and replace it with **walking the dog**. Leave the caret there; do not submit the new revision yet.
5. Let the earlier save complete. The field changes back to **breakfast**, losing the newer words.
6. For the independent repetition, reload, use a 2,500 ms delay, save **lunch**, then click back and type **my evening walk** using ordinary keyboard input. It changes back to **lunch**.

**Expected:** preserve the newer draft, or keep the field read-only until its pending save completes, as the interaction agreement requires. **Actual:** the previous save replaces the current editable text. Both attempts kept the older plan on disk and lost only the new unsaved revision. These delays were injected; this is a slow-save race, not a claim that normal goal writes take seconds.

**Evidence:** [first newer draft](d2-plan-second-draft.png), [first overwrite](d2-plan-overwritten.png), [typed repeat before completion](d2-plan-repeat-before.png), [repeat overwrite](d2-plan-repeat-after.png), `commands.log`, daily file snapshots.

**Suspected cause:** `apps/desktop/src/Settings.tsx:588–592` unconditionally sets the field from `latest.current` when an earlier save completes. The input at `:607–613` stays editable and a new `onChange` does not invalidate that older completion. This differs from F276, which concerned preserving the submitted text after a **failed** save; that older failure path passed here.

## Known rows seen again

No fixed row was independently shown to recur in its documented case. F275’s lack of Undo for device preferences is an accepted decision, not a finding. F276’s failed-plan-save retention worked, as did ordinary Enter/click-away saving and Escape cancellation. One immediate automation-speed Escape preceded the shortcut recorder’s scheduled focus and closed Settings; after focus arrived, Escape correctly cancelled recording. That was not established twice at learner speed and is excluded.

## What passed

- The page clock reached canonical rating/session records on all three dates; no recurrence of the earlier F739 setup failure.
- Goal changes updated Home, persisted in `skills.yaml`, survived reload and could be undone.
- Daily plan saved on Enter and a click away; Esc discarded an edit while retaining Settings. A forced failed save retained the words for a successful retry.
- Reminder changed Off → 08:00 → 08:30 → Off; a later 09:00 change undone returned both UI and file to Off. Actual macOS notification delivery is unverified.
- New-exercise limit changed 10 → 5 → 0. On Day 3 it blocked new exercises while the due Explain exercise returned after its actual 08:03:39 due time.
- Weekdays-only and remix settings persisted; their selected states and relevant returned settings agreed. No weekend or long-term remix effectiveness claim.
- Wide/18 px/Loose/Light/Geist reading preferences survived reload and affected the reopened source; Medium/17 px/Normal/Dark/Charter were restored and observed on Day 3.
- Skill-tag presentation changed in the source lists and survived reload. Diagram “Always shown” persisted and its style panel appeared in a small source-note map.
- The tutor shortcut changed from ⌘J to ⌃⌥T, opened the tutor immediately and worked after reload. The quick-quiz recorder saved ⌃⌥U and displayed it after reload; native global dispatch is unverified.
- Sound effects and mole voice persisted independently. With effects on/voice off, review triggered audio starts; with effects off/voice on, Check triggered none and the ending triggered two audio starts (0.35 s and 2.56 s buffers). This measures playback scheduling, not listening quality. See `d2-audio.json`, `d3-audio.json` and the settings/end screenshots.
- A forced tutor failure displayed the supplied reason and Try again; after clearing the failure, a real cited answer arrived. A 2 s injected delay retained a visible wait state.
- A forced Explain-grade failure preserved the answer, exposed manual rubric marks/rating and offered retry. Retrying with a 3 s injected delay returned real feedback.
- The AI recommended Easy on both Explain grades. My actual Again and Good choices were saved separately as ratings 1 and 3, with `codex / gpt-6.2-sol / grade@4` attribution.
- The first tutor answer remained saved when an in-flight request finished after a model change; the following request used the newly selected model and exposed finding 1.

## Saved days, due dates and end-screen reconciliation

Only ratings absent from the initial snapshot are counted below. The seed already contained review history and one November 30 first-review count; that baseline count is not work performed by this tester.

| Day | New rating records | Counted review time | End screen / canonical receipt | Home after review |
|---|---|---:|---|---|
| Nov 30 | Fact Good ×2 | 45,097 ms | 2 kept; AI gem cut; +39 days | `<1 of 5 min`, not met |
| Dec 1 | Fact Good; Explain Again | 63,642 ms | 1 kept; 1 missed; +5 days | 1 whole minute of 5; not met |
| Dec 2 | Explain Good | 28,056 ms | 1 kept; +2 days; caught up | Met through caught-up credit; 0 whole minutes |

All three daily `today.active_ms` totals equal the newly saved `elapsed_ms` sums. Each rating is under the three-minute cap (`packages/core/src/study.ts:142–145`). Reading and settings work did not inflate those totals. The end-screen whole-minute display floors these short durations; it is not an independent duration measurement.

The December 1 Again became due **December 2, 08:03:39 Pacific**. At 08:00 there was no eligible due review with new exercises off; at 08:05 it appeared. Its Good then scheduled **December 4, 08:05:46**. The other new Good ratings scheduled December 15, December 18 and December 7, respectively. Dates and recorded ratings are in [audit.json](audit.json); no manual schedule edits were used. Daily new counts were baseline 1 on November 30, then 0 and 0. Background enrichment added draft exercises to the supplied scratch sources; I did not import sources in this run.

The Day 3 full ring and “Goal met. I supervised.” initially required reading D60 to understand: a cleared eligible queue counts as met before the minute goal. This is the documented rule, not a new defect; “Caught up; today counts” would have made that reason clearer. A three-day run did not cover a missed calendar day or a weekend.

## Where the minutes went

Review is the canonical active-time count, **not a separately observed human study duration**. Reading/Settings dwell was not continuously timed, so no total is invented. Waiting overlaps review when grading; these columns must not be added as disjoint time budgets. Adding is zero source imports. Lost time is a subset of waiting plus untimed rework.

| Day | Review | Reading | Adding | Waiting, measured | Lost/rework |
|---|---:|---|---:|---|---|
| 1 | 0.752 min | Testing Effect; appearance comparison; one successful tutor answer | 0 | Failed AI replies 10.271 s UI; successful tutor 20.488 s backend only | 10.271 s failed replies, plus model navigation and hook-assisted recovery, not totaled |
| 2 | 1.061 min | Testing Effect; real tutor example | 0 | Explain retry 13.048 s; tutor retry 17.048 s, including 3 s/2 s injected delays | Two daily-plan drafts retyped; retyping time not separately recorded |
| 3 | 0.468 min | Reopened source; reset appearance; small note diagram | 0 | Real Explain grade 15.362 s | No additional confirmed loss |

## Felt slow

[Every valid recorded action timing, slowest first](felt-slow.md). Largest UI waits:

| Day | Action | ms |
|---|---|---:|
| 2 | Tutor retry to response, including injected 2,000 ms | 17,048 |
| 3 | Explain Check to real feedback, no injected delay | 15,362 |
| 2 | Explain retry to feedback, including injected 3,000 ms | 13,048 |
| 1 | Tutor failure with menu-selected Haiku | 5,868 |
| 1 | Tutor failure with menu-selected Opus, after reload | 4,403 |
| 3 | Not yet → due exercise | 847 |
| 3 | Good → end screen controls | 829 |

The successful Day 1 tutor’s canonical backend timer was **20,488 ms**. Its attempted UI timer was invalid: it watched “Stop” instead of “Stop the reply” and ended early at 9,513 ms. It is retained in raw timings but excluded from valid wait totals. AI waits showed progress text; no repeatable >1 s silent wait is claimed. Playwright action timings include automation round trips and readiness checks, not a first-paint benchmark. Failed locator expectations and driver transport delays are excluded from learner costs.

## Run boundaries and cleanup

- Only this tester’s supplied app/bridge ports 1773/1774 and library were used. No phone page, other tester’s folder, live `~/Ore`, installed Ore app, servers or watchers were changed.
- All authored scripts, screenshots and reports are in `codex-out/switcher/`. Scratch-library changes came through app UI/bridge calls. Git’s tracked working tree remained clean; no commit or push was made because this run explicitly forbids repository changes.
- One startup driver was accidentally launched without an interactive stdin. It left an idle Home page connected while the replacement driver ran. This **exceeded the one-context instruction** (two contexts, at most two pages), so latency data should be read with that limitation. An additional interactive restart happened before any retained rating, restoring only the captured device preferences for continuity; it was closed.
- The active journey page/context was closed cleanly. The original idle client remains **PID 57756**, verified by its exact arguments `node codex-out/switcher/driver.cjs`. The sandbox refused SIGTERM with `Operation not permitted`; `pkill` also lacked process-list access. No server process was targeted. This idle tester client still needs stopping outside this sandbox. The shared WebKit listener is a different process and must remain running.
