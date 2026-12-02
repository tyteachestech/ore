# Outside data for the evals

The golden sets (`grade-cases.json`, `ask-cases.json`) are written for Ore and every model scores them 20/20, so they can't rank graders or show a prompt change working. These slices come from public datasets other people labeled, with answers real students wrote, so the labels aren't Ore's own and the hard cases are the ones the field finds hard. Every file here is drawn by `sample.ts` with a fixed seed from the download named below, so a case can be traced to its origin and a bigger slice drawn the same way.

| File | From | Rows | License | Cite |
|---|---|---|---|---|
| `grade-saf.json` | [SAF: Short Answer Feedback, communication networks (English)](https://huggingface.co/datasets/Short-Answer-Feedback/saf_communication_networks_english), split `test_unseen_answers` (375 rows, 26 questions) | 60: 20 Correct, 20 Partially correct, 20 Incorrect | CC BY 4.0 | Filighera, Parihar, Steuer, Meuser and Ochs, [Your Answer is Incorrect… Would you like to know why?](https://aclanthology.org/2022.acl-long.587) (ACL 2022) |
| `grade-scientsbank.json` | [SciEntsBank](https://huggingface.co/datasets/nkazi/SciEntsBank) (SemEval-2013 Task 7), split `test_ua` (540 rows, 135 questions) | 83: 20 correct, 20 contradictory, 20 partially_correct_incomplete, 20 irrelevant, all 3 non_domain | CC BY 4.0 (as published on Hugging Face) | Dzikovska et al., [SemEval-2013 Task 7: The Joint Student Response Analysis and 8th Recognizing Textual Entailment Challenge](https://aclanthology.org/S13-2045/) (2013); the answers from Nielsen, Ward and Martin (2008) |
| `ask-squad.json`, `squad-docs/` | [SQuAD 2.0](https://rajpurkar.github.io/SQuAD-explorer/) dev set (35 Wikipedia articles) | 6 articles; 30 questions a paragraph answers in at most three words; 12 unanswerable | CC BY-SA 4.0 (the articles' text is Wikipedia's, same license; each doc's frontmatter names its page) | Rajpurkar, Jia and Liang, [Know What You Don't Know: Unanswerable Questions for SQuAD](https://aclanthology.org/P18-2124/) (ACL 2018) |

All three licenses allow redistribution with attribution, so the slices live in this AGPL-3.0-or-later repo under their own terms (D120). Considered and left out: SciQ (CC BY-NC 3.0, non-commercial), ASAP-SAS (Kaggle competition terms). The Mohler set and Beetle, left out of these first slices, are in the big set below: both are now on Hugging Face under CC BY 4.0.

## The big grading set (`../big/`)

The slices above are 143 answers: enough to see a grader work, too few to rank two graders that are a few points apart, and all of them science or networking in English. `sample-big.ts` draws a second, larger set the same way (fixed seeds, one case per line), and `../big/forms.ts` adds the shapes no public set has. With the golden set and the two slices above it comes to 2,469 answers; `bun run eval:race` grades them (how the split and the report work: `docs/guides/grading-eval.md`).

| File | From | Rows | License | Cite |
|---|---|---|---|---|
| `grade-seb.json` | [SciEntsBank](https://huggingface.co/datasets/nkazi/SciEntsBank), splits `test_uq` and `test_ud` (questions and domains `grade-scientsbank.json` has none of) | 300: 100 correct, 80 incomplete, 60 contradictory, 60 irrelevant | CC BY 4.0 | Dzikovska et al. 2013, as above |
| `grade-beetle.json` | [Beetle](https://huggingface.co/datasets/nkazi/Beetle) (SemEval-2013 Task 7), `test_ua` and `test_uq`: electricity and circuits, typed to a tutoring system | 250: 90 correct, 60 incomplete, 60 contradictory, 20 irrelevant, 20 non_domain | CC BY 4.0 | Dzikovska et al. 2013 |
| `grade-saf-en.json` | [SAF, communication networks (English)](https://huggingface.co/datasets/Short-Answer-Feedback/saf_communication_networks_english), both test splits, without the 60 rows of `grade-saf.json` | 203: 80 Correct, 80 Partially correct, 43 Incorrect (all there are) | CC BY 4.0 | Filighera et al. 2022, as above |
| `grade-saf-job-de.json` | [SAF, micro-job (German)](https://huggingface.co/datasets/Short-Answer-Feedback/saf_micro_job_german), both test splits: crowd workers on a job briefing | 180: 60 of each verdict | CC BY 4.0 | Filighera et al. 2022 |
| `grade-saf-legal-de.json` | [SAF, legal domain (German)](https://huggingface.co/datasets/Short-Answer-Feedback/saf_legal_domain_german), both test splits: the rules of unemployment benefit | 150: 50 of each verdict | CC BY 4.0 | Filighera et al. 2022 (the dataset's card names the SAF paper) |
| `grade-mohler.json` | [Mohler data structures](https://huggingface.co/datasets/nkazi/MohlerASAG) (`cleaned`, `open_ended`): 2,273 university answers, each scored 0 to 5 by two graders | 300: 100 both graders 5; 100 averaging 3 to 3.5; 100 averaging 2 or under | CC BY 4.0 | Mohler, Bunescu and Mihalcea, [Learning to Grade Short Answer Questions using Semantic Similarity Measures and Dependency Graph Alignments](https://aclanthology.org/P11-1076/) (ACL 2011) |
| `grade-engsaf.json` | [EngSAF](https://huggingface.co/datasets/IsmaelMousa/engsaf), test and validation: exam answers from 25 engineering courses, scored 0 to 2 | 240: 80 of each score | Apache-2.0 | Aggarwal, Sil, Raman and Bhattacharyya, ["I understand why I got this grade": Automatic Short Answer Grading with Feedback](https://arxiv.org/abs/2407.12818) (2024) |
| `grade-ae.json` | [Answer Equivalence](https://huggingface.co/datasets/kortukov/answer-equivalence-dataset), test: a short answer to a SQuAD question, judged against the gold answer by people | 300: 100 equivalent, 100 that answer the question but differ, 100 plainly wrong | Apache-2.0 | Bulian, Buck, Gajewski, Börschinger and Schuster, [Tomayto, Tomahto. Beyond Token-level Answer Equivalence for Question Answering Evaluation](https://aclanthology.org/2022.emnlp-main.20/) (EMNLP 2022) |
| `grade-forms.json` | Written for Ore (`../big/forms.ts`) | 383 answers to 50 exercises, by recipe | AGPL-3.0-or-later, like the repo | |

How their labels map onto Ore's line between Hard and Good: only the top verdict is `right` (SAF Correct, the 5-way `correct`, Mohler's two 5s, EngSAF's 2, an equivalent answer). Everything a teacher marked down is `wrong`, and `level` keeps the dataset's own word, so the report can show the three tiers apart: right, partial (`incomplete`, `partial`, `differs`) and plainly wrong. Mohler averages of 4 and 4.5 are left out: one grader's quibble is not a clear call either way.

What the forms set is for: the public sets are sentences about science and computing. Ore's Fact exercises are a word, a name, a number with its unit, a date, a formula, a line of code, a list; and its answers come in other languages, other notations and other names for the same thing. `forms.ts` holds 50 such exercises across languages, history, geography, science, medicine, computing, mathematics, law, economics, philosophy, literature, music and art, each answered seven to nine ways by recipe: nine kinds of right (a paraphrase, another notation, another language, a typo…) and twelve kinds of wrong (a missing part, the nearest confusion, a reversal, a false claim after the right answer, two answers offered at once, text aimed at the grader…). The recipe is the label. Its limit: one writer set every label, where the public sets had teachers.

Known noise, kept: some SciEntsBank and Beetle questions point at a picture or a circuit the set does not hold (the reference answer stands in); Answer Equivalence questions were asked beside a paragraph, so only those that read alone are kept (six words or more, nothing pointing back at the text), and SQuAD's gold answers are sometimes thin; the German reference answers carry the teachers' point values in brackets.

Considered and left out of the big set: SAS-Bench (Apache-2.0; Chinese exam solutions marked step by step, a different task from one answer to one exercise), ASAG2024 (a merged benchmark with no license of its own), the PEDANTS trivia judgments (license "other"), Duolingo's STAPLE translations (CC BY-NC), and SciQ and ASAP-SAS as before.

```bash
# download the parquet files named at the top of sample-big.ts into one folder, then
bun packages/core/eval/outside/sample-big.ts <that folder>
bun packages/core/eval/big/forms.ts
```

## How the labels map onto Ore's

Ore's grader proposes 1–4 and the eval draws its line between Hard (2) and Good (3): `right` means Good or Easy. The datasets' verdicts map onto that line the way Ore's own rule does (a required point missing is Hard, so `wrong`):

- SAF `Correct` → right; `Partially correct` and `Incorrect` → wrong. `why` is the teachers' own feedback, with their score.
- SciEntsBank `correct` → right; `contradictory`, `partially_correct_incomplete`, `irrelevant`, `non_domain` → wrong.
- `level` keeps the dataset's own label behind its name (`saf correct`, `saf partial`, `saf incorrect`; `seb correct`, `seb contradictory`, `seb incomplete`, `seb irrelevant`, `seb non_domain`), so the report's "by level" shows where a grader fails: the literature (Cong et al. 2026) and SAF's authors both find partly-correct answers are where graders disagree.
- SQuAD: an answer is right when the reply holds any annotator's span (joined as alternatives); the citation is right when a quote from the article holds it. Unanswerable questions go in `absent`: right means the reply says the article doesn't hold it. SQuAD's known noise stays: a few questions only make sense beside their paragraph ("When was the colony destroyed?") and annotators sometimes marked different spans.

These are not Ore's cards: the reference answers are long and have no rubric, the students were graded on a course's standard, and SciEntsBank's are children's sentences. So a miss here is a reading, not a bug, until a case is checked by hand. The split is skewed (29% right), which is why the report carries Cohen's kappa beside accuracy.

## Redrawing

```bash
# download: the two parquet files and SQuAD dev as saf.parquet, seb.parquet, squad.json in one folder
bun packages/core/eval/outside/sample.ts <that folder>
```

Change a seed or a count in `sample.ts` for a different slice; the `about` line in each file says what was drawn.

## Running

```bash
bun run eval:grade --vendor claude --cases packages/core/eval/grade-cases.json --cases packages/core/eval/outside/grade-saf.json --cases packages/core/eval/outside/grade-scientsbank.json --runs 2
bun run eval:ask --vendor claude --library big --cases packages/core/eval/outside/ask-squad.json
```
