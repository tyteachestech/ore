# What a review can tell us

December 22, 2026 · Local replay and design proposals. The [current rules](../DECISIONS.md) still govern rewards, rating, scheduling and question writing.

## One exercise, six visits

A dot answers “What did I rate this attempt?” Its position records when. The diamond summarizes the exercise's modeled state after an answer. Repetition can leave its shape unchanged. A miss can change it. The [history](../../apps/desktop/src/Timeline.tsx) can open the text and drawing that produced a particular rating. Use those artifacts to explore what changed.

I replayed one synthetic script question with fixed current defaults, one session per visit, the same time of day in UTC and the [real review path](../../packages/core/src/study.ts). The dates are deliberately uneven to test the display. No AI set a rating.

| Day | Since prior visit | Rating | Stability in days | Diamond after the answer | Days on session summary |
| ---: | ---: | --- | ---: | --- | ---: |
| 0 | First visit | Good | 2.31 | Rough | +2 |
| 3 | 3 days | Good | 13.83 | Rough | +12 |
| 45 | 42 days | Hard | 65.00 | Cut | +30 |
| 109 | 64 days | Again | 3.19 | Loose | — |
| 131 | 22 days | Good | 14.46 | Loose | +11 |
| 147 | 16 days | Good | 29.23 | Won back | +15 |

Three Good ratings three minutes apart on a separate example left it rough at 2.31 days. Three on days 0, 3 and 18 left it cut at 59.11. The rating colors alone cannot determine the state.

On day 45 the [immediate result](../../apps/desktop/src/moment.ts) was +51 days, a rounded increase in stability. The [session result](../../packages/core/src/sessions.ts) used a 30-day cap per exercise. Both calculations follow their existing rules. Together they look like conflicting measurements. Neither counts actual days a memory has lasted. The [FSRS-6 definition](https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm#fsrs-6) used by [this scheduler](../../packages/core/src/scheduler.ts) makes stability a modeled interval to 90% retrievability after a review. [Twenty-one days](../../packages/core/src/today.ts) is Ore's threshold. An older cut diamond can coexist with a low chance of recall today.

## A rating carries too many meanings

On day 45, zero, one or two hints produced identical results **when the final rating was held at Hard**. An unchanged result is expected from the scheduler. The displayed claim needs care.

- A Hard rating can mean partial knowledge under the [Explain grading guide](../../packages/core/src/ai/prompts/grade.md). Hints also [cap a suggestion at Hard](../../apps/desktop/src/review-checks.ts). The learner still chooses the rating.
- A Hard rating counts as kept in a session, can raise stability, and falls below the Good threshold for [retention reporting](../../packages/core/src/stats.ts). The [Anki guidance](https://docs.ankiweb.net/studying.html) uses Hard for a correct but difficult answer. Treating every Hard as a failure would also mislabel difficult successes.
- The log records an in-app hint count and some corrected Fact retries. A missing tag cannot establish unaided recall. Older interrupted attempts could lose tags. Somebody might also have consulted their notes. A prior attempt can be self-rated from a drawing or from memory.

**Proposal.** Keep a dot per attempt and one current diamond. On a meaningful change, show the actual time since the previous attempt alongside recorded help. Keep forecasts out of that accomplishment. Keep the example and previous answer available on demand. Reserve evidence of real use for a specific example in the learner's work. Keep the rating and FSRS input untouched until the meanings are settled. A separate decision would be needed to change scoring, thresholds or old records.

## Why try this

- [Latimier, Peyre and Ramus](https://link.springer.com/article/10.1007/s10648-020-09572-8) found a benefit from spacing retrieval. Their review does not set a universal gap for a skill. Rewarding a longer wait could encourage skipping scheduled reviews.
- [Finn and Metcalfe](https://pubmed.ncbi.nlm.nih.gov/20921107/) found that progressive hints could aid delayed correction. Keep them useful. A difficult practice session can be worthwhile even when the learner needs help.
- [Hui and colleagues](https://link.springer.com/article/10.1007/s10648-021-09604-x) tested feedback on a learner's actual delayed performance. [Wisniewski and colleagues](https://pubmed.ncbi.nlm.nih.gov/32038429/) found that feedback content matters. A past attempt offers something the learner can inspect.
- [Pan and Rickard](https://pubmed.ncbi.nlm.nih.gov/29733621/) found variable transfer to other tasks. A new script is a stronger test of writing skill than another answer to the same question.
- [A review of 35 interventions](https://link.springer.com/article/10.1007/s11423-023-10337-7) found a small average effect on intrinsic motivation. [A synthesis of ten meta-analyses](https://doi.org/10.1002/rev3.70223) found substantial variation across settings. Neither validates a particular graphic, point system or animation in Ore. See also [the existing motivation assessment](2026-12-22-motivation-assessment.md).

## Question quality comes first

A good answer to the question on screen should earn credit. On a [committed rehearsal](../reviews/2026-11-30-real-use-5), 54 stored drafts from 19 sources using enrich@17 contained 53 distinct wordings. Six were distinct Fact questions. Two model readers answered without the key. A third checked the 108 scoring points for 47 Explain prompts without seeing the answers. Two scorers checked the anonymized responses separately.

Six questions had at least one requirement the third reader considered extra and both scorers agreed both answers omitted. For example, a [training question](../reviews/2026-11-30-real-use-5/keys/archive-undo-note-repeat.json#L22) asked how to compare two methods next week. Both readers proposed a fair delayed test. A further scoring point expected an explanation of why today's advantage might reverse. A [script question](../reviews/2026-11-30-real-use-5/tinkerer/d3-final.json#L24) worked better. Missing a location reservation and sacrificing a filming day to make revisions both made a cancellation follow from a client's late feedback.

Four fresh model readers then got a mix of the six original or rewritten questions, plus six unchanged prompts. Each reader saw only one version per question. Two scorers assessed the answers and original criteria in random order with wording and assignment withheld. Both credited 18 of 34 answer–criterion pairs for original questions and 21 of 34 after rewriting. The difference was small and one example got worse. This deliberately selected set and the shared model family make it a writing diagnostic. It cannot measure human learning, live grading behavior or an effect size for the redesign.

**Proposal.** Follow the [existing writing rule](../../packages/core/src/ai/prompts/enrich.md#L83) more closely. Keep one observable task. If an excellent answer can omit a criterion, move it to unscored feedback or ask for it directly. The [ETS guidance](https://www.ets.org/pdfs/about/constructed-response-guidelines.pdf#page=10) and [released exam tasks](https://apcentral.collegeboard.org/media/pdf/ap26-frq-psychology.pdf) give useful examples. Check any change on fresh material through the [question evaluation](../guides/question-eval.md).

## How to tell whether it helps

During a local trial, use the same scheduled workload and compare ordinary openings, missed days and returns after needing help. Ask whether the learner could tell what they were asked to do, why they received the result and which earlier answer had changed. Avoid exposing the answer before the learner tries.

For learning, group first attempts at due reviews by actual gap, question form and help used, retaining an unknown category. Count corrected retries separately. Inspect one fresh example and a real script change. For motivation, look for a voluntary return when another session was available. Also check whether generous ratings rise, hints go unused after errors or interruptions become harder to recover from. Small samples warrant the underlying examples. A click, extra minute or longer interval alone cannot show progress.

The comparison requires no background monitoring, cloud analytics or new study obligations. It leaves [the learner's goal](../design/north-star.md) in charge.
