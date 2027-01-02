import { asked } from "./asked.ts";
import { marksOf, visibleWords } from "./marks.ts";
import { tryWithLock } from "./lock.ts";
import { bumpGeneration, forgetListing, LISTING, realRoot } from "./index-meta.ts";
import { skillFolders, skillIdOf } from "./skill-path.ts";
import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { annotationsPath, readAnnotations } from "./annotations.ts";
import { errorLine, fileStamp, logFiles, requireLocal, REVIEW_LOG, visible } from "./fsutil.ts";
import { ulid } from "./ids.ts";
import { readCardFile } from "./cards.ts";
import { parseFrontmatter } from "./frontmatter.ts";
import { ID_END, itemFolders, readItemDir, sourceWaiting } from "./items.ts";
import { paths, type Library } from "./library.ts";
import { diagramPath, parseScene, sceneOutline } from "./diagrams.ts";
import { readReviews, reviewHistory, reviewLogFiles, type FsrsState, type Review } from "./reviews.ts";
import { loadParams, replay } from "./scheduler.ts";
import { desiredRetention, loadSkills, type Priority } from "./skills.ts";
import { plainDigits } from "./small-digits.ts";

// .index/library.sqlite is a disposable cache of the files: FTS5 search plus
// card states replayed from the review log. Every open syncs it by comparing
// each file's stamp, including each log in a group, so same-size edits are picked up.
const SCHEMA_VERSION = "16"; // 16: no addresses of pictures in fts.body; 15: fts.chars holds B₁₂ as B12 too; 14: one sources table for the lists and the queue (the catalog table and items gone); 13: hide unsaved Feed previews; 12: paths relative to the library; 11: per-file stamps; 10: fts.chars keeps runs apart; 9: items.priority, the importance he set on a source; 5: card_state.sig, so a new review replays only its own card; 6: rebuilt once to drop doubled search rows; 7: again, for rows from copied folders; 8: fts.chars, words inside Chinese, Japanese and Thai

const SCHEMA = `
create table meta(key text primary key, value text);
create table files(path text primary key, kind text, stamp text);
create table sources(path text primary key, id text, indexed integer not null default 0, title text, type text, status text, skills text, topics text, finished_at text, enriched_at text, archived integer, priority text, preview integer, stamp text, row text);
create index sources_id on sources(id);
create table cards(id text primary key, path text, kind text, state text, item text, annotation text, from_notes integer, content_type text, skills text, topics text, question text, created text);
create table card_state(id text primary key, retention real, fsrs text, due text, reps integer, sig text);
create virtual table fts using fts5(kind unindexed, ref unindexed, item unindexed, title, body, chars);
`;

type FileKind = "doc" | "ann" | "notes" | "skill-notes" | "card" | "topic" | "review" | "config";
interface FileStat { path: string; kind: FileKind; stamp: string }

// Older indexes could mark a review log current while still using a schedule
// from before an offset or tie changed. Refresh just those logs once on upgrade.
const reviewStamp = (s: Parameters<typeof fileStamp>[0]) => "2|" + fileStamp(s);

/** The source folders the index reads, each with its source's id: one folder per id, as `listItems` lists
 *  them. A folder named as Ore names it (`<slug>-<id>`) is the one; a folder renamed in Finder, whose name
 *  no longer ends in its id, is read for the id its doc.md names, and counts unless a folder ending in that
 *  id is there (then it is a Finder or iCloud copy, "… 2", which would show every hit twice). `ore doctor`
 *  names both. */
function sourceDirs(lib: Library, blocked: (error: unknown, dir: string) => void): Map<string, string> {
  const dirs = new Map<string, string>();
  const renamed: string[] = [];
  for (const dir of itemFolders(lib, blocked)) {
    if (ID_END.test(dir)) dirs.set(dir, dir.slice(-26));
    else if (existsSync(join(dir, "doc.md"))) renamed.push(dir);
    else if (existsSync(join(dir, ".doc.md.icloud"))) blocked(sourceWaiting(dir), dir);
  }
  const named = new Set(dirs.values());
  for (const dir of renamed.sort()) {
    let id: string;
    try {
      id = readItemDir(dir).meta.id;
    } catch (e) {
      if ((e as { code?: string } | null)?.code) blocked(e, dir);
      continue;
    }
    if (!named.has(id)) (named.add(id), dirs.set(dir, id));
  }
  return dirs;
}

/** A note as search reads it: its words, then the words in each diagram it links (a label he wrote in a drawing
 *  is his note too; real-use round 4). A drawing that can't be read adds nothing. */
function noteBody(path: string): string {
  const text = readFileSync(path, "utf8");
  const drawn = [...new Set([...text.matchAll(/\]\(diagrams\/([^)\s]+)\.excalidraw\)/g)].map((m) => m[1]!))].map((name) => {
    try {
      return sceneOutline(parseScene(readFileSync(diagramPath(dirname(path), name), "utf8")));
    } catch {
      return "";
    }
  });
  return [text, ...drawn.filter(Boolean)].join("\n");
}

type Scope = "all" | "review";

function scan(lib: Library, errors: SyncReport["errors"], scope: Scope): { dirs: Map<string, string>; files: FileStat[] } {
  // Busy sources, drawings and topics can wait for the next scan. Never apply
  // this to reviews or exercises: the queue needs their complete history.
  const blocked = (error: unknown, dir: string) => errors.push({ path: relative(lib.root, dir), error: errorLine(error) });
  const dirs = sourceDirs(lib, blocked);
  const searchFiles = (dir: string) => {
    try { return visible(dir); }
    catch (e) {
      if ((e as { code?: string } | null)?.code !== "EBUSY") throw e;
      blocked(e, dir);
      return [];
    }
  };
  const out: FileStat[] = [];
  const add = (path: string, kind: FileKind) => {
    // Files can disappear after listing, including any of thousands of exercises.
    // Ask once for both presence and the current stamp.
    const s = statSync(path, { throwIfNoEntry: false });
    if (kind === "doc") {
      if (!s && existsSync(join(dirname(path), ".doc.md.icloud"))) return blocked(sourceWaiting(dirname(path)), path);
      if (s && "unavailable" in s && s.unavailable) return blocked(s.unavailable, path);
    }
    if (s) out.push({ path, kind, stamp: kind === "review" ? reviewStamp(s) : fileStamp(s) });
  };
  const together = (files: string[]) => files.length === 1 ? fileStamp(statSync(files[0]!))
    : JSON.stringify(files.map((name) => [basename(name), fileStamp(statSync(name))]));
  /** A note with its drawings: one entry, which changes when a drawing does (as a highlight log's device files). */
  const addNote = (path: string, kind: FileKind) => {
    if (!existsSync(path)) return;
    const files = [path, ...searchFiles(join(dirname(path), "diagrams")).filter((f) => f.endsWith(".excalidraw")).map((f) => join(dirname(path), "diagrams", f))];
    out.push({ path, kind, stamp: together(files) });
  };
  for (const dir of dirs.keys()) {
    const doc = join(dir, "doc.md");
    try { add(doc, "doc"); }
    catch (e) {
      if (!(e as { code?: string } | null)?.code) throw e;
      blocked(e, doc);
    }
    // Today and the queue need source priority, never the notes or passages indexed for search.
    if (scope === "review") continue;
    // One entry for a source's highlight log however many device files it spans (they are indexed together).
    const logs = logFiles(annotationsPath(dir), searchFiles(dir));
    if (logs.length) out.push({ path: annotationsPath(dir), kind: "ann", stamp: together(logs) });
    addNote(join(dir, "notes.md"), "notes");
  }
  if (scope === "all") {
    // A removed skill's notes stay on disk for recovery, but out of search: they can't be opened.
    const skills = new Set(loadSkills(lib).skills.map((s) => s.id));
    for (const f of skillFolders(lib).filter((f) => skills.has(f.id))) addNote(join(f.dir, "notes.md"), "skill-notes");
  }
  const cards = paths.cards(lib);
  requireLocal(cards);
  if (existsSync(cards)) for (const f of readdirSync(cards).sort()) {
    if (/^\.[0-9A-HJKMNP-TV-Z]{26}\.md\.icloud$/.test(f))
      throw new Error(`An exercise is in iCloud. Download “${f.slice(1, -7)}” in Finder, then try again.`);
    if (/^[0-9A-HJKMNP-TV-Z]{26}\.md$/.test(f)) add(join(cards, f), "card");
  }
  if (scope === "all") {
    for (const f of searchFiles(paths.topics(lib))) if (f.endsWith(".md")) add(join(paths.topics(lib), f), "topic");
  }
  for (const f of visible(paths.reviews(lib))) if (REVIEW_LOG.test(f)) add(join(paths.reviews(lib), f), "review");
  add(paths.skills(lib), "config");
  add(paths.fsrsParams(lib), "config");
  return { dirs, files: out };
}

