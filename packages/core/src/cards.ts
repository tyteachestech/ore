import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import { parseFrontmatter, stringifyFrontmatter } from "./frontmatter.ts";
import { fileStamp, localMarkdownNames, localStat, requireLocal, visible, writeAtomic } from "./fsutil.ts";
import { isUlid, nowIso, ulid } from "./ids.ts";
import { AiStamp, Evidence, readable } from "./items.ts";
import { paths, type Library } from "./library.ts";
import { readReviews } from "./reviews.ts";

export const CardKind = z.enum(["card", "prompt"]);
export const ContentType = z.enum(["definition", "concept", "procedure", "fact"]);
export const CardState = z.enum(["draft", "live", "retired"]);
export type CardKind = z.infer<typeof CardKind>;
export type ContentType = z.infer<typeof ContentType>;
export type CardState = z.infer<typeof CardState>;

export const CardMetaSchema = z.object({
  id: z.string(),
  kind: CardKind,
  item: z.string(),
  annotation: z.string().optional(),
  // D118: the other highlights a card was planned from, when one idea spans several (the first is `annotation`).
  also: z.array(z.string()).optional(),
  from: z.enum(["notes", "prequestion", "tutor"]).optional(), // drafted from My notes (D19 credit), from a prequestion after the finish (D19), or kept from a tutor reply (D128)
  prequestion: z.number().int().positive().optional(), // with from: prequestion, its number (1-based)
  skills: z.array(z.string()).default([]),
  topics: z.array(z.string()).default([]),
  content_type: ContentType,
  state: CardState,
  created: z.string(),
  ai: AiStamp.optional(),
  // A card from a line he typed ("Card here"): the passages of the source that answer it, found in the text.
  evidence: z.array(Evidence).optional(),
  // D166: a card from a figure: the image as its source's doc.md names it, and the box hidden in review, as
  // fractions of the image's width and height (x, y, w, h), so it fits the figure at any size.
  figure: z.object({ src: z.string().min(1), box: z.tuple([z.number(), z.number(), z.number(), z.number()]) }).optional(),
  // D200: a card from a table's cell: the row and column that meet there, kept apart from the question, which
  // he may reword, so the cell still knows it has an exercise (real-use round 18: reworded, it made a second).
  // `value`: what the cell said, so two tables that share a row and a column name are two cells (real-use round 20).
  cell: z.object({ row: z.string().min(1), column: z.string().min(1), value: z.string().optional() }).optional(),
});
export type CardMeta = z.infer<typeof CardMetaSchema>;

export interface CardContent {
  question: string;
  answer: string;
  rubric: string[];
}

export interface Card extends CardContent {
  meta: CardMeta;
  path: string;
}

