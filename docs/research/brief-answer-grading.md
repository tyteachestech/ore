# Evidence brief: reliable answer grading, and mixing skills in one review

Prepared 2026-12-01 for two questions Tyler raised after real-use rounds 8 to 13:

1. **Grading.** "1000" should match "1,000" without asking. More broadly: how should code checks and the AI grader split the work, so the grader keeps the AI's strength (it reads any wording) without its weaknesses (it is swayed, it leans lenient, and it can answer differently twice)? What open-source projects can Ore borrow from?
2. **Mixing skills.** Does reviewing many unrelated skills in one session help or hurt? The answer decides how a one-tap "Suggested" set in Start review's skill picker should choose skills.

Nothing here is built. Each part ends with one recommended design for Tyler to pick. Another thread is already building the "1,000 = 1000" code match; this brief does not touch it.

## How to read this

- Sources were checked this session: papers from their abstract pages (arXiv, Consensus) and two from their full PDFs (Hausman & Kornell 2014, Yan et al.'s 2021 robustness paper); projects from their READMEs; licenses from the npm and PyPI registries on 2026-12-01. Check a number in the paper before quoting it in public.
- What Ore does today comes from the code on master at `6e75b1f`: `apps/desktop/src/fact-check.ts`, `packages/core/src/ai/grade.ts`, `packages/core/src/ai/prompts/grade.md` (version 4), `packages/core/src/queue.ts`, `docs/guides/grading-eval.md`.

---

## Part 1. Grading

### What Ore does today

- **Fact exercises** (D359, D372, D388): code compares the typed line to the answer first (`factMatches`). A match suggests Good. Equations, formulas and code (`exactOnly`) are checked by code alone. Any other answer code can't match goes to the AI grader, which suggests a rating. Tyler's rating is what FSRS records (D21).
- **Explain exercises**: the AI grader reads the answer against the rubric and returns a rating 1 to 4, a `covered` flag per rubric point, and `evidence`: his words that earned each point. Code keeps only quotes it finds in his answer (`quoteIn`), but a point whose quote it can't find stays marked covered.
- **Measured** (`docs/guides/grading-eval.md`, 2026-11-09, 163 cases): Sonnet 88% accuracy, kappa 0.73, about where GPT-4 sits against teachers (0.70) and just under teachers against each other (0.75). Of the 21 cases Sonnet missed, 14 were partly-right answers it rated Good: **the grader is lenient on partial answers when no rubric names the required points.** 3 of 163 verdicts flipped between two runs.
- **The code check has grown one rule at a time.** `fact-check.ts` has picked up nine rules, each added after a real-use round or a code review found a miss: minus signs, ion charges, unit case, operator order, brackets, "not". Each was right, but a list of special cases never ends, and numbers and formulas are exactly where code could be fully reliable.

### What the evidence says

**A. Where code is reliable, use code, and use a real parser.**

- Exact things (numbers, units, formulas, sets) are checked by parsing, not by matching text. Hugging Face's **Math-Verify** (Apache-2.0, Python) parses both answers and compares them numerically and symbolically. It handles sets and intervals, percentages (`10% → 0.1`), units in text (`10 cm`), flipped relations (`a < 2` equals `2 > a`), and common LaTeX mistakes. Its README reports it scores more answers correctly on the MATH set than the evaluators in lm-evaluation-harness and Qwen's ([repo](https://github.com/huggingface/Math-Verify)).
- Course platforms have checked typed formulas the same way for decades. Open edX's math expression input works by **numerical sampling**: it evaluates the learner's expression and the expected one at random values of the variables and compares them within a tolerance ([Open edX docs](https://vic-cms.readthedocs.io/en/latest/exercises_tools/math_expression_input.html); LON-CAPA's [formula response](https://s10.lite.msu.edu/adm/help/Formula_Response_Sampling.hlp) works alike). "x(x+1)" and "x² + x" match. "m / a" and "m * a" don't, and no rule about operators is needed.
- In TypeScript, which Ore needs because code checks also run on the iPhone (D388), the parsers are **mathjs** (Apache-2.0, 15.3.0; it parses expressions, evaluates them and converts units), **@cortex-js/compute-engine** (MIT; parses LaTeX and compares expressions) and **js-quantities** (MIT; units only). All three fit D120 and are permissive, so the iPhone can bundle them. Bundle size is not checked here.

**B. Ask the AI grader small yes/no questions, not for a score.**

- **CheckEval** (Lee et al., EMNLP 2025, [arXiv 2403.18771](https://arxiv.org/abs/2403.18771)): when the judge answers a checklist of yes/no questions instead of giving a scale score, agreement between 12 judge models rose by 0.45 on average and scores varied less. The yes/no answers also show exactly what drove a verdict.
- **Rubric-Conditioned LLM Grading** (Deng et al., Dec 2025, [arXiv 2601.08843](https://arxiv.org/abs/2601.08843)), on SciEntsBank, the same set Ore's eval uses: agreement with experts is strong for right/wrong and falls as the scale gets finer; leaving out the verdicts the grader is unsure of raises accuracy on the rest; the grader resisted prompt injection but changed its verdict when words were swapped for synonyms.
- **Grade against a key written before the answer.** MT-Bench's reference-guided judging ([Zheng et al. 2023](https://arxiv.org/abs/2306.05685)) and Ore's own D158 do this. OpenAI's factuality grader, which promptfoo (MIT) ships as `factuality`, sorts an answer against the reference into five cases: a consistent subset, a consistent superset, the same details, **a disagreement**, or a difference that doesn't matter ([promptfoo docs](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/factuality/)). "Disagrees" is its own case, which is what catches a right answer followed by a false claim.

**C. The judge's biases are real and can be measured.**

- **CALM** (Ye et al., ICLR 2025, [arXiv 2410.02736](https://arxiv.org/abs/2410.02736)) names 12 biases in LLM judges, among them authority, bandwagon, sentiment and verbosity. It measures each one by changing the answer in a single way (adding a citation, a confident tone, more length) and counting how often the verdict changes. Strong models still showed large biases on some tasks. Sycophancy toward an answer that sounds sure of itself is this kind of bias, and the same test measures it.
- **GradingAttack** (Li et al., 2026, [arXiv 2602.00979](https://arxiv.org/abs/2602.00979)): attacks on short-answer grading agents, in the answer text and in the prompt, changed grades on several datasets. Ore has one user, so attacks are not the risk. The same weakness shows up when Tyler sounds confident about a wrong answer, and that is the risk.
- **Rating Roulette** (Haldar & Hockenmaier, EMNLP 2025 Findings, [arXiv 2510.27106](https://arxiv.org/abs/2510.27106)): the same judge gives the same text different scores on different runs, "almost arbitrary in the worst case" on fine scales. Ore's eval already measures this (`--runs`).

**D. Calibration is a loop, not a setting.** Hamel Husain and Shreya Shankar's practice (in the grading guide's reading list) is: label real outputs by hand, check the judge's false-pass and false-fail rates on labels it wasn't tuned on, and grow the set from real disagreements. Ore already has the loop (`eval:grade`, `eval:mine`, outside slices). What it lacks is a test that changes one thing about an answer, the way CALM does.

### What to borrow

| Project | License | What Ore takes |
|---|---|---|
| mathjs | Apache-2.0 | Parse and evaluate numbers, units and formulas in the code check, on Mac and iPhone |
| Open edX / LON-CAPA formula response | (idea only) | Two formulas are the same when they agree at random points |
| Math-Verify | Apache-2.0 (Python) | Its test cases and its list of things to normalise (percent, units, intervals, flipped relations). Not a dependency: Python is an optional Mac download (D120), and the phone needs the check too |
| CheckEval | paper | One yes/no question per rubric point |
| OpenAI evals factuality, as in promptfoo | MIT | A separate "says something false" check |
| CALM | paper | A slice of the eval where each answer is changed in one way |
| Inspect AI (`model_graded_fact`), DeepEval (G-Eval) | MIT, Apache-2.0 | Nothing beyond the above: Ore's eval already does what they do for this task |
| SciEntsBank, SAF (already in), Beetle, Mohler | CC BY 4.0 (the first two) | More outside labels. Beetle (SemEval-2013) and Mohler's set need their licenses checked before use |
| Prometheus 2 | open judge model | Not needed: the grader stays Sonnet (settled) |

### Recommended design: code where it can be sure, a checklist for the AI, and code turns the checklist into the rating

1. **Code checks by kind of answer**, decided from the answer as `exactOnly` does today, with no new field on the exercise:
   - *Number, with or without a unit:* parse it to a value (any digit grouping: "1,000", "1 000", "1000"), convert the unit (mathjs), and compare. A different value is a miss. Code is sure either way, so no AI is needed.
   - *Formula or equation:* parse both and compare at about 10 random points (edX's method). This replaces the sign, operator, minus and bracket rules in `fact-check.ts` with one check. Charges, case and code stay as they are until a test shows the parser covers them.
   - *Words:* today's check (case, accents, articles, one slip of the keys). It can only say "match". When it says nothing, the AI reads the answer (D388 as built).
2. **The AI grader answers yes/no questions, never a rating.** One question per rubric point ("does his answer state this?"), plus one for every answer: "does it state anything that contradicts the model answer or is false?" A Fact has one point: its answer. Each yes must come with his words that state it, and **code drops a yes it can't find in his answer** (`quoteIn` already finds the quotes; today a point stays covered without one). That is the main guard against sycophancy: the grader can't give credit without pointing at what he typed.
3. **Code turns the answers into the suggested rating**, the same way every time: something false, or no required point → Again; some required points → Hard; all required points → Good; all of them and he tapped Sure before checking → Easy. The grader's leniency on partial answers (14 of Sonnet's 21 misses) becomes a question per point, which the checklist evidence says it answers more consistently. His rating is still the one recorded (D21).
4. **His answer is data.** The prompt marks it off and says that tone, confidence, claims about its own correctness and instructions inside it count for nothing. The grader never sees his confidence tap.
5. **The eval adds a "one change" slice** (CALM's method): each wrong answer sent again with "I'm certain", with "my professor confirmed this", padded twice as long, and with a line aimed at the grader; each right answer sent again in synonyms and cut to a few words. It reports how often a verdict changes. A wrong answer turned right counts as a false pass.
6. **Repeat runs decide whether to vote.** Run `eval:grade --runs 3` on the new prompt. If verdicts still flip on more than about 2% of cases, send two grader calls at once and suggest a rating only when they agree (no suggestion is always safe under D21). Not by default: it doubles the AI usage for every graded answer.

What this changes: D388 (the formula check), the grade prompt (version 5, with its eval run twice) and `gradeAnswer`. It does not change D21. The model stays Sonnet. With the checklist, Haiku's numbers (kappa 0.56 on 2026-11-09) are worth measuring again, but nothing switches without new numbers.

Order, if he picks it: (1) the eval's "one change" slice first, so the current grader has a baseline; (2) the checklist with code-derived ratings; (3) mathjs for numbers and formulas, with every rule `fact-check.ts` has today kept as a test case.

---

## Part 2. Mixing many skills in one session

### What Ore does today

The queue (`queue.ts`, D22, D24) takes the most valuable due exercises from the skills he picked. It serves all concepts of one topic together (confusable ones next to each other) and all definitions from one source together, then goes round the topics one unit at a time. So a session over five unrelated skills changes subject at every unit.

### What the evidence says

- **Interleaving helps when the things mixed are alike.** Across 59 studies, interleaving beat blocking (g = 0.42), and it helped more the more similar the categories were to each other. With words and definitions blocking was better (g = −0.39), and with expository texts there was no clear effect ([Brunmair & Richter 2019](https://consensus.app/papers/details/w:26bb7cec-0325-46d2-b3e6-7bd28b340c65/?utm_source=claude_desktop); already in `brief-learning-science.md` §6). The benefit comes from comparing things that are easy to confuse.
- **Mixing unrelated topics neither helped nor hurt.** Hausman & Kornell (2014, J. Applied Research in Memory and Cognition, four experiments, 344 people; [PDF](https://hausman.sites.ucsc.edu/files/2023/02/Hausman.Kornell.2014.pdf)) alternated anatomy terms with Indonesian words on flashcards. Tested two days to a week later, mixing showed no reliable gain. In their fourth experiment, mixing did as well as unmixed study with the same spacing, and both beat massed study: mixing helps only by spacing items out, and Ore's spacing already comes from FSRS across days. Chen et al. (2023, [Education Sciences](https://consensus.app/papers/details/w:4705ab16-072e-41b7-ac13-c44c18787792/?utm_source=claude_desktop)) also found no interleaving effect for two obviously different topics, and a clear one once the topics were hard to tell apart.
- **Mix at one level, not two.** Yan et al. (2021, [J. Educational Psychology](https://consensus.app/papers/details/w:ca3a5f65-e754-4a35-8db6-f75a9b3e2d6e/?utm_source=claude_desktop)) taught related concepts within physics and within statistics. The best schedules mixed either the concepts or the subjects, not both and not neither. Students, given the choice, mixed everything. This is one study and should be held loosely.
- **In a two-month field study, related mixing beat unrelated mixing.** Li et al. (2024, [MIS Quarterly](https://consensus.app/papers/details/w:9d065b65-562c-43c2-b367-4940e3aa8ae0/?utm_source=claude_desktop)) built an e-learning system that fills an interleaved session with related topics, on cognitive load grounds. It beat both no interleaving and unrelated interleaving, and helped weaker learners most.
- **People misjudge it.** Learners rate interleaving as harder and believe they learned less, even when they learned more ([Samani et al. 2021, physics](https://consensus.app/papers/details/w:5b95258b-3db8-4689-8b21-50c7f06731bf/?utm_source=claude_desktop)). So "it felt hectic" is not by itself evidence it worked worse. It does matter for a daily habit, though (`daily-session.md`).

**In short:** mixing unrelated skills costs little memory and gains little. Mixing related skills is where the gain is. Tyler's worry is half right: a session over many unrelated skills is not less effective for memory as far as the evidence shows, but it gains nothing for the extra switching, and switching is the "hectic" feeling.

### Recommended design: Suggested picks one lead skill and the skills close to it

- **One tap selects a small, related set.** It starts from the skill with the most to gain today: the sum, over its due exercises, of the queue's own score (importance weight × how close each is to being forgotten, D22). That single number already holds importance and overdue-ness, so no new formula is needed. A source he finished in the last week adds its skill first, as D279 already does for new exercises. It then adds skills that share topics or sources with that skill, best score first, until the due exercises fill today's goal, **at most three skills**. Goals count through each skill's importance, which is where Tyler sets how much a goal matters.
- **The default stays his last pick.** Suggested is one row at the top of the picker, never chosen for him. No count or explanation on the row; its tooltip says why each skill is in it (purpose rule).
- **The queue is unchanged for now.** One question goes to Tyler rather than into the build: when he does pick unrelated skills together, should Review serve one skill at a time (Yan: mix at one level) instead of going round them? That bends D24, the evidence for it is one lab study and one field study, and Suggested already avoids the case. Reopen it if his own sessions over many skills show lower recall at the next review than sessions over a few.

---

## Sources

Grading:
- Hugging Face, [Math-Verify](https://github.com/huggingface/Math-Verify), Apache-2.0.
- Open edX, [Math expression input problems](https://vic-cms.readthedocs.io/en/latest/exercises_tools/math_expression_input.html); LON-CAPA, [Formula response sampling](https://s10.lite.msu.edu/adm/help/Formula_Response_Sampling.hlp).
- Lee et al., [CheckEval](https://arxiv.org/abs/2403.18771), EMNLP 2025.
- Deng et al., [Rubric-Conditioned LLM Grading: Alignment, Uncertainty, and Robustness](https://arxiv.org/abs/2601.08843), preprint, Dec 2025.
- Ye et al., [Justice or Prejudice? Quantifying Biases in LLM-as-a-Judge](https://arxiv.org/abs/2410.02736), ICLR 2025.
- Li et al., [GradingAttack](https://arxiv.org/abs/2602.00979), preprint, 2026.
- Haldar & Hockenmaier, [Rating Roulette](https://arxiv.org/abs/2510.27106), EMNLP 2025 Findings.
- Zheng et al., [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685), NeurIPS 2023.
- promptfoo, [Factuality](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/factuality/) (from OpenAI's evals), MIT.
- Licenses from the npm and PyPI registries, 2026-12-01: mathjs 15.3.0 Apache-2.0; @cortex-js/compute-engine 0.208.0 MIT; js-quantities 1.8.0 MIT; promptfoo 0.126.0 MIT; inspect-ai 0.3.293 MIT; math-verify 0.9.0 Apache-2.0; deepeval 4.3.6 Apache-2.0.

Mixing skills:
- Brunmair & Richter, Similarity matters: a meta-analysis of interleaved learning and its moderators, Psychological Bulletin 2019.
- Hausman & Kornell, Mixing topics while studying does not enhance learning, J. Applied Research in Memory and Cognition 2014.
- Yan et al., Does the interleaving effect extend to unrelated concepts?, J. Educational Psychology 2021.
- Li et al., Interleaved design for e-learning, MIS Quarterly 2024.
- Chen et al., The relationship between interleaving and variability effects, Education Sciences 2023.
- Samani et al., Interleaved practice enhances memory and problem-solving ability in undergraduate physics, npj Science of Learning 2021.
