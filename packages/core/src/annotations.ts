import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MARKS, hasMark, marksOf, markText, withMarks, withMarkText, type MarkField } from "./marks.ts";
import { z } from "zod";
import { appendJsonl, deviceLog, latestRevs, localStat, logFiles, readJsonl, readLog, revisionKey, sha256, waitingForHighlights, writeAtomic } from "./fsutil.ts";
import { isUlid, nowIso, ulid } from "./ids.ts";
import { AiStamp, findItem, itemFolders, readItemDir, sourceWaiting, type Item } from "./items.ts";
import { stringifyFrontmatter } from "./frontmatter.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";
import { anchor, locate, quoteSelector, wordAnchor, type Anchor } from "./anchoring.ts";

export const Intent = z.enum(["keep", "card", "question", "apply"]);
export type Intent = z.infer<typeof Intent>;

// deleted: a removed highlight. Hidden from reads, index, anchoring and drafting.
export const AnnotationStatus = z.enum(["open", "done", "deleted"]);
export type AnnotationStatus = z.infer<typeof AnnotationStatus>;

// A piece of his answer to a question (D75), in his words; `item` is the source he wrote it from
// (the link between a question and its sources), `quote` the passage he had selected there.
export const Contribution = z.object({ ts: z.string(), text: z.string().min(1), item: z.string().optional(), quote: z.string().optional() });
export type Contribution = z.infer<typeof Contribution>;

/** The mole's one line on how a use of a try went. Source lookup also validates
 *  these records, so resolve the AI stamp after both modules have loaded. */
export const TryLine = z.object({ text: z.string(), ai: z.lazy(() => AiStamp) });
export type TryLine = z.infer<typeof TryLine>;

export const AnnotationSchema = z.object({
  id: z.string(),
  rev: z.number().int().positive(),
  item: z.string(),
  ts: z.string(),
  intent: z.preprocess(fromResearch, Intent),
  // Absent on old single-intent rows. An explicit [] means a plain highlight with its other fields kept.
  marks: z.array(z.enum(MARKS)).optional(),
  questionText: z.string().optional(),
  plan: z.string().optional(),
  questionStatus: z.enum(["open", "done"]).optional(),
  tryStatus: z.enum(["open", "done"]).optional(),
  exact: z.string(),
  prefix: z.string(),
  suffix: z.string(),
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(),
  note: z.string().optional(),
  status: AnnotationStatus,
  answers: z.array(Contribution).optional(), // Question intent only (D75)
  card: z.boolean().optional(), // Question intent: "Answered + card", so enrich drafts a card from his answer
  reflection: z.string().optional(), // Apply intent (D127): how it went, written when he checked it off
  done_at: z.string().optional(), // Apply intent: when he checked it off (`ts` moves with every later edit)
  // Apply intent (D148): earlier rounds of the same try, oldest first. "Next time I'll…" closes a round
  // (his plan and how it went move here) and the try is open again with the new plan as its note.
  // D324: each round keeps the moment it was used in (`when`, so he can see whether he has tried it
  // somewhere new) and the mole's one line on how it went (`line`, AI: never a grade).
  uses: z.array(z.object({ ts: z.string(), plan: z.string().optional(), reflection: z.string().optional(), when: z.string().optional(), line: TryLine.optional() })).optional(),
  line: TryLine.optional(), // Apply intent: the mole's line on `reflection`, the round not yet closed
  // Apply intent, done: the plan its closing use was made under, where he has changed the plan since.
  used_under: z.object({ plan: z.string().optional(), when: z.string().optional() }).optional(),
  // Apply intent (D322): the plan's cue ("When…", the note is what he'll do then), what might get in the
  // way and what he'll do about it, and a ULID from when he last picked it as the one he is trying now (the latest wins).
  when: z.string().optional(),
  obstacle: z.string().optional(),
  picked: z.string().optional(),
  // A card or question he typed with nothing selected ("Card here"): `exact` is only the sentence where he
  // was; the note is what counts, and a card is drafted from it and the whole source, with quotes.
  point: z.boolean().optional(),
  // He opened Explain on it (D318): a term he didn't know. Enrich weighs it as one, never as a stray word.
  looked_up: z.boolean().optional(),
  // Marked by ear, with H while it played: only the last sentence or two until the AI widens it to the whole point
  // (ai/full-point.ts), which `widened` records. Gone once he moves an edge: then the passage is his.
  heard: z.boolean().optional(),
  widened: z.lazy(() => AiStamp).optional(),
});
export type Annotation = z.infer<typeof AnnotationSchema>;
export const validRevision = (row: Annotation) => AnnotationSchema.safeParse(row).success;

