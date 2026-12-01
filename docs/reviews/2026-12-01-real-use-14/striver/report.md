# Striver — seven days of trying, reflecting and reviewing

Used the supplied release Mac page on **December 1–7, 2026**, with December 5 deliberately missed, and the separate iPhone library on December 3 and 6. Covered a skill goal, a three-use Try loop through “It’s mine”, saved and interrupted reflections, completed and interrupted real-AI Digs, an exercise drafted from the try, Fact/Explain review, Home/rings, AI settings, sound, changed shortcuts, and quick quiz alone and beside an open review. **One new data-loss finding, reproduced 2/2.** These were short visits, with two explicit three-minute clock advances to exercise the goal/bonus lap; they were not seven full-length study sessions. Skipped imports, Feed, media, diagrams (none encountered), exhausting the new-exercise allowance, native global-shortcut execution, and subjective audio quality. Work and evidence stayed in `codex-out/striver`; library changes came through the app.

## Findings

### 1. Leaving Dig loses a follow-up already submitted, as well as the next answer being typed

**S1 · Mac · 2/2, on December 4 and December 6 after a fresh reload.** Data loss is confined to the follow-up answers; the original explanation and existing notes survive. This was the largest learner cost: **two submitted answers and two unsent answers, 413 characters altogether**, became unrecoverable through the app. Getting to those questions had already taken **15.421 s and 18.455 s** of AI waiting.

From a fresh page of the assigned library:

1. Open **Learning**. Set its goal to “Explain retrieval practice to a beginner and use it in a workshop” if it has no goal. This skill has enough Key points for Dig to ask two questions.
2. Open **Dig**, write a short explanation about retrieval practice, and press **Done**. Wait for the real questions.
3. Type an answer to the first question and press **Answer**. Ore clears that field and displays the second question, acknowledging the first submission.
4. Type an answer to the second question. Interrupt the session with **Esc**.
5. Reopen **Dig**, and inspect the skill note. It opens a new, empty explanation rather than the interrupted question. The note contains only the original explanation.

**Actual:** both follow-up answers disappear. The saved Dig has `done_at` and two questions with **no `answer` property**, including the question whose Answer button was pressed. The first fully completed Dig from December 3 provides a control: both its answers are present in the same file format. The closing message says “Dig kept, in your note under today’s date”, without disclosing the lost follow-ups.

**Expected:** a submitted answer remains saved. An interruption retains the unfinished answer and the place in the questions, so the learner can continue. Esc must not silently discard work that the screen appeared to accept.

**Evidence:** [first before](d4-dig-interrupted-before.png), [first reopened](d4-dig-interrupted-after.png), [repeat before](d6-dig-interrupted-before.png), [repeat reopened](d6-dig-interrupted-after.png), [compact canonical Dig records](dig-evidence.json). Canonical file: `codex-out/libs/striver/skills/learning/digs.json`. The two interrupted records are `01M90WHZSVHRVAHGFWQ4PNSEW3` and `01M961AT3PT3CZQZMXH0A1JCXE`.

**Suspected cause:** `apps/desktop/src/Dig.tsx:50` keeps the submitted answers and current draft only in component state. At `:101–106`, the first Answer press sends nothing to core; it waits for all answers. At `:114–121`, closing marks the Dig done without those answers. F1067 fixed the initial explanation draft and Forge reflection; this is a different, later stage, not a recurrence of that exact fixed path.

**Suggested fix:** save each submitted follow-up to its Dig immediately, and keep the current answer plus question position as an interrupted draft. Reopening should resume that Dig; reserve finalization for an explicit finish/skip rather than silently completing it on Esc.

## UX misses

### The exercise made from a try is displayed but cannot be opened there

**Where:** Learning → Forge → the completed try → **Exercise**. After reflecting, I clicked its question to practise it. Nothing happened. I had to inspect `Forge.tsx:575–582` to discover that it is a focusable paragraph whose explanation exists only in a hover hint.

**Expected:** the question opens that exercise, or its placement clearly provides a route to it. The working route on Day 6 was **⌘K → search the try’s title → open the source match → ⌘K → Review this source → Enter**. The resulting Explain exercise worked and matched the try.

**Suggested change:** make the displayed question open its review, with the existing due/early-practice rules. This is access to an exercise, not a request to edit exercises outside Review. [Try page](d4-tool.png), [exercise successfully reached and graded](d6-explain-graded.png).

