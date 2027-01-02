import { asked as wordsOf } from "../../../packages/core/src/asked";
import { more } from "./more";
import { fold as foldWords, matchSpans, nameRank, RANK, rankScore } from "./match";
import { CaretRight, ChatCircleDots, Check, Folder, GraduationCap, Rss, X } from "./icons";
import { Command } from "cmdk";
import { flushSync } from "react-dom";
import { LongList } from "./Lite";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { SkillIcon } from "./IconPicker";
import { SkillChips, SkillSaid } from "./Skills";
import { isOther } from "../../../packages/core/src/collection-name";
import { LABEL } from "./Collected";
import { courseThumb, landing, lessonsOf, nextLesson, ore, oreWith, opt, PHONE, rereadLocal, searchFieldsOf, touched, type Intent, type Item, type SearchHit, type Skill, type SourceExcerpt } from "./ore";
import { Formulas } from "./ExerciseText";
import { aiMath } from "./math-md";
import { cellsOnLine, FORMULA } from "./text";
import { Thumb } from "./Thumb";
import { stampBefore } from "./transcript";
import { kindLabel, kindOf } from "./filters";
import { Spinner, useLate, Working } from "./Working";
import { useSwipeDown } from "./phone/sheet";
import { errorText, useFocusWhileMounted } from "./util";
import { Trap } from "./Trap";
import type { MenuAction } from "./Menu";
import { entries, sameLink } from "./paste";
import { feedProof, type FeedData, type FoundFeed } from "./feed-actions";

/** `typed`: a row found only once he types (F136), so one of a set, like an ambience channel, never crowds the list ⌘K opens on. */
/** `sub`: a row that opens a list of its own (a source's Skills, Importance); once he types, its choices are rows too. */
export type Action = { id: string; label: string; hint?: string; keywords?: string[]; typed?: boolean; sub?: MenuAction[]; run: () => void };

type Props = {
  actions: Action[];
  recent: Source[];
  /** Every source: titles are matched here (a course by its own title too), and a hit found in a source's text is titled from it. */
  items: Item[];
  /** The sources are not in yet (just launched): a title he typed can't be matched, so Enter must not fall to Ask (F993). */
  loading?: boolean;
  /** The phone reads skills separately from titles and the passage search. */
  loadingSkills?: boolean;
  skillError?: string | null;
  sourceError?: string | null;
  retrySources: () => Promise<void>;
  skills: Skill[];
  skill: string | null;
  onSkill: (id: string) => void;
  /** Opens a skill's page with its note scrolled to these words. */
  onSkillNote: (id: string, words: string) => void;
  /** Opens a source; `at` is where to land in it (Reader's `jumpTo`). */
  onOpen: (item: string, at?: string) => void;
  /** Ask your library: the query as a question to his sources. Left out on the phone (AI runs on the Mac). */
  onAsk?: (question: string) => void;
  /** A link typed or pasted as the query (D390): follow the feed behind it, or add it as a source. */
  onLink?: { follow: (url: string) => void; add: (url: string) => void };
  /** Opens the Feed at one he follows; a saved chat in the tutor (the Mac). Both are found by name once he types. */
  onFeed?: (url: string) => void;
  onChat?: (id: string) => void;
  /** What can be done with a source, for its row's action page (Tab on the row, D302). */
  sourceActions?: (id: string) => Action[];
  /** The source that is open, for its own lists among ⌘K's rows. */
  openSource?: { id: string; title?: string };
  /** A skill made from the palette (New skill, New collection). */
  /** `here`: Search was still up when it was made, so its page opens. Cancelled meanwhile, he is somewhere else by now. */
  onCreated: (s: Skill, here: boolean) => void;
  /** New skill… on the Mac: the sidebar's own name field opens at its top, so the palette guesses no
   *  collection for it. Left out on the phone, which names the skill here. */
  onNewSkill?: () => void;
  /** Reveal or rename the collection heading in the sidebar or the phone’s Skills list. */
  onCollection?: (collection: string, rename: boolean) => void;
  onClose: () => void;
  /** The search a row was picked from: this one opens on it again, for Back from the source (the phone). */
  left?: RefObject<{ q: string; unfolded: Set<string> } | null>;
  /** The Search button in a peeked sidebar can disappear while the palette is open. */
  giveBack?: () => HTMLElement | null;
  /** Over Review (controls-08): leaves it as Esc does before an action runs, as if he had closed it first. */
  leave?: () => Promise<void> | undefined;
};

type Source = Pick<Item, "id" | "title" | "type" | "thumbnail">;
/** A line with each of its formulas (`FORMULA`) held as one character, so the line is matched and cut as words are,
 *  and none is cut through. `put` marks them again; a piece is then drawn by `Formulas`. */
function holdFormulas(text: string) {
  const tex: string[] = [];
  const line = text.replace(FORMULA, (m) => String.fromCharCode(0xe800 + tex.push(m) - 1));
  return { line, put: (s: string) => (tex.length ? s.replace(/[\ue800-\uefff]/g, (c) => tex[c.charCodeAt(0) - 0xe800] ?? c) : s) };
}

/** A name with the words he typed marked in it, so he sees why it came up (Obsidian's search); a passage's formulas are drawn. */
const Marked = ({ text, query }: { text: string; query: string }) => {
  const { line, put } = holdFormulas(text);
  const drawn = (key: number, s: string) => <Formulas key={key} text={put(s)} />;
  const out: ReactNode[] = [];
  let from = 0;
  for (const [a, b] of query ? matchSpans(line, query) : []) {
    out.push(drawn(-a - 1, line.slice(from, a)), <mark key={a}>{line.slice(a, b)}</mark>);
    from = b;
  }
  out.push(drawn(-line.length - 1, line.slice(from)));
  return <>{out}</>;
};
/** A row's name: one box in the row, on one line. Loose words and marks in the row's flex are boxes of their own, each
 *  set apart by its gap (a name read as split round the letters he typed), and a long one wrapped out of the row. */
const Name = ({ children }: { children: ReactNode }) => <span className="palette-title" dir="auto">{children}</span>;
/** A source row: its picture (D77), as in every list of sources, then its title. */
const sourceLabel = (i: Source, query = "") => (
  <>
    <Thumb item={i} />
    <Name><Marked text={i.title} query={query} /></Name>
  </>
);

type SkillsById = ReadonlyMap<string, Skill>;
const skillsOf = (item: Item, skills: SkillsById) => item.skills.flatMap((id) => skills.get(id) ?? []);
/** A phone result's last line: its skills, then where in the recording the match is. */
const detailOf = (skills: Skill[], time?: string) => (skills.length || time ? <span className="palette-detail">{skills.map((s) => <SkillSaid key={s.id} skill={s} />)}{time && <span>{time}</span>}</span> : null);

/** A recording's paragraph time belongs beside the skill, as in Review. Never invent one for a cut snippet. */
function excerptOf(item: Item | undefined, words: string) {
  const recording = item && (kindOf(item) === "audio" || item.type === "youtube" || item.video || item.source_file?.endsWith(".vtt"));
  if (!recording) return { text: words, time: undefined };
  // Search wraps a matched word in brackets too. Take the last real cue before it, even when
  // the snippet starts in the preceding paragraph. A fragment like “…00]” tells us no time.
  const mark = Math.max(0, words.search(/\[(?!(?:\d+:)?\d+:\d{2}(?:\.\d+)?\])/));
  const time = stampBefore(words, mark);
  const text = time ? words.slice(Math.max(0, words.lastIndexOf("[", mark - 1))).replace(/^\[[\d:.]+\]\s*/, "")
    : words.replace(/^…[\d:.]+\]\s*/, "…");
  return { time, text };
}

