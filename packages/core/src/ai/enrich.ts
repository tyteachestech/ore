import { askedText, hasMark, markStatus, triedText } from "../marks.ts";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { readAnnotations, type Annotation } from "../annotations.ts";
import { reflections } from "../tries.ts";
import { locate } from "../anchoring.ts";
import { listQuestions } from "../questions.ts";
import { blankProblem, cardTextProblem, ContentType, CardKind, listCards, rubricProblem, writeCardMeta, writeNewCard, type Card } from "../cards.ts";
import { stringifyFrontmatter } from "../frontmatter.ts";
import { saveAutomaticUpdate } from "../feed-undo.ts";
import { sha256 } from "../fsutil.ts";
import { nowIso, slugify } from "../ids.ts";
import { findItem, hasAttempts, listItems, parseItemMeta, type AiStamp, type Item } from "../items.ts";
import { paths, type Library } from "../library.ts";
import { Locked, withLock } from "../lock.ts";
import { pendingNotes } from "../notes.ts";
import { cardPriority, loadSkills, matchSkill } from "../skills.ts";
import { passagesIn } from "../text-map.ts";
import { ensureTopic, listTopics } from "../topics.ts";
import { fullPoint, wantsFullPoint } from "./full-point.ts";
import { onlyThisOne } from "./only-this-one.ts";
import { addUsage, runAgent, type Usage } from "./adapter.ts";
import { anchorEvidence, finishScope, mayLeaveOut, prequestionEvidence } from "./check.ts";

export const EnrichOutput = z.strictObject({
  prequestions: z.array(z.string().min(1)).min(2).max(4),
  skills: z.array(z.string()).max(3),
  suggested_skill: z.strictObject({ name: z.string().min(1), hook: z.string() }).nullable(),
  topics: z.array(z.strictObject({ slug: z.string().min(1), name: z.string().min(1), summary: z.string() })).min(1).max(3),
  drafts: z.array(
    z.strictObject({
      annotation: z.string().nullable(),
      from_notes: z.boolean(),
      prequestion: z.number().int().nullable(),
      kind: CardKind,
      content_type: ContentType,
      question: z.string(),
      answer: z.string(),
      rubric: z.array(z.string().trim()),
      topics: z.array(z.string()),
      // D118: the other highlights this draft is planned from, when one idea spans several.
      also: z.array(z.string()).default([]),
      // For a highlight he typed with nothing selected ("Card here"): the sentences of the document that answer it.
      evidence: z.array(z.string()).default([]),
    }),
  ),
  // Prequestions, and questions he answered (`annotation`), an exercise he already has asks, each with that exercise's
  // question as `skill_cards` gives it.
  already_asked: z.array(z.strictObject({ prequestion: z.number().int().nullable().default(null), annotation: z.string().nullable().default(null), exercise: z.string() })).default([]),
  // D75: open questions (from `open_questions`) this document answers, with the exact sentence that does.
  question_matches: z.array(z.strictObject({ question: z.string(), quote: z.string().min(1) })).max(3).default([]),
});
export type EnrichOutput = z.infer<typeof EnrichOutput>;

/** Plain highlights the finish plan writes no more than this many cards from (D118); key points come on top. */
export const PLAN_CAP = 5;
/** The same for a source filed only under Light skills (D173): fewer cards is what saves review time;
 *  a lower retention target alone saves little. */
export const LIGHT_PLAN_CAP = 2;

/** D180: a source he is still reading has its plain highlights planned once it has rested this long with
 *  no highlight made or changed on it, so a sitting is planned whole and comes back the next day. */
export const READING_REST_MS = 6 * 3_600_000;

// One passage has one chance to enter the plan. An explicit request to practise an
// answer wins, then an actual reflection, then a Key point. A plan alone isn't a use.
// Project just the chosen words into the existing, single-purpose prompt.
function draftSource(a: Annotation): Annotation | undefined {
  if (hasMark(a, "question") && a.card && markStatus(a, "question") === "done" && a.answers?.length)
    return { ...a, intent: "question", note: askedText(a) || undefined };
  if (hasMark(a, "apply") && reflections(a).length)
    return { ...a, intent: "apply", note: triedText(a) || undefined };
  if (hasMark(a, "card")) return { ...a, intent: "card" };
  if (hasMark(a, "keep")) return a;
}

/** `now` is the row the draft was written from. The mole's line on a use may have been added since: saving how a try
 *  went starts that line and this draft together, and the line is no part of what was sent. */
