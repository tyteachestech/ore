import { visibleWords } from "./marks.ts";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { findAnnotation } from "./annotations.ts";
import { findCard, hasBlank, listCards, rubricProblem, type Card, type CardEdit } from "./cards.ts";
import { appendJsonl, latestRevs, readJsonl, sha256 } from "./fsutil.ts";
import { nowIso, ulid } from "./ids.ts";
import { AiStamp } from "./items.ts";
import { paths, type Library } from "./library.ts";
import { Locked, withLock } from "./lock.ts";
import { readReviews, type Review } from "./reviews.ts";
import { loadSkills, reviewSettings } from "./skills.ts";
import { passagesIn } from "./text-map.ts";
import { runAgent } from "./ai/adapter.ts";

// Card remixing (D66): once he knows a card, it comes back as a variant that asks him to use the
// same idea on a case he hasn't seen. One card, one FSRS schedule; variants change how it is
// asked, never when.

export const VariantType = z.enum(["new-case", "predict", "diagnose", "choose", "name-it"]);
export type VariantType = z.infer<typeof VariantType>;

export const VariantSchema = z.object({
  id: z.string(),
  rev: z.number().int().positive(),
  card: z.string(),
  type: VariantType,
  setting: z.string(), // the scenario's setting in a few words, so the next one picks another
  question: z.string(),
  answer: z.string(),
  rubric: z.array(z.string()),
  maps: z.array(z.number().int().nonnegative()), // per rubric point, the original point it tests
  status: z.enum(["ready", "rejected"]),
  reason: z.string().optional(), // why it was rejected (the checker, or B in review)
  created: z.string(),
  ai: AiStamp,
  check_ai: AiStamp.optional(),
  from: z.string().optional(), // madeFrom() of the original it was written for
});
export type Variant = z.infer<typeof VariantSchema>;

/** Each variant is shown at most this often; after that it is as familiar as the original. */
export const VARIANT_USES = 2;
/** Ready variants kept ahead of review. */
const AHEAD = 2;

/** The variant types a card can take: none for facts and fill in the blanks, which stay as written. */
export function remixTypes(c: Card): VariantType[] {
  if (hasBlank(c.question)) return [];
  switch (c.meta.content_type) {
    case "definition": return ["name-it"];
    case "concept": return ["new-case", "predict", "diagnose", "choose"];
    case "procedure": return ["new-case"];
    default: return [];
  }
}

/** What a variant may test: the card's key points, or its answer when it has none. */
export const originalPoints = (c: Card) => (c.rubric.length ? c.rubric : [c.answer]);

/** The original as a variant is written from: its question, answer and key points (D66.2). */
const madeFrom = (c: Card) => sha256(JSON.stringify([c.question, c.answer, originalPoints(c)]));

const blank = (texts: string[]) => texts.some((t) => !t.trim());

/** Variants written from the card as it is now: an edit to its question, answer or key points leaves the
 *  old ones testing what it no longer says. One saved before `from` was recorded counts while each of its
 *  points still names one of the card's. */
function current(c: Card, variants: Variant[]): Variant[] {
  const from = madeFrom(c);
  const n = originalPoints(c).length;
  // A blank one is dropped here, not as the file is read: there, the wording before it would come back.
  return variants.filter((v) => !blank([v.question, v.answer, ...v.rubric]) && (v.from ? v.from === from : v.maps.every((i) => i < n)));
}

export function readVariants(lib: Library, cardId: string): Variant[] {
  return latestRevs(readJsonl<Variant>(paths.variants(lib, cardId)).filter((v) => VariantSchema.safeParse(v).success));
}

const usesOf = (id: string, reviews: Review[]) => reviews.filter((r) => r.variant === id).length;

/** His last two reviews of the original since its last miss were Good or Easy. `reviews` are this
 *  card's, oldest first. */
export function passedTwice(reviews: Review[]): boolean {
  const miss = reviews.findLastIndex((r) => r.rating === 1);
  const orig = reviews.slice(miss + 1).filter((r) => !r.variant);
  return orig.length >= 2 && orig.slice(-2).every((r) => r.rating >= 3);
}