/** The Mac asks for its selected source (`near`: the line its match in the text showed), the phone for its eight title
 *  matches at most. Reuse the current rows as he narrows the query. Reading the list again gives new Item objects. */
function useExcerpts(shown: Item[] | null, near?: string) {
  const [read, setRead] = useState(() => new Map<Item, SourceExcerpt | null>());
  const line = useRef(near); // the one `read` is for: a new line reads again, the last passage standing until it lands
  useEffect(() => {
    const missing = shown?.filter((i) => !read.has(i) || line.current !== near);
    if (!shown || !missing?.length) return;
    let live = true;
    const show = (rows: SourceExcerpt[]) => {
      if (!live) return;
      line.current = near;
      setRead(new Map(shown.map((i) => [i, (missing.includes(i) ? rows?.find((r) => r.id === i.id) : read.get(i)) ?? null])));
    };
    // Skip any rows the pointer passes over within a frame. A missing passage never takes
    // the title or its action away, and a late answer can't paint the next choice.
    const frame = requestAnimationFrame(() => {
      ore<SourceExcerpt[]>("excerpt", ...missing.map((i) => i.path), ...(near ? [opt("near", near)] : [])).then(show, () => show([]));
    });
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
  }, [shown, read, near]);
  return read;
}

const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
/** A phone result has room for one sentence. Lead with the match if it is in the opening paragraph. */
function phoneSourceLabel(item: Item, query: string, skills: SkillsById, passage: SourceExcerpt | null | undefined) {
  const { text: read, time } = excerptOf(item, passage?.text ?? "");
  const { line: text, put } = holdFormulas(read);
  const at = matchSpans(text, query)[0]?.[0] ?? 0;
  const sentence = sentences.segment(text).containing(at);
  let line = sentence?.segment.trim() ?? "";
  // Roughly three lines at the default size. Keep the match in sight even in a long sentence.
  const offset = at - (sentence?.index ?? 0);
  if (offset > 70) line = "…" + line.slice(offset - 54).replace(/^\S{0,32}\s+/, "");
  if (line.length > 104) line = Array.from(line).slice(0, 104).join("").replace(/\s+\S{0,28}$/, "") + "…";
  return (
    <>
      <Thumb item={item} format={kindOf(item)} iconSize={16} />
      <span className="palette-result">
        <Name><Marked text={item.title} query={query} /></Name>
        {line && <span className="palette-passage" dir="auto"><Marked text={put(line)} query={query} /></span>}
        {detailOf(skillsOf(item, skills), time)}
      </span>
    </>
  );
}

/** An exercise's row: its question, then the words found in its answer, which alone don't say which exercise it is. */
export const exerciseLine = (question: string, found: string) =>
  bare(question).includes(bare(found)) ? found : `${question} ${found}`;
/** Without the brackets and … a search puts in, which a question may hold too. */
const bare = (s: string) => s.replace(/[[\]…]/g, "").replace(/\s+/g, " ").trim();

/** The field, arrows and Enter never wait on a preview. A match (`hit`) previews the passage it is in; one in his own
 *  highlight, note or exercise is its words. */
function SourcePreview({ item, skills, hit, query }: { item: Item; skills: SkillsById; hit?: Hit; query: string }) {
  const shown = useMemo(() => [item], [item]);
  const own = hit?.what && hit.snippet;
  const read = useExcerpts(own ? null : shown, hit?.snippet).get(item);
  const passage = own ? { text: own } : read;
  const waiting = useLate(passage === undefined, 400);
  const { text, time } = excerptOf(item, passage?.text ?? "");
  return (
    <aside className="palette-preview" aria-label="Source preview">
      <div className="preview-meta">
        <span>{kindLabel(kindOf(item))}</span>
        <SkillChips ids={item.skills.filter((id) => skills.has(id))} skills={[...skills.values()]} pill />
        {time && <span>{time.padStart(5, "0")}</span>}
      </div>
      {passage ? <div className="preview-text" dir="auto">{own ? snippet(own, query) : <Marked text={text} query={query} />}</div>
        : passage === null ? "Preview unavailable"
        : waiting && <Working label="Loading preview…" />}
    </aside>
  );
}

/** `score` ranks a row against the query in place of cmdk's fuzzy match on `value`; without one, its
 *  `name` (else `value`) is ranked by `nameRank` and its `keywords` as aliases (`rowScore`). */
type Row = { value: string; name?: string; score?: number; label: ReactNode; extra?: ReactNode; keywords?: string[]; /** Opens another page of the palette rather than closing it. */ stay?: boolean; run: () => void };
type Group = { heading: string; score: number; rows: Row[]; scores: number[] };

/** Only the Mac's empty field groups commands by task. Once he types, their full names (including “Go to”)
 *  and aliases compete with every other result in one ranking (D401). */
const TASKS = ["This source", "Practice", "Capture", "Go to", "Organize", "Preferences"] as const;
const taskOf = (id: string): typeof TASKS[number] => {
  if (["review", "review-skill", "tutor", "tutor-new"].includes(id)) return "Practice";
  if (["add", "file", "add-tab", "feed-check"].includes(id)) return "Capture";
  if (id.startsWith("go-") || ["home", "all", "back"].includes(id)) return "Go to";
  if (["ambience", "ambience-stop", "sidebar", "settings", "shortcuts", "bigger", "smaller", "size-default"].includes(id) || /^(theme|chips|width|page|font|spacing|detail):/.test(id)) return "Preferences";
  if (id.startsWith("skill-") || ["new-skill", "edit-skill", "delete-skill", "new-collection", "filter"].includes(id)) return "Organize";
  return "This source";
};

/** A group's rows that match, best first (a tie keeps their order: last touched, or the list's), cut to `max`;
 *  `fixed` scores every row alike (a link's rows, the matches in the text). */
