# Asker — four Mac days, real-use round 6

## Coverage

I used the supplied release-CSP Mac page at 1280×800 in WebKit, with 2× screenshots, the asker scratch library, and real Codex AI. I moved forward through November 30–December 3, 2026 using `page.clock.setSystemTime`, wrote three source notes, ten highlight notes and two skill notes with unique facts, archived one source, edited one note, deleted one highlight, and returned to the same main chat on all four days. I used ⌘K Ask, source and skill tutors, and Review’s Ask after misses; followed returned main-tutor citations twice; tried paraphrases, typos, Spanish, a half answer, nonsense and equations; and injected `ask`, `tutor` and `grade` failures/delays. These were compressed learner visits with investigation between actions, not four uninterrupted 10–60 minute habits. I skipped iPhone, native-shell integration, imports, full-goal/bonus-lap coverage, a missed calendar day, saturating the new-exercise limit, and an exhaustive question-type × entry-point matrix every day. I read the previous five rounds and known findings before testing. Only this output folder was written directly; library changes used the app.

## Findings

### A1 — Review chat falsely says saved notes and their source are absent

**S2 · Mac · Day 3–4 · largest repeated learning cost**

After a missed FSRS Fact, I wanted to connect the correction to my own study routine. The full tutor had already found the notes, but Review’s Ask said it searched and could not find them. Two explicit denials cost **68.695 seconds** on Day 4, following a 29.062-second limited answer on Day 3.

1. From a fresh Mac page, open **The Testing Effect: Why Retrieval Beats Rereading**. Add a note to “Space the tests out”: `My copper meadow schedule repeats on Tuesday and Friday.` Add a note to “Effortful retrieval”: `My scarlet finch workshop starts with a ninety-second silent recall.`
2. Ask the full tutor what those two notes say. Verify the saved text through its citations.
3. In Review, miss the FSRS stability/difficulty Fact and open **Ask about this**. Ask for the missing dimension and what the copper meadow and scarlet finch notes say.
4. Leave, advance a day, reload, return to that exercise and retained Review chat. Ask again for the schedule and opening activity, then explicitly name the Testing Effect source.

**Expected:** Use the saved notes, or accurately state this chat’s limited context. **Actual:** The first Day 4 answer said it checked saved highlights/notes and found no matches. The follow-up said it found no source with the Testing Effect title, and mentioned a “Learning Science” chapter absent from this seed. Canonical annotations contain both notes and the source exists; the full tutor correctly answered Tuesday/Friday and 90 seconds of silent recall. This is a false absence claim, not a judgment about teaching style.

**Reproduction:** Two explicit contradictory replies in the same persisted Review chat, plus the earlier scoped inability. These are not two independent fresh model sessions. Other Review chats did retrieve notes, so the failure is not universal. The reference to another chapter suggests a retrieval/environment problem; I did not verify another library or access the personal library.

**Evidence:** [first denial](d4-review-ask-notes.png), [explicit-source repeat](d4-review-ask-note-repeat.png), [full tutor finds the notes](d3-skill-highlight-answer.png), [saved-note audit](audit.json), [response excerpts](responses.jsonl). Review exercise `01M8QSF3QX7AS2G09ZNDEN5MFB`; chat `codex:01a22fa8-a392-72d1-aee2-cd61a2b79998`.

**Suspected code:** `packages/core/src/ai/chat.ts:31`, especially lines 42–53: initial Review chat receives the exercise and linked highlight’s exact text, without the source/skill/highlight-note passages used by the full tutor. Line 60 passes the scratch library as cwd; whether the model’s attempted lookup used that library remains unresolved. Related to F1009/F1046’s goal, but those repaired full-Ask/tutor paths passed here.

### A2 — Changing an equation’s operator still counts as a matching Fact

**S2 · Mac · Day 4**

1. From a fresh page, use **Edit exercise** on a due Fact. Set its question to `For mass m and acceleration a, write the force equation.` and answer to `F = m * a`.
2. Answer `F = a * m`, choose **Think so**, and Check. It offers a second try, consistent with the current exact-equation policy.
3. On the second attempt, enter `F = m / a` and Check.
4. Reload, resume the unrecorded exercise and repeat with `F = m + a`.

**Expected:** Neither division nor addition matches multiplication; they must not receive the suggestion for a correct second attempt. **Actual:** Both immediately received **Hard** as the suggested rating. No AI grading call occurred. The normalization removes operators, making all three strings identical before comparison.