/** A card in review (passing twice means it is past its draft) he has passed twice on the original since its last miss (D66). */
export function remixable(c: Card, reviews: Review[]): boolean {
  return c.meta.state !== "retired" && remixTypes(c).length > 0 && passedTwice(reviews);
}

/** An Explain card he may answer in his head (D68): passed twice on the original since its last
 *  miss, so new and missed cards stay typed. Variants are always typed. */
export function inHeadOk(lib: Library, c: Card): boolean {
  return c.meta.kind === "prompt" && c.meta.state !== "retired" && passedTwice(readReviews(lib).filter((r) => r.card === c.meta.id));
}

/** The version to show next: variant, variant, original once remixable; null for the original. A
 *  variant is never shown twice in a row or more than VARIANT_USES times, and the ask changes from
 *  the last variant shown when another type is ready. */
export function pickVariant(c: Card, reviews: Review[], variants: Variant[]): Variant | null {
  if (!remixable(c, reviews)) return null;
  const lastTwo = reviews.slice(-2);
  if (lastTwo.length === 2 && lastTwo.every((r) => r.variant)) return null;
  const lastId = reviews.findLast((r) => r.variant)?.variant;
  const lastType = variants.find((v) => v.id === lastId)?.type;
  const usable = current(c, variants).filter((v) => v.status === "ready" && v.id !== lastId && usesOf(v.id, reviews) < VARIANT_USES);
  usable.sort((a, b) => Number(a.type === lastType) - Number(b.type === lastType) || usesOf(a.id, reviews) - usesOf(b.id, reviews) || a.created.localeCompare(b.created));
  return usable[0] ?? null;
}

/** How many more variants to write ahead for this card: none until it is remixable. */
export function variantsNeeded(c: Card, reviews: Review[], variants: Variant[]): number {
  if (!remixable(c, reviews)) return 0;
  const ready = current(c, variants).filter((v) => v.status === "ready" && usesOf(v.id, reviews) < VARIANT_USES).length;
  return Math.max(0, AHEAD - ready);
}

/** The version of a card to review now (D66): a variant when remixing is on and one is due its turn. */
export function reviewVersion(lib: Library, c: Card): Variant | null {
  if (!reviewSettings(lib).remix) return null;
  return pickVariant(c, readReviews(lib).filter((r) => r.card === c.meta.id), readVariants(lib, c.meta.id));
}

/** Cards whose variants should be written now. */
export function cardsToRemix(lib: Library, cards: Card[]): string[] {
  if (!reviewSettings(lib).remix) return [];
  // Each card's reviews from one pass, and its variants read only once it is remixable: a filter of the whole log per
  // card took 1.8 s of Start review with 8,000 exercises (stress library, F928).
  const byCard = new Map<string, Review[]>();
  for (const r of readReviews(lib)) byCard.get(r.card)?.push(r) ?? byCard.set(r.card, [r]);
  return cards.filter((c) => {
    const reviews = byCard.get(c.meta.id) ?? [];
    return remixable(c, reviews) && variantsNeeded(c, reviews, readVariants(lib, c.meta.id)) > 0;
  }).map((c) => c.meta.id);
}

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
/** "By Friday", "By March": a day, no one's name. */
const DAY = "(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|January|February|March|April|May|June|July|August|September|October|November|December)";
const NAME = `(?!${DAY}\\b)` + "\\p{Lu}[\\p{L}'’.-]*(?: (?:(?:for|of|and) )?\\p{Lu}[\\p{L}'’.-]*)*";
/** A source's name, where the words beside it say it is one: "According to Daniel Kahneman", "Going by Deans for
 *  Impact", "going by the NHS advice", "Jason Wei et al.", "Czyż and colleagues'". */