export function rankGroup<R extends Pick<Row, "value" | "name" | "score" | "keywords">>(heading: string, rows: R[], query: string, fixed?: number, max = Infinity) {
  const scored = rows
    .map((row) => ({ row, s: fixed ?? row.score ?? (query ? rowScore(row.name ?? row.value, row.keywords, query) : 1) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, max);
  return { heading, score: scored[0]?.s ?? 0, rows: scored.map((x) => x.row), scores: scored.map((x) => x.s) };
}

/** Every row best first, whatever its group (Raycast and Superhuman rank one list): a tie goes to the group
 *  given first, then to the row's place in it. Rows of one group that follow each other share its heading,
 *  so a heading shows again only when a better row of another group came between: "art" lists the skill
 *  Art, then the sources that start with it, then the skill Smart home, under Skills again. */
export function orderGroups<R>(groups: { heading: string; rows: R[]; scores: number[] }[]) {
  const all = groups
    .flatMap((g, gi) => g.rows.map((row, ri) => ({ row, gi, ri, s: g.scores[ri]! })))
    .sort((a, b) => b.s - a.s || a.gi - b.gi || a.ri - b.ri);
  const runs: { heading: string; score: number; rows: R[]; scores: number[] }[] = [];
  for (const x of all) {
    const last = runs.at(-1);
    if (last && last.heading === groups[x.gi]!.heading) {
      last.rows.push(x.row);
      last.scores.push(x.s);
    } else runs.push({ heading: groups[x.gi]!.heading, score: x.s, rows: [x.row], scores: [x.s] });
  }
  return runs;
}
/** A match in the text: `what` names a match that isn't in the source's own text; `at` is where it lands (Reader's `jumpTo`). */
type Hit = { key: string; item?: string; skill?: string; title: string; what?: string; at?: string; snippet?: string; matches?: number };
/** A naming step, Raycast-style: the input names the thing, ↵ makes it, Esc goes back. */
/** A source's page may show one of its lists (`list`: skills or importance); `direct`: opened from ⌘K's own list, so Esc goes back there. */
type Page = { kind: "skill"; collection: string } | { kind: "collection" } | { kind: "source"; id: string; title: string; list?: string; direct?: boolean };
/** The source a row stands for, if it is one: a title match, a recent one, or a match in its text. */
const sourceOf = (value: string, hits: Hit[]) => (value.startsWith("source ") ? value.slice(7) : hits.find((h) => h.key === value)?.item);

/** Matches in the text, a list per source (or skill note), in the order the first of each came: ⌘K lists a
 *  source once with how many places match, its other matches folded under it (Obsidian's search), so a long title
 *  isn't repeated for every key point that holds the words (Tyler 2026-12-09). */
export function bySource<H extends Pick<Hit, "key" | "item" | "skill">>(hits: H[]): H[][] {
  const lists = new Map<string, H[]>();
  for (const h of hits) {
    const k = h.item ?? `skill ${h.skill ?? h.key}`;
    lists.set(k, [...(lists.get(k) ?? []), h]);
  }
  return [...lists.values()];
}

const TITLES = 8;
/** Text that ends in a script read right to left, where → is the key back into the word. */
const RTL_END = /[\p{sc=Arabic}\p{sc=Hebrew}\p{sc=Syriac}\p{sc=Thaana}\p{sc=Nko}][^\p{L}]*$/u;

const titledIn = (listed: Pick<Item, "id" | "title">[], query: string) => listed.filter((i) => nameRank(i.title, query) > 0).map((i) => i.id);

/** The matches "In the text" lists: a source listed above for its title goes, as its row there opens it;
 *  one listed only for its author, skill or type keeps its match, with its snippet and where it lands. */
export const textHits = <H extends Pick<Hit, "item">>(hits: H[], listed: Pick<Item, "id" | "title">[], query: string) => {
  const titled = new Set(titledIn(listed, query));
  return hits.filter((h) => !h.item || !titled.has(h.item));
};

/** ⌘K: recent sources, actions, skills, sources and courses by title, then sources whose text matches
 *  (`ore search`, SQLite FTS5) in their own group below. */
export function Palette({ actions, recent, items, loading, loadingSkills, skillError, sourceError, retrySources, skills, skill, onSkill, onSkillNote, onOpen, onAsk, onLink, onFeed, onChat, sourceActions, openSource, onCreated, onNewSkill, onCollection, onClose, left, giveBack, leave }: Props) {
  const [q, setQ] = useState(left?.current?.q ?? "");
  const pasted = useRef<string | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const query = q.trim();
  const link = !page && onLink ? linkOf(q) : null;
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const skillById = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);
  const byRecent = useMemo(() => [...items].sort((a, b) => touched(b).localeCompare(touched(a))), [items]);
  const recentIds = useMemo(() => PHONE ? byRecent.map((i) => i.id).join("\n") : null, [byRecent]);
  /** What else a source is known by, as in a list's search (`searchFields`): its course, author, site, skills and type. */
  const fieldsOf = useMemo(() => searchFieldsOf(items, skills), [items, skills]);
  // Rank the library once per query. Moving through the results, showing a preview or receiving
  // text hits shouldn't score every source again. Only build labels for the eight rows that won.
  const titles = useMemo(() => {
    const courses = !page && query ? [...new Map(items.flatMap((i) => i.course ? [[i.course.id, i.course] as const] : [])).values()] : [];
    const rows = courses.map((course) => ({ value: `course ${course.id}`, score: nameRank(course.title, query), course }));
    // A tie keeps the course first, then the last source touched.
    const sources = !page && query ? byRecent.flatMap((item) => {
      if (link && item.url && sameLink(item.url, link)) return [];
      const score = sourceRank(item.title, fieldsOf(item), query);
      return score ? [{ value: `source ${item.id}`, score, item }] : [];
    }) : [];
    return rankGroup("Sources", [...rows, ...sources], query, undefined, TITLES);
  }, [items, query, page, byRecent, fieldsOf, link]);
  const listed = useMemo(() => titles.rows.flatMap((r) => "item" in r ? [r.item] : []), [titles]);
  const [foundFeed, setFoundFeed] = useState<{ from: string; feed: FoundFeed | null } | null>(null);
  const linked = useMemo(() => link ? linkRows(link, foundFeed?.from === link ? foundFeed.feed : undefined, items) : [], [link, foundFeed, items]);
  // An exact link has its own row above the titles. Include it in the same bounded read.
  const openLink = linked.find((row) => row.kind === "open");
  const have = openLink && byId.get(openLink.id);
  const previews = useMemo(() => have ? [have, ...listed].slice(0, TITLES) : listed, [have, listed]);
  const excerpts = useExcerpts(PHONE ? previews : null);
  /** Null until this search answers. Ask your library waits, so Enter never sends words to the tutor
   *  that a passage holds (F1007), or opens a result from the preceding query. */
  const [matches, setMatches] = useState<Hit[] | null>(null);
  const hits = matches ?? [];
  /** The sources listed by title for what is typed. */
  const titled = useRef<string[]>([]);
  /** The sources whose other matches in the text he unfolded. */
  const [unfolded, setUnfolded] = useState<Set<string>>(left?.current?.unfolded ?? new Set());
  // A phone tap opens a result directly. Only draw the keyboard selection once he uses the arrows.
  const [arrowing, setArrowing] = useState(false);
  // Each search starts folded: one unfolded for other words is no reason to open it now.
  const [searchedFor, setSearchedFor] = useState(q);
  if (searchedFor !== q) {
    setSearchedFor(q);
    if (arrowing) setArrowing(false);
    setMatches(null);
    if (unfolded.size) setUnfolded(new Set());
  }
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const listError = [sourceError, query && skillError && `Couldn’t load skills. ${skillError}`].filter(Boolean).join(" ");
  const searchError = !page && [listError, error].filter(Boolean).join(" ");
  const [busy, setBusy] = useState(false);
  /** ⌘ held: the first nine rows show ⌘1–⌘9 and that key runs the row (Raycast). Set only by a ⌘ press
   *  after the palette opened, so the ⌘ still held from ⌘K does not flash the numbers. */
  const [numbers, setNumbers] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  useFocusWhileMounted(inputRef, giveBack);
  const sheet = useRef<HTMLDivElement>(null);
  useSwipeDown(sheet, onClose, PHONE);

  /** One row per match, each landing on its own place: the words in the text, a highlight's popup,
   *  the words in a source note or a skill note. */
  const toHits = (rows: SearchHit[]): Hit[] => {
    const out: Hit[] = [];
    for (const r of rows) {
      if (r.kind === "skill-notes") {
        out.push({ key: `skill notes ${r.ref}`, skill: r.ref, title: skillById.get(r.ref)?.name ?? r.title, what: "Skill note", snippet: r.snippet });
        continue;
      }
      const item = r.item ?? (r.kind === "item" ? r.ref : undefined);
      if (!item) continue;
      const intent = r.kind === "annotation" ? r.title.split(":")[0]?.split(",").map((key) => LABEL[key as Intent] ?? "Highlight").join(" · ") : undefined;
      out.push({
        key: `text ${r.kind} ${r.ref}`,
        item,
        title: byId.get(item)?.title ?? r.title,
        what: intent ? intent : r.kind === "notes" ? "Source note" : r.kind === "card" ? "Exercise" : undefined,
        at: landing(r, query),
        // An exercise's formulas are written as an AI writes them, `$x$`.
        snippet: r.kind === "card" ? aiMath(exerciseLine(r.title, r.snippet)) : r.snippet,
        matches: r.matches,
      });
    }
    return out;
  };

  useEffect(() => {
    const paste = pasted.current === q;
    pasted.current = null;
    if (page || query.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      // Exclude the titles already listed before limiting sources. On the phone the order is
      // last touched first (no bm25), including when more than 500 sources match.
      oreWith<SearchHit[]>(recentIds, "search", opt("query", query), "--fold",
        ...(PHONE ? ["--limit", "500"] : []),
        ...(recentIds ? ["--within"] : []),
        ...(titled.current.length ? [opt("without", titled.current.join(","))] : []),
      ).then(
        (rows) => {
          if (!live) return;
          const found = toHits(rows);
          setMatches(found);
          // Back from a result restores the places he had opened.
          for (const h of found) if (h.item && unfolded.has(h.item) && (h.matches ?? 0) > 1) void fold([h], true);
          setError(null);
        },
        (e) => {
          if (!live) return;
          setMatches([]);
          // Said in the foot, so a search that failed never reads as "No matches".
          setError(`Couldn’t search the text: ${errorText(e)}`);
        },
      );
    }, paste ? 0 : 150);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, page, searchAttempt, recentIds]);

  const retry = async () => {
    inputRef.current?.focus();
    setRetrying(true);
    try {
      // A list retry requests its own refresh and waits for skills too.
      await rereadLocal({ lists: !listError });
      // The field stays editable while the phone checks for downloads.
      // A new query already has its own read and must keep its results.
      if (error && inputRef.current?.value === q) {
        // Leave the retry visible until this passage search settles or the query changes.
        if (query.length < 2) setError(null);
        else {
          setMatches(null);
          setSearchAttempt(n => n + 1);
        }
      }
      if (listError) await retrySources();
    } catch (e) {
      if (inputRef.current?.value === q) setError(errorText(e));
    } finally {
      setRetrying(false);
    }
  };
  /** The query is one link: the rows are what to do with it. */
  useEffect(() => {
    if (!link) return;
    let live = true;
    const t = setTimeout(() => {
      ore<FoundFeed>("feed", "find", link).then(
        (feed) => live && setFoundFeed({ from: link, feed }),
        () => live && setFoundFeed({ from: link, feed: null }),
      );
    }, 400); // as the add box waits: a link typed by hand is not looked up at every letter
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [link]);

  const open = (p: Page | null) => {
    setPage(p);
    setQ("");
    setError(null);
    // A row clicked with the pointer took focus to the list: the next page's typing goes in its field.
    inputRef.current?.focus();
  };

  const up = useRef(true);
  useEffect(() => {
    up.current = true; // again after React's dev remount
    return () => void (up.current = false);
  }, []);
  const create = async (name: string) => {
    if (!page || page.kind === "source" || !name || busy) return;
    setBusy(true);
    try {
      const made = await ore<Skill>("skills", "add", opt("name", name), opt("collection", page.kind === "skill" ? page.collection : ""));
      const here = up.current;
      if (here) {
        onClose();
        await leave?.();
      }
      onCreated(made, here);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  // The palette ranks rows itself: search hits arrive after the query changes, and cmdk's own
  // sort (which reorders DOM nodes on each keystroke) misses groups that mount later.
  const group = (heading: string, rows: Row[], fixed?: number) => rankGroup(heading, rows, query, fixed);
  /** A match in the text as a row; `under` is one folded under its source's row: no picture or title again. */
  const hitRow = (h: Hit, under = false): Row => {
    const item = h.item ? byId.get(h.item) : undefined;
    const { text, time } = excerptOf(PHONE && !h.what ? item : undefined, h.snippet ?? "");
    const skill = h.skill ? skillById.get(h.skill) : undefined;
    return {
      value: h.key,
      label: (
        <>
          {h.item && !under && <Thumb item={item ?? { type: "article", thumbnail: undefined }} format={PHONE && item ? kindOf(item) : undefined} />}
          <span className={`palette-hit${under ? " under" : ""}`}>
            {PHONE && h.what && <small className="palette-kind">{h.what}</small>}
            {!under && <span className="title"><span>{skill ? <SkillSaid skill={skill}><Marked text={h.title} query={query} /></SkillSaid> : <Marked text={h.title} query={query} />}</span>{!PHONE && h.what && <span className="what">{` · ${h.what.toLowerCase()}`}</span>}</span>}
            {text && <span className="sub" dir="auto">{under && !PHONE && h.what && <bdi>{h.what} · </bdi>}{snippet(text, query)}</span>}
            {PHONE && item && detailOf(under ? [] : skillsOf(item, skillById), time)}
          </span>
        </>
      ),
      run: h.skill ? () => onSkillNote(h.skill!, query) : () => onOpen(h.item!, h.at),
    };
  };

  const inText = bySource(textHits(hits, listed, query));
  const placesOf = (l: Hit[]) => l[0]!.matches ?? l.length;
  /** The sources whose other matches are being read, by the words asked: a second press meanwhile folds them, and asks nothing. */
  const reading = useRef(new Map<string, Set<string>>());
  const [, setReading] = useState(0);
  const isReading = (id: string) => !!reading.current.get(q)?.has(id);
  const fold = async (l: Hit[], restore = false) => {
    const id = l[0]!.item!;
    const close = () => setUnfolded((u) => new Set([...u].filter((x) => x !== id)));
    if (!restore) {
      if (unfolded.has(id)) return close();
      setUnfolded((u) => new Set([...u, id]));
    }
    if (l.length >= placesOf(l) || isReading(id)) return;
    const out = reading.current.get(q) ?? new Set<string>();
    reading.current.set(q, out.add(id));
    setReading((n) => n + 1);
    try {
      const others = toHits(await ore<SearchHit[]>("search", opt("query", query), opt("only", id)));
      if (inputRef.current?.value !== q) return;
      // Null: he changed the words and back meanwhile, so a new search is on its way.
      setMatches((m) => m && [...m, ...others.filter((o) => !m.some((h) => h.key === o.key))]);
      setError(null);
    } catch (e) {
      if (inputRef.current?.value !== q) return;
      close();
      setError(`Couldn’t search the text: ${errorText(e)}`);
    } finally {
      out.delete(id);
      setReading((n) => n + 1);
    }
  };
  // The first match he opened comes into view: under the list's last row nothing seemed to happen.
  useEffect(() => {
    if (!PHONE && unfolded.size) sheet.current?.querySelector('[cmdk-item][data-selected="true"] + [cmdk-item]:has(.under)')?.scrollIntoView({ block: "nearest" });
  }, [unfolded, matches]);

  // His feeds and saved chats, read once, at the first letter. A read that fails only leaves these rows out.
  // Chats that say his words, beside the ones named for them: a chat's name is often only its first question.
  const [saying, setSaying] = useState<{ q: string; rows: { id: string; title: string; found?: string }[] }>({ q: "", rows: [] });
  useEffect(() => {
    if (!onChat || page || query.length < 3) return;
    let live = true;
    const t = setTimeout(() => void ore<{ id: string; title: string; found?: string }[]>("chat", opt("find", query)).then((rows) => live && setSaying({ q: query, rows: rows.slice(0, 5) }), () => {}), 250);
    return () => void ((live = false), clearTimeout(t));
  }, [query, page]);
  const [kept, setKept] = useState<{ feeds: { url: string; title: string }[]; chats: { id: string; title: string }[] } | null>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (!query || asked.current) return;
    asked.current = true;
    void Promise.all([
      onFeed ? ore<FeedData>("feed").then((d) => d.feeds, () => []) : [],
      onChat ? ore<{ id: string; title: string }[]>("chat").catch(() => []) : [],
    ]).then(([feeds, chats]) => up.current && setKept({ feeds, chats }));
  }, [query]);

  const collections = [...new Set(skills.flatMap((s) => (s.collection ? [s.collection] : [])))];
  /** The text search for these words has not answered yet. */
  const searching = !page && query.length >= 2 && matches === null;
  /** One of a set (a skill to file under, an importance) waits until he types. */
  const shownNow = (a: Action) => !!query || !a.typed;
  /** A row that opens a list, with what is picked in it. */
  const subRow = (a: Action, on: Extract<Page, { kind: "source" }>): Pick<Row, "extra" | "stay" | "run"> => ({
    extra: <><span className="sub">{a.sub!.filter((b) => b.checked).map((b) => b.label).join(", ")}</span><CaretRight size={12} aria-hidden="true" /></>,
    stay: true,
    run: () => open({ ...on, list: a.id }),
  });
  let groups: Group[];
  if (page?.kind === "source") {
    // A source's own actions (Raycast's action panel, Dice UI's command-stack): what its ⋯ menu offers,
    // narrowed by what he types.
    const all = sourceActions?.(page.id) ?? [];
    // The open source's lists are its own menu's, so one no list holds (archived, a post not saved yet) has them too.
    const list = page.list && (page.direct ? actions : all).find((a) => a.id === page.list)?.sub;
    groups = [group("", list
      ? list.map((b) => ({ value: b.label, label: <>{b.icon}<Name>{b.label}</Name></>, extra: b.checked && <Check size={12} aria-label="Picked" />, run: page.list === "importance" && b.checked ? () => {} : b.run }))
      : all.filter(shownNow).map((a) => ({ value: a.label, label: a.label, keywords: a.keywords, ...(a.sub ? subRow(a, page) : { extra: a.hint && <kbd>{a.hint}</kbd>, run: a.run }) })))];
  } else if (page) {
    // "Other" is the skills in no collection, so naming it adds a skill there, as naming a collection that exists adds one to it.
    const other = page.kind === "collection" && isOther(query);
    const exists = page.kind === "collection" && (other ? "Other" : collections.find((c) => c.toLowerCase() === query.toLowerCase()));
    groups = query
      ? [
          {
            heading: "",
            score: 1,
            scores: [1],
            rows: [
              page.kind === "collection"
                ? { value: "create", label: <Name>{exists ? <>Add a skill to “{exists}”</> : <>Create collection “{query}”</>}</Name>, run: () => open({ kind: "skill", collection: other ? "" : exists || query }) }
                : { value: "create", label: <><Name>Create skill “{query}”</Name>{page.collection && <span className="sub">in {page.collection}</span>}</>, run: () => void create(query) },
            ],
          },
        ]
      : [];
  } else {
    // A course (D79) is one row, matched by its own title, that opens the lesson to read next, as its
    // row in the source list does; its lessons match by their own titles like any source.
    const byTitle: Group = {
      ...titles,
      rows: titles.rows.map((row): Row => {
        if ("item" in row) {
          const i = row.item;
          // A lesson names its course: "Skills" alone doesn't say which one it is from.
          return {
            value: row.value,
            label: PHONE ? phoneSourceLabel(i, query, skillById, excerpts.get(i)) : sourceLabel(i, query),
            extra: i.course && <span className="sub course-of">{i.course.title}</span>,
            run: () => onOpen(i.id),
          };
        }
        const lessons = lessonsOf(items, row.course.id);
        const thumb = courseThumb(lessons);
        return {
          value: row.value,
          label: (
            <>
              {thumb ? <Thumb item={thumb} /> : <span className="thumb none" aria-hidden="true"><GraduationCap size={12} /></span>}
              <Name><Marked text={row.course.title} query={query} /></Name>
            </>
          ),
          extra: <span className="sub course-of">course</span>,
          run: () => onOpen((nextLesson(lessons) ?? lessons[0]!).id),
        };
      }),
    };
    titled.current = titledIn(listed, query);
    const commands: Action[] = [
      ...actions.filter(shownNow),
      { id: "new-skill", label: "New skill…", keywords: ["add skill", "create skill"], run: () => (onNewSkill ? void run(onNewSkill) : open({ kind: "skill", collection: "" })) },
      { id: "new-collection", label: "New collection…", keywords: ["section", "group", "folder", "create collection"], run: () => open({ kind: "collection" }) },
    ];
    const commandRow = (a: Action): Row => ({
      value: a.label, label: query ? a.label : a.label.replace(/^Go to /, ""), keywords: a.keywords, extra: a.hint && <kbd>{a.hint}</kbd>, run: a.run,
      ...(a.sub && openSource ? subRow(a, { kind: "source", id: openSource.id, title: openSource.title ?? "", direct: true }) : {}),
    });
    groups = [
      // A link (Raycast and Arc put what a pasted link can do first): the source it already is, its feed, adding it.
      group("Link", linked.map((r): Row => {
        return r.kind === "open" && have
          ? { value: `source ${have.id}`, label: PHONE ? phoneSourceLabel(have, query, skillById, excerpts.get(have)) : sourceLabel(have), run: () => onOpen(have.id) }
          : r.kind === "follow"
            ? { value: "link follow", label: <Name>Follow {r.feed?.title ?? siteOf(link!)}</Name>, extra: r.feed && <span className="sub">{feedProof(r.feed)}</span>, run: () => onLink!.follow(link!) }
            : { value: "link add", label: "Add as a source", run: () => onLink!.add(link!) };
      }), 10),
      group("Recent", query ? [] : recent.map((r) => ({ value: `source ${r.id}`, label: sourceLabel(r), run: () => onOpen(r.id) })), 9),
      // Skill pages (D46): stats, skill note, questions and sources. Above sources and actions when as good a
      // match, so the skill he names leads (with nothing typed, below the actions, as before).
      // The phone shows only Recent until he types, as Obsidian's search starts empty: skills and actions filled
      // half the sheet under it (Tyler 2026-12-09); the Skills tab lists the skills, and a word brings an action up.
      group("Skills", PHONE && !query ? [] : [
        ...skills.map((s) => ({
          value: `Go to skill: ${s.name}`,
          name: s.name,
          keywords: ["Go to skill"],
          label: (
            <>
              <SkillIcon icon={s.icon} color={s.color} dot className="palette-icon" />
              <Name><Marked text={s.name} query={query} /></Name>
            </>
          ),
          extra: skill === s.id && <span className="sub">current</span>,
          run: () => onSkill(s.id),
        })),
      ], query ? undefined : 0.9),
      byTitle,
      ...(query ? [group("Actions", commands.map(commandRow))] : PHONE ? [] : TASKS.map((task) => group(task, commands.filter((a) => taskOf(a.id) === task).map(commandRow)))),
      // An archived-only group has no heading on the phone. Keep its name for creation checks above.
      group("Collections", query && onCollection ? collections.flatMap((c): Row[] => PHONE && !skills.some((s) => s.collection === c && !s.archived) ? [] : [
        { value: `collection ${c}`, name: c, keywords: ["collection"], label: <><Folder size={16} className="palette-icon" aria-hidden="true" /><Name>{c}</Name></>, extra: <span className="sub">collection</span>, run: () => onCollection(c, false) },
        { value: `Rename collection ${c}`, name: `Rename collection ${c}`, label: <Name>Rename collection “{c}”…</Name>, run: () => onCollection(c, true) },
      ]) : []),
      group("Feeds", query ? (kept?.feeds ?? []).map((f) => ({ value: `feed ${f.url}`, name: f.title, label: <><Rss size={16} className="palette-icon" aria-hidden="true" /><Name><Marked text={f.title} query={query} /></Name></>, run: () => onFeed!(f.url) })) : []),
      rankGroup("Chats", query ? (kept?.chats ?? []).map((c) => ({ value: `chat ${c.id}`, name: c.title, label: <><ChatCircleDots size={16} className="palette-icon" aria-hidden="true" /><Name><Marked text={c.title} query={query} /></Name></>, run: () => onChat!(c.id) })) : [], query, undefined, 5),
      group("In your chats", saying.q === query ? saying.rows.filter((c) => c.found).map((c) => ({ value: `chat said ${c.id}`, label: <><ChatCircleDots size={16} className="palette-icon" aria-hidden="true" /><Name>{c.title}</Name></>, extra: <span className="sub course-of"><Marked text={c.found!} query={query} /></span>, run: () => onChat!(c.id) })) : [], 0.45),
      // Matches in the text (body, highlights, cards, notes) come last, under their own heading,
      // so a title match is never pushed down by a word deep in a long source.
      group(
        "In the text",
        inText.flatMap((l): Row[] => {
          const [h, ...more] = l;
          if (placesOf(l) < 2) return [hitRow(h!)];
          const open = unfolded.has(h!.item!);
          return [
            {
              ...hitRow(h!),
              // How many places match, and the way to see the others (Obsidian's count and chevron).
              extra: (
                <button
                  className={`palette-more${open ? " open" : ""}`}
                  aria-expanded={open}
                  aria-busy={(open && isReading(h!.item!)) || undefined}
                  aria-label={`${placesOf(l)} matches${open ? "" : ", show all"}`}
                  // The Mac's caret stays in the field, so the arrows and his next word still go to it.
                  onMouseDown={(e) => !PHONE && e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    void fold(l);
                  }}
                >
                  {placesOf(l)}
                  {open && isReading(h!.item!) ? <Spinner /> : <CaretRight size={12} aria-hidden="true" />}
                </button>
              ),
            },
            ...(open ? more.map((m) => hitRow(m, true)) : []),
          ];
        }),
        0.5,
      ),
      // Ask your library (Notion's "Ask AI" in search): first when the query reads as a question, else last.
      group("Ask", onAsk && !link && query.length > 1 && (!(loading || searching || searchError) || asksQuestion(query)) ? [{ value: "ask", label: <Name>Ask your library: “{wordsOf(query).text}”</Name>, run: () => onAsk(wordsOf(query).text) }] : [], asksQuestion(query) ? ASK_QUESTION : 0.25),
    ];
  }
  groups = orderGroups(groups);

  // Keep the highlight on the top row when late search results change what that is.
  const first = groups[0]?.rows[0]?.value ?? "";
  // Set in the same render, not an effect after it: for one paint cmdk held the old row, scrolled it into
  // view, and the list stayed scrolled past its top rows once the highlight moved back up.
  const [picked, setSelected] = useState(first);
  const [shownFirst, setShownFirst] = useState(first);
  if (shownFirst !== first) {
    setShownFirst(first);
    setSelected(first);
  }
  // A highlight that names no row on screen is the top row's: words pasted into the phone's search emptied the
  // list for a moment, cmdk then reported "nothing selected" after the results were in, and Return did nothing
  // (F1008).
  const selected = groups.some((g) => g.rows.some((r) => r.value === picked)) ? picked : first;

  const run = async (f: () => void) => {
    if (left) left.current = { q, unfolded };
    onClose();
    await leave?.();
    f();
  };
  // A naming step keeps the palette open; every other row closes it first.
  const pick = (r: Row) => (r.stay || page?.kind !== "source" && (r.value === "create" || /^New (skill|collection)…$/.test(r.value)) ? r.run() : run(r.run));
  /** The source under the highlight, when its row has an action page to step into. */
  const stepInto = !page && sourceActions ? byId.get(sourceOf(selected, hits) ?? "") : undefined;
  /** The matches of the source under the highlight, when there are others to show or fold. */
  const matching = page ? undefined : inText.find((l) => placesOf(l) > 1 && l[0]!.key === selected);
  const matchesOpen = !!matching && unfolded.has(matching[0]!.item!);
  const checking = retrying || (!!error && searching);
  const retryButton = (
    <button ref={retryRef} className="pill-btn" disabled={checking} aria-keyshortcuts={PHONE ? undefined : "Shift+Tab"} aria-label={checking ? "Checking…" : undefined} onClick={retry}>
      {checking ? <Working label="Checking…" /> : <>Try again{stepInto && <kbd aria-hidden="true">⇧Tab</kbd>}</>}
    </button>
  );
  const quick = groups.flatMap((g) => g.rows).slice(0, 9);
  // Recent doesn't search skills. With no rows yet, keep the sources wait until titles arrive.
  const waitingSkills = !page && !!query && loadingSkills && (!loading || quick.length > 0);

  useEffect(() => {
    const up = (e: KeyboardEvent) => e.key === "Meta" && setNumbers(false);
    const off = () => setNumbers(false);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", off);
    return () => {
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", off);
    };
  }, []);

  const placeholder = !page ? "Search sources or run a command…" : page.kind === "source" ? (page.list === "skills" ? page.title ? `File “${page.title}” under…` : "File under…" : page.list ? page.title ? `How important is “${page.title}”?` : "How important is it?" : `Do what with “${page.title}”?`) : page.kind === "collection" ? "Name the collection…" : page.collection ? `Name the first skill in ${page.collection}…` : "Name the skill…";

  return (
    <Trap>
    <div className="overlay" role="dialog" aria-modal="true" aria-label={PHONE ? "Search" : "Command palette"} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <Command
        ref={sheet}
        className={PHONE && !arrowing ? "panel tap-results" : "panel"}
        label={PHONE ? "Search" : "Command palette"}
        shouldFilter={false}
        value={selected}
        onValueChange={setSelected}
        onKeyDownCapture={(e) => {
          // cmdk moves among mounted options. Give it the whole list before the first
          // navigation key, even if the phone has drawn only the first screen so far.
          if (PHONE && !arrowing && ["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) flushSync(() => setArrowing(true));
          // A button owns Return. Otherwise cmdk activates the selected
          // result before the browser can click Try again, Clear or Cancel.
          if (e.key === "Enter" && (e.target as HTMLElement).closest("button")) e.stopPropagation();
        }}
        onKeyDown={(e) => {
          if (e.key === "Meta") setNumbers(true);
          // ⌘1–⌘9 run a row here, before the app's ⌘1/⌘2 (To read, Done) see them.
          const n = e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && /^Digit[1-9]$/.test(e.code) ? quick[Number(e.code.slice(5)) - 1] : undefined;
          if (n) {
            e.preventDefault();
            e.stopPropagation();
            setNumbers(false);
            pick(n);
          } else if (!PHONE && matching && e.key === "ArrowRight" && !e.repeat && !e.nativeEvent.isComposing && e.keyCode !== 229 && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey && inputRef.current!.selectionStart === q.length && !RTL_END.test(q)) {
            // Once the caret is past his last word, where → does nothing else. ← stays the caret's, to go back into it.
            e.preventDefault();
            void fold(matching);
          } else if (e.key === "Tab" && (!searchError || (!PHONE && !e.altKey && !e.metaKey && !e.ctrlKey))) {
            // Tab on a source always opens its actions (D302). ⇧Tab reaches Try again,
            // as does Tab with no source. WebKit skips buttons unless we focus them.
            e.preventDefault();
            e.stopPropagation(); // Radix would loop back to the field on the same key.
            if (e.target === retryRef.current) inputRef.current?.focus();
            else if (!e.shiftKey && stepInto) open({ kind: "source", id: stepInto.id, title: stepInto.title });
            else retryRef.current?.focus();
          }
          // Esc clears what he typed first, then goes back a page, then closes (Raycast).
          else if (e.key === "Escape" && q) {
            e.preventDefault();
            e.stopPropagation();
            setQ("");
            setError(null);
          } else if (e.key === "Escape" || (e.key === "Backspace" && page && !q)) {
            e.preventDefault();
            e.stopPropagation();
            if (page) open(page.kind === "source" && page.list && !page.direct ? { ...page, list: undefined } : null);
            else onClose();
          }
        }}
      >
        <div className="palette-field">
          <Command.Input
            ref={inputRef}
            className="panel-input"
            value={q}
            // cmdk passes only the value. Read how it arrived before the change handler runs.
            onInputCapture={(e) => {
              const input = e.nativeEvent as InputEvent;
              const value = e.currentTarget.value;
              pasted.current = value !== q && input.inputType === "insertFromPaste" && !input.isComposing ? value : null;
            }}
            onValueChange={(v) => {
              setQ(v);
              setError(null);
            }}
            readOnly={busy}
            placeholder={placeholder}
            spellCheck={false}
            autoComplete="off"
            enterKeyHint={PHONE ? "search" : undefined}
          />
          {/* iOS's search fields clear in place with an ⓧ inside the field; Cancel beside it leaves (Settings, Files). */}
          {PHONE && q && (
            <button
              className="palette-clear"
              aria-label="Clear"
              // Keeps the keyboard up: the field keeps its focus (a pointerdown's default can't be stopped without losing the click).
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQ("");
                setError(null);
                inputRef.current?.focus();
              }}
            >
              <X size={10} aria-hidden="true" />
            </button>
          )}
          {/* The phone has no Esc to leave with, and the sheet fills the screen. The word, as iOS's search fields
              say it (Settings, Mail): a second ✕ beside the field's ⓧ read as the same button twice (Tyler 2026-11-23). */}
          {PHONE && (
            <button className="palette-close" onClick={onClose}>
              Cancel
            </button>
          )}
        </div>
        <Command.List ref={more} className={!PHONE && !page && !query ? "palette-tasks" : undefined}>
          {/* Before a word is typed an empty list has nothing to miss: "No matches" over an empty library said he had searched (F2292). */}
          {!searchError && !waitingSkills && (!page || page.kind === "source") && (query || loading || searching) && <Command.Empty>{loading ? "Loading sources…" : searching ? "Searching…" : "No matches"}</Command.Empty>}
          {groups.map((g, i) => {
            const rows = g.rows.map((r) => {
              const i = numbers ? quick.indexOf(r) : -1;
              return (
                <Command.Item key={r.value} value={r.value} onSelect={() => pick(r)}>
                  {r.label}
                  {i >= 0 ? <kbd>⌘{i + 1}</kbd> : r.extra}
                </Command.Item>
              );
            });
            // Its heading and which showing of it this is, so a group keeps its items while groups move.
            return (
              <Command.Group key={`${g.heading} ${groups.slice(0, i).filter((h) => h.heading === g.heading).length}`} heading={g.heading || undefined}>
                {PHONE ? <LongList upTo={arrowing ? rows.length : 0}>{rows}</LongList> : rows}
              </Command.Group>
            );
          })}
        </Command.List>
        {PHONE && (searchError || waitingSkills) && (
          <div className={searchError ? "phone-error" : "phone-empty"}>
            {searchError ? <><p role="alert">{searchError}</p>{retryButton}</> : <Working label="Loading skills…" />}
          </div>
        )}
        {!PHONE && query && stepInto && <SourcePreview key={selected + stepInto.text_sha256} item={stepInto} skills={skillById} hit={hits.find((h) => h.key === selected)} query={query} />}
        <div className="panel-foot">
          {page && error && <span className="err">{error}</span>}
          {!PHONE && searchError && <><span className="err" role="alert">{searchError}</span>{retryButton}</>}
          <span className="right">
            {page ? (
              <>
                <span>
                  <kbd>↵</kbd> {page.kind === "source" ? "Run" : page.kind === "collection" ? "Next" : "Create"}
                </span>
                <span>
                  <kbd>Esc</kbd> {q ? "Clear" : "Back"}
                </span>
              </>
            ) : (
              <>
                {groups.some((g) => g.rows.length > 0) && (
                  <span>
                    <kbd>↵</kbd> {/^(source |course |text |skill notes |Go to skill|All sources)/.test(selected) ? "Open" : selected === "ask" ? "Ask" : "Run"}
                  </span>
                )}
                {!PHONE && matching && (
                  <span>
                    <kbd>→</kbd> {matchesOpen ? "Fold" : "More matches"}
                  </span>
                )}
                {stepInto && (
                  <span>
                    <kbd>Tab</kbd> Actions
                  </span>
                )}
                <span>
                  <kbd>Esc</kbd> {q ? "Clear" : "Close"}
                </span>
              </>
            )}
          </span>
        </div>
      </Command>
    </div>
    </Trap>
  );
}