// D91: Research folded into Question (research starts from a question). Logs are append-only and
// shared across devices, so older "research" revisions are read as questions rather than rewritten.
function fromResearch(intent: unknown) {
  return intent === "research" ? "question" : intent;
}

/** A source's highlight log, read across devices (`annotations.jsonl` and `annotations.<device>.jsonl`). */
export const annotationsPath = (dir: string) => join(dir, "annotations.jsonl");
export { waitingForHighlights };

/** Whether a source's highlight log names a mark at all, read without parsing it: most sources hold no try. */
export const logNames = (dir: string, mark: MarkField | Intent) => logFiles(annotationsPath(dir)).some((f) => readFileSync(f, "utf8").includes(`"${mark}"`));

/** Every revision of every highlight in the source folder `dir`, deleted ones included. */
export function annotationRevs(dir: string): Annotation[] {
  return annotationRows(readLog<Annotation>(annotationsPath(dir)));
}

function annotationRows(records: Annotation[]) {
  const rows = records
    // Every line was written through the schema; one that no longer fits (a hand edit) is skipped, not fatal.
    .filter(validRevision)
    .map((a) => ({ ...a, intent: fromResearch(a.intent) as Intent }));
  // An older client strips unknown fields on every save. Carry them forward from the
  // most recent explicit marks, across device logs read in filename order. Only its
  // visible mark can have changed completion. Never rewrite a line on disk.
  const known = new Map(latestRevs(rows.filter((a) => a.marks)).map((a) => [a.id, a]));
  if (!known.size) return rows;
  const older = rows.filter((a) => !a.marks && a.rev >= (known.get(a.id)?.rev ?? Infinity));
  for (const a of older.sort((a, b) => a.rev - b.rev || a.ts.localeCompare(b.ts))) {
    const prior = known.get(a.id)!;
    const lifted = {
      ...a, marks: prior.marks, questionText: prior.questionText, plan: prior.plan,
      questionStatus: a.intent === "question" && a.status !== "deleted" ? a.status : prior.questionStatus,
      tryStatus: a.intent === "apply" && a.status !== "deleted" ? a.status : prior.tryStatus,
    };
    Object.assign(a, withMarks(lifted, [...marksOf(prior), ...marksOf(a)]));
    known.set(a.id, a);
  }
  return rows;
}

function checkOwner(item: Item, a: Annotation) {
  if (item.meta.id !== a.item) throw new Error("This highlight belongs to a different source. Check the document and its highlight files in Finder.");
}

function append(item: Item, a: Annotation) {
  checkOwner(item, a);
  // Read-only uses like statistics can still use local logs. Never write a
  // revision against a partial history, even to a different device's file.
  if (readdirSync(item.dir).some(waitingForHighlights)) throw new Error(sourceWaiting(item.dir));
  appendJsonl(deviceLog(annotationsPath(item.dir)), AnnotationSchema.parse(a));
}

// Latest rev of each live annotation (deleted ones omitted).
export function readAnnotations(item: Pick<Item, "dir">, latest = latestRevs(annotationRevs(item.dir))): Annotation[] {
  return latest.filter((a) => a.status !== "deleted").sort((a, b) => a.start - b.start);
}

export interface HighlightInput {
  exact: string;
  intent: Intent;
  note?: string;
  start?: number;
  looked_up?: boolean;
  heard?: boolean;
  /** A try he typed with no passage behind it (D322): the new highlight is a `point`, with its cue. */
  point?: boolean;
  when?: string;
}