**Reproduction:** 2/2 wrong operators, with a fresh reload between trials; 156 ms and 56 ms. The observed case was a retained second attempt, not a tested first-attempt Good suggestion. Ratings stayed under my control. I recorded neither wrong equation, restored the original exercise through the app, and only then rated the original correct answer.

**Evidence:** [division](d4-equation-wrong-0.png), [addition](d4-equation-wrong-1.png), [reordered equation](d4-equation-reordered.png), [results](equation-results.jsonl), [original exercise](equation-original.json).

**Suspected code:** `apps/desktop/src/fact-check.ts:29` strips `*`, `/`, `+` and `=`. Lines 6–11 compare those normalized strings; `exactOnly` at line 17 prevents AI fallback without preserving equation operators. This defeats D388’s exact-equation exception.

### A3 — Source-note citations land behind the floating tutor

**S3 · Mac · Days 1 and 4**

1. From a fresh 1280×800 page, add a source note on the Testing Effect source: `My amber lantern plan: retrieve aloud at 08:15 before breakfast.` Keep it below the existing Big idea paragraph.
2. Open the floating tutor with ⌘K Ask and ask when the amber lantern plan happens.
3. Click its source-note citation, then click it again.
4. Close the tutor with ⌘J.

**Expected:** Following a citation lets me read its cited words. **Actual:** Find reports **1/1**, and the correct words are selected in the source note, but the floating tutor covers them. Closing it reveals the correct selection. Reading the evidence costs an extra close action, and continuing the conversation costs reopening it.

**Reproduction:** Repeated on amber and workshop source-note citations on Day 1; reproduced again with the updated 08:15 citation on Day 4. The final screenshot pair isolates occlusion from the separate old-quote “Not found” case.

**Evidence:** [correct current citation covered](d4-current-note-covered.png), [same selection visible after closing tutor](d4-current-note-readable.png), [earlier workshop citation](d1-cite-2-0.png).

**Suspected code:** `apps/desktop/src/App.tsx:2473` opens the citation’s destination while leaving the floating tutor open. `Reader.tsx:1513` opens the source note and Find correctly. This is obstructed evidence, not a visual preference.

### A4 — A saved citation to a deleted highlight note gives no explanation

**S3 · Mac · Days 2–3**

1. From a fresh page, highlight “Each successful retrieval changes the memory itself” in the Testing Effect source. Add `My silver acorn demo uses a blank postcard, not slides.`
2. Ask the tutor for the silver acorn prop and follow its citation successfully.
3. Delete that highlight through the app. Reopen the saved chat and click the old citation twice.
4. Reload and repeat from the saved chat.

**Expected:** Explain that the cited highlight/note was deleted, while preserving the historical reply. **Actual:** The source remains open, no note popup appears, and there is no missing-target message. It looks as if the press failed. The click itself returned in 22 ms; I observed roughly 1.1 seconds afterward on the Day 2 repeats without an explanation.

**Reproduction:** 3/3 observed clicks across two days, including a fresh-page revisit. The saved annotation’s status is `deleted`.

**Evidence:** [first repeat](d2-deleted-highlight-cite-0.png), [second repeat](d2-deleted-highlight-cite-1.png), [fresh-day revisit](d3-deleted-cite-fresh.png), [annotation audit](audit.json).

**Suspected code:** `apps/desktop/src/Reader.tsx:1679` returns when the annotation has no painted range, without a missing-target state. F589 correctly avoids marking unrelated text when a quote disappears; this report concerns the absent explanation, not a recurrence of that wrong-text bug.

## Known rows seen again

No exact recurrence of the fixed rows was established. F1009/F1046’s full Ask/tutor note retrieval worked, F1049’s repeat jumps worked for existing targets, and moving days worked. A1 affects the separate Review chat. A4 adds a missing-target explanation gap beyond F589. The explicitly excluded open rows were not re-reported.

## Saved data and day boundaries

All eight recorded ratings were chosen by me. The final read-only audit found the five source/skill note files and ten highlight-note records, including one deliberately deleted highlight. The archived Story Spine remained retrievable. The source note edit persisted as 08:15. The controlled equation edit was restored.