/** The one link a query is: one with its scheme, a www. address, or a bare domain with a path (as the add box
 *  reads those). A bare "asp.net" or "socket.io" stays words to search for; null too for a file or a list. */
export const linkOf = (query: string): string | null => {
  const q = query.trim();
  const list = /\s/.test(q) || !/^(https?:\/\/|www\.)|\//i.test(q) ? [] : entries(q);
  return list.length === 1 && list[0]!.kind === "link" ? list[0]!.url : null;
};
const siteOf = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : url);
/** A site's front page, a feed's own address or a YouTube channel is a thing to follow; a page deeper in is a thing to read. */
export const followFirst = (url: string) => {
  if (!URL.canParse(url)) return false;
  const u = new URL(url);
  return /^\/?$|(^|\/)(feed|rss|atom|index)(\.xml)?\/?$|\.(rss|atom)$/i.test(u.pathname) || (/(^|\.)youtube\.com$/i.test(u.hostname) && /^\/(@[^/]+|(channel|c|user)\/[^/]+)(\/(videos|featured)?)?$/.test(u.pathname));
};
export type LinkRow = { kind: "open"; id: string } | { kind: "follow"; feed?: FoundFeed } | { kind: "add" };
/** What a link in ⌘K offers, top first. `feed`: what the lookup found (null: none, or it failed; undefined: still
 *  looking). A link already in the library opens. Follow leads for a front page, a feed or a channel, at once and
 *  whatever the lookup says, so ↵ never waits on it and the top row never changes under it (a follow that finds no
 *  feed says why); for an article Add leads and Follow joins below once its feed is known. A feed's own link can't
 *  be a source, so Add goes. */