const NAMED = new RegExp(`(?:[Aa]ccording to|[Gg]oing by|[Ff]ollowing|\\b[Bb]y) (?:the )?${NAME}(?: et al\\.?| and colleagues['’]?)?|${NAME} (?:et al\\.?|and colleagues['’]?)`, "u");
/** Where one sentence, or what leads up to a question ("…, what would you do?"), ends. */
const STOP = /[.;:?!…—()]+(?=\s|$)|,(?= (?:what|how|why|which|who|when|where)\b)/iu;
const runs = (s: string, n: number) => new Set(s.split(NAMED).flatMap((part) => part.split(STOP)).flatMap((clause) => {
  const w = words(clause);
  return w.slice(0, Math.max(0, w.length - n + 1)).map((_, i) => w.slice(i, i + n).join(" "));
}));

/** A run of 5 or more words the variant's question shares with the original question or answer (or the whole of a
 *  question in shorter pieces), or null. Catches the commonest failure: the original sentence with a new first line.
 *  The source's name doesn't count, since the version keeps it. */
export function sharedRun(question: string, original: { question: string; answer: string }, n = 5): string | null {
  const theirs = new Set([...runs(original.question, n), ...runs(original.answer, n)]);
  for (const r of runs(question, n)) if (theirs.has(r)) return r;
  const all = words(question).join(" ");
  return all === words(original.question).join(" ") ? all : null;
}

const WriterOutput = z.strictObject({
  type: VariantType,
  setting: z.string().min(1),
  question: z.string().min(1),
  answer: z.string().min(1),
  points: z.array(z.strictObject({ text: z.string().min(1), tests: z.number().int() })),
});
type WriterOutput = z.infer<typeof WriterOutput>;

const CheckOutput = z.strictObject({
  in_scope: z.boolean(),
  answerable: z.boolean(),
  same_claim: z.boolean(),
  gives_away: z.boolean(),
  reason: z.string(),
});

/** The plain checks in code (no AI): an allowed type, 2–4 key points that each map to a real
 *  original point, a new setting, and no shared 5-word run with the original. */
export function variantProblem(c: Card, v: WriterOutput, earlier: Pick<Variant, "type" | "setting">[], avoidType?: VariantType): string | null {
  const types = remixTypes(c);
  if (!types.includes(v.type)) return `type must be one of ${types.join(", ")}`;
  if (avoidType && types.length > 1 && v.type === avoidType) return `type must differ from the last one (${avoidType})`;
  if (v.points.length < 2 || v.points.length > 4) return "give 2 to 4 key points";
  if (blank([v.setting, v.question, v.answer, ...v.points.map((p) => p.text)])) return "the setting, question, answer and key points can't be blank";
  const n = originalPoints(c).length;
  const bad = v.points.find((p) => p.tests < 0 || p.tests >= n);
  if (bad) return `each point's "tests" must be an original point index from 0 to ${n - 1}`;
  if (earlier.some((e) => e.setting.trim().toLowerCase() === v.setting.trim().toLowerCase())) return "use a setting no earlier variant used";
  const run = sharedRun(v.question, c);
  if (run) return `the question repeats "${run}" from the original; write it fresh`;
  return null;
}

/** Write variants ahead for one card (D66) until it has enough ready, in the background. Each is
 *  checked in code, then by a separate AI call; a rejected one is kept with its reason so the
 *  writer sees it next time. Never writes a card. */
