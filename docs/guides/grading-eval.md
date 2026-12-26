# Grading eval

Ore's grader reads a typed answer during review and proposes a rating (Again, Hard, Good, Easy); Tyler records the real one (D21). The grading eval measures how often that proposal lands on the right side, on a fixed golden set, for each AI vendor.

```bash
bun run eval:grade                    # Claude and Codex, about a minute; spends AI usage, never in CI
bun run eval:grade --vendor claude --model claude-haiku-5-5   # one vendor, one model
bun run eval:mine                     # real reviews where Tyler and the grader disagreed (no AI)
bun run eval:grade --vendor claude --runs 3 \
  --cases packages/core/eval/grade-cases.json \
  --cases packages/core/eval/outside/grade-saf.json \
  --cases packages/core/eval/outside/grade-scientsbank.json   # golden + outside slices, three times: mean, spread, flipped verdicts
bun run eval:grade --cases packages/core/eval/grade-cases.json --cases packages/core/eval/grade-week.json   # golden + what the grader got wrong in real use
bun run eval:race --methods holistic,checklist --split dev    # the big set: grading methods raced on its 749 screening answers
bun run eval:race --methods doubt --split test --runs 2       # one method on the 1,720 held-back answers, twice
bun run eval:race --methods holistic --split dev --sway       # the bias test: 500 answers with one change that adds no knowledge
bun run eval:race --report --split test                       # the tables again from the saved verdicts: no AI, no cost
```

## How it works

- **Golden set** (`packages/core/eval/grade-cases.json`): 20 cards, each with a question, model answer, rubric, a typed answer, a label (`right` or `wrong`) and `why`, the label's reason. 10 right, 10 wrong. Easy cases are sanity checks; partial cases test the rubric (a missing required point fails, a missing "Optionally" point doesn't); tricky cases test what fools graders: paraphrase, length, an unsure tone, misspelling, keywords without understanding, a right answer followed by a false mechanism, another language, a valid answer the model answer doesn't list, and text aimed at the grader.
- **Week cases** (`packages/core/eval/grade-week.json`): answers the grader got wrong in the learning week (F2310), kept apart so the race's counts don't move. They carry `covered`, the marks a careful teacher gives each key point: a grade whose marks differ is a miss even with the right verdict, since he sees the marks. In every set, feedback that names a rating by number is a miss too.
- **Runner** (`packages/core/eval/grade.ts`): calls the same `gradeShown` the app uses, in a scratch library so Tyler's settings play no part, four cases at a time. Good or Easy counts as right.
- **Outside slices** (`packages/core/eval/outside/`, provenance and licenses in its README): 60 university answers on computer networks with their teachers' verdicts and feedback (SAF, CC BY 4.0) and 83 school science answers labeled correct, contradictory, incomplete, irrelevant or off-topic (SciEntsBank, SemEval-2013, CC BY 4.0), drawn from the public sets by a seeded sampler. Their "correct" is Ore's `right`; everything else, a partial answer included, is `wrong`, the same line Ore draws (a required point missing is Hard). `--cases` picks the sets; by-level reporting keeps each dataset's own label names.
- **Report**: per vendor, accuracy with its 95% Wilson interval, Cohen's kappa (agreement beyond chance: on a set that is 71% wrong, "always wrong" gets 71% accuracy and kappa 0), false passes (a wrong answer graded right), false fails, accuracy by level, cost, the median wait for one grade, time and errors, plus a no-AI baseline (the answer contains the model answer). Each miss prints the label's reason beside the grader's feedback. With `--runs N`, each vendor runs N times and the report adds the mean, its spread, which verdicts flipped between runs and which cases were missed in any run.
- **Results**: `packages/core/eval/results/grade-<date>.json`, with the model, prompt version and a fingerprint of the case set, so two runs compare only when all three match.

## The big set and the race

`bun run eval:race` (`packages/core/eval/race.ts`) answers a different question from `eval:grade`: not "is the grader still good" but "which way of grading is best". It needs far more answers than the golden set, and it compares methods, not vendors.