function stillAsSent(then: Annotation, now: Annotation): boolean {
  if (JSON.stringify(then) === JSON.stringify(now)) return true;
  const split = ({ rev, ts, line, uses, ...a }: Annotation) => ({
    his: JSON.stringify([a, uses?.map(({ line, ...u }) => u)]),
    lines: JSON.stringify([line, uses?.map((u) => u.line)]),
  });
  const [a, b] = [split(then), split(now)];
  return a.his === b.his && a.lines !== b.lines;
}

// Highlights that should become review items and have none yet (D19, D118): a key point (`card` intent
// in the files) at once, a question he answered with "Answered + card" (D75), and every plain highlight
// the plan has not weighed yet, once the source is finished or, while he is still reading it, rested
// (D180). They are signals: the plan groups them into ideas, so one card can come from several and most
// plain ones get none.
export function pendingHighlights(item: Pick<Item, "meta" | "dir">, cards: Card[], now = new Date()): Annotation[] {
  const drafted = new Set(cards.flatMap((c) => [c.meta.annotation, ...(c.meta.also ?? [])]).filter(Boolean));
  const planned = new Set(item.meta.planned ?? []);
  const anns = readAnnotations(item);
  const rested = item.meta.status === "reading" && anns.every((a) => now.getTime() - Date.parse(a.ts) >= READING_REST_MS);
  const plan = item.meta.status === "done" || rested;
  return anns.filter((a) => {
    if (drafted.has(a.id)) return false;
    const source = draftSource(a);
    return source && (source.intent !== "keep" || (plan && !planned.has(a.id)));
  });
}

// D118: what the skills already ask, so the plan never writes a card twice. The source's own, then newest first,
// with a cap for the prompt.
function skillCards(cards: Card[], item: Item): Card[] {
  const mine = new Set(item.meta.skills);
  return cards
    .filter((c) => c.meta.state !== "retired" && (c.meta.item === item.meta.id || c.meta.skills.some((s) => mine.has(s))))
    .sort((a, b) => Number(b.meta.item === item.meta.id) - Number(a.meta.item === item.meta.id) || b.meta.created.localeCompare(a.meta.created))
    .slice(0, 80);
}

// D75: open questions a newly captured source might answer: those of its skills (all, when it has
// none yet), never its own, newest first.
function openQuestions(lib: Library, item: Item) {
  const qs = item.meta.skills.length ? listQuestions(lib, { item: item.meta.id }).filter((q) => q.here === "skill") : listQuestions(lib);
  return qs
    .filter((q) => q.status === "open" && q.item !== item.meta.id)
    .slice(0, 30)
    .map((q) => {
      const passage = passagesIn(findItem(lib, q.item).body)(q.exact, q.start);
      return { id: q.id, question: q.note ?? passage, passage: q.note ? passage : null };
    });
}

// Prequestions (1-based) of a finished item that have no review item yet (D19).
// Never before the finish: until then they are still being answered.
export function pendingPrequestions(item: Pick<Item, "meta">, cards: Card[]): { n: number; q: string }[] {
  if (item.meta.status !== "done") return [];
  const drafted = new Set(cards.filter((c) => c.meta.item === item.meta.id && c.meta.from === "prequestion").map((c) => c.meta.prequestion));
  // A prequestion left out of a partway finish (D100) gets no card.
  return (item.meta.prequestions ?? []).flatMap((p, i) => {
    if (p.skipped || drafted.has(i + 1)) return [];
    // A match is only good while the other exercise still asks the same question.
    if (p.asked_by && cards.some((c) => c.meta.id === p.asked_by && c.meta.state !== "retired" && sha256(c.question) === p.asked_hash)) return [];
    return [{ n: i + 1, q: p.q }];
  });
}

