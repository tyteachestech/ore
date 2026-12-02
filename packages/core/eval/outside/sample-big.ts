// Samples the big grading set (eval/big/grade-*.json) from eight public datasets, the same way every
// time (fixed seeds), so anyone can check a case against its origin or draw the set again:
//   bun packages/core/eval/outside/sample-big.ts <dir>
// <dir> holds the parquet files below, each from
//   https://huggingface.co/api/datasets/<dataset>/parquet/<config>/<split>/0.parquet
//   seb-uq, seb-ud          nkazi/SciEntsBank                                      default  test_uq, test_ud
//   beetle-ua, beetle-uq    nkazi/Beetle                                           default  test_ua, test_uq
//   saf, saf-uq             Short-Answer-Feedback/saf_communication_networks_english  default  test_unseen_answers, test_unseen_questions
//   saf-job-de(-uq)         Short-Answer-Feedback/saf_micro_job_german             default  the same two splits
//   saf-legal-de(-uq)       Short-Answer-Feedback/saf_legal_domain_german          default  the same two splits
//   mohler                  nkazi/MohlerASAG                                       cleaned  open_ended
//   engsaf, engsaf-val      IsmaelMousa/engsaf                                     default  test, validation
//   ae                      kortukov/answer-equivalence-dataset                    default  test
// Licenses, citations and what each label means in Ore: README.md here.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { asyncBufferFromFile, parquetReadObjects } from "hyparquet";

const out = join(import.meta.dir, "..", "big");
const dir = process.argv[2];
if (!dir) throw new Error("usage: bun sample-big.ts <download dir>");
mkdirSync(out, { recursive: true });

type Row = Record<string, unknown>;
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle<T>(xs: T[], r: () => number): T[] { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; }
/** Up to n of xs, spread over questions: at most `cap` per question first, then whatever is left. */
function spread<T>(xs: T[], n: number, key: (x: T) => string, r: () => number, cap = 2): T[] {
  const picked: T[] = [], per = new Map<string, number>(), rest: T[] = [];
  for (const x of shuffle(xs, r)) {
    const k = key(x), c = per.get(k) ?? 0;
    if (c < cap && picked.length < n) { picked.push(x); per.set(k, c + 1); } else rest.push(x);
  }
  return [...picked, ...rest.slice(0, n - picked.length)];
}
const rows = async (...files: string[]) => (await Promise.all(files.map(async (f) => parquetReadObjects({ file: await asyncBufferFromFile(join(dir, `${f}.parquet`)) }) as Promise<Row[]>))).flat();
const clean = (s: unknown) => String(s ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 10);

interface Case { id: string; level: string; kind: "card"; question: string; model_answer: string; rubric: string[]; answer: string; label: "right" | "wrong"; why: string }
/** A row the grader can be asked about: an answer was typed, and nothing is so long that it would not be an exercise. */
const fits = (c: Case) => c.answer.length > 0 && c.answer.length <= 1500 && c.question.length <= 1500 && c.model_answer.length > 0 && c.model_answer.length <= 2500;
const counts: string[] = [];
function write(name: string, about: string, cases: Case[]) {
  if (new Set(cases.map((c) => c.id)).size !== cases.length) throw new Error(`${name}: ids repeat`);
  // One case per line: a 2,000-case set stays readable in a diff.
  writeFileSync(join(out, `grade-${name}.json`), `{\n"about": ${JSON.stringify(about)},\n"cases": [\n${cases.map((c) => JSON.stringify(c)).join(",\n")}\n]\n}\n`);
  const by = new Map<string, number>();
  for (const c of cases) by.set(c.level, (by.get(c.level) ?? 0) + 1);
  counts.push(`${name}: ${cases.length} (${[...by].map(([k, v]) => `${k} ${v}`).join(", ")})`);
}
/** `want` rows per level, drawn from `all` after `fits`. */
function draw(all: Case[], want: Record<string, number>, r: () => number, cap = 2): Case[] {
  const ok = all.filter(fits);
  return Object.entries(want).flatMap(([level, n]) => spread(ok.filter((c) => c.level === level), n, (c) => c.question, r, cap));
}

// SemEval-2013 Task 7's five labels, shared by SciEntsBank and Beetle.
const FIVE = ["correct", "contradictory", "incomplete", "irrelevant", "non_domain"];
const five = (set: string, x: Row): Case => ({
  id: `${set}-${String(x.id)}`, level: `${set} ${FIVE[Number(x.label)]}`, kind: "card",
  question: clean(x.question), model_answer: clean(x.reference_answer), rubric: [], answer: clean(x.student_answer),
  label: Number(x.label) === 0 ? "right" : "wrong",
  why: `5-way label: ${["correct", "contradictory", "partially_correct_incomplete", "irrelevant", "non_domain"][Number(x.label)]}.`,
});