## Known rows seen come back

**None confirmed.** The initial Dig draft and normal reflection reload paths from F1067 passed. Forge/try reopening from F1104 worked. The sub-minute ring from F1070 was visible, and the skill review menu from F1069 worked. Excluded known issues and generic synthetic seed answers were not promoted into new findings.

## What passed

- The plan saved, appeared in the next morning’s check-in, and retained three dated uses and real coaching before becoming “Yours”.
- A failed reflection write kept the words; pressing Again after clearing the injected failure saved them once.
- The phone retained its unfinished reflection from Day 3 to Day 6 in the same continuing page and saved it after reload.
- The original Dig explanation survived overnight; completed Mac Dig answers are recorded, and phone Dig reported saving a dated note without pretending to run AI. The phone note body was not independently exported before closing its context.
- The exercise generated from the try was labelled New, graded against three relevant key points, and recorded the human Good rating with Codex/model/prompt provenance.
- The AI pane disclosed `ORE_AI=codex`; provider/per-job choices were controlled by the environment, and the model picker offered Codex models.
- Choosing GPT-6.2-Sol persisted in `skills.yaml`; later real requests and the saved rating used it.
- Sound effects stayed off across reloads, then turning them on affected both the main page and the already-open quick quiz. Instrumented audio starts were 0 while off, then present in both windows. This verifies playback calls, not speaker output.
- The Home binding changed to ⌥⌘0, survived reload, and opened Home. The quick-quiz binding stayed at ⌃⌥⇧Q.
- Quick quiz via the supplied event hook accepted and saved ratings alone and while main Review was open; the main window returned to its existing revealed answer.
- All nine Mac and two phone rating transitions match ts-fsrs at the canonical retention settings; Mac session end counts match their own ratings.
- Home reset each morning, showed no invented review on the missed day, and agreed with the saved minutes after study.
- Six credited minutes against the five-minute goal produced a completed ring and bonus lap. [Ending](d3-end-bonus.png), [Home](d3-home-after.png).
- Final sampled Home rows agree with independent calculations: AI **24 solid / 15 ready today**, Learning **23 solid / 14 ready today**. Learning has 15 ready overall; one is not due today.

## Saved-file reconciliation

[Reconciliation](reconciliation.json) and the read-only [audit script](audit.cjs) derive retention from each exercise’s skills and its source’s priority, then run the installed `ts-fsrs` with fuzz and learning/relearning steps disabled. **Every new rating is replayed from its saved preceding state.** The seed has synthetic history; this does not claim to reconstruct its original generation from an empty exercise. Phone checks use its IndexedDB-backed review records, not the unchanged seed folder on disk.

Review minutes use `min(elapsed_ms, 180000)` per rating (`review-session.ts:18`, `study.ts:142–145`). Reading, Dig and reflections add no review credit. The two long Day-3 answers stored 197,637 and 187,163 ms but correctly credited **360,000 ms total**, not their uncapped sum.

| Day | Mac ratings | Credited review | Phone ratings / credit | Home after study |
|---|---:|---:|---:|---|
| Dec 1 | 1 | 17.429 s | — | <1 of 10 min |
| Dec 2 | 1 | 48.284 s | — | <1 of 10 min |
| Dec 3 | 2 | 360.000 s | 1 / 6.324 s | 6 of 5 min; bonus lap |
| Dec 4 | 1 | 64.144 s | — | 1 of 5 min |
| Dec 5 | 0 | 0 | — | 0 of 5 min; missed study |
| Dec 6 | 1 | 31.887 s | 1 / 6.150 s | <1 of 5 min |
| Dec 7 | 3 | 46.246 s | — | <1 of 5 min |

**Mac total: 9 ratings, 567.990 credited seconds. Phone: 2 ratings, 12.474 seconds.** Day 7 comprises two quick-quiz sessions and one main session. Empty sessions caused by opening/reopening also ended with zero reviews; they are not extra ratings. The generated exercise first reviewed on Day 6 accounts for `new_today: 1`; the allowance was not exhausted. The one missed day introduced no rating and did not reset earned strength.

The final main end screen is that session’s receipt; Home counts the day including quick quiz. The file audit checks this distinction. Earlier screenshots taken during entrance animation are not treated as settled numerical evidence.

## Where the minutes went