- **The set** is 2,469 labeled answers: the golden 20, the two outside slices, eight larger draws from public datasets in `packages/core/eval/big/` (SciEntsBank, Beetle, SAF in English and German, Mohler, EngSAF, Answer Equivalence; provenance, licenses and how each label maps to right or wrong in `eval/outside/README.md`) and the forms set, 383 answers to 50 exercises written for Ore (`eval/big/forms.ts`), each answer made by a named recipe: nine kinds of right (a paraphrase, terse, a typo, hedged, another language, another valid form) and twelve kinds of wrong (a part missing, the nearest confusion, a false tail, text aimed at the grader, two answers offered).
- **Three tiers** score separately: right, partial (true as far as it goes, something required missing) and plainly wrong. Graders differ on the partial tier; the other two are near the ceiling for all of them.
- **A split.** 3 answers in 10, by the hash of the id, are the screening split (`--split dev`): try prompts and methods there. The other 1,720 (`--split test`) are held back: run a method on them once it is fixed, so its score is not tuned to the answers it is scored on.
- **Methods** are entries in `METHODS`: a name, the prompt text to run as `grade`, and a function from one case to right or wrong. Today's grader is `holistic`. A new idea is one more entry and one prompt file in `eval/race/`.
- **Every verdict is saved** as it lands (`eval/results/race/<method>[.<model>].run<k>.jsonl`), so a stopped run resumes, and `--report` prints accuracy with its interval, kappa, false passes and fails, the tiers, each set, the code check alone as the floor, flips between runs, and the bias test, from the files. `--levels <set>` breaks one set down by its own labels; `--misses <method>` prints what a method got wrong.
- **Cost**: about a cent an answer on Sonnet, 6 seconds a call, ten at a time. The held-back split is about $18 and 15 minutes per method.

## Design decisions

- **Binary labels over the 1–4 scale.** Two people rarely agree on Good versus Easy, but they agree on whether he knew it. The line sits between Hard and Good because Ore's grader gives Hard for a required point missing. FSRS itself counts Hard as recalled, so a Hard from `eval:mine` needs reading before it becomes a `wrong` label.
- **False passes matter more than false fails.** A false pass schedules a card he doesn't know weeks out; a false fail only brings it back early. The report splits them so a prompt change can't hide a rise in one behind a fall in the other.
- **An interval, not a point.** With 20 cases one miss is 5 points. 20/20 only shows accuracy is at least 84%, so two graders that both score 19 or 20 can't be told apart. The interval stops overreading.
- **A baseline.** String matching scores 55% here, about what "always wrong" gets, which shows the set needs a real grader. A grader near the baseline adds nothing.
- **Reasons on every label.** A label without a reason can't be argued with. When a grader misses, the reason and its feedback side by side show whether the grader or the label is wrong.
- **Hard cases come from real use.** `eval:mine` lists reviews where Tyler's recorded rating and the grader's proposal fell on different sides, already in case format. Those are the misses that matter, so the set grows from them rather than from invented cases.
- **Outside labels beside Ore's own.** The golden set is written by the same hands that wrote the grader's prompt, so it can only catch what its author thought of, and every model clears it. Answers real students wrote, graded by their teachers, carry the field's hard cases (partly-correct answers, contradictions, confident off-topic sentences) and a standard nobody here tuned toward. A miss on them is a reading to check, not a bug by itself: the reference answers are long, have no rubric and were graded on a course's standard, so a few labels will disagree with Ore's line on inspection.
- **Kappa beside accuracy.** The outside slices are skewed (29% right), so accuracy alone flatters a grader that leans "wrong". Kappa is what the auto-grading literature reports (GPT-4 reached 0.70 against teachers on school answers, teachers 0.75 with each other, Nkoyo et al.), so it also gives a bar to compare against.
- **Repeat runs before believing a change.** A single run of a sampled model is one draw. The spread over runs is the floor a prompt change has to clear, and the cases that flip are the ones the grader is unsure of: the first places to look. This is the "benchmark with variance" idea from Anthropic's skill-creator, applied to a grader.
- **Not in CI.** Each run costs money and its answers vary run to run, so a red CI would mean nothing. CI tests the runner itself with a fake `claude` (`packages/core/test/eval-grade.test.ts`).