// Older runs could save a whole set of bracketed error placeholders. Only replace these before any answers, skips or completion.
const placeholder = (q: string) => /^\s*\[placeholder\b/i.test(q);
function needsQuestions({ meta }: Item): boolean {
  return !meta.enriched_at || ((meta.status === "inbox" || meta.status === "reading") && !!meta.prequestions?.length && !hasAttempts(meta)
    && meta.prequestions.every((p) => !p.skipped && placeholder(p.q)));
}

/** A highlight, a source note changed since the last enrich drafted from it, or a finished item's prequestion
 *  has no review item yet. */
export function needsExercises(item: Pick<Item, "meta" | "dir">, cards: Card[], now = new Date()): boolean {
  return pendingHighlights(item, cards, now).length > 0 || pendingNotes(item) !== null || pendingPrequestions(item, cards).length > 0;
}
/** A finished source that lacks no exercise because ones he has already ask its opening questions, every one of them. */
export function allAsked(item: Pick<Item, "meta" | "dir">, cards: Card[], now = new Date()): boolean {
  const asked = item.meta.prequestions ?? [];
  return item.meta.status === "done" && asked.some((p) => p.asked_by) && !asked.some((p) => p.skipped) && !needsExercises(item, cards, now);
}
export const needsEnrich = (item: Item, cards: Card[], now = new Date()): boolean => needsQuestions(item) || needsExercises(item, cards, now);

export interface EnrichResult {
  item: string;
  title: string;
  skipped?: string;
  prequestions: string[];
  skills: string[];
  topics: string[];
  topics_created: string[];
  cards: { id: string; kind: string; content_type: string; question: string; answer: string; rubric: string[]; annotation?: string; from?: "notes" | "prequestion" | "tutor"; prequestion?: number }[];
  /** Nothing was drafted, as exercises he has ask every opening question (`allAsked`). */
  all_asked?: boolean;
  ai?: { vendor: string; model: string; prompt_version: string };
  /** What the AI run spent (absent when nothing needed drafting). */
  usage?: Usage;
}

const errorFile = (lib: Library, id: string) => join(paths.logs(lib), `enrich-${id}.error`);

/** Why the last enrich of an item failed, until one succeeds: the reader shows it at once instead of waiting
 *  on a background run that already died. */
export function enrichError(lib: Library, id: string): string | null {
  try {
    return readFileSync(errorFile(lib, id), "utf8").trim() || null;
  } catch {
    return null;
  }
}

const skipFile = (lib: Library, id: string) => join(paths.logs(lib), `enrich-${id}.skipped`);

/** Added with no enrich on its way (`--no-enrich`): the reader doesn't wait for prequestions nothing is
 *  writing, and offers to write them. The next enrich (by hand, or the day's catch-up) clears it. */
export function markEnrichSkipped(lib: Library, id: string): void {
  mkdirSync(paths.logs(lib), { recursive: true });
  writeFileSync(skipFile(lib, id), "");
}
/** What the logs say of each source's last enrich, from one read of the logs folder: `ore ls` asks it of
 *  every source not enriched, and a file check each was one more disk call per source. */
export function enrichLogs(lib: Library): (id: string) => { enrich_error?: string; enrich_skipped?: true } {
  let names: Set<string>;
  try {
    names = new Set(readdirSync(paths.logs(lib)));
  } catch {
    names = new Set();
  }
  return (id) => {
    const why = names.has(`enrich-${id}.error`) ? enrichError(lib, id) : null;
    return why ? { enrich_error: why } : names.has(`enrich-${id}.skipped`) ? { enrich_skipped: true } : {};
  };
}

/** One run at a time for a source: Finish and the day's catch-up both asked for the same drafts. The second waits for
 *  the first, as long as one AI run may take, then drafts only what is still missing. */
export async function enrichItem(lib: Library, ref: string, now = new Date(), waitMs = 15 * 60_000): Promise<EnrichResult> {
  const { id, title } = findItem(lib, ref).meta;
  const lock = join(lib.root, ".ore", `enrich-${id}.lock`);
  rmSync(skipFile(lib, id), { force: true });
  try {
    const r = await withLock(lock, () => enrichOnce(lib, id, now), waitMs, 500);
    rmSync(errorFile(lib, id), { force: true });
    return r;
  } catch (e) {
    if (e instanceof Locked && e.path === lock) return { item: id, title, skipped: "still being drafted", prequestions: [], skills: [], topics: [], topics_created: [], cards: [] };
    mkdirSync(paths.logs(lib), { recursive: true });
    writeFileSync(errorFile(lib, id), e instanceof Error ? e.message : String(e));
    throw e;
  }
}

const SecondLook = z.strictObject({
  drafts: z.array(z.strictObject({
    n: z.number().int(),
    problem: z.string(),
    fix: z.strictObject({ question: z.string(), answer: z.string(), rubric: z.array(z.string().trim()) }).nullable(),
  })),
});

type Draft = EnrichOutput["drafts"][number];

/** Why a draft can't be kept as an exercise, or null. */
const draftProblem = (d: Draft): string | null =>
  cardTextProblem(d) ?? blankProblem(d)
    ?? (d.kind !== "prompt" ? null : rubricProblem("prompt", d.rubric) ?? (d.rubric.length < 2 || d.rubric.length > 4 ? "every prompt draft needs 2–4 rubric points" : null));

/** A second read of the drafts, by a call that didn't write them: a key point the question never asks for, two
 *  questions in one, a claim the source doesn't make. The writer is told all of this and still slips (F2310).
 *  It only improves them: when it fails, or a fix can't be kept, the draft stays as it was written. A draft built on
 *  his own words (his notes, his answer, how a try went, a line he typed) isn't sent: the source can't vouch for those. */
async function secondLook(lib: Library, item: Item, written: Draft[], pending: Annotation[], told: { scope: ReturnType<typeof finishScope>; skill_cards: string[] }): Promise<{ drafts: (Draft & { ai?: AiStamp })[]; usage?: Usage }> {
  const of = (d: Draft) => pending.filter((a) => a.id === d.annotation || d.also.includes(a.id));
  const looked = written.filter((d) => !d.from_notes && !of(d).some((a) => a.point || a.intent === "question" || a.intent === "apply"));
  if (!looked.length) return { drafts: written };
  try {
    const read = passagesIn(item.body);
    const { data, ai, usage } = await runAgent(lib, {
      prompt: "enrich-check",
      cwd: lib.root,
      files: [item.docPath],
      schema: SecondLook,
      input: {
        title: item.meta.title, author: item.meta.author, ...told,
        drafts: looked.map((d, i) => ({ n: i + 1, kind: d.kind, question: d.question, answer: d.answer, rubric: d.rubric, highlights: of(d).map((a) => ({ text: read(a.exact, a.start), key_point: a.intent === "card", note: a.note ?? null })) })),
      },
      check: (d) => (d.drafts.length === looked.length && d.drafts.every((x, i) => x.n === i + 1) ? null : `one entry per draft, in order: n from 1 to ${looked.length}`),
    });
    return {
      usage,
      drafts: written.map((d) => {
        const fix = data.drafts[looked.indexOf(d)]?.fix;
        if (!fix) return d;
        const fixed = { ...d, ...fix, rubric: d.kind === "prompt" ? fix.rubric : [] };
        return draftProblem(fixed) ? d : { ...fixed, ai };
      }),
    };
  } catch {
    return { drafts: written };
  }
}

async function enrichOnce(lib: Library, ref: string, now: Date): Promise<EnrichResult> {
  // One he made by ear, on the iPhone say, where no AI runs: the whole point first, so an exercise is drafted from it.
  for (const a of readAnnotations(findItem(lib, ref)).filter(wantsFullPoint)) {
    try { await fullPoint(lib, a.id); } catch (e) { if (!onlyThisOne(e)) break; } // it stays as he made it, and the next run tries again
  }
  const item = findItem(lib, ref);
  const allCards = listCards(lib);
  const submitted = pendingHighlights(item, allCards, now);
  const pending = submitted.map((a) => draftSource(a)!);
  const notes = pendingNotes(item);
  const preqs = pendingPrequestions(item, allCards);
  const base = { item: item.meta.id, title: item.meta.title, prequestions: (item.meta.prequestions ?? []).map((p) => p.q), skills: item.meta.skills, topics: item.meta.topics, topics_created: [], cards: [] };
  if (!needsQuestions(item) && !pending.length && notes === null && !preqs.length) return { ...base, skipped: "already enriched; no new highlights to plan, note changes or undrafted prequestions" };

  listCards(lib, item.meta.id); // one it couldn't change is refused now, not after the AI has answered
  const all = loadSkills(lib).skills;
  // The AI never files under an archived skill (D173), unless the source already is.
  const skills = all.filter((s) => !s.archived || item.meta.skills.includes(s.id));
  const cap = (item.meta.skills.length || item.meta.priority) && cardPriority(item.meta.skills, all, item.meta.priority) === "P3" ? LIGHT_PLAN_CAP : PLAN_CAP;
  const topics = listTopics(lib);
  const pendingIds = new Set(pending.map((a) => a.id));
  const plain = pending.filter((a) => a.intent === "keep");
  const plainIds = new Set(plain.map((a) => a.id));
  const keyIds = pending.filter((a) => a.intent === "card" || a.intent === "question").map((a) => a.id);
  const preqNs = preqs.map((p) => p.n);
  const optional = new Set(preqNs.filter((n) => mayLeaveOut(item, item.meta.prequestions![n - 1]!)));
  const first = needsQuestions(item);
  const questions = first ? openQuestions(lib, item) : [];
  const questionIds = new Set(questions.map((q) => q.id));
  const has = skillCards(allCards, item);
  const exerciseIdByQuestion = new Map(has.map((c) => [c.question, c.meta.id]));
  // A question he answered joins an exercise of its own source, which shows it.
  const own = new Map(has.filter((c) => c.meta.item === item.meta.id).map((c) => [c.question, c.meta.id]));
  const answered = new Set(pending.filter((a) => a.intent === "question").map((a) => a.id));
  const told = { scope: finishScope(item), skill_cards: [...exerciseIdByQuestion.keys()] };
  const read = passagesIn(item.body);
  // What the second answer still got wrong: the reason, and the drafts left out, whose highlights and notes wait for a later run.
  let wrong: string | null = null;
  /** The prequestions those were for, all when the number is no question's: not left out as unread. */
  const unsure = new Set<number>();
  const doubt = (n: number | null) => n !== null && (preqNs.includes(n) ? [n] : preqNs).forEach((x) => unsure.add(x));
  const lost: Draft[] = [];
  const { data, ai, usage } = await runAgent(lib, {
    prompt: "enrich",
    cwd: lib.root,
    files: [item.docPath],
    // A source with its prequestions is asked for no new ones: they would be thrown away.
    schema: first ? EnrichOutput : EnrichOutput.extend({ prequestions: z.array(z.string()) }),
    input: {
      item: { id: item.meta.id, title: item.meta.title, type: item.meta.type, url: item.meta.url, author: item.meta.author },
      item_skills: item.meta.skills,
      skills: skills.map((s) => ({ id: s.id, name: s.name, hook: s.hook, goal: s.goal ?? null })),
      existing_topics: topics.map((t) => ({ slug: t.slug, name: t.meta.name, aliases: t.meta.aliases })),
      highlights: pending.map((a) => ({
        annotation: a.id,
        intent: a.intent === "card" ? "key_point" : a.intent === "keep" ? "highlight" : a.intent,
        note: a.note ?? null,
        // As he read it; the context keeps the file's own characters, to find it there.
        text: read(a.exact, a.start),
        context: `${a.prefix}[[${a.exact}]]${a.suffix}`,
        answer: a.intent === "question" ? (a.answers ?? []).map((c) => c.text).join("\n") : null,
        point: a.point ?? false,
        looked_up: a.looked_up ?? false,
        reflection: a.intent === "apply" ? reflections(a).join("\n") || null : null,
      })),
      open_questions: questions,
      notes,
      notes_cards: notes === null ? [] : allCards.filter((c) => c.meta.item === item.meta.id && c.meta.from === "notes").map((c) => c.question),
      prequestions: first ? [] : base.prequestions,
      prequestions_to_draft: preqs,
      missed: preqs.length || plain.length ? (item.meta.recall?.feedback?.missed ?? []) : [],
      ...told,
      plain_cap: cap,
    },
    check: (d, _web, attempt) => {
      if (d.prequestions.some(placeholder)) return "Read the source and return real prequestions, without placeholders.";
      // A broken rule is asked for again once. In the second answer only what breaks it is left out: one bad draft cost a source all its questions.
      const fault = (why: string) => {
        if (attempt === 1) throw new Error(why);
        wrong ??= why;
      };
      const leaveOut = (bad: Draft[], why: string) => {
        if (!bad.length) return;
        fault(why);
        lost.push(...bad);
        for (const x of bad) doubt(x.prequestion);
        d.drafts = d.drafts.filter((x) => !bad.includes(x));
      };
      if (notes === null) leaveOut(d.drafts.filter((x) => x.from_notes), "from_notes drafts are only allowed when `notes` is given");
      leaveOut(d.drafts.filter((x) => x.from_notes && x.annotation !== null), "from_notes drafts must have annotation null");
      // One for nothing he marked, asked or wrote is left out at once. What needs a draft is checked below.
      d.drafts = d.drafts.filter((x) => x.from_notes || x.prequestion !== null || x.annotation);
      const points = new Set(pending.filter((a) => a.point).map((a) => a.id));
      const ungrounded = d.drafts.filter((x) => x.annotation && points.has(x.annotation) && !anchorEvidence(item.body, x.evidence).length);
      leaveOut(ungrounded, `drafts for point highlights need evidence: sentences copied exactly from the document (none found for ${ungrounded.map((x) => x.annotation).join(", ")})`);
      // Before the counts below, so a good draft isn't left out for a broken one. Only what the exercise file reads back as written is saved (a key point is one line).
      const unreadable = d.drafts.filter(draftProblem);
      leaveOut(unreadable, unreadable.length ? draftProblem(unreadable[0]!)! : "");
      leaveOut(d.drafts.filter((x) => x.prequestion !== null && (x.from_notes || x.annotation !== null || x.kind !== "prompt")), "prequestion drafts must be prompts with annotation null and from_notes false");
      const strayAsked = d.already_asked.filter((a) => (a.annotation === null ? !preqNs.includes(a.prequestion!) || !exerciseIdByQuestion.has(a.exercise) : a.prequestion !== null || !answered.has(a.annotation) || !own.has(a.exercise)));
      if (strayAsked.length) {
        fault(`already_asked: a number from prequestions_to_draft and a question copied exactly from skill_cards, or an answered question's highlight id and one of this document's own (${[...own.keys()].map((q) => `"${q}"`).join(", ") || "it has none: draft it"}); got ${strayAsked[0]!.annotation ?? strayAsked[0]!.prequestion}, "${strayAsked[0]!.exercise}"`);
        d.already_asked = d.already_asked.filter((a) => !strayAsked.includes(a));
        for (const a of strayAsked) doubt(a.prequestion);
      }
      const fromPreq = d.drafts.filter((x) => x.prequestion !== null);
      const got = fromPreq.map((x) => x.prequestion!).sort((a, b) => a - b);
      const asked = new Set(d.already_asked.map((a) => a.prequestion));
      const due = preqNs.filter((n) => !asked.has(n) && (!optional.has(n) || got.includes(n)));
      if (got.join() !== due.join()) {
        const why = `exactly one prompt per number in prequestions_to_draft (${due.join(", ") || "none"}); got ${got.join(", ") || "none"}`;
        fault(why);
        leaveOut(fromPreq.filter((x, i) => !due.includes(x.prequestion!) || fromPreq.findIndex((y) => y.prequestion === x.prequestion) < i), why);
      }
      const bad = d.drafts.filter((x) => !x.from_notes && x.prequestion === null && !pendingIds.has(x.annotation!));
      leaveOut(bad, `drafts reference unknown highlight ids: ${bad.map((x) => x.annotation).join(", ")}`);
      // A mistyped id in `also` is dropped, not a failed run; a key point it should have named is still checked below.
      for (const x of d.drafts) x.also = x.also.filter((id) => pendingIds.has(id));
      const from = (id: string) => d.drafts.filter((x) => x.annotation === id || x.also.includes(id));
      const tries = new Set(pending.filter((a) => a.intent === "apply").map((a) => a.id));
      const offTry = [...tries].filter((id) => from(id).length !== 1 || from(id)[0]!.annotation !== id);
      if (offTry.length) {
        const why = `exactly one draft per "apply" highlight, as its annotation and never in also: ${offTry.join(", ")}`;
        fault(why);
        // One that only names a try in `also` stays, without it.
        for (const x of d.drafts) x.also = x.also.filter((id) => !tries.has(id));
        leaveOut(offTry.flatMap((id) => from(id).slice(1)), why);
      }
      const doubled = pending.filter((a) => (a.marks?.length ?? 0) > 1 && from(a.id).length > 1).map((a) => a.id);
      leaveOut(doubled.flatMap((id) => from(id).slice(1)), `one draft per combined highlight: ${doubled.join(", ")}`);
      const over = [...pendingIds].filter((id) => from(id).length > 2);
      leaveOut(over.flatMap((id) => from(id).slice(2)), `at most two drafts per highlight: ${over.join(", ")}`);
      const askedHere = new Set(d.already_asked.map((a) => a.annotation));
      const uncovered = keyIds.filter((id) => !!from(id).length === askedHere.has(id));
      if (uncovered.length) {
        fault(`every key point needs a draft (annotation or also), and an answered question a draft or its place in already_asked, not both: ${uncovered.join(", ")}`);
        d.already_asked = d.already_asked.filter((a) => !uncovered.includes(a.annotation!));
      }
      const fromPlain = d.drafts.filter((x) => x.annotation && [x.annotation, ...x.also].every((id) => plainIds.has(id)));
      if (fromPlain.length > cap) {
        fault(`at most ${cap} drafts from plain highlights alone (got ${fromPlain.length}): merge them into fewer ideas or skip the minor ones`);
        d.drafts = d.drafts.filter((x) => !fromPlain.slice(cap).includes(x));
      }
      const strayQ = d.question_matches.filter((m) => !questionIds.has(m.question));
      if (strayQ.length) {
        fault(`question_matches reference ids not in open_questions: ${strayQ.map((m) => m.question).join(", ")}`);
        d.question_matches = d.question_matches.filter((m) => !strayQ.includes(m));
      }
      const unknown = d.skills.filter((s) => !skills.some((k) => k.id === s));
      if (unknown.length) {
        fault(`unknown skill ids: ${unknown.join(", ")}`);
        d.skills = d.skills.filter((s) => !unknown.includes(s));
      }
      // Asked for once: a source no skill fits (a two-line note) keeps its questions and waits under No skill.
      if (attempt === 1 && !d.skills.length && !d.suggested_skill && !item.meta.skills.length) return "no skills and no suggested_skill: suggest the skill this document belongs to";
      // Nothing is left to save: a failed run, which the app can say.
      return first || d.drafts.length || d.already_asked.length ? null : wrong;
    },
  });

  const looked = await secondLook(lib, item, data.drafts, pending, told);

  // A suggestion that names an existing skill is just that skill.
  const known = data.suggested_skill && matchSkill(skills, data.suggested_skill.name);
  const skillIds = known ? [...new Set([...data.skills, known.id])] : data.skills;
  const suggested = !known && data.suggested_skill ? { name: data.suggested_skill.name, hook: data.suggested_skill.hook || undefined } : undefined;

  return withLock(paths.lock(lib), () => {
    const fresh = findItem(lib, item.meta.id);
    // Read before anything is saved: refused because one is still in iCloud, the note stays to draft.
    let mine = listCards(lib, fresh.meta.id);
    // A late reply belongs only to the revisions sent. A passage can still exist after
    // its Key point was turned off, its question changed or its plan was undone.
    // Two devices can write the same revision number, even within one millisecond.
    // Compare the complete saved row before projecting it to the prompt.
    const sent = new Map(submitted.map((a) => [a.id, a]));
    const liveHighlights = new Set(readAnnotations(fresh).filter((a) => sent.has(a.id) && stillAsSent(sent.get(a.id)!, a)).map((a) => a.id));
    const firstRun = first && needsQuestions(fresh);
    const created: string[] = [];
    const slugs = data.topics.map((t) => {
      const { topic, created: isNew } = ensureTopic(lib, { slug: slugify(t.slug), name: t.name, status: "active", skills: skillIds, summary: t.summary, ai });
      if (isNew) created.push(topic.slug);
      return topic.slug;
    });
    let meta = fresh.meta;
    if (firstRun) {
      meta = {
        ...meta,
        // Prequestions Tyler has attempted are never regenerated (D18).
        prequestions: hasAttempts(fresh.meta) ? fresh.meta.prequestions : data.prequestions.map((q) => ({ q })),
        skills: [...new Set([...fresh.meta.skills, ...skillIds])],
        suggested_skill: suggested,
        topics: [...new Set([...fresh.meta.topics, ...slugs])],
        enriched_at: nowIso(),
        ai,
      };
      // A match shows only with the sentence that answers it, found in the text: an invented quote is dropped (as D56).
      const found = data.question_matches.flatMap((m) => {
        const span = locate(fresh.body, m.quote);
        return span && !meta.question_matches?.some((x) => x.question === m.question) ? [{ question: m.question, quote: fresh.body.slice(span.start, span.end), start: span.start }] : [];
      });
      if (found.length) meta = { ...meta, question_matches: [...(meta.question_matches ?? []), ...found] };
    }
    const existing = listCards(lib);
    const preqOpen = new Set(pendingPrequestions(fresh, existing)
      .filter((p) => preqs.some((sent) => sent.n === p.n && sent.q === p.q)).map((p) => p.n));
    if (preqOpen.size && meta.prequestions) {
      const sameScope = JSON.stringify(finishScope(fresh)) === JSON.stringify(told.scope);
      const questions = meta.prequestions.map((p, i) => {
        if (!preqOpen.has(i + 1)) return p;
        const { asked_by, asked_hash, asked_ai, ...pending } = p;
        const match = data.already_asked.find((a) => a.prequestion === i + 1);
        if (match) {
          // A late match is neither a new exercise nor a reason to skip this part of the source.
          const id = exerciseIdByQuestion.get(match.exercise)!;
          if (!existing.some((c) => c.meta.id === id && c.meta.state !== "retired" && c.question === match.exercise)) return asked_by ? pending : p;
          return { ...pending, asked_by: id, asked_hash: sha256(match.exercise), asked_ai: ai };
        }
        // A partway finish (D100): an omitted question lies past his place or in what he left out.
        if (sameScope && told.scope && optional.has(i + 1) && !unsure.has(i + 1) && !data.drafts.some((d) => d.prequestion === i + 1))
          return { ...pending, skipped: told.scope.leave_out ? "left_out" as const : "past" as const };
        return asked_by ? pending : p;
      });
      if (questions.some((p, i) => p !== meta.prequestions![i])) meta = { ...meta, prequestions: questions };
    }
    if (notes !== null && (data.drafts.some((d) => d.from_notes) || !lost.some((d) => d.from_notes))) meta = { ...meta, notes_drafted: sha256(notes) };
    const names = (drafts: Draft[], id: string) => drafts.some((d) => d.annotation === id || d.also.includes(id));
    // A draft left out under an id that is none of his was for some highlight: only those with a draft of their own are planned.
    const astray = lost.some((d) => d.annotation && !pendingIds.has(d.annotation));
    if (plain.length) meta = { ...meta, planned: [...new Set([...(meta.planned ?? []), ...plain.filter((a) => liveHighlights.has(a.id) && !names(lost, a.id) && (!astray || names(data.drafts, a.id))).map((a) => a.id)])] };
    if (meta !== fresh.meta) {
      meta = parseItemMeta(meta);
      saveAutomaticUpdate(lib, fresh, stringifyFrontmatter(meta, fresh.body));
      // An exercise made before the source was classified (a table cell, while prequestions were still being
      // written) joins the skills its source just got, as one does when he files the source himself (skills.ts).
      const got = meta.skills.filter((id) => !fresh.meta.skills.includes(id));
      mine = mine.map((c) => {
        if (got.every((id) => c.meta.skills.includes(id))) return c;
        const filed = { ...c.meta, skills: [...new Set([...c.meta.skills, ...got])] };
        writeCardMeta(c, filed);
        return { ...c, meta: filed };
      });
    }
    // A question he answered that an exercise already asks is one more highlight of that exercise.
    for (const c of mine) {
      if (c.meta.state === "retired" || own.get(c.question) !== c.meta.id) continue;
      const joins = data.already_asked.flatMap((a) => (a.exercise === c.question && a.annotation && liveHighlights.has(a.annotation) ? [a.annotation] : []));
      if (joins.length) writeCardMeta(c, { ...c.meta, also: [...new Set([...(c.meta.also ?? []), ...joins])] });
    }
    // Highlights (as a card's own or one it groups), the note version and prequestions drafted by an earlier
    // run, or one that overlapped this one, are skipped; one run may give a highlight two drafts.
    const already = new Set(existing.flatMap((c) => [c.meta.annotation, ...(c.meta.also ?? [])]).filter(Boolean));
    const notesDone = notes !== null && fresh.meta.notes_drafted === sha256(notes);
    const points = new Set(pending.filter((a) => a.point).map((a) => a.id));
    const source = (d: Draft) =>
      d.from_notes ? { from: "notes" as const } : d.prequestion !== null ? { from: "prequestion" as const, prequestion: d.prequestion } : { annotation: d.annotation! };
    const cards = looked.drafts
      // The reply can arrive after a highlight was deleted. A grouped answer may
      // rely on any of its origins, so omit the whole draft if one is gone.
      .filter((d) => [d.annotation, ...d.also].filter((id): id is string => id !== null).every((id) => liveHighlights.has(id)))
      .filter((d) => (d.from_notes ? !notesDone : d.prequestion !== null ? preqOpen.has(d.prequestion) : !already.has(d.annotation!)))
      .map((d) => {
        const ts = d.topics.map(slugify).filter((s) => slugs.includes(s) || meta.topics.includes(s));
        return writeNewCard(lib, {
          kind: d.kind, item: meta.id, ...source(d), also: d.from_notes ? undefined : d.also.filter((id) => id !== d.annotation), skills: meta.skills,
          topics: ts.length ? ts : meta.topics.slice(0, 1), content_type: d.content_type, question: d.question, answer: d.answer,
          rubric: d.kind === "prompt" ? d.rubric : [], ai: d.ai ?? ai,
          evidence: d.annotation && points.has(d.annotation) ? anchorEvidence(fresh.body, d.evidence) : d.prequestion !== null ? prequestionEvidence(fresh, d.prequestion) : undefined,
        });
      });
    return {
      item: meta.id,
      title: meta.title,
      prequestions: (meta.prequestions ?? []).map((p) => p.q),
      skills: meta.skills,
      topics: meta.topics,
      topics_created: created,
      cards: cards.map((c) => ({ id: c.meta.id, kind: c.meta.kind, content_type: c.meta.content_type, question: c.question, answer: c.answer, rubric: c.rubric, annotation: c.meta.annotation, from: c.meta.from, prequestion: c.meta.prequestion })),
      ...(!cards.length && allAsked({ meta, dir: fresh.dir }, existing, now) && { all_asked: true }),
      ai,
      usage: looked.usage ? addUsage(usage, looked.usage) : usage,
    };
  });
}

export function pendingItems(lib: Library, now = new Date()): Item[] {
  const cards = listCards(lib);
  return listItems(lib).filter((i) => needsEnrich(i, cards, now));
}