export function linkRows(url: string, feed: FoundFeed | null | undefined, items: Pick<Item, "id" | "url">[]): LinkRow[] {
  const have = items.find((i) => i.url && sameLink(i.url, url));
  const lead = followFirst(url);
  const follow: LinkRow[] = feed ? [{ kind: "follow", feed }] : lead ? [{ kind: "follow" }] : [];
  const add: LinkRow[] = have ? [{ kind: "open", id: have.id }] : feed && sameLink(feed.url, url) ? [] : [{ kind: "add" }];
  return have || !lead ? [...add, ...follow] : [...follow, ...add];
}

/** A query that reads as a question: it ends in "?", or starts with a question word and has three words or more. */
export const asksQuestion = (q: string) =>
  /\?\s*$/.test(q) || (/^(what|why|how|who|whom|when|where|which|does|do|did|is|are|was|were|can|could|should|would|will|explain)\b/i.test(q) && q.trim().split(/\s+/).length >= 3);

/** Where Ask your library sits when the query reads as a question: above a name that holds its words,
 *  below one that starts with them. */
const ASK_QUESTION = RANK.WORD_STARTS_WITH + 0.5;

/** A row's score: its name's rank (`nameRank`), else its best alias's (an action's keywords, "Go to skill"),
 *  which counts at most as a little below ACRONYM, as match-sorter's `maxRanking` caps an alias: "ai" finds
 *  Tutor chat by its keyword, below every name that holds or spells "AI", above a source filed under AI. */
