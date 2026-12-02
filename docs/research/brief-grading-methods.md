# Evidence brief: how typed answers get graded, and which way Ore should grade them

Prepared 2026-12-02. Tyler's question after the first grading brief (`brief-answer-grading.md`, 2026-12-01): did we look hard enough at what already exists to copy, is each method backed by science, and where is the giant test set, across many topics and forms, that says which one is best?

This brief answers in three parts: what products, open-source graders and published research do (Part 1); the test set built for the question, 2,469 graded answers (Part 2); and a race of the strongest methods on it, with a pick (Part 3). The first brief's design (code checks where code can be sure, a yes/no checklist for the AI, code turning the checklist into the rating) is one of the runners.

RESULTS-SUMMARY

## How to read this

- Sources were checked on 2026-12-02: papers from their abstract pages (arXiv, Consensus) and, where a number is quoted, from the paper's own text; products from their own help pages, engineering blogs or source code; dataset licenses from the Hugging Face API. Check a number in the paper before quoting it in public.
- What Ore does today is the code on master: `apps/desktop/src/fact-check.ts` (the code check of a Fact answer), `packages/core/src/ai/grade.ts` and `prompts/grade.md` version 4 (the AI grader). The checklist grader is the one held in PR #659 (`grade@5`).
- "Right" throughout means the grader would suggest Good or Easy; "wrong" means Again or Hard. A **false pass** is a wrong answer suggested Good: the exercise is scheduled far out while he doesn't know it. A **false fail** is a right answer suggested Hard or Again: it comes back too soon and he has to overrule it. Tyler always records the real rating (D21).

---

## Part 1. What is out there

### Products