export interface CardRow {
  id: string;
  path: string;
  kind: "card" | "prompt";
  state: "draft" | "live" | "retired";
  item: string;
  annotation: string | null;
  from_notes: boolean;
  content_type: "definition" | "concept" | "procedure" | "fact";
  skills: string[];
  topics: string[];
  question: string;
  created: string;
  retention: number;
  fsrs: FsrsState | null;
}

export interface ItemRow {
  id: string;
  path: string;
  title: string;
  type: string;
  status: string;
  skills: string[];
  topics: string[];
  finished_at: string | null;
  enriched_at: string | null;
  /** The importance he set on it himself (P1–P3), over its skills'. */
  priority: Priority | null;
}

/** The text around a word found in `chars`, marked as the index marks its own hits (its snippet would be of the spaced letters). */
function around(body: string, word: string): string | undefined {
  const at = body.indexOf(word);
  if (at < 0) return undefined;
  const from = Math.max(0, at - 30);
  const to = Math.min(body.length, at + word.length + 30);
  return `${from ? "…" : ""}${body.slice(from, at)}[${word}]${body.slice(at + word.length, to)}${to < body.length ? "…" : ""}`.replace(SPACES, oneSpace);
}

/** Runs of space as one, a line break kept as one: a mark that opens a line ("## ") is Markdown only there, and the app
 *  takes it out of what it shows. FTS5's own snippets keep the breaks too. */
const SPACES = /\s+/g;
const oneSpace = (gap: string) => (gap.includes("\n") ? "\n" : " ");

/** Longer than this, a row's snippet is cut here instead of by FTS5, whose snippet() reads the whole row around every
 *  match: ⌘K took 31 s over a 6 MB book and 0.6 s over a 6-hour transcript (F926). */
const LONG_ROW = 100_000;

/** About twelve words around the place in `body` where the most of `terms` stand together, a whole word before the start
 *  of a longer one ("foot feet" is not [footsteps]), and the first such place. Each word that starts with one is in [ ], as
 *  snippet(fts, -1, '[', ']', '…', 12) gives them. A term ending in + or # ("c++") is that whole word, as the search
 *  keeps it; accents and case don't count, as FTS5's unicode61 has them. */