export function rowScore(name: string, aliases: string[] | undefined, query: string): number {
  const own = nameRank(name, query);
  if (own) return own;
  const alias = Math.max(0, ...(aliases ?? []).map((k) => nameRank(k, query)));
  return alias ? Math.min(alias, RANK.ACRONYM) - 0.25 : 0;
}

/** A source's score: its title's rank, else, below every rank a name can have, a match in its other fields
 *  (author, site, skill, type) or a typo in its title (`rankScore`, 0.1 to 0.4). What `rankScore` finds in
 *  the title that `nameRank` refused, two letters inside a word ("ai" in "Training"), doesn't count: the
 *  other fields are asked again without the title, so a source filed under AI is still found. */
export function sourceRank(title: string, fields: (string | undefined)[], query: string): number {
  const own = nameRank(title, query);
  if (own) return own;
  let other = rankScore(fields, query);
  if (other >= 0.5) other = rankScore(["", ...fields.slice(1)], query);
  return other > 0 ? 1 + Math.min(other, 0.4) : 0;
}

// A link's label (one pair of brackets inside it: a matched word's) and its address, whole or cut by the snippet's end:
// an address may hold a pair of parentheses, and a title after it.
const LABEL_AND_ADDRESS = String.raw`((?:[^[\]]|\[[^[\]]*\])*)\]\((?:[^()\s]|\([^()\s]*\))*(?:\s+"[^"]*")?\)?`;
const LINK = new RegExp(String.raw`!?\[` + LABEL_AND_ADDRESS, "g");
/** One whose label the snippet's start cut: nothing before its "]" opens it. */
const CUT_LINK = new RegExp("^" + LABEL_AND_ADDRESS);