| Local day | Recorded ratings | Credited review time | New today | End screen checked |
|---|---:|---:|---:|---|
| Nov 30 | 2 | 2:27.173 | 1 | 2 min; second session 0 kept, 1 missed; first receipt 1 kept |
| Dec 1 | 2 | 2:14.520 | 0 | 2 min; 2 kept, +41 days |
| Dec 2 | 2 | 2:16.753 | 1 | 2 min; 1 kept, +1 day, 1 missed |
| Dec 3 | 2 | 3:00.378 | 0 | 3 min; 1 kept, +9 days, 1 missed |

The minute display matches the recorded elapsed time after Ore’s per-answer three-minute cap. The Day 4 long Review-chat stay reached that cap; it is not three minutes of active recall. **49/49** sampled `today` responses matched saved elapsed credit and first-review counts; **5/5** completed session receipts matched review/kept counts; **13/13** returning due entries matched the latest recorded FSRS `state_after.due`. This checks returned due dates, not exhaustive queue completeness or FSRS recomputation. The fixture already contains reviews, including a same-calendar-day record relevant to Day 1’s new count; new_today is not simply this test’s number of ratings. No wrong day, duplicate rating, or late-response write was observed. See [reconciliation](reconciliation.json), [final audit](audit.json), and end-screen screenshots [1](d1-end.png), [2](d2-end.png), [3](d3-end.png), [4](d4-end-settled.png).

## Where the minutes went

These categories overlap: review credit includes time waiting for grading or Review chat. AI wait totals below sum measured request-to-result waits, not a complete stopwatch of the session. Source reading/composition and investigative tool time were not separately timed; reporting them as exact learner minutes would be misleading.

| Day | Review credited | Reading | Adding / editing | Measured AI waiting | Lost effort |
|---|---:|---|---|---:|---|
| 1 | 2:27.173 | Three sources and cited notes; not separately timed | 15 notes; ten-highlight entry batch 5.257 s automation time, composition unmetered | 117.341 s (1.96 min) | Extra close/reopen actions to see source-note evidence |
| 2 | 2:14.520 | Edited and archived notes; unmetered | One source-note edit and one deliberate highlight deletion; unmetered | 101.887 s (1.70 min) | Two unexplained deleted-citation clicks; failed Ask retried |
| 3 | 2:16.753 | Skill/highlight/archive evidence; unmetered | No new notes | 108.830 s (1.81 min) | 29.062 s Review answer did not supply saved routines; one dead citation revisit |
| 4 | 3:00.378 | Current note, AI skill note and archive; unmetered | Temporary equation edit and restoration; unmetered | 133.557 s (2.23 min) | 68.695 s on two false absence replies; two misleading equation suggestions; extra tutor close |

Day 2’s wait total includes 3 s injected delay, and Day 3 includes 5 s. Day 4 also exercised 15 s injected grade delays; their full request lifetimes were not timed end-to-end and are excluded from the sum. The action responses during them were measured: No idea 48 ms, Later 13 ms, Leave 33 ms. Those deliberate probes are test overhead, not baseline app latency.

## Felt slow

All measured waits/actions are below, slowest first; duplicate log/timing entries were counted once. Timings use `performance.now()` around the action. Full-tutor completion measurements include a 1 s settling wait, so treat them as upper bounds within about 1 s. Very short action timings measure handler/action completion; screenshots and visible-state assertions separately check the result. The 5.257 s note-entry batch is work time, not one app wait. The roughly 1.1 s deleted-citation observation windows were observation cutoffs, not successful-response times.

The real AI waits showed “Reading your answer”, Checking, or tutor working feedback. No measured >1 s blank AI wait was confirmed. The 12.404 s nonsense-answer grade reached the fallback deadline: no suggestion appeared, and the late answer did not change the screen. Injected grader failures also yielded manual rating without an error explanation; logged as friction, not a separate finding because this is the current fallback behavior. Ask and tutor failures exposed retry and recovered.