export async function remixCard(lib: Library, ref: string): Promise<{ card: string; written: Variant[]; rejected: number; dropped: string[] }> {
  const card = findCard(lib, ref);
  const id = card.meta.id;
  const reviews = () => readReviews(lib).filter((r) => r.card === id);
  const out = { card: id, written: [] as Variant[], rejected: 0, dropped: [] as string[] };
  let passage: { text: string; note?: string } | undefined;
  if (card.meta.annotation) {
    try {
      const { item, annotation } = findAnnotation(lib, card.meta.annotation);
      if (annotation.status !== "deleted") passage = { text: passagesIn(item.body)(annotation.exact, annotation.start), note: visibleWords(annotation).trim() || undefined };
    } catch {
      // the highlight is gone; the card alone bounds the variant
    }
  }
  const skills = loadSkills(lib).skills.filter((s) => !s.archived && card.meta.skills.includes(s.id)).map((s) => ({ name: s.name, hook: s.hook, goal: s.goal?.trim().slice(0, 300) || undefined }));
  const points = originalPoints(card);
  const original = { kind: card.meta.kind, content_type: card.meta.content_type, question: card.question, answer: card.answer, points };

  for (let guard = 0; guard < AHEAD + 2 && variantsNeeded(card, reviews(), readVariants(lib, id)) > 0; guard++) {
    const earlier = readVariants(lib, id);
    const shown = reviews().findLast((r) => r.variant)?.variant;
    const last = earlier.find((v) => v.id === shown) ?? earlier.filter((v) => v.status === "ready").at(-1);
    let written;
    try {
      written = await runAgent(lib, {
        prompt: "variant",
        cwd: lib.root,
        schema: WriterOutput,
        input: {
          original,
          passage,
          skills,
          allowed_types: remixTypes(card),
          avoid_type: remixTypes(card).length > 1 ? last?.type : undefined,
          earlier: earlier.map((v) => ({ type: v.type, setting: v.setting, question: v.question, status: v.status, reason: v.reason })),
        },
        check: (d) => variantProblem(card, d, earlier, remixTypes(card).length > 1 ? last?.type : undefined),
      });
    } catch (e) {
      out.dropped.push((e as Error).message);
      break;
    }
    const v = written.data;
    let checked;
    try {
      checked = await runAgent(lib, {
        prompt: "variant-check",
        cwd: lib.root,
        schema: CheckOutput,
        input: { original, passage, variant: { type: v.type, question: v.question, answer: v.answer, points: v.points.map((p) => ({ text: p.text, tests: points[p.tests] })) } },
      });
    } catch (e) {
      out.dropped.push((e as Error).message);
      break;
    }
    const ok = checked.data.in_scope && checked.data.answerable && checked.data.same_claim && !checked.data.gives_away;
    const record: Variant = {
      id: ulid(),
      rev: 1,
      card: id,
      type: v.type,
      setting: v.setting.trim(),
      question: v.question.trim(),
      answer: v.answer.trim(),
      rubric: v.points.map((p) => p.text.trim()),
      maps: v.points.map((p) => p.tests),
      status: ok ? "ready" : "rejected",
      reason: ok ? undefined : checked.data.reason || "failed the check",
      created: nowIso(),
      ai: written.ai,
      check_ai: checked.ai,
      from: madeFrom(card),
    };
    // Two runs for one card can overlap, and he can edit the card meanwhile: a version of what the card no
    // longer says is not kept, the second run keeps only what is still needed, and never the same one twice.
    const kept = await withLock(paths.lock(lib), () => {
      if (madeFrom(findCard(lib, id)) !== record.from) return "stale";
      const now = readVariants(lib, id);
      if (ok && variantsNeeded(card, reviews(), now) === 0) return "enough";
      const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
      if (ok && now.some((e) => same(e.setting, record.setting) || same(e.question, record.question))) return "repeat";
      appendJsonl(paths.variants(lib, id), VariantSchema.parse(record));
      return "kept";
    });
    if (kept === "repeat") continue;
    if (kept !== "kept") break;
    if (ok) out.written.push(record);
    else out.rejected++;
  }
  return out;
}

/** Every version due now, by one run at a time for a library: null when another run is at it. A run starts with each
 *  session and with an exercise he has just learned, and nine of them once waited on a slow AI, five asking for the
 *  same version (book M57). The one at work looks again before it ends, so what came due meanwhile is written too.
 *  `only`: a rating's run leaves the older backlog to the session's, since an exercise whose versions keep being
 *  refused stays due, and every rating would ask for it again. What it asks for is written down first, so the run
 *  already at work writes it too. */
export async function remixPending(lib: Library, only?: string[]): Promise<Awaited<ReturnType<typeof remixCard>>[] | null> {
  const path = join(lib.root, ".ore", "remix.lock");
  const due = () => cardsToRemix(lib, listCards(lib));
  const asked = join(lib.root, ".ore", "remix-asked");
  for (const ref of only ?? []) appendJsonl(asked, { card: findCard(lib, ref).meta.id });
  try {
    return await withLock(path, async () => {
      const done = new Set(only && due());
      const next = () => {
        for (const { card } of readJsonl<{ card: string }>(asked)) done.delete(card);
        rmSync(asked, { force: true });
        return due().find((x) => !done.has(x));
      };
      const out: Awaited<ReturnType<typeof remixCard>>[] = [];
      for (let id: string | undefined; (id = next()); done.add(id)) out.push(await remixCard(lib, id));
      return out;
    }, 0);
  } catch (e) {
    if (e instanceof Locked && e.path === path) return null;
    throw e;
  }
}