export function snippetIn(body: string, terms: string[]): string {
  terms = [...terms].sort((a, b) => b.length - a.length); // "theory" is the longer one's, not "the"'s
  const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const W = "[\\p{L}\\p{M}\\p{N}_]";
  const spelt = (t: string) => esc(fold(t)).replace(/[-\u2010\u2011]/g, "[^\\p{L}\\p{N}_]+");
  const alt = terms.map((t) => (/[+#]$/.test(t) ? `(${spelt(t)}(?![+#]))` : `(${spelt(t)}${W}*)`)).join("|");
  const word = new RegExp(`(?<!${W})(?:${alt})`, "giu");
  // Matched in the text folded letter for letter (é to e, the same length), so a place there is a place in the text.
  const folded = fold(body);
  // The words within 60 characters: about what the line below shows after its first.
  let near: { at: number; term: number; worth: number }[] = [];
  let start = -1, best = 0;
  for (const x of folded.matchAll(word)) {
    const term = x.findIndex((g, i) => i > 0 && g !== undefined) - 1;
    near = [...near.filter((n) => x.index - n.at < 60), { at: x.index, term, worth: x[0].length === terms[term]!.length ? 2 : 1 }];
    const worth = terms.reduce((sum, _, t) => sum + Math.max(0, ...near.filter((n) => n.term === t).map((n) => n.worth)), 0);
    if (worth > best) (best = worth), (start = near[0]!.at);
    if (terms.length === 1 || best === 2 * terms.length) break;
  }
  if (start < 0) return "";
  const from = Math.max(0, start - 120), to = Math.min(body.length, start + 300);
  // A word keeps the line break before it, if there was one.
  const cut = (s: string) => s.replace(SPACES, oneSpace).split(/ |(?=\n)/);
  const head = cut(body.slice(from, start));
  const tail = cut(body.slice(start, to)).filter((w) => w.trim());
  // The first word of a cut is likely half a word; the last piece of `head` is what sits right before the match ("(").
  const before = head.slice(from ? 1 : 0, -1).filter((w) => w.trim());
  const pre = before.slice(-4);
  const post = tail.slice(0, 12 - pre.length);
  const text = [...pre, head.at(-1)! + post[0]!, ...post.slice(1)].join(" ").replaceAll(" \n", "\n").trimStart();
  const fit = fold(text);
  let marked = "", at = 0;
  for (const x of fit.matchAll(word)) (marked += `${text.slice(at, x.index)}[${text.slice(x.index, x.index + x[0].length)}]`), (at = x.index + x[0].length);
  marked += text.slice(at);
  return `${from || before.length > pre.length ? "…" : ""}${marked}${to < body.length || tail.length > post.length ? "…" : ""}`;
}

/** Each UTF-16 unit without its accent (é to e), a small digit plain, and lower case, the length kept: a precomposed letter that folds to
 *  one letter becomes it, anything else stays as it is. */
function fold(s: string): string {
  if (/^[\x00-\x7f]*$/.test(s)) return s.toLowerCase();
  s = plainDigits(s);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c < "\x80") { out += c.toLowerCase(); continue; }
    const f = c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    out += f.length === 1 ? f : c;
  }
  return out;
}

export interface SearchHit {
  kind: "item" | "annotation" | "notes" | "skill-notes" | "card" | "topic";
  ref: string;
  item: string | null;
  title: string;
  snippet: string;
  /** A card's: the highlight it was made from, where ⌘K lands. */
  annotation?: string;
  /** A card's with no highlight (`ore search`): its passage in the source, or the source's note, where ⌘K lands. */
  origin?: { exact: string; start: number; end: number } | "note";
  /** With `fold`: how many places of its source match, this one with them. */
  matches?: number;
}

export class LibraryIndex {
  constructor(readonly db: Database, readonly lib: Library, private checkedSearch?: string) {}

  // A scheduling refresh on another connection can change a title or
  // move a source between opening this index and asking for its matches.
  // Pin the freshness check, hits and snippets to one committed snapshot.
  private readSearch<T>(read: () => T): T {
    const needsScan = () => {
      const pending = searchScan(this.db);
      return pending !== undefined && pending !== this.checkedSearch;
    };
    const snapshot = this.db.transaction(() => {
      if (needsScan() || searchLater(this.db)) return;
      return { value: read() };
    });
    for (;;) {
      const result = snapshot();
      if (result) return result.value;
      // Release the read snapshot before taking a write lock. Check again
      // afterward in case another command committed while we were waiting.
      if (needsScan()) this.checkedSearch = syncFiles(this.lib, "all", this.db).checkedSearch;
      if (searchLater(this.db)) buildSearch(this.db, this.lib);
    }
  }

  cards(): CardRow[] {
    return this.db
      // A reviewed draft is live: its finishing review is in the log, not the card file (D20).
      .query<Record<string, unknown>, []>("select c.*, case when c.state = 'draft' and s.reps > 0 then 'live' else c.state end as state, s.retention, s.fsrs from cards c left join card_state s on s.id = c.id")
      .all()
      .map((r) => ({
        ...(r as unknown as CardRow),
        from_notes: Boolean(r.from_notes),
        skills: JSON.parse(r.skills as string),
        topics: JSON.parse(r.topics as string),
        fsrs: r.fsrs ? JSON.parse(r.fsrs as string) : null,
        retention: (r.retention as number) ?? 0.9,
      }));
  }

  items(): ItemRow[] {
    return this.db
      // A Finder copy of a source has a row of its own for the list, never for the queue (`indexed` 0).
      .query<Record<string, unknown>, []>(`select id, path || '/doc.md' as path, title, type, status, skills, topics, finished_at, enriched_at, archived, priority, preview from sources where indexed = 1 and preview = 0`)
      .all()
      .map((r) => ({ ...(r as unknown as ItemRow), skills: JSON.parse(r.skills as string), topics: JSON.parse(r.topics as string) }));
  }

  /** Sources' doc.md files that have no row: the sync that saw them change couldn't read them (`ore doctor` says why). */
  unindexedDocs(): string[] {
    const indexed = new Set(this.db.query<{ path: string }, []>("select path || '/doc.md' as path from sources where indexed = 1").all().map((r) => r.path));
    return this.db
      .query<{ path: string }, []>("select path from files where kind = 'doc'")
      .all()
      .filter((r) => !indexed.has(r.path))
      .map((r) => join(this.lib.root, r.path));
  }

  /** Matches for `query`, best first. `bySource`: each source's best match only, every source that has
   *  one unless `limit` cuts them (a list's search, whose rows are sources: the first N matches across
   *  the library leave out sources a tab or filter would show, organize sweep 6); past the first SNIPPETS
   *  their snippet is empty. `within`: only these sources, in this order (the list's rows, as it shows
   *  them), so the ones it shows first are the ones with a snippet. `without`: none of these sources, taken out
   *  before `limit` cuts, so theirs never crowd out the rest (⌘K, which lists them by title already).
   *  `fold`: a source's best match stands for all of them, with how many (`matches`), so a book with many never
   *  crowds out the rest; `only`: the matches of that one source, which is how the others are read. */
  search(query: string, limit = 20, bySource = false, within?: string[], without?: string[], one: { fold?: boolean; only?: string } = {}): SearchHit[] {
    return this.readSearch(() => this.hits(query, limit, bySource, within, without, one));
  }

  private hits(query: string, limit: number, bySource: boolean, within: string[] | undefined, without: string[] | undefined, { fold, only }: { fold?: boolean; only?: string }): SearchHit[] {
    // FTS5 drops "+" and "#" from words, so "c++" would find every word starting with c. A term that ends
    // in them ("c++", "c#", "f#") asks the index for the bare word and keeps only rows that spell it out.
    // A hyphenated word is one term, which FTS5 reads as its parts side by side: "self-consistency" asked as two
    // words found "self-regulation".
    const { text, phrases, not } = asked(query);
    const terms = plainDigits(text.normalize("NFC")).match(/[\p{L}\p{M}\p{N}_]+(?:[-\u2010\u2011][\p{L}\p{M}\p{N}_]+)*[+#]*/gu) ?? [];
    if (!terms.length) return [];
    const literal = terms.filter((t) => /[+#]$/.test(t));
    // A word in a script without spaces is its letters side by side in `chars`; any other letters in it ask as usual.
    const unspaced = terms.filter((t) => spacedOut(t));
    const ask = (t: string) => {
      const rest = t.replace(UNSPACED, " ").trim();
      return [...runsOf(t).map((r) => `"${spacedOut(r)}"`), ...(rest ? rest.split(/\s+/).map((w) => `"${w}"*`) : [])].join(" ");
    };
    // Words side by side, as FTS5 reads a quoted string. In a script without spaces each word already is.
    const beside = (p: string) => `"${(plainDigits(p.normalize("NFC")).match(/[\p{L}\p{M}\p{N}_]+/gu) ?? []).join(" ")}"`;
    const match = [
      ...terms.map((t) => (spacedOut(t) ? ask(t) : /[+#]$/.test(t) ? `"${t.replace(/[+#]+$/, "")}"` : `"${t}"*`)),
      ...phrases.filter((p) => !spacedOut(p)).map(beside),
    ].join(" ");
    const out = not.map((n) => (spacedOut(n) ? ask(n) : beside(n))).filter((n) => n !== '""').map((n) => `(${n})`).join(" OR ");
    const spelled = literal.map((t) => new RegExp(`(?<![\\p{L}\\p{N}_])${t.replace(/\+/g, "\\+")}(?![+#])`, "iu"));
    // The body is read only to check a spelled-out term, or, of a match kept, to cut a snippet around an unspaced word. A snippet
    // costs about a millisecond on a long source, so only the matches kept get one, and by source only the
    // best SNIPPETS: a list's search of a common word ("a", every source) took a second for 877 of them.
    const capped = !spelled.length && !bySource && !within && !without?.length && !fold && !only;
    // A highlight's row, and a source note's, borrows its source's title. A place in the source has at least one of the
    // words itself, or a title's word counted every highlight. A word in a script without spaces isn't told apart (`chars`,
    // which otherwise holds only words with small digits).
    // Both FTS4 and FTS5 accept a single column on the left of MATCH. Only FTS5 has a column set.
    const own = (fold || only || bySource || within) && !unspaced.length ? terms.map(ask).map((t) => `(${t})`).join(" OR ") : undefined;
    // A hit in the title counts five times one in the body (bm25 weights by column). Archived sources,
    // unsaved Feed previews and everything in them stay out.
    const rows = this.db
      .query<Omit<SearchHit, "snippet"> & { id: number; body?: string; annotation: string | null }, (string | number)[]>(
        `select rowid as id, kind, ref, item, title${spelled.length ? ", body" : ""}, case when kind = 'card' then (select annotation from cards where cards.id = fts.ref) end as annotation from fts where fts match ?${only ? " and item = ?" : ""}${own ? " and (kind not in ('annotation', 'notes') or rowid in (select rowid from fts where body match ? union select rowid from fts where chars match ?))" : ""}${out ? " and rowid not in (select rowid from fts where fts match ?) and (item is null or item not in (select item from fts where fts match ? and item is not null))" : ""} and (item is null or item not in (select id from sources where indexed = 1 and (archived = 1 or preview = 1))) order by (kind = 'item' and title = ? collate nocase) desc, bm25(fts, 0, 0, 0, 5, 1, 1) limit ?`,
      )
      .all(match, ...(only ? [only] : []), ...(own ? [own, own] : []), ...(out ? [out, out] : []), text.trim().normalize("NFC"), capped ? limit : -1);
    const seen = new Set<string>();
    // Each source's places, by kind and id: a copied folder has every one of them twice.
    const places = new Map<string, Set<string>>();
    const order = within && new Map(within.map((id, i) => [id, i]));
    // On the phone folded results follow last touch before the limit. Skill notes have no source
    // and follow those results. Count every place before discarding other hits for the same source.
    const kept = rows
      .filter((r) => !order || order.has(r.item!) || (fold && r.kind === "skill-notes"))
      .filter((r) => !r.item || !without?.includes(r.item))
      .filter((r) => spelled.every((re) => re.test(plainDigits(r.title)) || re.test(plainDigits(r.body!))))
      .filter((r) => fold || !(bySource || within) || (r.item !== null && !seen.has(r.item) && !!seen.add(r.item)))
      .filter((r) => {
        if (!fold || !r.item) return true;
        const of = places.get(r.item);
        if (of) of.add(`${r.kind} ${r.ref}`);
        else places.set(r.item, new Set([`${r.kind} ${r.ref}`]));
        return !of;
      })
      .sort(order ? (a, b) => (order.get(a.item!) ?? within!.length) - (order.get(b.item!) ?? within!.length) : () => 0)
      .slice(0, limit);
    if (!kept.length) return [];
    // A highlight's or a note's title is Ore's label ("card: Retrieval"), so its snippet is its own words.
    // A word found in `chars` gets the body's snippet, never the spaced letters (and its own, below, where the body holds it).
    const shown = kept.slice(0, !fold && (bySource || within) ? SNIPPETS : undefined).map((r) => r.id).join(",");
    // A row with B₁₂ matched B12 in `chars`, where FTS5 would mark it: cut here too.
    const digits = terms.filter((t) => /\d/.test(t));
    const long = new Set(this.db.query<{ id: number }, string[]>(`select rowid as id from fts where rowid in (${shown}) and (length(body) > ${LONG_ROW}${" or chars like '%' || ? || '%'".repeat(digits.length)})`).all(...digits).map((r) => r.id));
    const snips = new Map([
      ...this.db
        .query<{ id: number; snippet: string }, [string]>(`select rowid as id, case when ${unspaced.length ? "1" : "kind in ('annotation', 'notes', 'skill-notes')"} then snippet(fts, 4, '[', ']', '…', 12) else snippet(fts, -1, '[', ']', '…', 12) end as snippet from fts where fts match ? and rowid in (${shown})${long.size ? ` and rowid not in (${[...long].join(",")})` : ""}`)
        .all(match)
        .map((r) => [r.id, r.snippet] as const),
      ...[...long].map((id) => {
        const row = this.db.query<{ title: string; body: string }, [number]>("select title, body from fts where rowid = ?").get(id)!;
        // A word in a script without spaces gets its snippet from `around`, below.
        const spaced = terms.filter((t) => !spacedOut(t));
        return [id, spaced.length ? snippetIn(row.body, spaced) || snippetIn(row.title, spaced) : ""] as const;
      }),
    ]);
    // A copied source folder has a row of its own under the same id: one that reads the same is not listed again
    // (it still takes one of the `limit` places).
    const listed = new Set<string>();
    const bodyOf = (id: number) => this.db.query<{ body: string }, [number]>("select body from fts where rowid = ?").get(id)!.body;
    return kept.map(({ id, body: _, annotation, ...hit }) => {
      const snippet = (unspaced.length ? around(bodyOf(id), unspaced[0]!) : undefined) ?? snips.get(id) ?? "";
      const matches = hit.item ? places.get(hit.item)?.size : undefined;
      return { ...hit, snippet, ...(annotation && { annotation }), ...(matches && { matches }) };
    }).filter((h) => {
      const row = JSON.stringify([h.kind, h.ref, h.title, h.snippet]);
      return !listed.has(row) && !!listed.add(row);
    });
  }

  /** Sources whose title or text holds any of these word stems, best first (Ask your library). */
  sourcesMatching(stems: string[], limit: number): string[] {
    const match = stems.map((t) => `"${t.replace(/"/g, "")}"*`).join(" OR ");
    return this.readSearch(() => this.db
      .query<{ item: string }, [string, number]>("select item from fts where fts match ? and kind = 'item' order by bm25(fts, 0, 0, 0, 5, 1) * (case when item in (select id from sources where indexed = 1 and archived = 1) then 0.5 else 1 end) limit ?")
      .all(match, limit)
      .map((r) => r.item));
  }

  /** His own writing that holds any of these word stems, best first (Ask your library, F1009): a source's note,
   *  a highlight's note (`ref` its id) and a skill's note (`ref` the skill, no source). */
  notesMatching(stems: string[], limit: number): { kind: "notes" | "annotation" | "skill-notes"; ref: string; item: string | null }[] {
    const match = stems.map((t) => `"${t.replace(/"/g, "")}"*`).join(" OR ");
    return this.readSearch(() => this.db
      .query<{ kind: "notes" | "annotation" | "skill-notes"; ref: string; item: string | null }, [string, number]>("select kind, ref, item from fts where fts match ? and kind in ('notes', 'annotation', 'skill-notes') order by bm25(fts, 0, 0, 0, 5, 1) limit ?")
      .all(match, limit));
  }

  close(): void {
    this.db.close();
  }
}

/** Open the disposable database without a file scan. Lists can fall back to files on contention. */
export function openDb(lib: Library, waitMs = 5000): Database {
  const path = paths.index(lib);
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true });
  try {
    // The app runs several `ore` processes at once (Home, a review, a background enrich): wait for a lock instead of failing.
    db.exec(`pragma busy_timeout = ${waitMs}`);
    // Switching a new file to WAL doesn't wait on busy_timeout (2 of 8 processes opening a fresh index at
    // once failed here on Tyler's Mac), so it waits as long by hand.
    for (const until = Date.now() + waitMs; ; ) {
      try {
        db.exec("pragma journal_mode = wal");
        break;
      } catch (e) {
        if ((e as { code?: string }).code !== "SQLITE_BUSY" || Date.now() > until) throw e;
        Bun.sleepSync(20);
      }
    }
    const version = () => {
      try {
        return db.query<{ value: string }, []>("select value from meta where key = 'schema'").get()?.value;
      } catch {
        return undefined;
      }
    };
    // An index copied in from another library (a copied folder) is not this library's: its rows of a folder here
    // that can't be read yet would stay in search and the queue (second review of #860).
    const owner = realRoot(lib);
    const current = () => version() === SCHEMA_VERSION && db.query<{ value: string }, [string]>("select value from meta where key = ?").get(LISTING.library)?.value === owner;
    if (!current()) {
      // A new or outdated index is rebuilt in place under a write lock, checked again once held: deleting
      // the file instead pulled it from under another process opening it at the same moment (first launch,
      // or the first after an update), which failed with "disk I/O error" or "database is locked".
      db.exec("begin immediate");
      try {
        if (!current()) {
          const tables = db.query<{ name: string }, []>("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like 'fts_%'").all();
          for (const { name } of tables) db.exec(`drop table if exists "${name}"`);
          db.exec(SCHEMA);
          db.run("insert into meta values ('schema', ?)", [SCHEMA_VERSION]);
          db.run("insert into meta values (?, ?)", [LISTING.library, owner]);
        }
        db.exec("commit");
      } catch (e) {
        db.exec("rollback");
        throw e;
      }
    }
    return db;
  } catch (e) { db.close(); throw e; }
}

/** How many of a search by source get a snippet, best first: as many lines as the list's search had before it found every source. */
const SNIPPETS = 60;

/** Letters of scripts written without spaces between words (Chinese, Japanese, Thai and its neighbours),
 *  with the marks on them. The index reads a run of them as one word, so a word inside one was never found.
 *  The long-vowel mark ー (and its half-width ｰ) belongs to no script but is part of a katakana word (コーヒー). */
const UNSPACED = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}\u30FC\uFF70]\p{M}*/gu;
/** Those letters one by one, so a word is found as the letters side by side (`chars`). */
const spacedOut = (s: string) => s.match(UNSPACED)?.join(" ") ?? "";
/** A text's runs of those letters spaced out, with a private-use mark between runs: the index reads it as a
 *  word no query can spell, so a phrase never joins letters that punctuation or other words keep apart
 *  (日本。語。 does not say 日本語, Codex deep scan 2). Spaces and one line break inside a paragraph join
 *  the letters on both sides (a wrapped line); a blank line ends the run. */
const RUN = new RegExp(`(?:${UNSPACED.source})+(?:[^\\S\\n]*\\n?[^\\S\\n]*(?:${UNSPACED.source})+)*`, "gu");
const BETWEEN = " \uE000 ";
const runsOf = (s: string) => s.match(RUN) ?? [];
const spacedRuns = (s: string) => runsOf(s).map(spacedOut).join(BETWEEN);

/** Its words with small digits, spelled with plain ones ("B₁₂" as "B12"): the index reads the two as different words. */
const plainWords = (s: string) => (s === plainDigits(s) ? [] : (s.match(/[\p{L}\p{M}\p{N}_]+(?:[-\u2010\u2011][\p{L}\p{M}\p{N}_]+)*/gu) ?? []).filter((w) => w !== plainDigits(w)).map(plainDigits));

/** The address of a picture: no words of the text ("hug" found "…&size=huge_jpg"). A link's stays: without it "Ask your
 *  library" no longer found the evidence for one of its test questions (`eval-ask.test.ts`). */
const PICTURE_ADDRESS = /(!\[(?:\\.|[^\]\\\n])*\]\()(?:[^()\s]|\([^()\s]*\))+(?=\s*(?:"[^"\n]*")?\))/g;

/** A search row, in one Unicode form (an accent typed as its own mark finds the same text, Codex sweep 4). */
function addFts(db: Database, [kind, ref, item, title, body]: [string, string, string | null, string, string]): void {
  const [t, b] = [title.normalize("NFC"), body.normalize("NFC").replace(PICTURE_ADDRESS, "$1")];
  // A highlight's and a note's title is its source's, whose B₁₂ is no match of theirs.
  const words = plainWords(kind === "annotation" || kind === "notes" ? b : `${t}\n${b}`);
  db.run("insert into fts values (?, ?, ?, ?, ?, ?)", [kind, ref, item, t, b, [spacedRuns(`${t}\n${b}`), ...words].join(BETWEEN)]);
}

/** A source's queue columns, on its folder's row, which the list fills with its display row. One folder per id
 *  counts (`indexed`): a Finder copy keeps its row for the list only. */
function indexSource(db: Database, folder: string, [id, ...values]: [string, ...unknown[]]): void {
  db.run("update sources set indexed = 0 where id = ? and path != ?", [id, folder]);
  db.run(`insert into sources (path, id, indexed, title, type, status, skills, topics, finished_at, enriched_at, archived, priority, preview)
    values (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (path) do update set id = excluded.id, indexed = 1, title = excluded.title,
    type = excluded.type, status = excluded.status, skills = excluded.skills, topics = excluded.topics, finished_at = excluded.finished_at,
    enriched_at = excluded.enriched_at, archived = excluded.archived, priority = excluded.priority, preview = excluded.preview`, [folder, id, ...values] as never[]);
}

/** `part`: the file's rows (what the lists and the queue read), its search rows, or both (`SEARCH_LATER`). */
function indexFile(db: Database, lib: Library, f: Pick<FileStat, "path" | "kind">, part: "rows" | "search" | "both", doc?: ReturnType<typeof readItemDir>): void {
  const dir = dirname(f.path);
  const rows = part !== "search", search = part !== "rows";
  if (f.kind === "doc") {
    const item = doc ?? readItemDir(dir);
    const m = item.meta;
    if (rows) indexSource(db, relative(lib.root, dir), [
      m.id, m.title, m.type, m.status, JSON.stringify(m.skills), JSON.stringify(m.topics), m.finished_at ?? null, m.enriched_at ?? null, m.archived_at ? 1 : 0, m.priority ?? null, m.preview ? 1 : 0,
    ]);
    if (search && !m.preview) addFts(db, ["item", m.id, m.id, m.title, item.body]);
  } else if (f.kind === "card") {
    const c = readCardFile(f.path);
    const m = c.meta;
    if (rows) db.run("insert or replace into cards values (?,?,?,?,?,?,?,?,?,?,?,?)", [
      m.id, relative(lib.root, f.path), m.kind, m.state, m.item, m.annotation ?? null, m.from === "notes" ? 1 : 0, m.content_type, JSON.stringify(m.skills), JSON.stringify(m.topics), c.question, m.created,
    ]);
    if (search) addFts(db, ["card", m.id, m.item, c.question, [c.answer, ...c.rubric].join("\n")]);
  } else if (!search) {
    // Everything else is search rows only.
  } else if (f.kind === "ann") {
    const item = readItemDir(dir);
    if (item.meta.preview) return;
    for (const a of readAnnotations(item)) {
      addFts(db, ["annotation", a.id, item.meta.id, `${marksOf(a).join(",") || "keep"}: ${item.meta.title}`, [a.exact, visibleWords(a)].filter(Boolean).join("\n")]);
    }
  } else if (f.kind === "notes") {
    const item = readItemDir(dir);
    if (item.meta.preview) return;
    addFts(db, ["notes", item.meta.id, item.meta.id, `My notes: ${item.meta.title}`, noteBody(f.path)]);
  } else if (f.kind === "skill-notes") {
    // The skill the folder is marked as: after a rename in Finder its name is no longer the id (real-use round 16).
    const id = skillIdOf(dir);
    const name = loadSkills(lib).skills.find((s) => s.id === id)?.name ?? id;
    addFts(db, ["skill-notes", id, null, `Notes: ${name}`, noteBody(f.path)]);
  } else if (f.kind === "topic") {
    const { data, body } = parseFrontmatter<{ name?: string; aliases?: string[] }>(readFileSync(f.path, "utf8"));
    const slug = f.path.split("/").pop()!.replace(/\.md$/, "");
    addFts(db, ["topic", slug, null, data.name ?? slug, [...(data.aliases ?? []), body].join("\n")]);
  }
}

/** Search rows built at the first search instead of with the index (`ORE_SEARCH_LATER`, set by the iPhone app,
 *  apps/desktop/src/phone/core.ts). The phone reuses a checked index when it can. When it has to rebuild,
 *  search rows once cost 2.5 s of a 5 s launch at 1,900 sources before Home could draw (F931). With this set
 *  the first build writes only the rows the lists and the queue read and marks the index (`meta.fts`);
 *  the first search fills the search rows from the files the index knows. Reopen if the first search's own wait
 *  is felt on a real library: build them in slices after the first screen instead. */
const SEARCH_LATER = "later";
const searchLater = (db: Database) => db.query<{ value: string }, []>("select value from meta where key = 'fts'").get()?.value === SEARCH_LATER;
const searchScan = (db: Database) => db.query<{ value: string }, []>("select value from meta where key = 'search-scan'").get()?.value;
function buildSearch(db: Database, lib: Library): void {
  db.transaction(() => {
    db.run("delete from fts");
    for (const f of db.query<{ path: string; kind: FileKind }, []>("select path, kind from files").all()) {
      // One that can't be read has no rows either: the sync that indexed it said so (`ore doctor`).
      try { indexFile(db, lib, { ...f, path: join(lib.root, f.path) }, "search"); } catch (e) { if (corruptIndex(e)) throw e; }
    }
    db.run("delete from meta where key = 'fts'");
  })();
}

type DropHits = (kind: SearchHit["kind"], key: string) => void;

/** The search table indexes text, not its owner's id. For a single edit a
 *  direct delete is cheaper. On a batch, look up the old row numbers once
 *  under the write lock, before adding anything that could reuse a number. */
function searchRemovals(db: Database, count: number): DropHits {
  const byItem = (kind: string) => kind === "annotation" || kind === "notes";
  if (count < 8) return (kind, key) => {
    db.run(`delete from fts where kind = ? and ${byItem(kind) ? "item" : "ref"} = ?`, [kind, key]);
  };
  const previous = new Map<string, number[]>();
  type Row = Pick<SearchHit, "kind" | "item" | "ref"> & { id: number };
  for (const r of db.query<Row, []>("select rowid as id, kind, item, ref from fts").all()) {
    const key = r.kind + "/" + (byItem(r.kind) ? r.item : r.ref);
    const rows = previous.get(key);
    if (rows) rows.push(r.id);
    else previous.set(key, [r.id]);
  }
  return (kind, key) => {
    const group = kind + "/" + key;
    for (const row of previous.get(group) ?? []) db.run("delete from fts where rowid = ?", [row]);
    previous.delete(group);
  };
}

/** `idsOf`: a source folder's id, from its name or, for a folder renamed in Finder, from its doc.md, and the id it was
 *  indexed under when that source is nowhere else now (its doc.md replaced by another source's). */
function dropFile(db: Database, dropHits: DropHits, path: string, kind: FileKind, idsOf: (dir: string) => string[]): void {
  if (kind === "doc" || kind === "ann" || kind === "notes") for (const [n, id] of idsOf(dirname(path)).entries()) {
    // A source no folder holds now goes whole with its document, notes and highlights too: Review reads only the
    // document, and the next full read knows the folder only by its new id. A note or highlight edit drops only its own.
    if (n > 0 && kind === "doc") for (const gone of ["notes", "annotation"] as const) dropHits(gone, id);
    if (kind === "doc") {
      // Its row stays for the list, which keeps a folder it can't read as not available.
      db.run("update sources set indexed = 0 where id = ?", [id]);
      dropHits("item", id);
    } else if (kind === "notes") dropHits("notes", id);
    else dropHits("annotation", id);
  } else if (kind === "skill-notes") {
    // By the skill the folder is marked as, and by its name for a folder that is gone.
    for (const ref of new Set([skillIdOf(dirname(path)), basename(dirname(path))])) dropHits("skill-notes", ref);
  } else if (kind === "card") {
    const id = path.split("/").pop()!.replace(/\.md$/, "");
    db.run("delete from cards where id = ?", [id]);
    db.run("delete from card_state where id = ?", [id]);
    dropHits("card", id);
  } else if (kind === "topic") {
    dropHits("topic", path.split("/").pop()!.replace(/\.md$/, ""));
  }
}

// Replay uses the clock saved on each rating (D419). readReviews is already in
// replay order. Sorting the ratings again would reorder ties between devices.
function recomputeStates(db: Database, lib: Library): void {
  const skills = loadSkills(lib).skills;
  const w = loadParams(lib);
  const weights = w?.join(",") ?? "";
  const byCard = new Map<string, Review[]>();
  for (const r of readReviews(lib)) {
    const list = byCard.get(r.card);
    if (list) list.push(r);
    else byCard.set(r.card, [r]);
  }
  const stored = new Map(db.query<{ id: string; sig: string | null }, []>("select id, sig from card_state").all().map((r) => [r.id, r.sig]));
  const rows = db.query<{ id: string; skills: string; own: Priority | null }, []>("select c.id, c.skills, i.priority as own from cards c left join sources i on i.id = c.item and i.indexed = 1").all();
  const keep = new Set<string>();
  for (const row of rows) {
    keep.add(row.id);
    const retention = desiredRetention(JSON.parse(row.skills), skills, row.own);
    const own = byCard.get(row.id) ?? [];
    const sig = Bun.hash(`${retention}|${weights}|${own.map((r) => `${r.ts}:${r.rating}:${r.tz ?? 0}`).join(",")}`).toString(36);
    if (stored.get(row.id) === sig) continue;
    const s = replay(own, retention, w);
    db.run("insert or replace into card_state values (?,?,?,?,?,?)", [row.id, retention, s ? JSON.stringify(s) : null, s?.due ?? null, s?.reps ?? 0, sig]);
  }
  for (const id of stored.keys()) if (!keep.has(id)) db.run("delete from card_state where id = ?", [id]);
}

export interface SyncReport {
  changed: number;
  removed: number;
  errors: { path: string; error: string }[];
}

const revision = (db: Database) => db.query<{ data_version: number }, []>("pragma data_version").get()!.data_version;

function indexChanges(db: Database, lib: Library, scope: Scope) {
  const version = revision(db);
  // A clean scan can satisfy this request without writing. Remember only
  // the request seen before scanning, never one published during the walk.
  const checkedSearch = scope === "all" ? searchScan(db) : undefined;
  // Keep one key even when the app opens ~/Ore and the CLI opens its symlink target.
  // Compare absolute paths in this process only. A second spelling used to drop every search row.
  const known = new Map(
    db.query<FileStat, []>("select * from files").all().map((r) => [join(lib.root, r.path), r]),
  );
  const errors: SyncReport["errors"] = [];
  const { dirs, files: current } = scan(lib, errors, scope);
  // A folder gone or renamed away is known by the id it was indexed under.
  const was = new Map(db.query<{ id: string; path: string }, []>("select id, path from sources where indexed = 1").all().map((r) => [join(lib.root, r.path), r.id]));
  // The id it was indexed under goes too when no folder holds that source now: on master the old row hid its
  // hits by chance (an archived source's), here nothing would (second review of #860, S4).
  const ids = new Set(current.filter((f) => f.kind === "doc").map((f) => dirs.get(dirname(f.path))));
  const currentPaths = new Set(current.map((f) => f.path));
  // A folder the scan could not list still owns its rows. Losing a source
  // here also silently resets the priority and retention of its exercises.
  const blocked = errors.map(({ path }) => join(lib.root, path));
  const lost = (path: string) => !currentPaths.has(path) && !blocked.some((p) => path === p || path.startsWith(p + "/"));
  const indexed = new Set(was.values());
  const idOf = (dir: string) => {
    const now = dirs.get(dir), before = was.get(dir), named = dir.slice(-26);
    // A folder gone is known by the id it was indexed under, and by the id its name ends in when no folder holds that
    // source: Review indexes a replaced doc.md's new id without its notes and highlights, still under the old one (F2225).
    if (now === undefined) return before === undefined ? [named] : ID_END.test(dir) && !ids.has(named) && !indexed.has(named) ? [before, named] : [before];
    return before !== undefined && before !== now && !ids.has(before) ? [now, before] : [now];
  };
  // A removed folder takes its source out of the queue and search. A second folder of that source is read again,
  // or its unchanged stamp would keep it out for good (F2221).
  const gone = new Set([...known].filter(([path, f]) => f.kind === "doc" && lost(path)).map(([path]) => idOf(dirname(path))[0]));
  const twin = (dir: string) => gone.has(dirs.get(dir)) && (was.get(dir) ?? dirs.get(dir)) === dirs.get(dir);
  const own = current.filter((f) => known.get(f.path)?.stamp !== f.stamp || (f.kind === "doc" && twin(dirname(f.path))));
  // Search rows that carry their owner's name go again when it changes: a source's highlights and notes
  // with its doc.md (its title), the skills' notes with skills.yaml (their names), so the index is a rebuild's.
  const docs = new Set(own.filter((f) => f.kind === "doc").map((f) => dirname(f.path)));
  const skillsChanged = own.some((f) => f.path === paths.skills(lib));
  const mine = new Set(own);
  const changed = current.filter((f) => mine.has(f) || ((f.kind === "ann" || f.kind === "notes") && docs.has(dirname(f.path))) || (f.kind === "skill-notes" && skillsChanged));
  const removed: FileStat[] = [], stale: string[] = [];
  for (const [path, file] of known) {
    if (!lost(path)) continue;
    // Review hasn't checked these files. Keep their hits until a full scan
    // can replace them, but invalidate the stamp when their owner changed.
    if (scope === "review") {
      if (file.kind === "topic") continue;
      if (file.kind === "skill-notes") {
        if (skillsChanged) stale.push(file.path);
        continue;
      }
      if (file.kind === "notes" || file.kind === "ann") {
        const dir = dirname(path);
        const doc = join(dir, "doc.md");
        if (docs.has(dir)) stale.push(file.path);
        if (currentPaths.has(doc) || blocked.includes(doc)) continue;
      }
    }
    removed.push(file);
  }
  const report: SyncReport = { changed: changed.length, removed: removed.length, errors };
  return { version, checkedSearch, report, idOf, current, changed, removed, stale };
}

/** Refresh an open connection. The caller owns it even if a file or the write lock is busy. */
function syncFiles(lib: Library, scope: Scope, db: Database, deferSearch = !!process.env.ORE_SEARCH_LATER) {
  let changes = indexChanges(db, lib, scope);
  if (changes.changed.length || changes.removed.length) {
    db.transaction(() => {
      // A write comes first so this process holds the lock before it looks: a read that another process
      // then wrote past would fail the transaction instead of waiting its turn.
      db.run("delete from files where path = ''");
      // A second command can finish a refresh between our scan and this lock.
      // Never apply the older removals or repeat a rebuild it already completed.
      if (revision(db) !== changes.version) changes = indexChanges(db, lib, scope);
      const { changed, removed, current, idOf, report, stale } = changes;
      // Publish this marker in the same commit as the affected rows.
      // Even a moved document can bring notes the old path didn't have.
      if (scope === "all") db.run("delete from meta where key = 'search-scan'");
      else if ([...changed, ...removed].some(f => f.kind === "doc" || f.kind === "config")) {
        db.run("insert or replace into meta values ('search-scan', ?)", [ulid()]);
        for (const path of stale) db.run("update files set stamp = '' where path = ?", [path]);
      }
      if (!changed.length && !removed.length) return;
      // The sources he set an importance on: a change there moves their cards' retention, as a skill's does.
      const set = () => db.query<{ p: string }, []>("select coalesce(group_concat(id || priority), '') as p from (select id, priority from sources where indexed = 1 and priority is not null order by id)").get()!.p;
      const before = set();
      const dropHits = searchRemovals(db, changed.length + removed.length);
      for (const k of removed) {
        dropFile(db, dropHits, join(lib.root, k.path), k.kind, idOf);
        db.run("delete from files where path = ?", [k.path]);
      }
      // A skill's folder renamed by hand and then removed: its row is under the skill's id, which the gone
      // folder no longer says. Rows of skills with no note file go.
      if (removed.some((k) => k.kind === "skill-notes")) {
        const have = new Set(current.filter((f) => f.kind === "skill-notes").map((f) => skillIdOf(dirname(f.path))));
        for (const { ref } of db.query<{ ref: string }, []>("select distinct ref from fts where kind = 'skill-notes'").all()) if (!have.has(ref)) dropHits("skill-notes", ref);
      }
      // An empty index has no rows to drop, and each drop scans the whole search table: on a first build they cost
      // most of its time (F84).
      const fresh = !db.query("select 1 where exists (select 1 from fts) or exists (select 1 from sources where indexed = 1) or exists (select 1 from cards)").get();
      if (fresh) db.run(deferSearch ? `insert or replace into meta values ('fts', '${SEARCH_LATER}')` : "delete from meta where key = 'fts'");
      const part = searchLater(db) ? "rows" : "both";
      // A folder whose doc.md is now another source's lets the old source go before anything is indexed: that one may
      // have moved into a folder the loop below reads first, and dropping it there took its new rows (F3310).
      const replaced = new Map<string, ReturnType<typeof readItemDir>>();
      if (!fresh) for (const f of changed) if (f.kind === "doc" && idOf(dirname(f.path)).length > 1) try {
        const dir = dirname(f.path);
        const doc = readItemDir(dir);
        dropFile(db, dropHits, f.path, "doc", idOf);
        replaced.set(dir, doc);
      } catch (e) {
        if (corruptIndex(e)) throw e; // anything else, the loop below meets again and reports
      }
      const nowOf = (dir: string) => replaced.has(dir) ? idOf(dir).slice(0, 1) : idOf(dir);
      for (const f of changed) {
        // Otherwise always, not only for files this process saw before: several `ore` processes sync at once (the
        // app's launch), and one that read the files table before another committed would index a file twice.
        let stamp = f.stamp;
        try {
          // A Mac file can look present until the read itself (EDEADLK).
          // Read it before dropping its last known importance and search row.
          const doc = f.kind === "doc" ? replaced.get(dirname(f.path)) ?? readItemDir(dirname(f.path)) : undefined;
          if (!fresh) dropFile(db, dropHits, f.path, f.kind, nowOf);
          indexFile(db, lib, f, part, doc);
        } catch (e) {
          if (corruptIndex(e)) throw e;
          // An incomplete exercise set cannot tell Today or a session that
          // nothing is due. Roll back this scan, keeping the last good index.
          const code = (e as { code?: string } | null)?.code;
          if (f.kind === "card" && code && ["EBUSY", "EACCES", "EPERM", "EIO", "EDEADLK", "EDEADLOCK"].includes(code)) throw e;
          // A temporary I/O failure may clear without a file edit. A syntax error waits for an edit.
          if (code) stamp = "";
          else if (!fresh && f.kind === "doc") dropFile(db, dropHits, f.path, f.kind, idOf);
          report.errors.push({ path: relative(lib.root, f.path), error: errorLine(e) });
        }
        db.run("insert or replace into files values (?,?,?)", [relative(lib.root, f.path), f.kind, stamp]);
      }
      if ([...changed, ...removed].some((f) => f.kind === "card" || f.kind === "review" || f.kind === "config") || set() !== before) recomputeStates(db, lib);
      // A folder neither the queue nor the list has a use for.
      db.run("delete from sources where indexed = 0 and row is null");
      bumpGeneration(db);
    })();
  }
  return changes;
}

function syncIndexOnce(lib: Library, scope: Scope, db = openDb(lib), deferSearch?: boolean) {
  try {
    const changes = syncFiles(lib, scope, db, deferSearch);
    return { index: new LibraryIndex(db, lib, changes.checkedSearch), report: changes.report };
  } catch (e) { db.close(); throw e; }
}

const corruptIndex = (e: unknown) => /^SQLITE_(CORRUPT|NOTADB)(_|$)/.test(String((e as { code?: unknown })?.code));

function discardDamagedIndex(lib: Library): void {
  const path = paths.index(lib);
  for (const f of [path, `${path}-wal`, `${path}-shm`]) if (existsSync(f)) unlinkSync(f);
}

function refreshIndex(lib: Library, scope: Scope, waitMs?: number) {
  try { return syncIndexOnce(lib, scope, openDb(lib, waitMs)); }
  catch (e) {
    if (!corruptIndex(e)) throw e;
    // Recheck under an exclusive repair lock: another opener may have repaired it
    // since our failed read. Never delete a healthy replacement, or a busy index.
    const repaired = tryWithLock(paths.index(lib) + ".repair", () => {
      try { return syncIndexOnce(lib, scope); }
      catch (again) {
        if (!corruptIndex(again)) throw again;
        discardDamagedIndex(lib);
        return syncIndexOnce(lib, scope);
      }
    });
    if (!repaired) throw new Error("The search index is being repaired. Retry in a moment, or run ore reindex.");
    return repaired;
  }
}

export function syncIndex(lib: Library, waitMs?: number) {
  return refreshIndex(lib, "all", waitMs);
}

export function openIndex(lib: Library, waitMs?: number): LibraryIndex {
  return syncIndex(lib, waitMs).index;
}

/** Runs `f` on `index`, an index the caller already opened (and closes), or on one opened for it.
 *  A command that reads several views (Home's Today, a skill page's stats) syncs the files once. */
export function withIndex<T>(lib: Library, index: LibraryIndex | undefined, f: (index: LibraryIndex) => T, open = openIndex): T {
  if (index) return f(index);
  const own = open(lib);
  try {
    return f(own);
  } finally {
    own.close();
  }
}

/** Give a short, competing refresh time to finish. If the writer still owns
 *  the index, build just the rows for this read from the files. Keep the
 *  writer's database intact and never return a queue from an old snapshot. */
export function openForReview(lib: Library): LibraryIndex {
  const file = paths.index(lib);
  let damaged = false;
  try { return refreshIndex(lib, "review", 200).index; }
  catch (e) {
    const { code = "", path } = e as { code?: string; path?: string };
    // A failed repair can name the lock's temporary file or the damaged
    // index itself. Rebuild from the library without attaching that index.
    damaged = !!path && dirname(path) === dirname(file) && path.startsWith(file);
    const denied = (path === dirname(file) || damaged) && ["EACCES", "EPERM", "EROFS"].includes(code);
    if (!denied && !/^SQLITE_(BUSY|LOCKED|READONLY|CANTOPEN)(_|$)/.test(code)) throw e;
  }
  // SQLite on Linux needs OPEN_URI explicitly for the read-only attachment.
  const readWriteCreateUri = 0x02 | 0x04 | 0x40;
  const db = new Database(":memory:", readWriteCreateUri);
  try {
    db.exec(SCHEMA);
    // Preserve the same last-known rows for files iCloud is still bringing
    // in. Copy only scheduling tables in one committed read, never search
    // content or an uncommitted change. Detach before applying file changes.
    if (!damaged && existsSync(file)) copyReviewRows(db, file, realRoot(lib));
  } catch (e) { db.close(); throw e; }
  return syncIndexOnce(lib, "review", db, true).index;
}

function copyReviewRows(db: Database, path: string, owner: string) {
  // The in-memory connection has no busy handler of its own. A normal WAL
  // writer allows this read immediately. Give a brief exclusive lock up to
  // one second to clear rather than losing the end of a rated session.
  db.exec("pragma busy_timeout = 1000");
  const attach = (suffix = "") => db.run("attach database ? as previous", [Bun.pathToFileURL(path).href + "?mode=ro" + suffix]);
  // SQLite may leave -shm behind when an exclusive writer closes. It indexes
  // the WAL but holds no transactions itself. Never bypass a journal or WAL,
  // and discard the read if either appears or the checkpoint changes.
  const checkpointStamp = () => ["-wal", "-journal"].some(s => statSync(path + s, { throwIfNoEntry: false })) ? undefined : fileStamp(statSync(path));
  let stamp: string | undefined;
  try { attach(); }
  catch (e) {
    if (!["SQLITE_READONLY_DIRECTORY", "SQLITE_CANTOPEN"].includes((e as { code: string }).code)) throw e;
    stamp = checkpointStamp();
    if (!stamp) throw e;
    attach("&immutable=1");
  }
  try {
    db.transaction(() => {
      if (!db.query("select 1 from previous.sqlite_master where type='table' and name='meta'").get()) return;
      const schema = db.query<{ value: string }, []>("select value from previous.meta where key = 'schema'").get();
      if (schema?.value !== SCHEMA_VERSION) return;
      // Another library's index (a copied folder) has no rows for this one.
      if (db.query<{ value: string }, [string]>("select value from previous.meta where key = ?").get(LISTING.library)?.value !== owner) return;
      for (const table of ["files", "sources", "cards", "card_state"]) db.exec(`insert into ${table} select * from previous.${table}`);
      db.run("insert into meta values ('fts', ?)", [SEARCH_LATER]);
    })();
  } finally { db.exec("detach database previous"); }
  if (stamp && stamp !== checkpointStamp()) throw new Error("The read-only index changed while opening Review. Try again.");
}

/** Pin the exercise states to the same index read as their log stamps. A quick quiz or sync
 *  can append between opening the index and reading history. Only in that case refresh once,
 *  before reporting progress from newer ratings alongside older due dates. */
export function withReviewIndex<T>(lib: Library, open: LibraryIndex | undefined, read: (index: LibraryIndex, history: ReturnType<typeof reviewHistory>) => T): T {
  for (const existing of [open, undefined]) {
    const result = withIndex(lib, existing, (index) => index.db.transaction(() => {
      const rows = index.db.query<Pick<FileStat, "path" | "stamp">, []>("select path, stamp from files where path glob 'reviews/*'").all();
      const indexed = new Map(rows.map((r) => [join(lib.root, r.path), r.stamp]));
      const history = reviewHistory(lib);
      const files = reviewLogFiles(lib);
      if (files.length !== indexed.size) return;
      for (const file of files) {
        const stat = statSync(file, { throwIfNoEntry: false });
        if (!stat || reviewStamp(stat) !== indexed.get(file)) return;
      }
      return { value: read(index, history) };
    })(), openForReview);
    if (result) return result.value;
  }
  throw new Error("Your review history is still changing. Try again in a moment.");
}

export function rebuildIndex(lib: Library): SyncReport {
  // Emptied in place, not deleted: unlinking the file from under another `ore` that has it open fails that one
  // with "disk I/O error". With no files known, the sync indexes everything again.
  try {
    const db = openDb(lib);
    try {
      db.transaction(() => {
        for (const t of ["files", "sources", "cards", "card_state", "fts"]) db.run(`delete from ${t}`);
        forgetListing(db);
        bumpGeneration(db);
      })();
    } finally {
      db.close();
    }
  } catch (e) {
    // An explicit reindex is the broad repair: an index too damaged to open is deleted and built from scratch.
    // Another `ore` holding the lock past busy_timeout leaves the file alone: deleting it fails that one.
    if (/^SQLITE_(BUSY|LOCKED)/.test(String((e as { code?: unknown }).code))) throw e;
    discardDamagedIndex(lib);
  }
  const { index, report } = syncIndex(lib);
  index.close();
  return report;
}