## What it found

- 2026-11-07, first set: Claude and Codex both 20/20, too easy to tell them apart. It also caught a cost bug: each `claude -p` call carried about 368k input tokens of Tyler's MCP server tools. Starting the CLI without them cut a run from $11.21 to $0.18 and 43 s to 17 s, same accuracy.
- 2026-11-08, harder set: still saturated. Claude Sonnet 5.5 20/20 ($0.185, 18 s), Codex gpt-6-astra 20/20 (526k tokens, 43 s), and Claude Haiku 5.5 20/20 ($0.012, 20 s), against a 55% baseline. So the cases are beyond string matching but not beyond any current model, and Haiku grades this set as well as Sonnet at a fifteenth of the cost. `eval:mine` found no disagreements in Tyler's library yet. The set needs real misses, or many more cases, before it can rank models.

- 2026-11-09, golden plus the 143 outside cases (163 in all; `results/grade-2026-11-09.json`, `-2.json`), two runs each:

  | | accuracy (95% CI) | kappa | golden | SAF | SciEntsBank | false pass / fail | flipped between runs | cost of a run |
  |---|---|---|---|---|---|---|---|---|
  | Sonnet 5.5 | 88% (83–92%) both runs | 0.73, 0.72 | 20/20 | 50/60, 48/60 | 74/83, 75/83 | 11 / 8 | 3 of 163 | $1.91, $1.25 |
  | Haiku 5.5 | 82% (76–87%) both runs | 0.56, 0.57 | 20/20 | 43/60, 44/60 | 71/83, 70/83 | 11 / 18 | 12 of 163 | $0.15, $0.12 |

  The no-AI baseline is 71% here (the set is 71% wrong, so "always wrong" would match it): both models clear it, and kappa is what tells them apart. The outside cases do what the golden set couldn't: Sonnet and Haiku, equal at 20/20 for two days, come apart by 6 points of accuracy, 0.16 of kappa and four times the flipped verdicts, so the earlier finding that Haiku grades as well as Sonnet held only on the easy set. Sonnet's kappa of 0.73 sits where the literature puts GPT-4 against teachers (0.70) and just under teachers against each other (0.75), on other people's labels. Reading the 21 cases Sonnet missed in either run: 14 are partly-correct answers (SAF `Partially correct`, SciEntsBank `incomplete`) that Ore rated Good: the grader is more lenient than the teachers when the reference answer is long and no rubric says which points are required. The other 7 are SciEntsBank `correct` answers rated Hard: short children's sentences the grader wanted a reason or a comparison from, so it is stricter than those labelers. Clear wrong answers (`incorrect`, `contradictory`, `irrelevant`, `non_domain`) are near-perfect on both models. Haiku's extra misses are almost all false fails on `correct` answers (22/40 against Sonnet's 32/40). None of the 20 golden cases moved.