// SciEntsBank: school science. The questions and the domains here are ones grade-scientsbank.json (test_ua) has none of.
write("seb", "300 rows of SciEntsBank's test_uq and test_ud splits (SemEval-2013 Task 7, Dzikovska et al. 2013; CC BY 4.0, nkazi/SciEntsBank): school science across 12 domains. right = correct; contradictory, partially_correct_incomplete and irrelevant are wrong. Some questions point at a picture the set does not hold; the reference answer stands in for it. Drawn by sample-big.ts, seed 11.",
  draw((await rows("seb-uq", "seb-ud")).map((x) => five("seb", x)), { "seb correct": 100, "seb incomplete": 80, "seb contradictory": 60, "seb irrelevant": 60 }, rng(11)));

// Beetle: students explaining circuits to a tutoring system.
write("beetle", "250 rows of Beetle's test_ua and test_uq splits (SemEval-2013 Task 7, Dzikovska et al. 2013; CC BY 4.0, nkazi/Beetle): basic electricity and circuits, typed to a tutoring system. right = correct; the other four labels are wrong. Drawn by sample-big.ts, seed 12.",
  draw((await rows("beetle-ua", "beetle-uq")).map((x) => five("beetle", x)), { "beetle correct": 90, "beetle incomplete": 60, "beetle contradictory": 60, "beetle irrelevant": 20, "beetle non_domain": 20 }, rng(12)));

// SAF: answers with a teacher's verdict and written feedback, in English and German.
const SAF: Record<string, string> = { Correct: "correct", "Partially correct": "partial", Incorrect: "incorrect" };
const saf = (set: string, x: Row): Case => ({
  id: `${set}-${String(x.id).slice(0, 10)}`, level: `${set} ${SAF[String(x.verification_feedback)]}`, kind: "card",
  question: clean(x.question), model_answer: clean(x.reference_answer), rubric: [], answer: clean(x.provided_answer),
  label: x.verification_feedback === "Correct" ? "right" : "wrong",
  why: `${x.verification_feedback} (score ${x.score}): ${clean(x.answer_feedback)}`,
});
{
  // The 60 rows already in grade-saf.json stay out, so the two files can be run together.
  const taken = new Set((JSON.parse(readFileSync(join(import.meta.dir, "grade-saf.json"), "utf8")) as { cases: { id: string }[] }).cases.map((c) => c.id.replace(/^saf-/, "")));
  const all = (await rows("saf", "saf-uq")).filter((x) => !taken.has(String(x.id).slice(0, 8))).map((x) => saf("safen", x));
  write("saf-en", "240 rows of the SAF communication-networks set's two test splits (Filighera et al., ACL 2022; CC BY 4.0), none of them in outside/grade-saf.json: university answers on computer networks. right = the teachers' Correct; Partially correct is wrong, as in Ore. `why` is the teachers' feedback. Drawn by sample-big.ts, seed 13.",
    draw(all, { "safen correct": 80, "safen partial": 80, "safen incorrect": 80 }, rng(13)));
}
write("saf-job-de", "180 rows of SAF's German micro-job set, both test splits (Filighera et al., ACL 2022; CC BY 4.0): crowd workers answering, in German, questions about a job briefing they had just read. The reference answers carry the teachers' point values. right = Correct; Partially correct is wrong. Drawn by sample-big.ts, seed 14.",
  draw((await rows("saf-job-de", "saf-job-de-uq")).map((x) => saf("safjob", x)), { "safjob correct": 60, "safjob partial": 60, "safjob incorrect": 60 }, rng(14)));
write("saf-legal-de", "150 rows of SAF's German legal-domain set, both test splits (Filighera et al.; CC BY 4.0): answers, in German, about the rules of unemployment benefit. right = Correct; Partially correct is wrong. Drawn by sample-big.ts, seed 15.",
  draw((await rows("saf-legal-de", "saf-legal-de-uq")).map((x) => saf("saflegal", x)), { "saflegal correct": 50, "saflegal partial": 50, "saflegal incorrect": 50 }, rng(15)));