// Locate the passage in the body (exact, then whitespace-insensitive; nearest
// to `start` when it occurs more than once) and append a new annotation. Selecting a passage that is
// already highlighted, exactly, gives back that highlight. Selecting past the edge of one highlight
// gives back that one, grown to cover both, instead of a second on top of it (Readwise Reader). A
// passage inside a bigger highlight (a snippet's whole text) is its own; over two, no note is merged away.
export function addHighlight(item: Item, input: HighlightInput, lib?: Library): Annotation {
  const span = locate(item.body, input.exact, input.start);
  if (!span) throw new Error(`text not found in item ${item.meta.id}: "${input.exact.slice(0, 60)}"`);
  // Where each passage stands now, as the page draws it: after an edit by hand its saved place can hold other words.
  const live = readAnnotations(item).filter((a) => !a.point).flatMap((a) => { const at = anchor(item.body, a); return at ? [{ a, start: at.start, end: at.end }] : []; });
  const same = live.find((l) => l.start === span.start && l.end === span.end);
  const edge = live.filter((l) => l.start < span.end && l.end > span.start && !(l.start <= span.start && l.end >= span.end));
  const over = same ?? (edge.length === 1 ? edge[0] : undefined);
  const existing = over?.a;
  if (existing) {
    // Reselecting with a plan or question adds to this one passage, even if it grew at the same time.
    const patch: AnnotationPatch = same ? {} : quoteSelector(item.body, Math.min(over!.start, span.start), Math.max(over!.end, span.end));
    if (!same && !input.heard) Object.assign(patch, his(existing));
    if (input.intent !== "keep" && !hasMark(existing, input.intent)) patch.marks = [...marksOf(existing), input.intent];
    if (input.looked_up && !existing.looked_up) patch.looked_up = true;
    if (input.note?.trim()) patch.note = input.note.trim();
    const field = input.intent === "card" ? "keep" : input.intent;
    if (!Object.keys(patch).length) return existing;
    checkOwner(item, existing);
    // The command holds the lock. A reselected passage is an edit, so
    // validate the same history as a command naming the highlight directly.
    if (lib) {
      const current = findAnnotation(lib, existing.id);
      if (current.item.dir !== item.dir || revisionKey(current.annotation) !== revisionKey(existing))
        throw new Error("This highlight changed. Reopen the source and try again.");
    }
    return reviseAnnotation(item, existing, patch, patch.note ? field : undefined);
  }
  const ann: Annotation = {
    id: ulid(),
    rev: 1,
    item: item.meta.id,
    ts: nowIso(),
    intent: input.intent,
    ...quoteSelector(item.body, span.start, span.end),
    note: input.note?.trim() || undefined,
    status: "open",
    ...(input.looked_up && { looked_up: true }),
    ...(input.heard && { heard: true }),
    ...(input.point && { point: true }),
    ...(input.when?.trim() && { when: input.when.trim() }),
  };
  append(item, ann);
  return ann;
}