/** One line of a search snippet: FTS5 brackets the matched words; a bracket around anything else is the
 *  source's own and stays, but a link or image reads as its words. The marks Markdown adds around the words are taken out,
 *  a formula is drawn (one the line's edge cuts goes), and a table's bars are dots. */
export function snippet(text: string, query: string): ReactNode {
  const terms = foldWords(wordsOf(query).text).match(/[\p{L}\p{N}_]+/gu) ?? [];
  const isHit = (s: string) => !s.includes("[") && terms.some((t) => foldWords(s).startsWith(t));
  // What the source's Markdown adds around the words is not why it matched (F380): page markers
  // and other comments (whole, or a page marker cut by the snippet's edge; an arrow in his own words stays), heading and quote marks, code fences, bold and
  // code ticks, a link's brackets and address (whole, or cut by either edge), and the \\ before a mark that is the word's own.
  const table = /^\s*\||(?<!\|)\|\s*$|\|\s+\|/m.test(text);
  const { line: held, put } = holdFormulas(wholeFormulasIn(text, (s) => s.replace(/\[([^[\]]+)\]/g, (m, w: string) => (isHit(w) ? w : m))));
  const line = (table ? cellsOnLine(held) : held)
    .replace(/<!--.*?-->|^[\w ]{0,12}-->|<!--[^>]*$/gs, " ")
    // The search's own brackets hold one matched word ("[softmax](x)"); a link's label holds them inside its own.
    .replace(LINK, (m, label: string) => (isHit(label) ? m : label))
    .replace(CUT_LINK, "$1")
    .replace(/^…?[^\s()]*\/[^\s()]*\.[^\s()]*\)/, "…")
    // Footnote marks, and what a cut left of one; then the stars of italics, on one side of a word (a star between two is the words' own).
    .replace(/\s*\[\^[^[\]\s…]*(?:\]|(?=…$))|(?<=^…)\d+\]/g, "")
    .replace(/```[\w-]*|`|\*\*/g, "")
    .replace(/(?<=^|[\s(…"“])\*(?=[\p{L}\p{N}[])|(?<=[\p{L}\p{N}\].,!?])\*(?=$|[\s).,;:!?…"”])/gu, "")
    .replace(/^(…?)[ \t]*(?:#{1,6}|>|[*+-] \[[ xX]\])(?:[ \t]+|(?=…?$))/gm, "$1")
    .replace(/\s+/g, " ")
    .replace(/^[#>*\-\s]+/, "");
  // A mark the import escaped is the word's own, and an escaped bracket is never the search's.
  const own = (s: string) => put(s.replace(/\\([!-/:-@[-`{-~])/g, "$1"));
  const parts = line.split(/(?<!\\)\[([^[\]]+)(?<!\\)\]/);
  return parts.map((p, i) =>
    i % 2 === 0 ? <Formulas key={i} text={own(p)} /> : isHit(p) ? <mark key={i}>{own(p)}</mark> : own(`[${p}]`),
  );
}

/** A line's `$$` formulas as `Formulas` draws them, `tex` putting right what is inside (it takes the search's brackets
 *  off a match). One the line's edge cuts has half its TeX, so it goes, or stays as words when it holds the match: at
 *  the end when the last `$$` stays open, at the start when words follow the first and either one is left over or what
 *  stands before it reads as cut TeX, or a space or a stop at their edge says they are the prose between two formulas. */
function wholeFormulasIn(text: string, tex: (s: string) => string): string {
  const parts = text.split("$$");
  const words = (s: string) => /\p{L}{2}.* .*\p{L}{2}/su.test(s);
  const left = (s: string) => (tex(s) === s ? "…" : s);
  const [before, after] = parts as [string, string?];
  if (after && !after.includes("\\") && words(after) && (parts.length % 2 === 0 || (before.startsWith("…") && (/[\\{}^]/.test(before) || !words(before) || /^[.,;:)]*\s|\s$/.test(after))))) parts.splice(0, 2, left(before) + after);
  if (parts.length % 2 === 0) parts.splice(-2, 2, parts.at(-2) + left(parts.at(-1)!));
  return parts.map((s, i) => (i % 2 ? `\u0002${tex(s)}\u0003` : s)).join("");
}