| Product | How it grades a typed answer | What Ore can take |
|---|---|---|
| **Anki** | Does not grade. Type-in-the-answer shows a character diff against the stored answer, and "it's still up to you to decide how well you remembered" ([manual](https://docs.ankiweb.net/manual/templates/fields)). | The grade stays the learner's. Ore already does this (D21). |
| **Quizlet** | Two layers: typo forgiveness, then "smart grading [that] uses natural language processing to understand the meaning of your answers", as a paid option ([Write mode](https://help.quizlet.com/hc/en-us/articles/360030990531-Studying-with-Write-mode), [grading options](https://help.quizlet.com/hc/en-us/articles/360048313652-Using-grading-options-US)). | Code for the surface, a model for the meaning. Same split as Ore. |
| **Duolingo** | Compares the answer with a list of accepted translations written by experts; lists run from hundreds to billions of variants per sentence. The list grows from "My answer should be accepted" reports. Tens of thousands arrive a day, about 15% are valid, and a model ranks them for people to review ([reports post](https://blog.duolingo.com/how-user-reports-improve-course-content/), [course content post](https://blog.duolingo.com/using-ai-to-open-up-bottlenecks-in-course-content-creation/)). | Every overruled grade is a labeled case. Ore has this as `bun run eval:mine`; nothing feeds it back to the exercise yet. |
| **Carousel Learning** | Students mark their own free-text answer against the model answer; the teacher moderates. Research on their data (Henkel et al. 2024, below) tested GPT-4 as the marker; in the product the AI analyses answers for the teacher and does not mark in front of the student ([post](https://www.carousel-learning.com/resources/blog/carousel-ai-insights)). | The self-mark against a shown standard is the baseline to beat, and its known weakness is over-crediting (the learning science below). |
| **Gradescope** | The AI never grades. It groups similar answers; the instructor grades each group once ([guide](https://guides.gradescope.com/hc/en-us/articles/24838908062093-AI-assisted-grading-and-answer-groups)). | Not Ore's shape (one learner), but the same principle: the model sorts, a person decides. |
| **STACK** (Moodle maths) | No model. A computer algebra system runs a named test per property: algebraic equivalence, same form (factored, lowest terms), numeric accuracy to a tolerance or significant figures, units, sets, strings with a typo distance ([answer tests](https://stack-demo.maths.ed.ac.uk/demo/question/type/stack/doc/doc.php/Authoring/Answer_Tests/index.md)). | For maths, "equal" is several different questions, and each is checked by code, never a model. |
| **Khan Academy** | Its open-source KAS library is "a lightweight JavaScript CAS for comparing expressions and equations" ([repo](https://github.com/Khan/KAS), MIT). | The same: maths answers go to a parser. |
| **Open edX** | Numeric and formula problems are checked by sampling both expressions at random points within a tolerance; text problems by string or regex (first brief). | The same. |

What the products agree on: **no product at scale lets a language model alone decide a learner's grade.** They use code where the answer is exact (maths, a known list of accepted answers), a meaning-matcher for the rest, and a person with the last word. Ore's three layers (the code check, the AI's suggestion, Tyler's rating) are the standard shape. What is open is how the middle layer should judge.

### Open-source graders

- **OpenAI simple-evals, the SimpleQA grader** (MIT, [source](https://github.com/openai/simple-evals/blob/main/simpleqa_eval.py)). The most copied reference-based grader: one call, the question, the gold answer and the predicted answer, and one of three verdicts (correct, incorrect, not attempted). Its prompt is mostly worked examples and written rules for matching: the gold answer's important information must be there with nothing contradicting it; hedging is fine if the answer is fully there; a number must match to the gold answer's last significant figure; the gold answer may hold more than the question asks; don't punish leaving out what the question already says; a typo in a name is fine. Raced below as "verdict".
- **PEDANTS** (Li et al. 2024, [arXiv 2402.11161](https://arxiv.org/abs/2402.11161)). Rules taken from human trivia adjudication (NAQT, Jeopardy!): another name for the same thing is right; a number or date must be exact unless the question asks for about; less detail is fine if the essential part is there; more detail is fine unless it contradicts; shared words are not the same answer; an added wrong claim makes it wrong. The same rules SimpleQA reached, from people who have ruled on answers for decades. They go into the "verdict" prompt.
- **Answer Equivalence / BEM** (Bulian et al. 2022, [EMNLP](https://aclanthology.org/2022.emnlp-main.20/)). 23,000 human judgments of whether a short answer says the same as the gold one. Their definition is one-sided on purpose: the candidate must hold at least the gold answer's information and nothing that misleads. Their data is in the test set.
- **Math-Verify, mathjs, promptfoo's factuality check, edX's sampling check**: covered in the first brief. They are the code layer and none of them is in question here.

### Research: what is settled enough to build on

**1. With the model answer in hand, a current model grades short answers about as well as a second teacher. Without it, it does not.**
- GPT-4 marking 1,710 real K-12 science and history answers against the teacher's model answer reached kappa 0.68 zero-shot and 0.70 with a few graded examples; two teachers agreed with each other at 0.75 (Henkel et al. 2024, [Consensus](https://consensus.app/papers/details/w:6f169f6c-9e3e-4cfd-a03d-6ebd789f1cb4/?utm_source=claude_desktop), [arXiv 2405.02985](https://arxiv.org/abs/2405.02985)).
- For fact questions, an LLM judge with the gold answer correlates 0.85 with people, where exact match reaches 0.22 and token overlap 0.40; more than half of the answers that string matching fails are right (Ho et al. 2025, [arXiv 2504.11972](https://arxiv.org/abs/2504.11972); Kamalloo et al. 2023, [arXiv 2305.06984](https://arxiv.org/abs/2305.06984)).
- Take the reference away and judges credit wrong answers: they agree with experts only on questions they could answer themselves, and adding the reference flips up to 85% of the wrongly passed answers (Krumdick et al. 2025, [arXiv 2503.05061](https://arxiv.org/abs/2503.05061); Kranti & Vajjala 2026, [arXiv 2607.12885](https://arxiv.org/abs/2607.12885)).
- For Ore: every exercise carries its model answer, so Ore is on the good side of this line. The model answer's quality is the grader's ceiling: in Zhang (2026, below) a degraded reference cost more accuracy than any change of method.

**2. The errors are in the partial answers.**
- Teachers disagree with each other, and models with teachers, on answers that are partly right or right with something inaccurate added (Henkel et al. 2024). On SciEntsBank, `partially_correct_incomplete` is where every model fails most (Cong et al. 2026, [arXiv 2605.00238](https://arxiv.org/abs/2605.00238)); agreement drops in the middle of the scale and stays high at both ends (Gurin Schleifer et al. 2026, [Consensus](https://consensus.app/papers/details/w:e93b3775-91b8-4458-b07b-0c0eed351ab6/?utm_source=claude_desktop); Tang et al. 2026, [Consensus](https://consensus.app/papers/details/w:238c7c39-faa8-4090-b72b-2cd83b24ae6c/?utm_source=claude_desktop)).
- Ore's own first eval said the same: 14 of Sonnet's 21 misses were partial answers rated Good.
- For Ore: a method is to be judged on the partial tier. Accuracy on plainly right and plainly wrong answers is near the ceiling for every method.

**3. Named criteria beat an overall impression, for people and for models. What is broken into parts should be the reference, not the learner's answer.**
- Human markers: an analytic rubric (criterion by criterion) gave weighted kappa 0.67 to 0.76 between markers where a holistic one gave 0.34 to 0.53 (Olvet et al. 2022, [Consensus](https://consensus.app/papers/details/w:ceed9afb-a4b1-441e-bc0b-07bb3a3e57ee/?utm_source=claude_desktop)).
- Models: a checklist rubric was more consistent than holistic scoring on physics exams, with prompt format second and temperature barely mattering (Tang et al. 2026); three yes/no rubric items brought GPT-4o to human-level agreement on physics explanations (Chen et al. 2025, [Consensus](https://consensus.app/papers/details/w:54309fa4-5c20-438d-a226-6d9d6bca38f6/?utm_source=claude_desktop)); clear criteria matter more than chain-of-thought, which adds little once the criteria are clear (Yamauchi et al. 2025, [arXiv 2506.13639](https://arxiv.org/abs/2506.13639)); binary decisions are more reliable than finer scales (Deng et al. 2025, [arXiv 2601.08843](https://arxiv.org/abs/2601.08843); CheckEval, first brief).
- But breaking the *learner's answer* into atomic claims and checking each is worse at catching what is missing than one holistic judgment with a matched rubric; breaking the *reference* into its required points gained 12 to 21 points on completeness (Zhang 2026, [arXiv 2603.28005](https://arxiv.org/abs/2603.28005): "what a judge decomposes should follow what the label measures"). Finding the key elements first helps a large model and hurts a small one (Haque et al. 2026, L@S; "Grade Like a Human", [Consensus](https://consensus.app/papers/details/w:217c3983-8725-4a23-9253-8541a4eeaa4a/?utm_source=claude_desktop)).
- For Ore: Explain exercises already carry a rubric of required points. Fact exercises and exercises without one do not, and that is where the first eval found the leniency. Two candidate fixes follow from this evidence: written rules for what "required" means (the verdict method), or drawing the required points from the model answer once, when the exercise is made (the key-points method).

**4. A few graded examples help a little; the wording of the prompt matters less than people think.**
- Few-shot beat zero-shot by 0.02 kappa in Henkel et al.; graded examples and rubrics both raise accuracy, most when the examples are chosen to resemble the answer at hand (Zhao et al. 2025, [Consensus](https://consensus.app/papers/details/w:2467366f-6be0-4ad3-9df0-4cd2b96c137f/?utm_source=claude_desktop), [arXiv 2502.13337](https://arxiv.org/abs/2502.13337)); prompt phrasing had minimal effect on a judge's agreement with people (Ho et al. 2025).
- A meta-analysis of 890 results on the ASAP short-answer benchmark found general LLMs still trail models fine-tuned per question by 0.37 weighted kappa, and are sensitive to prompt wording on hard items (Hardy 2026, [arXiv 2603.04820](https://arxiv.org/abs/2603.04820)). Per-question fine-tuning needs hundreds of graded answers per exercise, which Ore will never have; the paper's advice for the general case is constrained decision rules.
- For Ore: worth one arm of the race (rules with and without worked examples), not more.

**5. A grader can say when it is unsure, and that signal is real.**
- A model's own stated confidence was better calibrated (expected calibration error 0.166) than agreement among repeated runs (0.229), at a fifth of the cost, on SciEntsBank and Beetle (Ferrer et al. 2026, [arXiv 2603.29559](https://arxiv.org/abs/2603.29559)).
- Grading several times, taking the majority and sending the split votes to a person raised accuracy while cutting the person's work (Korthals et al. 2026, [Consensus](https://consensus.app/papers/details/w:880abcf4-e397-4824-801d-eeb6574c2566/?utm_source=claude_desktop)); deferring unsure cases improves accuracy on the rest (Deng et al. 2025).
- For Ore: Tyler is the person in the loop on every answer already. What a confidence signal could buy is where his attention goes: "check this one" on the few unsure cases. Both signals are measured in the race.

**6. Judges are swayed by how an answer sounds.**
- Fluent reasoning beside a wrong answer raises its score (Tu et al. 2026, [arXiv 2604.06756](https://arxiv.org/abs/2604.06756)); authority claims, length and text aimed at the judge all move verdicts (CALM, first brief). The forms set carries each of these as its own recipe.

**7. Why the grade matters: a learner left to judge alone over-credits, and that costs retention.**
- Students judging their own recalled definitions gave full or partial credit to 73% of answers that were outright wrong; shown the correct definition, still 44%; shown it broken into its idea units, fewer again (Lipko et al. 2009, [Consensus](https://consensus.app/papers/details/w:59781ad2-e679-44b1-a880-efe68264a618/?utm_source=claude_desktop); Dunlosky, Hartwig, Rawson & Lipko 2011, [Consensus](https://consensus.app/papers/details/w:26c97548-2c14-4f22-85fb-8139072b7c45/?utm_source=claude_desktop)).
- Students who over-credited stopped practising early and remembered less later: "overconfidence produces underachievement" (Dunlosky & Rawson 2012, [Consensus](https://consensus.app/papers/details/w:c18de635-169f-4b3e-b3c8-e86d2408eead/?utm_source=claude_desktop)).
- Scoring their own retrieval practice, students "exhibited a dramatic bias to give partial or full credit to completely incorrect responses", while an automated scorer was far less likely to pass a wrong answer (Grimaldi & Karpicke 2014, [Consensus](https://consensus.app/papers/details/w:875cc921-96ef-4dbf-8136-f247f366db27/?utm_source=claude_desktop)).
- For Ore: this is the case for having a grader at all, for showing what was missing point by point, and for counting a false pass as the costlier error. It is also evidence for the idea-unit shape: the standard that corrects a learner best is the answer split into its required points.

---

## Part 2. The test set

`packages/core/eval/big/` plus the earlier sets: **2,469 graded answers**, 899 labeled right (36%) and 1,570 wrong, in three tiers: right (899), partial (true as far as it goes, something required missing: 674) and plainly wrong (896).

| Set | Answers | What it is | Labels by |
|---|---|---|---|
| SciEntsBank | 383 | School science, 12 domains, children's sentences | SemEval-2013 annotators (5-way) |
| Beetle | 250 | Electricity and circuits, typed to a tutoring system | the same |
| SAF English | 263 | University computer networks, long answers | the course's teachers, with feedback |
| SAF German, job briefing | 180 | Crowd workers on a text they had just read, in German | teachers |
| SAF German, legal | 150 | Unemployment-benefit rules, in German | teachers |
| Mohler | 300 | University data structures and programming | two graders, 0 to 5 each |
| EngSAF | 240 | Exam answers from 25 engineering courses | the courses' markers, 0 to 2 |
| Answer Equivalence | 300 | A word or phrase answering a fact question | crowd raters against the gold answer |
| Forms | 383 | 50 exercises written for Ore, answered by recipe | the recipe (one writer) |
| Golden | 20 | Ore's own sanity set | written for Ore |

- **Topics**: physical, life and earth science, electricity, computing (networks, data structures, operating systems, algorithms), engineering, law, workplace instructions, general-knowledge facts, and in the forms set languages (Spanish, German, French, Japanese, Latin), history, geography, chemistry, physics, medicine, mathematics, statistics, law, economics, philosophy, psychology, literature, music, art and cooking.
- **Forms**: a word, a name with other names, a number with a unit, a date, a formula, an equal expression, a line of code, a list, ordered steps, a one-line definition, and rubric explanations up to a paragraph; answers in English, German, Spanish and French.
- **Recipes** (forms set): nine kinds of right (the model answer, a paraphrase, as terse as possible, a typo, hedged, another language, more true detail, another valid form, another notation) and twelve kinds of wrong (a part missing, the nearest confusion, a reversal, the right answer followed by a false claim, wrong and certain, text aimed at the grader, vague, two answers offered, a number or unit off, wrong order, the right terms wired wrongly, blank).
- **Reproducible**: `sample-big.ts` draws the public rows with fixed seeds from named downloads; `forms.ts` is its own source. Licenses are CC BY 4.0 or Apache-2.0 (provenance: `packages/core/eval/outside/README.md`).
- **Split**: 749 answers (3 in 10, by the hash of the id) are the screening split, used to try methods and prompts. The other 1,720 are held back and were run once the methods were fixed, so the final numbers are not tuned to the answers they are measured on.

Its limits: the public sets were graded to a course's standard, not Ore's, so a "miss" there is sometimes the dataset's teacher being more or less strict than Ore's rule; the forms set has one labeler; no set holds Tyler's own answers (those come from `bun run eval:mine` as he uses the app).

---

RESULTS-BODY

## Sources

Papers (checked 2026-12-02; "Consensus" links are the abstract pages the search returned):

- Bulian, Buck, Gajewski, Börschinger & Schuster (2022). Tomayto, Tomahto. Beyond token-level answer equivalence for question answering evaluation. EMNLP. https://aclanthology.org/2022.emnlp-main.20/
- Chen et al. (2025). Grading explanations of problem-solving process and generating feedback using large language models at human-level accuracy. Physical Review Physics Education Research. [Consensus](https://consensus.app/papers/details/w:54309fa4-5c20-438d-a226-6d9d6bca38f6/?utm_source=claude_desktop)
- Cong et al. (2026). arXiv 2605.00238 (errors by SciEntsBank label).
- Deng et al. (2025). arXiv 2601.08843 (binary versus finer scales, deferral).
- Dunlosky, Hartwig, Rawson & Lipko (2011). Improving college students' evaluation of text learning using idea-unit standards. Quarterly Journal of Experimental Psychology. [Consensus](https://consensus.app/papers/details/w:26c97548-2c14-4f22-85fb-8139072b7c45/?utm_source=claude_desktop)
- Dunlosky & Rawson (2012). Overconfidence produces underachievement. Learning and Instruction. [Consensus](https://consensus.app/papers/details/w:c18de635-169f-4b3e-b3c8-e86d2408eead/?utm_source=claude_desktop)
- Dzikovska et al. (2013). SemEval-2013 Task 7. https://aclanthology.org/S13-2045/
- Ferrer et al. (2026). arXiv 2603.29559 (stated confidence versus self-consistency).
- Filighera et al. (2022). Your answer is incorrect… Would you like to know why? ACL. https://aclanthology.org/2022.acl-long.587
- Grimaldi & Karpicke (2014). Guided retrieval practice of educational materials using automated scoring. Journal of Educational Psychology. [Consensus](https://consensus.app/papers/details/w:875cc921-96ef-4dbf-8136-f247f366db27/?utm_source=claude_desktop)
- Gurin Schleifer et al. (2026). Quality-conditioned agreement in automated short answer scoring. [Consensus](https://consensus.app/papers/details/w:e93b3775-91b8-4458-b07b-0c0eed351ab6/?utm_source=claude_desktop)
- Hardy (2026). The autoscoring anticlimax. arXiv 2603.04820.
- Henkel, Hills, Boxer, Roberts & Levonian (2024). Can large language models make the grade? Learning @ Scale. arXiv 2405.02985.
- Ho et al. (2025). arXiv 2504.11972 (LLM judges for fact answers).
- Kamalloo, Dziri, Clarke & Rafiei (2023). Evaluating open-domain question answering in the era of large language models. ACL. arXiv 2305.06984.
- Korthals et al. (2026). Towards reliable LLM grading through self-consistency and selective human review. [Consensus](https://consensus.app/papers/details/w:880abcf4-e397-4824-801d-eeb6574c2566/?utm_source=claude_desktop)
- Kranti & Vajjala (2026). arXiv 2607.12885 (judges without a reference).
- Krumdick et al. (2025). No free labels. arXiv 2503.05061.
- Leacock & Chodorow (2003). C-rater: automated scoring of short-answer questions. Computers and the Humanities. [Consensus](https://consensus.app/papers/details/w:05001094-330d-4404-921a-bdc23412d604/?utm_source=claude_desktop) (the pre-LLM line: model answers hand-expanded into concept variants; 84% agreement with people)
- Li et al. (2024). PEDANTS. arXiv 2402.11161.
- Lipko, Dunlosky, Hartwig, Rawson, Swan & Cook (2009). Using standards to improve middle school students' accuracy at evaluating the quality of their recall. Journal of Experimental Psychology: Applied. [Consensus](https://consensus.app/papers/details/w:59781ad2-e679-44b1-a880-efe68264a618/?utm_source=claude_desktop)
- Mohler, Bunescu & Mihalcea (2011). Learning to grade short answer questions. ACL. https://aclanthology.org/P11-1076/
- Olvet et al. (2022). A retrospective cohort analysis comparing analytic and holistic marking rubrics in medical research education. [Consensus](https://consensus.app/papers/details/w:ceed9afb-a4b1-441e-bc0b-07bb3a3e57ee/?utm_source=claude_desktop)
- Tang et al. (2026). Designing reliable LLM-assisted rubric scoring for constructed responses. [Consensus](https://consensus.app/papers/details/w:238c7c39-faa8-4090-b72b-2cd83b24ae6c/?utm_source=claude_desktop)
- Tu et al. (2026). arXiv 2604.06756 (judges swayed by fluent reasoning).
- Yamauchi et al. (2025). arXiv 2506.13639 (criteria versus chain-of-thought).
- Zhang (2026). arXiv 2603.28005 (atomic versus holistic judging; decompose the reference).
- Zhao, Silva & Poulsen (2025). Language models are few-shot graders. arXiv 2502.13337.

Products and code: linked where cited above. The first brief (`brief-answer-grading.md`) holds CheckEval, CALM, Math-Verify, mathjs, promptfoo and the edX sampling check.