/** The sentence of `body` around offset `at`: a "Card here" anchors to it (`point`), so it sits where he was. */
export function sentenceAt(body: string, at: number): { start: number; end: number } {
  const i = Math.max(0, Math.min(at, body.length - 1));
  // A full stop with a space after it, a closing quote or mark between them or not: the one in "3.5" or a link's address ends nothing.
  const ended = () => /[.!?]["'”’)\]*_]*$/.test(body.slice(Math.max(0, start - 8), start - 1));
  let start = i;
  while (start > 0 && body[start - 1] !== "\n" && !(body[start - 1] === " " && ended())) start--;
  const stop = /[.!?]["'”’)\]*_]*(?=\s|$)|\n/g;
  stop.lastIndex = i;
  const hit = stop.exec(body);
  const end = !hit ? body.length : hit[0] === "\n" ? hit.index : stop.lastIndex;
  // A transcript paragraph opens with its [mm:ss]; the anchor is the words, not the stamp.
  const lead = /^\[\d+(?::\d+){1,2}\]\s*/.exec(body.slice(start, end));
  if (lead) start += lead[0].length;
  return { start, end: Math.max(end, start + 1) };
}

/** "Card here" (or a question typed with nothing selected): his line, anchored at the sentence around `at`. */
export function addPoint(item: Item, input: { at: number; note: string; intent: "card" | "question" }): Annotation {
  const note = input.note.trim();
  if (!note) throw new Error("a card from a line needs the line (--note)");
  const span = sentenceAt(item.body, input.at);
  const ann: Annotation = {
    id: ulid(), rev: 1, item: item.meta.id, ts: nowIso(), intent: input.intent,
    ...quoteSelector(item.body, span.start, span.end),
    note, status: "open", point: true,
  };
  append(item, ann);
  return ann;
}

export function findAnnotation(lib: Library, ref: string): { item: Item; annotation: Annotation } {
  const key = ref.toUpperCase();
  const hits: { dir: string; annotation: Annotation }[] = [];
  const waiting: { dir: string; error: unknown }[] = [];
  for (const dir of itemFolders(lib)) {
    const busy = (error: unknown) => {
      // A partial ID could match any missing highlight. For a full ID,
      // check which document owns the downloading log after finding a hit.
      if (!isUlid(key) || (error as { code?: string })?.code !== "EBUSY") throw error;
      waiting.push({ dir, error });
    };
    let files;
    try { files = logFiles(annotationsPath(dir)); }
    catch (error) { busy(error); continue; }
    // Keep every readable device's revisions, even when another file
    // in the same folder is waiting or the document has changed owners.
    const records = files.flatMap(file => {
      try { return readJsonl<Annotation>(file, key.slice(0, 8)); }
      catch (error) { busy(error); return []; }
    });
    if (!records.length) continue;
    for (const a of latestRevs(annotationRows(records)))
      if (a.id === key || a.id.startsWith(key) || a.id.endsWith(key)) hits.push({ dir, annotation: a });
  }
  if (!hits.length && waiting.length) throw waiting[0]!.error;
  if (hits.length === 0) throw new Error(`no annotation matches "${ref}"`);
  const hit = hits[0]!;
  if (hits.some(h => h.annotation.id !== hit.annotation.id || h.annotation.item !== hit.annotation.item))
    throw new Error(`"${ref}" matches ${hits.length} annotations; use more of the id`);
  for (const { dir, error } of waiting) {
    if (!localStat(join(dir, "doc.md"))) throw error;
    const owner = readItemDir(dir).meta.id;
    if (!isUlid(owner) || owner === hit.annotation.item) throw error;
  }
  // Finder can leave a different source's ID on the folder. Only this log's own document can own it.
  if (hits.length === 1 && existsSync(join(hit.dir, "doc.md"))) checkOwner(readItemDir(hit.dir), hit.annotation);
  // A copied log repeats the same ID. Only the selected document's own
  // history can supply the revision to edit, including after a rename.
  const item = findItem(lib, hit.annotation.item, { logDirs: new Set(hits.map(h => h.dir)) });
  const own = hits.find(h => h.dir === item.dir);
  // A recovered file can make both copies readable. Never append to a
  // stale revision, or choose between independent edits at the same revision.
  if (!own || hits.some(({ annotation: a }) => a.rev > own.annotation.rev
    || (a.rev === own.annotation.rev && a !== own.annotation && revisionKey(a) !== revisionKey(own.annotation))))
    throw new Error("This highlight is in a copy of the source. Check the two folders in Finder.");
  checkOwner(item, own.annotation);
  return { item, annotation: own.annotation };
}

export function onlyQuestion(a: Annotation): boolean {
  return marksOf(a).length === 1 && hasMark(a, "question") && !markText(a, "keep");
}

/** A snippet that only carries a question (typed on a skill page, or captured with Question intent) or
 *  a try he typed in the Forge (D322): nothing to read, so it lives under Questions or in the Forge
 *  and stays out of the source lists, also once it is deleted (else it would turn up under To read). */
export function isQuestionOnly(item: Item, latest?: Annotation[]): boolean {
  if (item.meta.type !== "snippet") return false;
  const all = latest ?? latestRevs(annotationRevs(item.dir));
  return all.length > 0 && all.every((a) => onlyQuestion(a) || (a.point && marksOf(a).length === 1 && hasMark(a, "apply") && !markText(a, "keep")));
}

export type AnnotationPatch = Partial<Pick<Annotation, "marks" | "note" | "questionText" | "questionStatus" | "plan" | "tryStatus" | "intent" | "status" | "exact" | "prefix" | "suffix" | "start" | "end" | "answers" | "card" | "reflection" | "uses" | "looked_up" | "when" | "obstacle" | "picked" | "heard" | "widened" | "done_at" | "line" | "used_under">>;

// Edits never rewrite history: they append the same id with rev + 1. The AI widening one keeps his time: it is no new
// work of his, so a source he is reading stays rested (`pendingHighlights`).
export function reviseAnnotation(item: Item, current: Annotation, patch: AnnotationPatch, field?: MarkField): Annotation {
  // A list acts on one live mark, never on the whole passage it saw earlier.
  // Only a typed entry with no other mark or note has nothing left to keep.
  if (patch.status && (field === "question" || field === "apply")) {
    if (current.status === "deleted" || !hasMark(current, field)) throw new Error("This entry was removed. Reopen the list to see the latest changes.");
    if (patch.status === "deleted") {
      const typed = current.point || (field === "question" && item.meta.type === "snippet" && current.exact === item.body.trim());
      const remaining = marksOf(current).filter((m) => m !== field);
      if (!typed || remaining.length || markText(current, "keep")) patch = { ...patch, status: undefined, marks: remaining };
    }
  }
  const { intent, marks, status, ...rest } = patch;
  let updated = { ...current, ...patch };
  // Keep the old shape for a single-intent writer. Snapshot completion before a deletion
  // so even undoing a delete that formerly had only one status can restore it.
  const separate = "questionText" in patch || "questionStatus" in patch || "plan" in patch || "tryStatus" in patch;
  if (current.marks || marks || field || separate || (intent && intent !== current.intent) || (status === "deleted" && current.status === "done")) {
    const selected = marks ?? (intent ? (intent === "keep" ? [] : [intent]) : marksOf(current));
    let a = withMarks(current, selected);
    if ("note" in patch) {
      const target = field ?? (!marks && (intent === "question" || intent === "apply") ? intent : "keep");
      a = withMarkText(a, target, patch.note ?? "");
      delete rest.note;
    }
    if (status) {
      const target = field ?? a.intent;
      if (status === "deleted" || a.status === "deleted") a.status = status;
      else if (target === "question") a.questionStatus = status;
      else if (target === "apply") a.tryStatus = status;
    }
    updated = withMarks({ ...a, ...rest }, selected);
  }
  const next = AnnotationSchema.parse({ ...updated, rev: current.rev + 1, ts: patch.widened ? current.ts : nowIso() });
  append(item, next);
  return next;
}

/** A passage whose edges he chose himself is never widened after. */
const his = (a: Annotation): AnnotationPatch => (a.heard && !a.widened ? { heard: undefined } : {});

/** A highlight's passage moved (its edges dragged): `exact` located nearest `start`, as a new highlight is. */
export function highlightMove(item: Item, current: Annotation, exact: string, start?: number): AnnotationPatch | undefined {
  if (current.point) throw new Error("a card typed with nothing selected has no passage to move");
  const span = locate(item.body, exact, start);
  if (!span) throw new Error(`text not found in item ${item.meta.id}: "${exact.slice(0, 60)}"`);
  if (span.start === current.start && span.end === current.end) return;
  return { ...quoteSelector(item.body, span.start, span.end), ...his(current) };
}

export interface AnchoredAnnotation extends Annotation {
  anchor: Anchor | null;
}

// Re-anchor every annotation against the current body. Cheap when the body
// hash is unchanged (position check succeeds).
export function anchorAnnotations(item: Item, byWords?: ReturnType<typeof wordAnchor>): AnchoredAnnotation[] {
  return readAnnotations(item).map((a) => ({ ...a, anchor: anchor(item.body, a, byWords) }));
}

export interface ReanchorReport {
  item: string;
  hashChanged: boolean;
  moved: { id: string; method: Anchor["method"] }[];
  orphaned: string[];
}

// After doc.md body edits: re-anchor annotations, append a new rev for each
// one that moved (fresh quote + position selectors), and record the new
// body hash. Orphans are kept untouched and reported.
export async function reanchorItem(lib: Library, item: Item): Promise<ReanchorReport> {
  // From the source as it is under the lock: an edit or another repair that finished while this waited is kept.
  return withLock(paths.lock(lib), () => {
    const now = readItemDir(item.dir);
    const report = reanchorAnnotations(now);
    if (report.hashChanged) writeAtomic(now.docPath, stringifyFrontmatter({ ...now.meta, text_sha256: sha256(now.body) }, now.body));
    return report;
  });
}

/** The annotation part of reanchoring, for a source rewrite already holding the library lock.
 * The caller records the new body hash with its metadata before releasing that lock. `was` is the text it replaced. */
export function reanchorAnnotations(item: Item, was = ""): ReanchorReport {
  const report: ReanchorReport = { item: item.meta.id, hashChanged: sha256(item.body) !== item.meta.text_sha256, moved: [], orphaned: [] };
  if (!report.hashChanged) return report;
  for (const a of anchorAnnotations(item, wordAnchor(item.body, was))) {
    if (!a.anchor) report.orphaned.push(a.id);
    else {
      const { anchor: found, ...current } = a;
      const sel = quoteSelector(item.body, found.start, found.end);
      // Placed by anything but its quote and context where they were, it takes the text around it now, so the
      // next read finds it at once and a later reimport compares against this text (review of #443).
      if (found.method !== "position" || sel.prefix !== a.prefix || sel.suffix !== a.suffix) reviseAnnotation(item, current, sel);
      if (found.method !== "position") report.moved.push({ id: a.id, method: found.method });
    }
  }
  return report;
}