// Body: question, a line `---`, answer; prompts add `## Rubric` with bullets.
export function parseCardBody(body: string): CardContent {
  const lines = body.split("\n");
  const sep = lines.findIndex((l) => l.trim() === "---");
  if (sep === -1) throw new Error("card body needs a `---` line between question and answer");
  const question = lines.slice(0, sep).join("\n").trim();
  const rest = lines.slice(sep + 1);
  const rub = rest.findIndex((l) => /^##\s+Rubric\s*$/i.test(l.trim()));
  const answer = (rub === -1 ? rest : rest.slice(0, rub)).join("\n").trim();
  const rubric = rub === -1 ? [] : rest.slice(rub + 1).filter((l) => /^\s*[-*]\s+/.test(l)).map((l) => l.replace(/^\s*[-*]\s+/, "").trim());
  if (!question) throw new Error("card question is empty");
  if (!answer) throw new Error("card answer is empty");
  return { question: hideBlanks(question), answer, rubric };
}

/** Why this text would not read back as the same card, or null: a blank question or answer can't be read,
 *  a `---` line in the question ends it, and a `## Rubric` line in the answer starts the rubric. */
export function cardTextProblem(c: { question: string; answer: string }): string | null {
  if (!c.question.trim()) return "An exercise needs a question.";
  if (!c.answer.trim()) return "An exercise needs an answer.";
  if (c.question.split("\n").some((l) => l.trim() === "---")) return "An exercise’s question can’t have a line of just “---”: that line is where the answer starts. Use *** for a rule instead.";
  if (c.answer.split("\n").some((l) => /^##\s+Rubric\s*$/i.test(l.trim()))) return "An exercise’s answer can’t have a “## Rubric” line: that heading is where the rubric starts. Name the heading something else.";
  return null;
}

/** What a fill in the blank's question shows where its word is hidden (D182). */
export const BLANK = "____";
const CLOZE = /\{\{c\d+::[^}]*\}\}/g;
/** A blank written the Anki way, `{{c1::word}}`, would show its own answer in review: it is kept and read as `____`. */
export const hideBlanks = (question: string) => question.replace(CLOZE, BLANK);
const blanks = (question: string) => hideBlanks(question).match(/_{4,}/g)?.length ?? 0;
export const hasBlank = (question: string) => blanks(question) > 0;

/** Why a drafted fill in the blank breaks its rules (D182), or null: a blank is for one exact thing, in a
 *  statement, and helps only what it hides, so a reason or a mechanism is asked as a question. */
export function blankProblem(c: { kind: CardKind; question: string; answer: string }): string | null {
  const n = blanks(c.question);
  if (!n) return null;
  if (n > 1) return "A fill in the blank has one blank: hide the single word that carries the meaning, or ask it as a question.";
  if (c.kind !== "card") return "Only a Fact exercise (kind \"card\") may have a blank: ask a why or a how as a question.";
  if (c.question.trim().endsWith("?")) return "A fill in the blank is a complete statement with one ____, never a blank plus a question: ask the question without a blank instead.";
  if (c.answer.trim().split(/\s+/).length > 5) return "A blank hides a term, a number, a name or a piece of syntax, and the answer is exactly what it hides: ask a reason, a mechanism or steps as a question.";
  return null;
}

export function renderCardBody(c: CardContent): string {
  const problem = cardTextProblem(c);
  if (problem) throw new Error(problem);
  const rubric = c.rubric.length ? `\n## Rubric\n${c.rubric.map((b) => `- ${b}`).join("\n")}\n` : "";
  return `${hideBlanks(c.question.trim())}\n---\n${c.answer.trim()}\n${rubric}`;
}

export function readCardFile(path: string): Card {
  return parseCardFile(path, readFileSync(path, "utf8"));
}

function parseCardFile(path: string, text: string): Card {
  const { data, body } = parseFrontmatter(text);
  const parsed = CardMetaSchema.safeParse(data);
  if (!parsed.success) throw new Error(`${path}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  return { meta: parsed.data, path, ...parseCardBody(body) };
}

export function cardFiles(lib: Library): string[] {
  const dir = paths.cards(lib);
  requireLocal(dir);
  if (!existsSync(dir)) return [];
  return visible(dir).filter((f) => f.endsWith(".md")).sort().map((f) => join(dir, f));
}

/** Every card, once per id: a copy iCloud or Finder made ("<id> 2.md") is left out for the file named
 *  by the id; `ore doctor` names the copy. With `item`, only that source's exercises are read after syncing
 *  their disposable membership cache (file metadata is still checked so hand edits are noticed).
 *  Only a read-only list can substitute a copy when the original is busy. */
export function listCards(lib: Library, item?: string, { readOnly = false } = {}): Card[] {
  if (item !== undefined) return sourceCards(lib, item, readOnly);
  return uniqueCards(readable(cardFiles(lib), readCardFile));
}

/** Unlike a list, deleting a skill must not skip even one unreadable exercise. */
export function cardsForChange(lib: Library): Card[] {
  const dir = paths.cards(lib);
  return uniqueCards(localMarkdownNames(dir).map((name) => readCardFile(join(dir, name))));
}

type CardFile = { path: string; meta: { id: string } };
const preferredCardFile = (c: CardFile) => basename(c.path) === `${c.meta.id}.md`;

/** Lists skip unreadable exercises. Only the preferred file can clear its id
 *  straight away. Otherwise a renamed file might still be waiting behind a
 *  readable copy, and only its contents can distinguish that from a deletion. */
export function checkReceiptExercises(lib: Library, ids: Iterable<string>, exercises: Card[]) {
  const missing = new Set(ids);
  for (const c of exercises) if (missing.has(c.meta.id) && preferredCardFile(c)) missing.delete(c.meta.id);
  if (!missing.size) return;
  const dir = paths.cards(lib);
  const candidates = localMarkdownNames(dir, (name) => {
    const id = name.slice(0, -3).toUpperCase();
    return !isUlid(id) || missing.has(id);
  });
  for (const name of candidates) readCardFile(join(dir, name));
}

function uniqueCards<T extends CardFile>(cards: T[]): T[] {
  const own = new Set(cards.filter(preferredCardFile).map((c) => c.meta.id));
  const seen = new Set<string>();
  return cards.filter((c) => {
    if (seen.has(c.meta.id) || (own.has(c.meta.id) && !preferredCardFile(c))) return false;
    seen.add(c.meta.id);
    return true;
  });
}

// A separate, disposable membership index: the search index deliberately omits renamed card files,
// while listCards has always read them. Keep the same ordering and duplicate winner as that reader.
const Membership = z.object({
  version: z.literal(1),
  files: z.array(z.object({ path: z.string(), mtime: z.number(), ctime: z.number().optional(), size: z.number(), stamp: z.string(),
    meta: z.object({ id: z.string(), item: z.string() }).nullable() })),
});
type MembershipFile = z.infer<typeof Membership>["files"][number];

function sourceCards(lib: Library, item: string, readOnly: boolean): Card[] {
  const cache = join(lib.root, ".index", "cards-by-source.json");
  let previous: MembershipFile[] = [];
  try { previous = Membership.parse(JSON.parse(readFileSync(cache, "utf8"))).files; } catch { /* rebuild */ }
  const known = new Map(previous.map((f) => [f.path, f]));
  const parsed = new Map<string, Card>();
  const names = cardFiles(lib);
  const files = readable(names, (path): MembershipFile => {
    const stat = statSync(path);
    const stamp = fileStamp(stat);
    const had = known.get(path);
    if (had?.meta && had.stamp === stamp) return had;
    const card = readable([path], readCardFile)[0];
    if (card) parsed.set(path, card);
    return { path, mtime: stat.mtimeMs, ctime: stat.ctimeMs, size: stat.size, stamp, meta: card ? { id: card.meta.id, item: card.meta.item } : null };
  });
  if (JSON.stringify(files) !== JSON.stringify(previous)) {
    // Cache failures never prevent reading canonical files. A later call simply rebuilds it.
    try { writeAtomic(cache, JSON.stringify({ version: 1, files })); } catch { /* disposable */ }
  }
  const knownCards = files.filter((f): f is MembershipFile & { meta: NonNullable<MembershipFile["meta"]> } => f.meta !== null);
  const members = uniqueCards(knownCards);
  // Only the full list can pick the readable winner across sources when a cached original is busy.
  if (readOnly && (members.length !== knownCards.length || files.length !== names.length))
    return listCards(lib).filter(c => c.meta.item === item);
  const mine = members.filter(f => f.meta.item === item);
  // A cold read can miss the original altogether. A change must never go to its substitute.
  if (!readOnly) for (const f of mine) {
    if (preferredCardFile(f) || !isUlid(f.meta.id)) continue;
    const original = paths.card(lib, f.meta.id);
    const there = localStat(original);
    // On a Mac the original also answers to its name in lower case: then it is the file just read.
    const read = (path: string) => path === original || (path.toLowerCase() === original.toLowerCase() && statSync(path).ino === there?.ino);
    if (!there || knownCards.some(c => read(c.path))) continue;
    // Damaged only if its words are here and don't read as an exercise: a file busy a moment ago is worth another try.
    let text = "", damaged = false;
    try {
      requireLocal(original);
      text = readFileSync(original, "utf8");
    } catch { /* still busy */ }
    try { if (text.trim()) parseCardFile(original, text); } catch { damaged = true; }
    throw new Error(damaged ? `The exercise file cards/${basename(original)} is damaged. Mend it and try again.` : `The original exercise ${f.meta.id} could not be read. Try again in a moment.`);
  }
  return readable(mine.map(f => f.path), (path) => parsed.get(path) ?? readCardFile(path));
}

export function findCard(lib: Library, ref: string): Card {
  const key = ref.toUpperCase();
  const exact = paths.card(lib, key);
  const hits = existsSync(exact) ? [exact] : cardFiles(lib).filter((p) => {
    const id = p.slice(-29, -3);
    return id.startsWith(key) || id.endsWith(key);
  });
  if (hits.length === 0) throw new Error(`no card matches "${ref}"`);
  if (hits.length > 1) throw new Error(`"${ref}" matches ${hits.length} cards; use more of the id`);
  // A short reference identifies the file. Its full ID must still match the
  // exercise inside before a caller can change it or any of its variants.
  const card = readCardFile(hits[0]!);
  if (!preferredCardFile(card)) throw new Error(`The file for "${ref}" contains a different exercise. Check the ID in ${basename(card.path)}.`);
  return card;
}

export interface NewCard extends CardContent {
  kind: CardKind;
  item: string;
  annotation?: string;
  also?: string[];
  from?: "notes" | "prequestion" | "tutor";
  prequestion?: number;
  skills: string[];
  topics: string[];
  content_type: ContentType;
  ai?: AiStamp;
  evidence?: Evidence[];
  figure?: CardMeta["figure"];
  cell?: CardMeta["cell"];
}

// Caller holds the library lock when writing several files together.
export function writeNewCard(lib: Library, c: NewCard): Card {
  requireLocal(paths.cards(lib));
  const meta: CardMeta = {
    id: ulid(),
    kind: c.kind,
    item: c.item,
    annotation: c.annotation,
    also: c.also?.length ? c.also : undefined,
    from: c.from,
    prequestion: c.prequestion,
    skills: c.skills,
    topics: c.topics,
    content_type: c.content_type,
    state: "draft",
    created: nowIso(),
    ai: c.ai,
    evidence: c.evidence?.length ? c.evidence : undefined,
    figure: c.figure,
    cell: c.cell,
  };
  const path = paths.card(lib, meta.id);
  const content = { question: hideBlanks(c.question), answer: c.answer, rubric: c.rubric };
  writeAtomic(path, stringifyFrontmatter(meta, renderCardBody(content)));
  return { meta, path, ...content };
}

// Rewrites only the frontmatter. Return the original bytes for a filing that may need to roll back.
export function writeCardMeta(card: Card, meta: CardMeta): string {
  const text = readFileSync(card.path, "utf8");
  const { body } = parseFrontmatter(text);
  writeAtomic(card.path, stringifyFrontmatter(CardMetaSchema.parse(meta), body));
  return text;
}

/** Why these key points can't be an Explain card's rubric (D59: the grader marks one per point), or null.
 *  Each is one line of the card's "## Rubric" list; a Fact card has none. */
export function rubricProblem(kind: Card["meta"]["kind"], rubric: string[]): string | null {
  if (kind === "card") return rubric.length ? "A Fact exercise has no key points." : null;
  if (!rubric.length) return "An Explain exercise needs at least one key point: they are what its answer is marked against.";
  if (rubric.some((p) => !p.trim())) return "A key point can’t be empty.";
  if (rubric.some((p) => /[\r\n]/.test(p.trim()))) return "Each key point is one line.";
  return null;
}

// Edit a card's question, answer or key points in place (D59: a new draft is finished in review);
// what isn't given and the frontmatter are kept. The caller holds the library lock.
export type CardEdit = { question?: string; answer?: string; rubric?: string[]; ai?: AiStamp | null };

export function writeCardContent(card: Card, edit: CardEdit): Card {
  const rubric = edit.rubric?.map((p) => p.trim()) ?? card.rubric;
  if (edit.rubric) {
    const problem = rubricProblem(card.meta.kind, edit.rubric);
    if (problem) throw new Error(problem);
  }
  const content = { question: edit.question?.trim() || card.question, answer: edit.answer?.trim() || card.answer, rubric };
  // An omitted stamp preserves old data; null restores an unstamped original on Undo.
  const meta = { ...card.meta };
  if (edit.ai !== undefined) {
    if (edit.ai === null) delete meta.ai;
    else meta.ai = AiStamp.parse(edit.ai);
  }
  writeAtomic(card.path, stringifyFrontmatter(meta, renderCardBody(content)));
  return readCardFile(card.path);
}

/** Each card's state as review sees it: a draft is live once it has a review (its finishing step, D20),
 *  which lives in the review log rather than the card file. Reads the log once for many cards. */
export function cardStates(lib: Library): (c: Card) => CardState {
  const reviewed = new Set(readReviews(lib).map((r) => r.card));
  return (c) => (c.meta.state === "draft" && reviewed.has(c.meta.id) ? "live" : c.meta.state);
}