| Day | Seconds | Action / endpoint |
|---|---:|---|
| 4 | 39.128 | Review Ask: saved-note denial |
| 1 | 32.935 | Review Ask: indigo bridge |
| 1 | 30.060 | source, conflicting note, highlight note and absent fact |
| 4 | 29.567 | Review Ask: explicit-source denial |
| 3 | 29.062 | Review Ask: FSRS and highlight notes |
| 4 | 26.050 | Day 4 source, own notes, disagreement and absence |
| 2 | 23.536 | Review Ask retry; includes injected 3 s |
| 2 | 21.578 | AI skill note and source distinction |
| 3 | 21.512 | Day 3 archived highlight notes and absence |
| 3 | 20.493 | Learning skill, highlight notes and source |
| 3 | 19.996 | tutor retry with injected 5 s delay |
| 2 | 18.032 | Day 2 archived note, source and absence |
| 1 | 16.051 | amber lantern source-note lookup |
| 4 | 14.965 | Day 4 AI skill note |
| 1 | 14.964 | skill-note lookup from Learning |
| 2 | 13.920 | D2 Explain check |
| 2 | 13.920 | edited note and jade compass |
| 1 | 12.416 | archived Story Spine note |
| 4 | 12.404 | D4 correct list plus nonsense |
| 4 | 11.443 | Day 4 current source note and archive |
| 1 | 10.915 | Reworded 50% Fact: complete grade |
| 2 | 10.901 | D2 typo paraphrase |
| 3 | 9.375 | D3 half-right answer |
| 3 | 8.392 | D3 Spanish answer |
| 1 | 5.257 | D1 ten highlight notes |
| 4 | 0.156 | D4 wrong operator 0 |
| 1 | 0.073 | D1 citation source note |
| 1 | 0.073 | D1 same citation again |
| 4 | 0.060 | D4 grade failure 0 |
| 4 | 0.056 | D4 wrong operator 1 |
| 2 | 0.051 | D2 ask failed retry |
| 4 | 0.051 | D4 exact restored pattern answer |
| 1 | 0.049 | D1 citation 1 pass 1 |
| 4 | 0.048 | D4 grade failure 1 |
| 4 | 0.048 | D4 No idea during grade |
| 4 | 0.047 | D4 reordered equation |
| 1 | 0.046 | D1 citation 3 pass 1 |
| 1 | 0.042 | D1 paraphrase check acknowledgment |
| 1 | 0.042 | D1 citation 3 pass 2 |
| 1 | 0.040 | D1 citation 1 pass 2 |
| 1 | 0.037 | D1 citation 2 pass 1 |
| 4 | 0.033 | D4 Leave during grade |
| 1 | 0.032 | D1 citation 2 pass 2 |
| 1 | 0.030 | D1 start review |
| 2 | 0.029 | D2 ask failure |
| 2 | 0.022 | D2 deleted highlight citation repeat |
| 4 | 0.013 | D4 Later during grade |

## What passed

- Fifteen notes saved through the UI and survived reload; the ten unique highlight-note facts were exercised through tutor questions.
- Main Ask/source/skill tutor retrieved source notes, highlight notes, skill notes and archived material with usable citations, subject to A3’s occlusion.
- Main tutor distinguished the article’s 50% result from my 20% workshop observation, and the source’s agent definition from my team’s Heron label.
- Main tutor used the edited 08:15 value instead of the older chat’s 07:40; the old exact quotation honestly showed Not found.
- Main tutor declined the nonexistent ultramarine badger deadline instead of inventing it.
- The saved main chat survived all four days; existing citation targets could be followed twice.
- Reworded and typo-bearing Facts and a Spanish answer were accepted; a half answer was identified as missing difficulty.
- Explain grading showed its result and left the final rating to me.
- Correct-list-plus-nonsense received no automatic rating at timeout; its later AI response identified the false added claim without altering the view.
- Two injected `grade` failures left no suggested rating and wrote no rating automatically.
- No idea, Later and Leave remained usable while grading; late grades did not change the next exercise or reopen Review.
- While grading, the answer field stayed read-only and E did not open editing; editing was available after reveal. No claim that pending-answer editing is supported.
- Injected `ask` and `tutor` failures showed retry; retry recovered the conversation after added delay.
- Day changes, rating counts, credited minutes, session totals and sampled returning due dates reconciled with canonical files.

## Evidence and limits

[Chronological friction log](log.md), [raw action timings](timings.jsonl), [sorted timing table](felt-slow.md), [captured response excerpts](responses.jsonl), and [audit/reconciliation scripts](reconcile.py) are in this folder. Response excerpts are limited to the commands needed for checks, not a library dump. Real Codex answers varied and are evidence about these observed sessions, not a model-wide success rate. The interface failures and operator match were reproduced; the exact cause of A1’s false lookup remains a lead. No product code or shared findings row was changed, and no automated test suite was run for this findings-only task.

Final handoff checks: every report link resolves; tracked Git status is clean; non-screenshot output is under 200 KB. The owned page/context were closed with zero pending app writes, and the browser client disconnected. The supplied services were not started or stopped.