export function findVariant(lib: Library, cardRef: string, variantRef: string): Variant {
  const id = findCard(lib, cardRef).meta.id;
  const key = variantRef.toUpperCase();
  const variants = readVariants(lib, id);
  const exact = variants.find((x) => x.id === key);
  if (exact) return exact;
  const matches = variants.filter((x) => x.id.startsWith(key) || x.id.endsWith(key));
  if (!matches.length) throw new Error(`card ${id} has no variant "${variantRef}"`);
  if (matches.length > 1) throw new Error(`ambiguous variant "${variantRef}" — use more of the id`);
  return matches[0]!;
}

/** B in review, "Bad version" (D66): drops the variant; the reason goes to the writer next time. */
export async function rejectVariant(lib: Library, cardRef: string, variantRef: string, reason = "Tyler marked it a bad version in review"): Promise<Variant> {
  return withLock(paths.lock(lib), () => {
    const v = findVariant(lib, cardRef, variantRef);
    const next = { ...v, rev: v.rev + 1, status: "rejected" as const, reason };
    appendJsonl(paths.variants(lib, v.card), VariantSchema.parse(next));
    return next;
  });
}

/** Undo for B: the variant is ready again. */
export async function restoreVariant(lib: Library, cardRef: string, variantRef: string): Promise<Variant> {
  return withLock(paths.lock(lib), () => {
    const v = findVariant(lib, cardRef, variantRef);
    const next = { ...v, rev: v.rev + 1, status: "ready" as const, reason: undefined };
    appendJsonl(paths.variants(lib, v.card), VariantSchema.parse(next));
    return next;
  });
}

/** Like writeCardContent, the caller holds the lock through the read and the write. */
export function writeVariantContent(lib: Library, cardRef: string, variantRef: string, edit: CardEdit): Variant {
  const v = findVariant(lib, cardRef, variantRef);
  if (edit.rubric) {
    const problem = rubricProblem("prompt", edit.rubric);
    if (problem) throw new Error(problem);
    // Each point stands for one of the original's (maps): reword them, don't add or drop one.
    if (edit.rubric.length !== v.rubric.length) throw new Error(`This version keeps its ${v.rubric.length} key points: reword them, or drop the version for the original.`);
  }
  // A version is always the AI's: an Undo back to "no stamp" (null) keeps the one it has.
  const next = { ...v, ...(edit.ai ? { ai: AiStamp.parse(edit.ai) } : {}), rev: v.rev + 1, question: edit.question?.trim() || v.question, answer: edit.answer?.trim() || v.answer, rubric: edit.rubric?.map((p) => p.trim()) ?? v.rubric };
  appendJsonl(paths.variants(lib, v.card), VariantSchema.parse(next));
  return next;
}

/** For us, never shown to him (D66): pass rates (Good or Easy) on variants vs the original, over
 *  cards that have been remixed, counting original reviews from the first variant on. A variant
 *  rate well below the original's means the variants drift and the prompts need fixing. */
export function remixStats(lib: Library) {
  const byCard = new Map<string, Review[]>();
  for (const r of readReviews(lib)) byCard.set(r.card, [...(byCard.get(r.card) ?? []), r]);
  const v = { reviews: 0, passed: 0 }, o = { reviews: 0, passed: 0 };
  for (const rs of byCard.values()) {
    const first = rs.findIndex((r) => r.variant);
    if (first === -1) continue;
    for (const r of rs.slice(first)) {
      const g = r.variant ? v : o;
      g.reviews++;
      if (r.rating >= 3) g.passed++;
    }
  }
  const rate = (g: typeof v) => ({ reviews: g.reviews, pass_rate: g.reviews ? g.passed / g.reviews : null });
  return { variant: rate(v), original: rate(o) };
}