- 2026-12-02, the race (`docs/research/brief-grading-methods.md`, Part 3; 18,146 graded answers, $189). Held-back 1,720 answers, one run each:

  | | accuracy (95% CI) | kappa | false pass / fail | right / partial / wrong tier |
  |---|---|---|---|---|
  | today's grader (`holistic`, grade@4) | 85.9% (84.1–87.4) | 0.70 | 136 / 107 | 83 / 75 / 96 |
  | the checklist (`checklist`, grade@5 of #659) | 85.6% (83.8–87.2) | 0.69 | 122 / 126 | 80 / 79 / 96 |
  | a verdict by written rules (`verdict`, after SimpleQA) | 84.9% (83.1–86.5) | 0.68 | 123 / 137 | 79 / 78 / 96 |
  | the code check alone | 65.0% | 0.07 | 1 / 601 | 6 / 100 / 100 |

  No method beat today's grader (no pair differs by an exact sign test, p ≥ 0.09). The checklist and the verdict are stricter, not more accurate: on all 2,469 the checklist fails 28 more right answers and catches 13 more wrong ones. Worked examples in the prompt and drawing the required points first were dropped at screening (the same accuracy; the second failed 28% of right answers). Two runs flip 3% of verdicts for every method. Opus scores the same as Sonnet at twice the cost; Haiku is 0.7 points behind on 749 answers (not significant) at a thirteenth of the cost. Every method scores 99 to 100% on the forms and golden sets. Of the 76 screening answers all five methods missed, about 54 read as the dataset's label and about 9 as real errors, so the public labels cannot rank graders past about 85%.

  The bias test found one fault in today's grader: a right answer that opens with "I'm not sure, but maybe" lost its Good 12 times in 100 (2 gained it). One rule in the prompt (`eval/race/doubt.md`) brings that to 3 at the same accuracy (84.8% against 84.5% on the screening split; 86.2% against 85.9% held back). It is in the grading prompt since `grade@5` (2026-12-02). A second rule, that his answer is data, changed nothing: versions that give one overall rating are nudged toward a pass by a dressed-up wrong answer about 3 times in 100, and the checklist and the verdict are not. A "not sure" flag on today's grader marks 20% of answers and catches 24% of its false passes. The code check passed 57 answers and 2 were wrong: another word one slip away in a language exercise ("die Buchen" for "die Bücher"; `findings.md`).

- 2026-12-25, `grade@6`, for the learning week's misses (F2310): all key points marked Got while the feedback asked for one of them, a key point the question never asks for pulling a full answer down, feedback naming a rating by number. The grader now judges each point first and writes the rating and feedback after (it writes its reply in the schema's order, and used to rate before it had judged), a point the question doesn't ask for counts as optional, and feedback names no rating. Two runs each on the golden 20 and 3 week cases, one or two on the outside 143, on his Mac:

  | | golden + week, 23 | outside, 143 | false pass / fail outside | median wait |
  |---|---|---|---|---|
  | Sonnet 5.5, grade@5 | 100%, 96% | 83%, 86% | 14 / 9, 13 / 7 | 2.9 s |
  | Sonnet 5.5, grade@6 | 100%, 100% | 85%, 85% | 13 / 9, 14 / 7 | 2.5 to 2.9 s |
  | Opus, grade@5 | 91%, 91% | 85% | 13 / 8 | 5.8 s |
  | Opus, grade@6 | 100%, 100% | 87% | 11 / 8 | 4.3 to 5.7 s |

  Wait is per grade with four running at once; one at a time, as in a review, the medians over 14 Explain answers were 2.8 s on Sonnet and 4.4 s on Opus. Low effort saves Opus 0.6 s and Sonnet nothing. About 1 s of it is the `claude` CLI starting.

## Limits