This is a **measured partial budget**, not a continuous stopwatch of the whole test. Review is saved/capped credit; UI waits can overlap that review time. Reading/writing duration was not separately timed, so it is stated as unmeasured rather than invented. “Adding” means planning a try here, not importing a new source.

| Day | Review | Reading / applying | Adding | Measured waiting | Lost |
|---|---:|---|---|---|---|
| 1 | 0.290 min | Goal and plan writing, unmeasured | Plan ready in 49 ms | Home 409 ms; reveal 40 ms; rating 229 ms | None observed |
| 2 | 0.805 min | Check-in reflection and unfinished Dig, unmeasured | No new source | Reflection 1.359 s; Fact check ≤9.070 s; ending 798 ms | None observed |
| 3 | 6.000 min Mac + 0.105 phone | Completed Dig, second reflection, phone plan; unmeasured | Phone plan, unmeasured | Phone Home 1.150 s; complete Mac Dig latency not reliably measured | None in ordinary app reload paths |
| 4 | 1.069 min | Third try use; interrupted Dig; unmeasured | None | Dig questions 15.421 s; Fact check 9.377 s; “Yours” 824 ms | 205 characters across two follow-ups |
| 5 | 0 | Deliberately missed study | None | No retained action timing | None |
| 6 | 0.531 min Mac + 0.103 phone | Interrupted Dig, phone Dig, finding generated exercise; unmeasured | None | Dig questions 18.455 s; Explain grade request 14.284 s; phone Dig save 86 ms | 208 characters across two follow-ups |
| 7 | 0.771 min | Settings and quick-quiz continuity, unmeasured | None | No separate foreground timing retained | None observed |

The six-minute Day-3 credit includes **two artificial three-minute forward advances**. Time spent inspecting code, correcting test selectors and writing this report is not presented as learner time.

## Felt slow

The longest waits were real AI responses with a visible waiting state; slow response alone is not a bug finding. The interrupted follow-up loss made the Dig waits particularly costly.

| Day | Wait | What became usable |
|---|---:|---|
| 6 | 18.455 s | Dig’s follow-up questions |
| 4 | 15.421 s | Dig’s follow-up questions |
| 6 | 14.284 s | Explain grading request completed; overlaps review |
| 4 | 9.377 s | Fact check completed |
| 2 | ≤9.070 s | Fact check; observer attached after clicking, so upper bound |
| 4 | 7.401 s | Background coaching request after “It’s mine”; did not block the page |
| 2 | 1.359 s | Check-in reflection saved and review opened |
| 3 | 1.150 s | Phone Home opened |

**Every retained measurement**, including all subsecond UI actions and all captured CLI requests from Day 4 onward, is in [Felt slow](felt-slow.md), sorted slowest first in each category. Request times overlap UI times and background work and are not an additional sum. Day-6 answer reveal took 42 ms; that was **not** completed grading.

## Test limits and artifact notes

- The bridge makes native calls no-ops. Native registration, opening a real quick-quiz window from another app, and inter-window native event delivery cannot be certified here. Quick quiz used `__ORE_LABEL="quiz"` and `__emit("quiz-open")`; main-window refresh used the corresponding `ratings-changed` event manually because the mock does not relay it.
- The main continuing context was replaced once before Day 3 to enable the phone’s required mobile/touch options while sharing one context. Local storage was carried over. A reflection captured before its debounce had flushed was absent in that copied state; this **harness artifact was excluded**. Retyping followed by an ordinary reload preserved it. Mac and phone writes remained separate.
- Mac interaction after that replacement shared the mobile/touch context flags at a 1280×800 viewport. No Mac visual-layout finding is based on that configuration. Phone was 390×844, dark, touch; screenshots use 2× scale.
- The first setup helper was started without an interactive terminal; it could not accept follow-up commands. The interactive runner replaced it. No servers or extra browser processes were launched. The later owned pages and context were explicitly closed at completion. The initial noninteractive helper remained connected; the sandbox rejected terminating its process (`operation not permitted`). It performed no subsequent journey actions. Cleanup of that initial helper is incomplete.
- Generic seed answers such as “easier to understand once you see the problem it solves” are test data, not evidence that current AI authored bad explanations.
- [Friction log](log.md), [Dig records](dig-evidence.json), [ratings and session audit](reconciliation.json), [settings persistence](preferences.json), [sound-call evidence](sound-evidence.json).