// Mohler: a data-structures course, each answer scored 0 to 5 by two graders.
{
  const stop = (s: unknown) => clean(String(s).replace(/\s*<STOP>\s*/g, " "));
  const all = (await rows("mohler")).flatMap((x): Case[] => {
    const a = Number(x.score_grader_1), b = Number(x.score_grader_2), avg = Number(x.score_avg);
    // Both graders gave full marks: right. A 3 to 3.5 average lacks something: partial. 2 or under: wrong. 4 and 4.5 are left out: one grader's quibble, not a clear call.
    const tier = a === 5 && b === 5 ? "correct" : avg >= 3 && avg <= 3.5 ? "partial" : avg <= 2 ? "incorrect" : null;
    return tier ? [{ id: `mohler-${String(x.id)}`, level: `mohler ${tier}`, kind: "card", question: stop(x.question), model_answer: stop(x.instructor_answer), rubric: [], answer: stop(x.student_answer), label: tier === "correct" ? "right" : "wrong", why: `Two graders gave ${a} and ${b} out of 5.` }] : [];
  });
  write("mohler", "300 rows of the Mohler data-structures set (Mohler, Bunescu and Mihalcea, ACL 2011; CC BY 4.0, nkazi/MohlerASAG, cleaned/open_ended): university answers on programming and data structures, each scored 0 to 5 by two graders. right = both gave 5; partial = an average of 3 to 3.5 (wrong in Ore); incorrect = an average of 2 or under. Averages of 4 and 4.5 are left out as no clear call. Drawn by sample-big.ts, seed 16.",
    draw(all, { "mohler correct": 100, "mohler partial": 100, "mohler incorrect": 100 }, rng(16)));
}

// EngSAF: engineering exam answers from an Indian university, scored 0, 1 or 2.
{
  const tiers = ["incorrect", "partial", "correct"];
  const all = (await rows("engsaf", "engsaf-val")).map((x): Case => ({
    id: `engsaf-${hash(`${x.question}\n${x.student_answer}`)}`, level: `engsaf ${tiers[Number(x.score)]}`, kind: "card",
    question: clean(x.question), model_answer: clean(x.reference_answer), rubric: [], answer: clean(x.student_answer),
    label: Number(x.score) === 2 ? "right" : "wrong", why: `Score ${x.score} of 2: ${clean(x.rationale).slice(0, 400)}`,
  }));
  const seen = new Set<string>();
  write("engsaf", "240 rows of EngSAF's test and validation splits (Aggarwal et al. 2024; Apache-2.0, IsmaelMousa/engsaf): exam answers from 25 engineering courses. right = 2 of 2; 1 (partially correct) and 0 are wrong. `why` opens the set's own rationale. Drawn by sample-big.ts, seed 17.",
    draw(all.filter((c) => !seen.has(c.id) && seen.add(c.id)), { "engsaf correct": 80, "engsaf partial": 80, "engsaf incorrect": 80 }, rng(17)));
}

// Answer Equivalence: a short answer to a fact question, judged against the gold answer by people.
{
  // The questions were asked beside a Wikipedia paragraph the grader will not see: keep the ones that read alone.
  const alone = (s: string) => s.split(/\s+/).length >= 6 && !/\b(he|she|his|her|him|they|their|them|it|its|this|these|those|the (?:author|article|passage|text|paragraph|war|event|company|city|school|team|game|show|book|study|plan|group|project))\b/i.test(s);
  const all = (await rows("ae")).filter((x) => alone(String(x.question))).map((x): Case => {
    const votes = (x.raw_rating as string[]).join(",");
    // Raters first marked a candidate that is plainly wrong; the rest were asked whether it says the same as the gold answer.
    const level = x.label === "equivalent" ? "ae equivalent" : votes.startsWith("yes") ? "ae wrong" : "ae differs";
    return {
      id: `ae-${hash(`${x.qid}\n${x.candidate}`)}`, level, kind: "card", question: clean(x.question), model_answer: clean(x.reference), rubric: [], answer: clean(x.candidate),
      label: x.label === "equivalent" ? "right" : "wrong",
      why: level === "ae equivalent" ? "Raters: the same answer as the gold one." : level === "ae wrong" ? "Raters: plainly not an answer to the question." : "Raters: answers the question, but not the same as the gold answer (it leaves out or adds something that matters).",
    };
  });
  const seen = new Set<string>();
  write("ae", "300 rows of the Answer Equivalence set's test split (Bulian et al., EMNLP 2022; Apache-2.0, kortukov/answer-equivalence-dataset): a short answer to a SQuAD fact question, judged against the gold answer by people. Only questions that read without their paragraph are kept (six words or more, no pronoun or 'the war' pointing back at it). right = equivalent; `ae differs` answers the question but is not the same answer; `ae wrong` is plainly wrong. Drawn by sample-big.ts, seed 18.",
    draw(all.filter((c) => !seen.has(c.id) && seen.add(c.id)), { "ae equivalent": 100, "ae differs": 100, "ae wrong": 100 }, rng(18), 1));
}
console.log(counts.join("\n"));