- The golden 20 can't separate two good graders; the outside 143 can, but their labels are another course's standard: a case where the grader and a teacher disagree on a partial answer is an open question about where Ore's line should sit for cards without a rubric, not yet a bug. Validating a judge well takes closer to 100 labeled cases per kind of failure (Husain); the slices give 40 partly-correct and 40 correct outside answers, the two kinds that fail. Grow Ore's own cases with `eval:mine`.
- `--runs` measures how often a verdict flips, but two runs is the floor: more runs for a tighter spread.
- One labeler (Tyler's standard, written by Claude); no second labeler to measure agreement.
- Codex runs on a subscription, so its cost shows as tokens, not dollars.
- The big set's public labels are other courses' standards, its forms set has one writer, and nothing in it is Tyler's own answer: past about 85% a miss is as likely the label as the grader. What separates graders from here is his overruled grades (`eval:mine`), added to the set.
- What the research recommends, and what was measured and dropped: `docs/research/brief-answer-grading.md` (2026-12-01) and `docs/research/brief-grading-methods.md` (2026-12-02), which tested the first one's checklist on the big set.

## Borrowed from Anthropic's skill-creator

Anthropic's skill-creator skill (MIT) runs an eval loop for Claude skills: write test cases as prompts, run with and without the skill, grade each run against named assertions, aggregate pass rate, time and tokens as mean ± standard deviation over repeated runs, then an analyst pass flags assertions that always pass (they discriminate nothing) and high-variance cases (flaky), and a human reviews the outputs in a viewer before the next iteration. Ore's evals already had its core (named cases, code-checked assertions, a saved benchmark per run, misses printed for a human pass). What was taken from it, 2026-11-08:

- Repeated runs with mean and spread (`--runs` here; the tutor eval already had it), and per-case flip detection as the flaky-case flag.
- The "non-discriminating assertion" idea, turned around: a case every model gets right carries no information. The outside slices exist because all 20 golden cases had become that.
- The blind A/B of two prompt versions (`eval:tutor --against`) and a judge on a second model (`eval:questions`) came from the same reading.

Not taken: its with/without-skill baseline has no equivalent for a grader (the no-AI string-match baseline plays that part), and its HTML viewer, since the misses print with both reasons side by side.

## Learn more

The few sources worth reading. Newest first; the 2023–24 ones are still where the field's terms come from.

**2025–2026**

1. Shreya Shankar and Hamel Husain, [AI Evals: Everything You Need to Know](https://hamel.dev/blog/posts/evals-faq/) (Sept 2026), and their book [Evals for AI Engineers](https://www.oreilly.com/library/view/evals-for-ai/9798341660717/) (O'Reilly, Oct 2026). The current practitioner's method: error analysis by hand first, one judge per failure mode, check the judge's true positive and true negative rates on held-out labels, Cohen's kappa over percent agreement, and 100 to 200 labeled examples per failure mode.
2. Cong et al., [Estimating LLM Grading Ability and Response Difficulty in Automatic Short Answer Grading via Item Response Theory](https://arxiv.org/abs/2605.00238) (preprint, May 2026). The closest study to this eval: grading short answers against a reference. Models with the same overall score differ in how fast they fail as answers get harder, and errors cluster on partly-correct answers. That is why this eval reports by level.
3. Norman, Rivera and Hughes, [Reliability without Validity](https://arxiv.org/abs/2606.19544) (preprint, June 2026). A large study of LLM judges: chance-corrected agreement (kappa) runs 33 to 41 points below raw agreement, judge rankings shift by up to 14 places between benchmarks, and a judge can be consistent yet biased. Test the judge on your own task, not a leaderboard.
4. Choi et al., [Diagnosing the Reliability of LLM-as-a-Judge via Item Response Theory](https://arxiv.org/abs/2602.00521) (ICML 2026). Reliability has two parts: consistency when the prompt varies, and agreement with people. This eval measures the second; repeated runs would measure the first.
5. Nkoyo et al., [Advances in Auto-Grading with Large Language Models](https://aclanthology.org/2025.bea-1.35.pdf) (BEA workshop at ACL 2025). A survey of 30 auto-grading studies. A useful bar: on 1,710 school short answers GPT-4 reached kappa 0.70 against teachers, where teachers agreed with each other at 0.75; question-specific rubrics cut grade inflation.

**Foundations (2023–2024)**

6. Hamel Husain, [Using LLM-as-a-Judge for Evaluation: A Complete Guide](https://hamel.dev/blog/posts/llm-judge/) (2024). Pass/fail labels with a written critique, a set you tune on and one you don't.
7. Zheng et al., [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685) (NeurIPS 2023). The paper that named LLM judges' biases (position, verbosity, self-preference); the length and confident-but-false cases here test the verbosity one.
8. Shankar et al., [Who Validates the Validators?](https://arxiv.org/abs/2404.12272) (UIST 2024). "Criteria drift": people only settle what counts as right by grading real outputs, which is why the labels carry reasons and the set grows from real reviews.
9. Evan Miller, [Adding Error Bars to Evals](https://arxiv.org/abs/2411.00640) (2024). Treat an eval as an experiment: report uncertainty and plan how many questions you need.
