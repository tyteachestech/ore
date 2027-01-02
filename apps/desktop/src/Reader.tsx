import { readerSource } from "./reader-source";
import { land } from "./carry";
import { sourceKeys, store as windowStore } from "./store";
import { openUrl } from "@tauri-apps/plugin-opener";
import { citedRange } from "./cite-pills";
import { ArrowClockwise, AskIcon, Copy, Eraser, Highlighter, Trash, ArrowLeft, CaretDown, CaretLeft, CaretRight, CaretUp, Check, Eye, EyeSlash, MagnifyingGlass, NotePencil, Pause, Play, Question, SidebarRight, Stack, Subtitles, X } from "./icons";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as HoverCard from "@radix-ui/react-hover-card";
import { Children, createContext, Fragment, isValidElement, lazy, memo, Suspense, useContext, type CSSProperties, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent, type TouchEvent, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { prose, rehypeAutoDir, textOf } from "./prose";
import ReactMarkdown, { type Components } from "react-markdown";
import { rehypeMath, remarkPlugins, spoken } from "./math-md";
import { withImages } from "./md-images";
import { FigureView } from "./phone/FigureView";
import { coverOf, FigureZoom, zoomable, type Zoomed } from "./FigureZoom";
import { Collected, CollectedPanel, COLLECTED_ROW, ICON, LABEL, MEANS, type Fit } from "./Collected";
import { useQuestionDraft } from "./Questions";
import { FindBar, onceFound } from "./Find";
import { backStart, frontEnd, unfold, unfoldAcross, unfoldFor } from "./front";
import { SearchButton, SearchField } from "./HeadSearch";
import { blocksOf, boxOf, FocusBox, lastBlockBefore, said, showCell, shown, startBlock, textRange } from "./Focus";
import { paragraphRange, pastStamp, sentenceRange, snapRange } from "./snap";
import { Grab } from "./Grab";
import { still } from "./still";
import { inBox, Marks, ownBox, type Mark } from "./Marks";
import { Finish, finishedTo, type Reveal } from "./Finish";
import { Grow } from "./Grow";
import { breakList, bulletOnSpace, fromBullets, showBullets } from "./list-keys";
import { HideVeil } from "./HideVeil";
import { drafting } from "./drafting";
import { ExerciseText } from "./ExerciseText";
import { escTaken, Hint } from "./Hint";
import { Thumb, thumbSrc } from "./Thumb";
import { useNowPlaying } from "./now-playing";
import { SkillIcon } from "./IconPicker";
import { inTextField, is, isLoose, label, useKeymap } from "./keys";
import { more } from "./more";
import { wayBack } from "./way-back";
import { Comeback } from "./Comeback";
import { COMEBACK_KEEP_MS, COMEBACK_READ_ON_CHARS, comebackDue } from "./comeback-due";

/** Sources whose opening asked where he stopped, kept past a remount of the reader (comeback-due.ts). */
const comebacks = new Map<string, { to: number; at: number }>();
import { followTalk, keepSpot, PLACE_CAME, sendPlaces, standAt, takeRefused, type Place } from "./places";
import { bigger, keepPlace, placeAt, placeHeld, placeIn, placeOf, slabOfPlace, smaller, toPlace } from "./reading";
import { afterPaint, slicesFor } from "./pace";
import { ask as drawNext, blockBefore, drawn as slabDrawn, enter, fill, rectOf, reveal as layOut, isParked, slabAt, slabsIn, tend, tending, wanted, holding as drawHeld } from "./slabs";
import { againIn, define, lookable, wordAt } from "./lookup";
import { Explain } from "./Explain";
import { citeMarks, citeQuote, citeSources, copyCited, copyLinks, tableOut, type Cited } from "./cite";
import { momentUrl, objectAt, objectMenu, passageUrl, type TextObject } from "./reader-object";
import { askFirst, closesOnly, group, MoreButton, WithMenu, type MenuAction } from "./Menu";
import { findChapterEnds, Margin, type ChapterEnd, type MarginHandle } from "./Margin";
import type { LinkTarget, NoteEditorHandle, SourceQuote } from "./editor/NoteEditor";
import { headingAt, sourceHeadings } from "./source-headings";
import { CodeBlock } from "./Code";
import { clickBelow, copyNote, noteWritten, SidePanel, SidePanelFrame, SourceNoteBody, useSourceNote, type SideTab } from "./Notes";
import { Position, ReadingSections, stepSection, titleOf } from "./Outline";
import { openOriginal, playerLink, originalLabel, pathOf, pubDate, revealInFinder } from "./original";
import { change } from "./change";
import { sourceActions } from "./list-actions";
import { awayOf, onHisScroll, pull, third } from "./follow";
import { draftKey, FIELDS, highlights, marksAfter, tintOf, type Field } from "./highlights";
import { hasMark, marksOf, markText, withMarks, withMarkText } from "../../../packages/core/src/marks";
import { lineFor } from "../../../packages/core/src/text-map";
import { headingFor, lookedUp } from "./heading-link";
import { motionMs } from "./glide";
import { keptPostHistory } from "./import-actions";
import { INTENTS, ore, opt, PHONE, rereadLocal, visible, whileOut, type Annotation, type CardFull, type ChapterFeedback, type Doc, type Intent, type Item, type KeptPost, type Priority, type Skill } from "./ore";
import { SkillChip, skillMade, SkillPicker } from "./Skills";
import { sourceImportanceActions } from "./importance";
import { chunks, passagesIn, pageChunks, pageOf, quoteIn, footnotes, noteRuns, rehypeNotes, shownLength, hitTest, holderOf as holding, indexText, rangeFor, skeletonOffset, sourceHint, sourceQuote, sourceSkeleton, wholeMath, type TextIndex } from "./text";
import { VIDEO_END, alignWords, skeletonRange, wordAtOffset, wordAtTime } from "./transcript";
import { byTime, sectionStep, topLevel } from "./sections";
import { glow, LampRing, pulse } from "./Lamp";
import { firstFrom, sentences, Speaker, speechAvailable, speechTrouble, wholeSentences } from "./listen";
import { clock, MAX_RATE, MIN_RATE, Speed, useAudio, useYouTube, VideoPlayer, type Parts, type Player } from "./Video";
import { ownsMediaKey } from "./media-keys";
import { FillingLine, useFilling } from "./Filling";
import { brief, count, errorText, focusQuietly, inQuotes, kept, load, onLeave, readingFor, save, useFocusBack, useLibraryChanges, type Notify } from "./util";
import { TitleField } from "./TitleField";
import { GAP, marginPlace, popupPlace, type Aim } from "./popup-place";
import { TablesLine } from "./Tables";
import { addAudiobook, AUDIOBOOK_SLOT, audiobookBusy, audiobookChanged, pickAudiobook, useAudiobookChanged } from "./Audiobook";
import type { Progress } from "./Toast";
import { MARKS, UNDER, paint, unpaint, unpaintAll } from "./paint";
import { Working } from "./Working";
import { ReadingLooks } from "./phone/ReadingLooks";
import { letDown, sheetLayer, useSwipeDown } from "./phone/sheet";
import { tick } from "./phone/haptics";
import { Trap } from "./Trap";
import { edgeTurn } from "./edge-turn";

/** The room iOS's selection handle takes under the last line it ends on: its dot, and a finger's reach on it. */
const HANDLE = 24;
/** Whether two selections start or end at the same place, as before and after one handle moves. */
const keepsEnd = (a: Range, b: Range) => a.compareBoundaryPoints(Range.START_TO_START, b) === 0 || a.compareBoundaryPoints(Range.END_TO_END, b) === 0;

/** Enrichment runs he started with Try again, by source, so leaving and opening it again never starts a second. */
const enriching = new Map<string, Promise<unknown>>();
/** Chapter recalls whose feedback is on its way, by source and the recall's time, kept the same way. */
const asking = new Map<string, Promise<ChapterFeedback>>();
/** Listening speed, kept apart from a video's (D50): a voice and a speaker don't match at 1x. */
const LISTEN_RATE = "ore.listen.rate";
/** The chapter block's prompts (D115): shown on empty lines, never saved. */
type Practice = { practice: true; heading: string; prompts: string[]; done: (text: string | null) => void };
/** `pending`: an exercise for a source being opened, started once it has loaded. */
export type PracticeRef = {
  current: ((exercise: { heading: string; prompts: string[] }, done: (text: string | null) => void) => void) | null;
  pending: { item: string; exercise: { heading: string; prompts: string[] }; done: (text: string | null) => void } | null;
};
const CHAPTER_PROMPTS = ["The claim this chapter makes", "One example or piece of evidence", "What it changes for you"];

// The highlight note's placeholder (D94, D126); never prefilled. A plain highlight's note is open: any
// thought he has while reading. A key point asks why it holds (self-explanation), a question asks for
// a guess first (prediction): those two are tested later, so their prompts pay off.
const Original = lazy(() => import("./OriginalPage"));
const Slides = lazy(() => import("./OriginalSlides"));

const FIELD_NAME: Record<Field, string> = { keep: "Note", question: "Question", apply: "Plan" };
const PLACEHOLDER: Record<Intent, string> = {
  keep: "Note…",
  card: "This works because…",
  question: "My question / my guess…",
  apply: "I'll try this on…",
};

// Raw HTML never renders (skipHtml): documents come from the web and this webview can run `ore`.
// That also drops the `<!-- page N -->` / `<!-- chapter N -->` markers. Links open in the browser.
// Math is `$$…$$` only (intake writes inline TeX that way), so a price's `$` never reads as math (math-md.ts).
const rehypePlugins = [rehypeMath, rehypeAutoDir] as NonNullable<Parameters<typeof ReactMarkdown>[0]["rehypePlugins"]>;
// A click on a link is handled by the reader (`followLink`). Footnotes (`footnotes` in text.ts) keep
// their "^" in the text for the index, drawn as a small raised number.
const caret = (children: ReactNode) => (typeof children === "string" && children.startsWith("^") ? <><span className="fn-caret">^</span>{children.slice(1)}</> : children);
/** A footnote mark's note: the next one with its number after it (a book's chapters number theirs
 *  from 1 again), else the first. */
function noteFor(mark: Element): Element | undefined {
  const id = mark.getAttribute("href")?.match(/^#(fn-.+)$/)?.[1];
  if (!id) return undefined;
  const all = Array.from(mark.ownerDocument.querySelectorAll(`[id="${CSS.escape(id)}"]`));
  return all.find((n) => mark.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) ?? all[0];
}

/** The note's text without its number or the marks of its own notes, for the preview a mark shows. */
function noteText(mark: Element): string {
  const block = noteFor(mark)?.closest("p, li")?.cloneNode(true) as Element | undefined;
  if (!block) return "";
  block.querySelectorAll("a.fn, a.fn-back").forEach((a) => a.remove());
  return (block.textContent ?? "").replace(/^[:\s]+/, "").trim();
}

/** The tallest a hover preview gets (`.tip`, six lines), to keep it in the window. */
const TIP_HEIGHT = 140;

/** A highlight the core couldn't place: its "text not found in item <id>" gives him nothing to do. */
const placeError = (e: unknown) => {
  const why = errorText(e);
  return /text not found in item/.test(why) ? "Couldn’t highlight across that part. Try starting or ending it on a nearby word." : why;
};

const components: Components = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  a: ({ href, children }) => {
    const fn = href?.match(/^#fn(ref)?-(.+)$/);
    if (fn) return (
      <a href={href} id={fn[1] ? `fn-${fn[2]}` : `fnref-${fn[2]}`} className={fn[1] ? "fn-back" : "fn"} draggable={false}>
        {caret(children)}
      </a>
    );
    return <a href={href} draggable={false}>{children}</a>;
  },
  table: ({ children }) => <DocTable>{children}</DocTable>,
  th: ({ children, style }) => <ColumnHead style={style}>{children}</ColumnHead>,
  // A cell that holds a sentence keeps a width it can be read at (styles.css, .words).
  td: ({ node, className, ...rest }) => <td {...rest} className={node && textOf(node).length > 30 ? "words" : className} />,
  // A run of notes (`rehypeNotes`) folds under one row. Any other section is GFM's own "Footnotes", for a note set
  // inside a quote or a list, and stays as it is.
  section: ({ node: _, className, children, ...rest }) => (className === "note-run" ? <Folded name="Notes" notes>{children}</Folded> : <section className={className} {...rest}>{children}</section>),
};

// A transcript paragraph opens with "[mm:ss]" (D49): shown in a gutter left of the text, never
// inside it, and seeks on click. It stays in the DOM, so the text index still matches the body.
const STAMP = /^\[(\d+:\d{2})\]\s*/;
const seconds = (ts: string) => ts.split(":").reduce((a, n) => a * 60 + Number(n), 0);
export const stamped: Components = {
  ...components,
  p: ({ children, dir }) => {
    const kids = Children.toArray(children);
    const head = kids[0];
    const m = typeof head === "string" ? head.match(STAMP) : null;
    if (!m) return <p dir={dir}>{children}</p>;
    return (
      <p className="tp" dir={dir}>
        <span className="ts" data-t={seconds(m[1]!)} title="Play from here">
          {m[1]}
        </span>
        {(head as string).slice(m[0].length)}
        {kids.slice(1)}
      </p>
    );
  },
};


/** What a table needs from the reader to make an exercise of a cell (D200). */
const TableCtx = createContext<{ item: string; notify: Notify } | null>(null);
/** A table's columns he has covered, for its headings' buttons. */
const ColumnsCtx = createContext<{ covered: ReadonlySet<number>; toggle: (i: number) => void } | null>(null);
const bodyCells = (table: HTMLTableElement, i: number) => [...table.tBodies].flatMap((b) => [...b.rows]).map((r) => r.cells[i]).filter((c): c is HTMLTableCellElement => !!c);
const cellText = (c: Element | undefined) => (c?.textContent ?? "").replace(/\s+/g, " ").trim();
/** A cover is a class on the cell: its text stays where the text index and his highlights have it. */
function setCover(td: HTMLTableCellElement, on: boolean) {
  td.classList.toggle("covered", on);
  if (on) {
    td.tabIndex = 0;
    td.setAttribute("role", "button");
    td.setAttribute("aria-label", "Covered. Show it");
  } else for (const a of ["tabindex", "role", "aria-label"]) td.removeAttribute(a);
}

/** A table he can test himself on (D200): a heading's button covers its column, a click or Enter on a covered
 *  cell shows that one, and right-click on a covered cell makes a Fact exercise of it. Covers last while the source is open. */
function DocTable({ children }: { children?: ReactNode }) {
  const ctx = useContext(TableCtx);
  const table = useRef<HTMLTableElement>(null);
  const at = useRef<HTMLTableCellElement | null>(null);
  const [covered, setCovered] = useState<ReadonlySet<number>>(new Set());
  const toggle = useCallback((i: number) => {
    if (!table.current) return;
    const cells = bodyCells(table.current, i);
    const on = !cells.some((c) => c.classList.contains("covered"));
    for (const c of cells) if (cellText(c)) setCover(c, on);
    setCovered((s) => {
      const next = new Set(s);
      if (on) next.add(i);
      else next.delete(i);
      return next;
    });
  }, []);
  const show = (td: HTMLTableCellElement) => {
    setCover(td, false);
    const i = td.cellIndex;
    if (table.current && !bodyCells(table.current, i).some((c) => c.classList.contains("covered"))) setCovered((s) => new Set([...s].filter((n) => n !== i)));
  };
  const coveredAt = (e: { target: EventTarget }) => (e.target as Element).closest?.<HTMLTableCellElement>("td.covered") ?? null;
  const exercise = async (td: HTMLTableCellElement) => {
    if (!ctx || !table.current) return;
    const row = cellText((td.parentElement as HTMLTableRowElement).cells[0]);
    const column = cellText(table.current.tHead?.rows[0]?.cells[td.cellIndex]);
    // A slow save says it is working, and the same cell asks once (real-use round 20).
    if (td.dataset.making) return;
    td.dataset.making = "1";
    const slow = setTimeout(() => ctx.notify("Making the exercise…", "progress", undefined, undefined, undefined, false, "cell"), 400);
    try {
      // Not a `change` (change.ts): its failure is said in its own words.
      const c = await whileOut(ore<CardFull>("card", "cell", ctx.item, opt("row", row), opt("column", column), opt("answer", cellText(td))));
      ctx.notify("Exercise made", "made", () => ore("card", "retire", c.id), () => ore("card", "restore", c.id, "--state=draft"), undefined, false, "cell");
    } catch (e) {
      ctx.notify(`Couldn’t make the exercise: ${errorText(e)}`, "error", undefined, undefined, undefined, false, "cell");
    } finally {
      clearTimeout(slow);
      delete td.dataset.making;
    }
  };
  const actions = (): MenuAction[] => {
    const cell = at.current;
    if (!table.current) return [];
    // A heading: nothing to test there.
    const whole: MenuAction = { id: "copy", label: "Copy table", run: () => void copyCited(tableOut(table.current!)).then(() => ctx?.notify("Table copied"), (e) => ctx?.notify(`Couldn’t copy it: ${errorText(e)}`, "error")) };
    if (!cell || !table.current.contains(cell)) return [whole];
    const i = cell.cellIndex;
    // The row's first cell is the question's half: a row with none (a grouped table's continued rows) has no
    // exercise to offer, only the cover (real-use round 16: "missing --row").
    const named = !!cellText((cell.parentElement as HTMLTableRowElement).cells[0]);
    const cover: MenuAction[] = ctx && i > 0 && cellText(cell) ? [{ id: "column", label: "Cover this column", run: () => toggle(i) }] : [];
    const make: MenuAction[] = cover.length && named ? [{ id: "exercise", label: "Make an exercise of this cell", divider: true, run: () => void exercise(cell) }] : [];
    // A cell he has not covered offers the same exercise, with no words selected (native-menu.ts): covering the
    // column first was a step nobody found (real-use round 12). Selected words keep the Mac's own menu (D83).
    if (!cell.classList.contains("covered")) return [...cover, ...make, { ...whole, divider: !!cover.length }];
    return [
      { id: "show", label: "Show", run: () => show(cell) },
      { id: "column", label: "Show this column", run: () => toggle(i) },
      ...make,
      { ...whole, divider: true },
    ];
  };
  const cols = useMemo(() => ({ covered, toggle }), [covered, toggle]);
  return (
    <ColumnsCtx.Provider value={cols}>
      <WithMenu actions={actions} hold>
        <table
          ref={table}
          // An Arabic or Hebrew table's columns run from the right, as its paragraphs do.
          dir="auto"
          // His library's source, whose cells make exercises: their right-click is ours (native-menu.ts).
          data-cells={ctx ? "" : undefined}
          // A phone's hold on a covered cell opens the menu from the table itself (Menu.tsx), so the cell is the
          // one the finger went down on (real-use round 16: the held menu was empty).
          onTouchStartCapture={(e) => (at.current = (e.target as Element).closest("td"))}
          onContextMenuCapture={(e) => (at.current = (e.target as Element).closest("td") ?? (e.isTrusted ? null : at.current))}
          onClick={(e) => {
            const td = coveredAt(e);
            if (td) show(td);
          }}
          onKeyDown={(e) => {
            const td = coveredAt(e);
            if (!td || (e.key !== "Enter" && e.key !== " ")) return;
            e.preventDefault();
            e.stopPropagation();
            show(td);
          }}
        >
          {children}
        </table>
      </WithMenu>
    </ColumnsCtx.Provider>
  );
}
function ColumnHead({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  const cols = useContext(ColumnsCtx);
  const th = useRef<HTMLTableCellElement>(null);
  const [i, setI] = useState(-1);
  useLayoutEffect(() => setI(th.current?.cellIndex ?? -1), []);
  const on = !!cols?.covered.has(i);
  return (
    <th ref={th} style={style}>
      {children}
      {cols && (
        <Hint text={on ? "Show this column" : "Cover this column to test yourself"}>
          <button className="col-cover" data-noindex="" aria-label={on ? "Show this column" : "Cover this column"} aria-pressed={on} onClick={() => cols.toggle(i)}>
            {on ? <Eye size={14} aria-hidden="true" /> : <EyeSlash size={14} aria-hidden="true" />}
          </button>
        </Hint>
      )}
    </th>
  );
}

/** The author's hint: a list of names cut at the end of its line is read whole here. */
function EditAuthor({ name, of }: { name: string; of: RefObject<HTMLElement | null> }) {
  const cut = !!of.current && of.current.scrollWidth > of.current.clientWidth;
  return cut ? <span className="hint-who"><span>{name}</span><span>Edit author</span></span> : <>Edit author</>;
}

/** A notebook cell's output (D199): folded until he has guessed it, the same step as a prequestion (D18).
 *  The text stays in the DOM, hidden, so the text index and his highlights don't move when it opens;
 *  the row that opens it is outside the index. It folds again the next time the source is opened. */
function Output({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // The row goes when it opens: if it had focus (Enter on it), the output it showed takes it, so the keys
  // don't fall to nothing. A click in the Mac's webview focuses no button, and then nothing moves.
  const out = useRef<HTMLPreElement>(null);
  const hadFocus = useRef(false);
  useLayoutEffect(() => {
    if (open && hadFocus.current && out.current) focusQuietly(out.current);
  }, [open]);
  return (
    <>
      {!open && (
        <Hint text="Guess it first, then show">
          <button className="output-fold" data-noindex="" onClick={(e) => { hadFocus.current = document.activeElement === e.currentTarget; setOpen(true); }}>
            <CaretRight size={12} />
            Output
          </button>
        </Hint>
      )}
      <pre ref={out} tabIndex={-1} className="output" hidden={!open}>{children}</pre>
    </>
  );
}
/** In a notebook's doc.md a cell's output is the `text` block after its code (core's notebook.ts). */
const notebook: Components = {
  ...components,
  pre: ({ children }) => {
    const code = Children.toArray(children)[0];
    const out = isValidElement<{ className?: string }>(code) && /\blanguage-text\b/.test(code.props.className ?? "");
    return out ? <Output>{children}</Output> : <CodeBlock>{children}</CodeBlock>;
  },
};

const Chunk = memo(function Chunk({ md, video, dir, cells }: { md: string; video: boolean; dir: string; cells?: boolean }) {
  const parts = useMemo(() => withImages(video ? stamped : cells ? notebook : components, dir), [video, dir, cells]);
  // A run of notes (a chapter's, a page's) folds under one row, where it sits in the text (D386).
  const rehype = useMemo(() => {
    const runs = noteRuns(md);
    return runs.length ? ([[rehypeNotes, runs], ...rehypePlugins] as typeof rehypePlugins) : rehypePlugins; // first: see rehypeNotes
  }, [md]);
  const plain = !video && !cells && md.length >= 2000 ? prose(md) : null;
  if (plain) return <>{plain}</>;
  return (
    <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehype} components={parts} skipHtml>
      {footnotes(md)}
    </ReactMarkdown>
  );
});

/** One slice of the text in its slab (slabs.ts): a shell that holds the slice's height from the start, so the page
 *  has its whole length at once, and the slice drawn in it when its turn comes (`full`). Far from the view it is
 *  parked, and nothing of it is laid out. */
const Slab = memo(function Slab({ n, full, md, from, video, dir, cells }: { n: number; full: boolean; md: string; from: number; video: boolean; dir: string; cells?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) enter(ref.current, shownLength(md)); // folded notes take no room
  }, []);
  useLayoutEffect(() => {
    if (full && ref.current) fill(ref.current);
  }, [full]);
  // The class never changes here, so React leaves what slabs.ts does to it alone.
  // `from`, `to`: where its slice is in the text Body was given, so a passage's slab is known before it is drawn.
  return <div className="slab away" data-slab={n} data-from={from} data-to={from + md.length} ref={ref}>{full && <Chunk md={md} video={video} dir={dir} cells={cells} />}</div>;
});


/** Puts the page back with `put` each time its text changes height, until he moves it. `hold` does it now. */
function heldUntilMoved(scroll: HTMLElement, doc: HTMLElement, put: () => void) {
  let at = scroll.scrollTop;
  let on = true;
  const hold = () => {
    if (!on) return;
    if (Math.abs(scroll.scrollTop - at) > 1) return stop();
    put();
    at = scroll.scrollTop;
  };
  const ro = new ResizeObserver(hold);
  const moved = () => void (Math.abs(scroll.scrollTop - at) > 1 && stop());
  // The text above him laid out as it is drawn scrolls the page by itself (slabs.ts): not his move (F2264).
  const laidOut = (e: Event) => void (at += (e as CustomEvent<number | undefined>).detail ?? 0);
  const stop = () => ((on = false), ro.disconnect(), scroll.removeEventListener("scroll", moved), doc.removeEventListener("slabs", laidOut));
  ro.observe(doc);
  doc.addEventListener("slabs", laidOut);
  scroll.addEventListener("scroll", moved, { passive: true });
  return { hold, stop };
}

/** A page with its video (D92): the player and its following transcript in one card where the video
 *  sits on the page. `head` is the card's bar and player, outside the text index; `box` holds the
 *  transcript, folded away when `transcript` is off; `open` off folds the whole card to its bar. */
type VideoCard = { head: ReactNode; foot?: ReactNode; box: RefObject<HTMLDivElement | null>; onScroll: () => void; open: boolean; transcript: boolean };

/** The document body, rendered in slices so a 100k-word book stays responsive while it mounts. With a
 *  video card, the transcript before VIDEO_END goes in the card and the page's text follows it. */
/** `place`: where he left this text (`placeAt`); `onPlaced` once the page is there, before the rest is drawn. */
const Body = memo(function Body({ markdown, video, dir, cells, pages, book, onReady, card, place: left, onPlaced, onDrawn }: { markdown: string; video: boolean; dir: string; cells?: boolean; pages?: boolean; book?: boolean; onReady: (el: HTMLElement) => void; card?: VideoCard; place?: string; onPlaced?: (hold: () => void, scroll: HTMLElement, doc: HTMLElement) => void; onDrawn?: (el: HTMLElement) => void }) {
  // A book's front matter (its title page, copyright, contents) folds under one row, shut, so it opens on its text;
  // the publisher's last pages (also by, about the author) fold the same way under the text.
  // Drawing another slice must not scan the entire book again for the two fold markers.
  const videoCard = !!card;
  const split = useMemo(() => videoCard ? markdown.indexOf(VIDEO_END) : frontEnd(markdown, !!book), [markdown, videoCard, book]);
  const back = useMemo(() => videoCard ? -1 : backStart(markdown, !!book), [markdown, videoCard, book]);
  const top = useMemo(() => (split > 0 ? chunks(markdown.slice(0, split)) : []), [markdown, split]);
  const rest = useMemo(() => (pages ? pageChunks : chunks)(markdown.slice(Math.max(split, 0), back > 0 ? back : undefined)), [markdown, split, back, pages]);
  const tail = useMemo(() => (back > 0 ? chunks(markdown.slice(back)) : []), [markdown, back]);
  const total = top.length + rest.length + tail.length;
  // Where each slice of `rest` starts in `markdown` (the slices are its own text, in order).
  const starts = useMemo(() => {
    let at = Math.max(split, 0);
    return rest.map((md) => {
      const from = Math.max(at, markdown.indexOf(md, at));
      at = from + md.length;
      return from;
    });
  }, [markdown, rest, split]);
  const place = useMemo(() => placeIn(left, rest), [left, rest]);
  // Which slices are drawn, counted from the first of `top` through `rest` to `tail`. It opens on the slice his place
  // is in (`place`), or the first two; then the ones near the view, then the rest from the top.
  const start = useMemo(() => {
    const at = slabOfPlace(place);
    return at !== null && at < rest.length ? [top.length + at] : [0, 1].filter((i) => i < total);
  }, [top, rest, tail]);
  const [drawn, setDrawn] = useState<ReadonlySet<number>>(() => new Set(start));
  const ref = useRef<HTMLElement>(null);
  // One pass a frame, as many slices as fit in it by how long the last took (`pace.ts`): passes back to back,
  // 16 slices each, froze the first scroll of a long book for frames of 100 to 250 ms (F737).
  const pace = useRef({ at: 0, added: 0, per: 4 });
  const held = useRef(0);
  const [look, setLook] = useState(0);
  useLayoutEffect(() => {
    const p = pace.current;
    // The span can hold a scroll's work while the transition yielded: let one slow pass raise the estimate by half at most.
    if (p.added) (p.per = Math.min((performance.now() - p.at) / p.added, p.per * 1.5)), (p.added = 0);
    // After every shell has its height and every new slice is in its slab: the ones near the view are laid out.
    if (ref.current) tend(ref.current);
    // What is drawn so far can be used: his highlights there, a jump into it (`onDrawn`).
    if (ref.current) onDrawn?.(ref.current);
  }, [drawn]);
  // His place, as soon as its slice is drawn: he reads there while the rest of a long book is drawn behind it.
  // Held there until he moves: a picture above it that loads before the page's own hold is set up (the reader's,
  // once the text is ready) pushed the passage down a screen or more, and WebKit, the app's engine, has no scroll
  // anchoring to keep it (F2198).
  useLayoutEffect(() => {
    const scroll = ref.current?.closest<HTMLElement>(".reader-scroll");
    const doc = ref.current;
    if (!place || slabOfPlace(place) === null || !scroll || !doc || !toPlace(scroll, doc, place)) return;
    const { hold, stop } = heldUntilMoved(scroll, doc, () => toPlace(scroll, doc, place));
    onPlaced?.(hold, scroll, doc);
    return stop;
  }, []);
  useEffect(() => {
    // Counted slice by slice: a text that changed under it (a transcript arriving) has other slices than the set was made for.
    let left = 0;
    for (let i = 0; i < total; i++) if (!drawn.has(i)) left++;
    if (left)
      return afterPaint(() => {
        const p = pace.current;
        const n = Math.min(left, slicesFor(p.per));
        const next: number[] = [];
        for (const s of ref.current ? wanted(ref.current) : []) if (next.length < n && !drawn.has(top.length + Number(s.dataset.slab))) next.push(top.length + Number(s.dataset.slab));
        for (let i = 0; !drawHeld() && next.length < n && i < total; i++) if (!drawn.has(i) && !next.includes(i)) next.push(i);
        // Held by a journey with nothing near the view to draw: looked at again shortly.
        if (!next.length) return void (held.current = window.setTimeout(() => setLook((k) => k + 1), 100));
        (p.at = performance.now()), (p.added = next.length);
        startTransition(() => setDrawn((d) => new Set([...d, ...next])));
      });
    if (ref.current) onReady(ref.current);
  }, [drawn, total, onReady, look]);
  useEffect(() => () => clearTimeout(held.current), []);
  useEffect(() => (ref.current ? tending(ref.current) : undefined), []);
  const has = (i: number) => drawn.has(i);
  return (
    <article className="doc" ref={ref}>
      {card && split > 0 && (
        <section className={`video-card${card.open ? "" : " closed"}`}>
          {card.head}
          <div className="vc-transcript" ref={card.box} onScroll={card.onScroll} hidden={!card.open || !card.transcript}>
            {top.map((md, i) => has(i) && <Chunk key={i} md={md} video={video} dir={dir} cells={cells} />)}
          </div>
          {card.foot}
        </section>
      )}
      {!card && split > 0 && (
        <Folded name="Front matter">
          {top.map((md, i) => has(i) && <Chunk key={i} md={md} video={video} dir={dir} cells={cells} />)}
        </Folded>
      )}
      {rest.map((md, i) => {
        // Where a PDF's page starts (D202), for the Original tab to follow. Page 1 needs no mark: it is what shows above the first.
        const page = pages && i > 0 ? pageOf(md) : null;
        return (
          <Fragment key={`r${i}`}>
            {page && <i hidden data-page={page} />}
            <Slab n={i} full={has(top.length + i)} md={md} from={starts[i]!} video={video} dir={dir} cells={cells} />
          </Fragment>
        );
      })}
      {back > 0 && (
        <Folded name="Back matter">
          {tail.map((md, i) => has(top.length + rest.length + i) && <Chunk key={i} md={md} video={video} dir={dir} cells={cells} />)}
        </Folded>
      )}
    </article>
  );
});

/** A book's front or back matter, or a run of notes in the text (`notes`): one row, shut, that opens it in place. */
function Folded({ name, notes, children }: { name: string; notes?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // A jump into it (`unfold`): shown at once, so what jumps can measure where to go, and kept open.
    const show = () => ((el.hidden = false), setOpen(true));
    el.addEventListener("unfold", show);
    return () => el.removeEventListener("unfold", show);
  }, []);
  return (
    <section className={`front-matter${notes ? " notes" : ""}`}>
      <button className="front-head" data-noindex onClick={() => setOpen(!open)} aria-expanded={open}>
        <CaretRight className={`caret${open ? " open" : ""}`} size={12} aria-hidden="true" />
        {name}
      </button>
      <div className="front-body" ref={box} hidden={!open}>
        {children}
      </div>
    </section>
  );
}

/** `wide`: the note ran past four lines, so the popup widened for it, and stays so while it is open. */
/** `was`: the saved note the popup opened over (or last saved itself), to tell his typing from a change made elsewhere. */
type Words = Record<Field, string>;
type Popup = { id: string; top: number; left: number; below: boolean; pointer?: number; words: Words; was: Words; wide?: boolean };

function wordsOf(a: Annotation): Words {
  return { keep: markText(a, "keep"), question: markText(a, "question"), apply: markText(a, "apply") };
}
function written(a: Annotation | undefined, pop?: Popup | null) {
  return FIELDS.some((field) => (pop?.words[field] ?? (a && markText(a, field)))?.trim());
}
/** The copy and hover preview include only words he has chosen to show. */
function previewWords(a: Annotation, words = wordsOf(a)) {
  return FIELDS.filter((field) => field === "keep" || hasMark(a, field)).map((field) => words[field].trim()).filter(Boolean).join("\n\n");
}
/** Where a highlight's passage sits: in the body (to save) and on the page (to paint). */
type Span = { exact: string; start: number; range: Range };

/** One range from the first start to the last end of two. */
function union(a: Range, b: Range): Range {
  const r = a.cloneRange();
  if (b.compareBoundaryPoints(Range.START_TO_START, a) < 0) r.setStart(b.startContainer, b.startOffset);
  if (b.compareBoundaryPoints(Range.END_TO_END, a) > 0) r.setEnd(b.endContainer, b.endOffset);
  return r;
}
/** Look Up (D83): the word, the highlight it came from if he keeps that one, and the dictionary's
 *  entry (undefined while it loads, null when there is none). */
type LookUp = { word: string; range: Range; ann: string | null; top: number; left: number; below: boolean; text?: string | null; start?: number; again: { sections: string[]; later: boolean } };

type Props = {
  id: string;
  /** What the row he opened it from already knows, drawn at once while the text is read (D299). */
  known?: { title: string; author?: string };
  /** A post open beside the Feed (D289): J and K open the next and previous post. */
  onStep?: (by: 1 | -1) => void;
  skills: Skill[];
  finishing: boolean;
  setFinishing: (on: boolean) => void;
  /** Finish has saved all it has (the phone forgets that Finish was open), or a save after Done failed (it keeps it). */
  onFinishRecorded?: (saved: boolean) => void;
  /** The side panel is open (D44), on `sideTab` (D75). */
  notesOpen: boolean;
  sideTab: SideTab;
  /** Opens the side panel on a tab, or closes it when it already shows that tab (`stay` keeps it open). */
  onShowSide: (tab: SideTab, stay?: boolean) => void;
  /** The words of the highlight whose popup is open, which is what he has selected (null: none): the tutor takes them with his next message (D380). */
  onPicked?: (words: string | null) => void;
  /** The floating tutor occupies the margin, even if he opens it with ⌘J after selecting. */
  floatingTutor?: boolean;
  onCloseSide: () => void;
  /** Shows or hides the side panel on the tab it last showed. */
  onToggleSide: () => void;
  /** Bumped by the ⌘K "Rename source" command to edit the title in place. */
  renameSource: number;
  /** The open source's actions, read by ⌘K so it lists the same ones as the ⋯ menu. */
  actionsRef: { current: MenuAction[] };
  /** Review this source: a session of only its exercises. */
  onReview?: (item: Item) => void;
  /** Edit exercises…: its exercises, to reword or retire. */
  onExercises?: (item: Item) => void;
  /** Set by the reader: opens the tutor's exercise in the source note (D128.6); `done` gets what he
   *  wrote under its heading when he sends it (⌘↵), or null when he leaves with Esc. */
  practiceRef?: PracticeRef;
  onArchive: (item: Item) => void;
  /** The course this source is a lesson of, its lessons in order (D79), and opening one of them. */
  lessons?: Item[];
  onOpenLesson: (id: string) => void;
  /** Gets the lessons a course lacks. On the iPhone a course is added by the Mac. */
  onUpdateCourse?: (url: string) => void;
  /** Whether the open source has sound of its own (a video or a recording): the menu bar greys out Listen there. */
  onSound?: (sound: boolean) => void;
  onPassages?: (places: { id: string; back: boolean; forward: boolean }) => void;
  onListening?: (listening: boolean) => void;
  /** The importance he set on the source, as the app's list has it now (after an undo, or a write that failed). */
  priority?: Priority;
  /** Sets how much the source matters, over its skills' importance ("" hands it back): the Mac's menus. */
  onImportance?: (item: Item, p: Priority | "") => void;
  /** A highlight to scroll to once the text is ready (a question on the skill page, D47), or
   *  `q:start:end[:n]`, a quote a card or citation points to (D99; n a count, so a repeat click jumps again; a citation's quote on the next line, `citedRange`), or a ⌘K match: `find:<words>` in the text (the find
   *  bar opens on those words at their first place), `note:<words>` in the source note (the note opens,
   *  the find bar on its words), `ann:<id>` a highlight (scrolled to, its popup open). */
  jumpTo?: string;
  /** Learn this (D97): add the picked sources for his question; `now` opens the first, with a way back here. */
  onLearnAdd?: (urls: string[], skills: string[], question: string, now: boolean, from: { id: string; title: string }) => void;
  /** A link in the text: the source he has for it, and adding the page it leads to. */
  linkedSource?: (href: string) => { id: string } | undefined;
  onAddLink?: (url: string) => void;
  /** Opened from Learn this's Read now: the pill back to the passage he left. */
  back?: { title: string; go: () => void };
  blocked: boolean;
  /** For `[[` links in the source note, and opening one (D39). */
  targets: LinkTarget[];
  onOpenLink: (t: Omit<LinkTarget, "title">) => void;
  onBack: () => void;
  onChanged: () => void;
  onSkillsChanged: () => void;
  onDone: () => void;
  notify: Notify;
  /** A long step's toast (Toast.tsx): the Mac's wait for an audiobook. */
  progress?: Progress;
};

/** A key point being typed ("Card here"), by source: its line, its anchor and the text at it (NEAR characters). */
/** A highlight note whose save failed, by highlight id, with the note it was to replace: the popup opens on it
 *  while that note is unchanged, so his words survive leaving the source or a relaunch, and the next close saves
 *  them again (F22). */
const unsavedNotes = kept<{ note: string; was: string }>("ore.highlight-note-unsaved");
const keyDrafts = kept<{ text: string; at: number; near: string }>("ore.keypoint-drafts");
const NEAR = 64;

/** A reimport (or its undo) replaces the text under every highlight range and mark, so the reader
 *  starts over on the new text rather than patching what it drew. */
export function Reader(p: Props) {
  const [version, setVersion] = useState(0);
  // A recording's audio lives here, above the view that is drawn anew when the source is read again, and
  // keeps the address it began with: an episode streamed while its transcript was owed (D227) isn't cut
  // off and sent back to 0:00 when the transcript lands and its audio is a kept file.
  const [from, setFrom] = useState<{ id: string; file: string; parts?: Parts } | null>(null);
  const recording = useAudio(from?.id === p.id ? from.file : undefined, p.id, from?.id === p.id ? from.parts : undefined);
  // Only while it is this source's and plays: an address that failed gives way to the kept file, and
  // another source opened in between starts this one from its file again.
  const failed = useRef(false);
  failed.current = recording.error !== null;
  const playFrom = useCallback((file: string, parts?: Parts) => setFrom((f) => (f?.id === p.id && !failed.current ? f : { id: p.id, file, parts })), [p.id]);
  useEffect(() => setFrom((f) => (f?.id === p.id ? f : null)), [p.id]);
  // Its audiobook was heard, replaced, removed or put back (Audiobook.tsx): the player lets go of the file it
  // held and the source is read again. Only this source: a book heard while another is open reads fresh when opened.
  const book = useAudiobookChanged(p.id);
  const seen = useRef({ id: p.id, book });
  useEffect(() => {
    const was = seen.current;
    seen.current = { id: p.id, book };
    if (was.id !== p.id || was.book === book) return;
    setFrom(null);
    setVersion((v) => v + 1);
    p.onChanged();
  }, [p.id, book]);
  return <ReaderView key={version} {...p} reload={() => setVersion((v) => v + 1)} recording={recording} playFrom={playFrom} />;
}

/** The focus's first and last block, in reading order. */
const focusSpan = ({ anchor, head }: { anchor: HTMLElement; head: HTMLElement }) =>
  anchor.compareDocumentPosition(head) & Node.DOCUMENT_POSITION_PRECEDING ? ([head, anchor] as const) : ([anchor, head] as const);

/** Into a popup field with the caret after its words, as Notes and Linear land in a note: WebKit's focus alone puts it at
 *  the start, so a key typed on a highlight with a note went in front of its words (F2203). */
function toEnd(field: HTMLTextAreaElement | null | undefined) {
  if (!field || document.activeElement === field) return;
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
}

function ReaderView(p: Props & { reload: () => void; recording: Player; playFrom: (file: string, parts?: Parts) => void }) {
  const [doc, setDoc] = useState<Doc | null>(null);
  /** In a course (D79), the first lesson after this one not done yet: the closing card offers it. */
  const nextUp = p.lessons?.slice(p.lessons.findIndex((l) => l.id === p.id) + 1).find((l) => l.status !== "done");
  const [error, setError] = useState<string | null>(null);
  const [anns, showAnns] = useState<Annotation[]>([]);
  /** Highlight writes that have settled. A highlight shows its mark at once, but `ore questions` only
   *  knows it once the write lands, so the Questions list reads again after each one (its `marked`). */
  const [annWrites, setAnnWrites] = useState(0);
  /** This source's highlights (highlights.ts): the list on screen, the stand-in id of one still being made, the
   *  writes still out. Here stays only what is the page's: where each sits (`ranges`), its popup, `fresh`. */
  const [hl] = useState(() =>
    highlights({
      run: ore,
      show: showAnns,
      landed: () => setAnnWrites((k) => k + 1),
      notify: (...a) => notifyNow.current(...a),
      label: (i) => LABEL[i],
      // What a step of the history takes away and brings back: the passage's place is kept with the step.
      page: (id) => {
        let range: Range | undefined;
        return {
          off: () => {
            range = ranges.current.get(id) ?? range;
            ranges.current.delete(id);
            setPopup((cur) => (cur?.id === id ? null : cur));
          },
          on: (moved) => void (range && !moved && ranges.current.set(id, range)), // moved: found again from its words
        };
      },
      unsaved: unsavedNotes,
    }),
  );
  const setAnns = hl.set;
  const [ready, setReady] = useState(false);
  const [popup, setPopup] = useState<Popup | null>(null);
  /** The highlight whose bin he tapped once on the iPhone: one with a note asks first (D398). */
  const [sure, setSure] = useState<string | null>(null);
  const pickedId = popup?.id ?? null;
  useEffect(() => setSure(null), [pickedId]);
  const pickedWords = hl.find(pickedId)?.exact.replace(/\s+/g, " ").trim() || null;
  useEffect(() => {
    p.onPicked?.(pickedWords);
    return () => p.onPicked?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedId, pickedWords]);
  const [zoom, setZoom] = useState<Zoomed | null>(null);
  const zoomed = useRef(false);
  zoomed.current = !!zoom;
  // The popup as it is now, for its note to be written when he leaves the source with it open.
  const popupNow = useRef(popup);
  popupNow.current = popup;
  /** An edge of the open highlight being dragged: the popup hides meanwhile. */
  const [dragging, setDragging] = useState(false);
  /** Bumped when a highlight's range changes in place (an edge dragged), so the paint below reruns. */
  const [repaint, setRepaint] = useState(0);
  /** iPhone: a field beside the source (its note, a question) has the keyboard. WebKit then slows every key while a
   *  highlight is painted in a long source (F736: 51 keys took 6.8 s in a 638 KB book, 2 s with none painted), so the
   *  source, a page away, goes untinted until he leaves the field; a swipe back to it blurs first. */
  const [writing, setWriting] = useState(false);
  /** Ranges whose highlight is drawing itself in (D240): painted by `ink`, not yet by the Highlight API. */
  const inking = useRef(new Set<Range>());
  /** "Card here" open in the Collected tab: a line he is typing, anchored where he is. */
  const [adding, setAdding] = useState<string | null>(null);
  /** A count in the toolbar filters Collected by type. The tab itself shows the whole source. */
  const [collectedKind, setCollectedKind] = useState<Intent | null>(null);
  /** Where Card here was opened: the source offset his line is anchored at. */
  const hereAt = useRef<number | null>(null);
  // The line he was typing comes back after a relaunch (for a day, `kept`), anchored where it was, into the place he
  // left it: the Collected field, when Collected opens (or Card here does) or is open as the source opens; never over a line in
  // progress, and not when the source's text there has changed since (a reimport, the Mac's edit through sync).
  const keptLine = (): string | null => {
    const d = keyDrafts.get(p.id);
    if (!d || !doc) return null;
    if (doc.body.slice(d.at, d.at + NEAR) !== d.near) return void keyDrafts.delete(p.id), null;
    hereAt.current = d.at;
    return d.text;
  };
  const collectedOpen = p.notesOpen && p.sideTab === "questions";
  useEffect(() => {
    if (!collectedOpen) setCollectedKind(null);
  }, [collectedOpen]);
  useEffect(() => {
    if (!doc || adding !== null || !collectedOpen) return;
    const line = keptLine();
    if (line !== null) setAdding(line);
  }, [doc, p.id, collectedOpen]);
  useEffect(() => {
    const at = hereAt.current;
    if (adding === null || !doc) return;
    if (adding.trim() && at !== null) keyDrafts.set(p.id, { text: adding, at, near: doc.body.slice(at, at + NEAR) });
    else keyDrafts.delete(p.id);
  }, [adding, doc, p.id]);
  /** He asked for the key point field (+, Card here, a failed save): it takes focus once, not on every remount. */
  const focusAdd = useRef(false);
  const [addAsk, setAddAsk] = useState(0);
  const ask = useQuestionDraft();
  const [renaming, setRenaming] = useState(false);
  const [wholeTitle, setWholeTitle] = useState(false); // the phone's long title, shown whole after a tap
  const [authoring, setAuthoring] = useState(false);
  const authorRef = useRef<HTMLButtonElement>(null);
  const askedRename = useRef(p.renameSource);
  useEffect(() => {
    if (p.renameSource !== askedRename.current) editHead(setRenaming);
    askedRename.current = p.renameSource;
  }, [p.renameSource]);
  const keys = useKeymap();
  const [tip, setTip] = useState<{ id: string; x: number; y: number; text: string } | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [retrying, setRetrying] = useState(() => enriching.has(p.id));
  /** The block live in the source note: a chapter's recall (D115) or the tutor's exercise (D128.6). */
  const [block, setBlock] = useState<ChapterEnd | Practice | null>(null);
  const scaffolded = useRef<ChapterEnd | Practice | null>(null);
  /** The eye (⌥H): the source hidden while he writes, remembered. A chapter block turns it on and puts it back after. */
  const [hideSource, setHideSource] = useState(() => load("ore.hidesource") === "1");
  const hideBefore = useRef<boolean | null>(null);
  const [chapterFb, setChapterFb] = useState<{ n: number; title: string; /** The recall it is for, by its time, once that is saved. */ at?: string; /** Asked for by itself as the source opened: his note stays where it is. */ quiet?: boolean; feedback?: Pick<ChapterFeedback, "feedback" | "missed">; error?: string } | null>(null);
  const margin = useRef<MarginHandle | null>(null);
  const notesField = useRef<NoteEditorHandle>(null);
  const sideBody = useRef<HTMLDivElement>(null);
  /** A Feed post became a source: a highlight or a note kept it. */
  const markKept = () => {
    setDoc((cur) => cur && { ...cur, preview: undefined, captured_at: new Date().toISOString() });
    // The write that kept it (a highlight, a note) names no Feed key, as most such writes keep nothing: say it changed
    // what the Feed shows, so a Feed read out over it is asked again and the Feed beside him reads again.
    void windowStore.writing(["feed"], Promise.resolve());
    p.onChanged();
  };
  const notes = useSourceNote(p.id, p.notify, markKept);
  /** Keep as source on a Feed post (D107 as amended): saved without a highlight or a note, for one he wants whole.
   *  Undo lets it go unsaved again, which the library allows only while nothing of his is in it. */
  const keepPost = () => {
    void whileOut(ore<KeptPost>("feed", "keep", p.id)).then(({ previewVersion }) => {
      markKept();
      if (!previewVersion) return; // Already kept on another device.
      const replay = keptPostHistory(p.id, previewVersion, ore);
      const undo = async () => {
        await replay(false);
        setDoc((cur) => cur && { ...cur, preview: new Date().toISOString() });
        p.onChanged();
      };
      const redo = async () => { await replay(true); markKept(); };
      p.notify(`Kept ${inQuotes(doc?.title ?? "this post")} as a source`, "made", undo, redo);
    }, (e) => p.notify(errorText(e), "error"));
  };
  // D34.4: the finish step hides the text, highlights, notes and the source note.
  const closedBook = p.finishing;
  /** iPhone: the note (or Collected, or the original) slid over the source: `panelShown`, below. Its tints go as it
   *  opens, before the note takes the focus: each move of the focus or caret had WebKit walk every painted range, so
   *  the tap on Note never came back beside a 6 MB book with 1,500 highlights (F927). The source
   *  is a page away, unseen. */
  const noteOver = PHONE && !!p.notesOpen && !closedBook;
  // The quiz panel blurs the source until an attempt is checked, then steps through passages (D52, D55).
  const [reveal, setReveal] = useState<Reveal>(null);
  const hidden = (closedBook && !reveal) || hideSource;
  const scrollRef = useRef<HTMLDivElement>(null);
  const eyeRef = useRef<HTMLButtonElement>(null);
  useFocusBack(authoring, authorRef, scrollRef);
  // The title isn't a control of its own (one click renames it): its field closed by Enter or Esc, focus goes to the text.
  useFocusBack(renaming, scrollRef);
  const readerRef = useRef<HTMLDivElement>(null);
  /** ⌘F: open with the bump that refocuses it; the query stays for the next ⌘F, as in Safari. `note`:
   *  opened by ⌘K on a match in the source note, so it searches only there. */
  const [find, setFind] = useState<{ open: boolean; focus: number; query: string; note?: boolean; near?: string }>({ open: false, focus: 0, query: "" });
  const cancelNoteFind = useRef<() => void>(undefined);
  const [barsHidden, setBarsHidden] = useState(false);
  const lastTop = useRef(0);
  // When his finger last moved the text: never, at first. A 0 here made the first two seconds after a launch
  // (performance.now() counts from the page's start) read as his finger, so coming back to his place hid the bars.
  const lastTouch = useRef(-Infinity);
  // The Finish step has its own screen: the bars are back for it.
  useEffect(() => void (closedBook && setBarsHidden(false)), [closedBook]);
  // The toolbar sits at the reader's top right. With the sidebar hidden a narrow reader would push it over
  // the sidebar toggle and Back, which are fixed at the window's left: Collected gives way instead, a
  // chip per type, then one chip for all, then none (the side panel's Collected tab lists them all).
  const [tools, setTools] = useState<HTMLDivElement | null>(null);
  const [fit, setFit] = useState<Fit>("all");
  const [preqAsk, setPreqAsk] = useState(0);
  // Which types have chips, and how wide each count is: a change measures the chips again from the top.
  const chipSet = INTENTS.map((i) => {
    const n = anns.filter((a) => hasMark(a, i) && visible(a)).length;
    return n ? String(n).length : 0;
  }).join();
  useLayoutEffect(() => {
    const pane = tools?.offsetParent;
    if (PHONE || !tools || !pane) return;
    let now: Fit = "all";
    setFit(now);
    const widths = { all: 0, one: 0 };
    const measure = () => {
      const box = tools.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(tools).columnGap) || 0;
      const chips = tools.querySelector(".collected")?.getBoundingClientRect().width;
      if (chips !== undefined && now !== "none") widths[now] = chips + gap;
      const rest = box.width - (chips === undefined ? 0 : chips + gap);
      const left = Math.max(pane.getBoundingClientRect().left, document.querySelector(".nav-arrows")?.getBoundingClientRect().right ?? 0) + 8;
      const room = box.right - left - rest;
      // A width not measured yet (0) is tried, then measured.
      now = widths.all <= room ? "all" : widths.one <= room ? "one" : "none";
      // Before the frame paints, so a toolbar too wide for its room never shows for a frame.
      flushSync(() => setFit(now));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(tools);
    ro.observe(pane);
    return () => ro.disconnect();
  }, [tools, chipSet]);
  // The reading focus (Readwise Reader): blocks from `anchor` to `head`, moved with ↑ ↓ and widened with ⇧.
  const [focus, setFocus] = useState<{ anchor: HTMLElement; head: HTMLElement } | null>(null);
  const [announcedPassage, setAnnouncedPassage] = useState("");
  useEffect(() => {
    if (PHONE) return;
    setAnnouncedPassage(focus && !closedBook && focus.anchor.isConnected && focus.head.isConnected ? said(...focusSpan(focus)) : "");
  }, [focus, closedBook]);
  const pageRef = useRef<HTMLDivElement>(null);
  const [painted, setPainted] = useState<{ a: Annotation; r: Range }[]>([]);
  const [evidence, setEvidence] = useState<(Range | null)[]>([]);
  const popupRef = useRef<HTMLDivElement>(null);
  const [lookup, setLookup] = useState<LookUp | null>(null);
  const lookupRef = useRef<HTMLDivElement>(null);
  /** Where the pointer last was over the text: ⌃⌘D with nothing selected looks up the word there. */
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const focusField = useRef<Field | null>(null);
  useLayoutEffect(() => {
    if (focusField.current && !PHONE) toEnd(popupRef.current?.querySelector<HTMLTextAreaElement>(`[data-field="${focusField.current}"]`));
    focusField.current = null;
  }, [anns, popup?.id]);
  const idx = useRef<TextIndex | null>(null);
  const docEl = useRef<HTMLElement | null>(null);
  const ranges = useRef(new Map<string, Range>());
  const { idOf, same: sameId, find: annOf, realId } = hl;
  const isAnn = (a: Annotation, id: string) => sameId(a.id, id);
  /** Where a highlight sits, under either of its ids: the save's answer moves `ranges` and `fresh` to the saved id
   *  at once, while the list and the popup say the stand-in until the page draws again. */
  const rangeOf = (id: string | null | undefined) => (id ? ranges.current.get(idOf(id)) ?? ranges.current.get(id) : undefined);
  /** The list as it is now, not as this render saw it. */
  const annsRef = { get current() { return hl.list(); } };
  const frame = useRef(0);
  // The jump last made, so a repaint doesn't scroll back to it, and a new one (a second citation into this
  // source while it is open) still goes (F317).
  const jumped = useRef<string | undefined>(undefined);
  const scrollTimer = useRef(0);
  const savePlace = useRef(() => {});
  const body = doc?.body;
  const src = useMemo(() => (body === undefined ? null : sourceSkeleton(body)), [body]);
  // The header already shows the title; drop a leading "# <title>" line from the rendered body. The
  // title it loaded with, so a rename does not re-render the text and strand its highlights.
  const loadedTitle = useRef("");
  if (doc && !loadedTitle.current) loadedTitle.current = doc.title;
  const shownBody = useMemo(() => {
    const m = body?.match(/^\s*#[ \t]+(.+)\n/);
    return body !== undefined && m && m[1]!.trim() === loadedTitle.current.trim() ? body.slice(m[0].length) : body;
  }, [body]);
  const scrollKey = `ore.scroll.${p.id}`;
  const placeKey = `ore.place.${p.id}`;
  const talkKey = `ore.talk.${p.id}`;

  // Video sources (D48 to D50): the player, transcript words located in the rendered text, and
  // following. `following` is a ref so scroll handlers see it at once; `away` drives the pill.
  // A kept recording (D167) plays as a video does, on its own audio: the same following, stamps and keys.
  const audio = doc?.transcript ? null : (doc?.audio ?? null);
  const video = useMemo(() => doc?.transcript ?? (audio ? { video: "", words: audio.words } : null), [doc?.transcript, audio]);
  // A book with its audiobook (docs/design/audiobook-sync.md) plays and follows as a recording does, but its text
  // is the book's own, not a transcript: it keeps its page layout, its position bar and Remove from source.
  const asTranscript = !!video && !audio?.book;
  const { onSound } = p;
  useEffect(() => onSound?.(!!video), [onSound, video]);
  const youtube = useYouTube(doc?.transcript?.video, p.id);
  const { recording, playFrom } = p;
  useEffect(() => void (audio && playFrom(audio.file, audio.parts && audio.length ? { files: audio.parts, length: audio.length } : undefined)), [audio, playFrom]);
  const player = audio ? recording : youtube;
  // A recording answers the keyboard's play keys, AirPods and Control Center; YouTube's player tells them itself.
  const playing = useMemo(() => (doc && audio ? { title: doc.title, artist: doc.author, artwork: doc.thumbnail ? thumbSrc(doc.thumbnail) : undefined } : null), [doc, audio]);
  useNowPlaying(audio ? recording : null, playing);
  // A page with its video (D92): the player and its transcript sit in a card at the top of the text,
  // not pinned, and the transcript follows the speaker inside the card. Folding is kept per source.
  const cardMode = !!video && !!doc?.video && !!shownBody?.includes(VIDEO_END);
  const boxRef = useRef<HTMLDivElement>(null);
  const [vc, setVc] = useState({ open: true, transcript: true });
  useEffect(() => {
    let saved: { open?: unknown; transcript?: unknown } | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(`ore.videoCard.${p.id}`) ?? "null");
    } catch {}
    setVc({ open: saved?.open !== false, transcript: saved?.transcript !== false });
  }, [p.id]);
  /** The transcript box while it shows: the part of the card that follows the speaker. */
  // Only a video card has the box, so this asks no more: a listener made before the source was read calls it too.
  const followBox = () => (boxRef.current && !boxRef.current.hidden ? boxRef.current : null);
  const playerRef = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [away, setAway] = useState<"up" | "down" | null>(null);
  const spoken = useRef<Range | null>(null);
  const currentWord = useRef(-2);
  const fresh = useRef<string | null>(null);
  const words = useMemo(() => (ready && idx.current && video?.words.length ? alignWords(idx.current, video.words, !!audio?.book) : null), [ready, video]);
  /** In a video, when a highlight is spoken, in seconds; null in text that isn't said. */
  const spokenAt = (id: string) => {
    const r = words && rangeOf(id);
    const i = r && idx.current ? wordAtOffset(words, skeletonOffset(idx.current, r.startContainer, r.startOffset)) : -1;
    return i >= 0 ? words!.time[i]! : null;
  };
  /** The same, at the right edge of its row in the Collected tab. */
  const timeOf = words
    ? (a: Annotation) => {
        const t = spokenAt(a.id);
        return t === null ? null : clock(t);
      }
    : undefined;

  /** Where each highlight is spoken, in seconds: ticks on the scrubber (D167). */
  const ticks = useMemo(() => {
    const index = idx.current;
    if (!words || !index) return [];
    return painted.flatMap(({ a, r }) => {
      const i = wordAtOffset(words, skeletonOffset(index, r.startContainer, r.startOffset));
      if (i < 0) return [];
      const mark = !PHONE && audio ? {
        intent: tintOf(marksOf(a)),
        text: (a.point && markText(a, "keep")) || r.toString(),
      } : undefined;
      return [{ t: words.time[i]!, mark }];
    });
  }, [words, painted, audio]);

  /** The outline's top headings at the time each is first spoken: cuts and hover titles on the scrubber. */
  /** The controls’ right-click: the moment playing, as a link that opens at it, and the start. */
  const momentMenu = (t: number): MenuAction[] => {
    const link = doc && momentUrl(playerLink(doc) ?? doc.url, t);
    return [
      ...(link && link !== (playerLink(doc!) ?? doc!.url) ? [{ id: "link", label: `Copy link at ${clock(t)}`, run: () => void navigator.clipboard.writeText(link).then(() => p.notify("Link copied"), (e) => p.notify(errorText(e), "error")) }] : []),
      { id: "start", label: "Play from the start", run: () => seekTo(0) },
    ];
  };
  const talkParts = useMemo(() => {
    const index = idx.current;
    const el = docEl.current;
    if (!words || !index || !el) return [];
    const heads = Array.from(el.querySelectorAll<HTMLElement>("h1, h2, h3, h4")).flatMap((h) => {
      const at = skeletonOffset(index, h, 0);
      const i = wordAtOffset(words, at);
      // A heading of a page's own text above its video (D92) is not a part of the talk: its next spoken word is far off.
      return i >= 0 && words.pos[i]! >= at && words.pos[i]! - at < 300 ? [{ level: Number(h.tagName[1]), t: words.time[i]!, title: (h.textContent ?? "").trim() }] : [];
    });
    const level = topLevel(heads.map((h) => h.level));
    return byTime(heads.filter((h) => h.level === level));
  }, [words]);

  /** The part of the scroll pane not covered by the pinned player. */
  const band = () => {
    const box = scrollRef.current!.getBoundingClientRect();
    const player = playerRef.current?.getBoundingClientRect();
    // On the phone a recording sits above the tools at the foot, unlike the video at the top.
    if (PHONE && audio && player?.height) return { top: box.top, bottom: Math.min(box.bottom, player.top) };
    return { top: Math.max(box.top, player?.bottom ?? box.top), bottom: box.bottom };
  };
  /** Where the spoken word is kept: the card's transcript box, else the pane below the pinned player. */
  const followBand = () => {
    const r = followBox()?.getBoundingClientRect();
    return r ? { top: r.top, bottom: r.bottom } : band();
  };
  /** Scrolls a passage a third of the way down the text he can see, below a pinned player (D55).
   *  In a video it stops following the speaker, or the next frame would scroll back to the spoken word. */
  const toThird = (r: Range, behavior: ScrollBehavior = "auto") => {
    const el = scrollRef.current;
    if (!el) return;
    if (words) following.current = false;
    unfold(r.startContainer);
    // A passage far off, in text not laid out (slabs.ts): there at once, not through it.
    if (!layOut(r.startContainer)) behavior = "auto";
    // A passage in the card's transcript: the box scrolls to it, and the page to the box.
    const fb = followBox();
    let at = r.getBoundingClientRect().top;
    if (fb?.contains(r.startContainer)) {
      const box = fb.getBoundingClientRect();
      fb.scrollTo({ top: fb.scrollTop + at - box.top - fb.clientHeight / 3, behavior });
      at = box.top;
    }
    el.scrollTo({ top: el.scrollTop + at - third(band()), behavior });
    if (words) requestAnimationFrame(updateAway);
  };
  const wordRect = (i: number, exact = false) => {
    if (!words || !idx.current) return null;
    const r = skeletonRange(idx.current, words.pos[i]!, words.end[i]!);
    if (exact) layOut(r.startContainer);
    return rectOf(r);
  };
  // Listen (D85): the source read aloud a sentence at a time, the page following like a video's.
  const [listen, setListen] = useState<{ playing: boolean; rate: number } | null>(null);
  const { onListening } = p;
  const listening = !!listen;
  useEffect(() => onListening?.(listening), [onListening, listening]);
  const speaker = useRef<Speaker | null>(null);
  const sentence = useRef<Range | null>(null);
  const currentRect = () => (words ? wordRect(Math.max(0, currentWord.current)) : (sentence.current ? rectOf(sentence.current) : null));
  const updateAway = () => {
    if (scrollRef.current) setAway(words && !player.time() ? null : awayOf(currentRect(), following.current, followBand)); // asked a frame later, he may have left
  };
  /** Paints the spoken text and, while following, keeps the current line a third of the way down. */
  const sync = (force = false) => {
    const index = idx.current;
    if (!words || !index || !words.pos.length) return;
    const i = wordAtTime(words, player.time());
    const first = currentWord.current === -2;
    const changed = i !== currentWord.current;
    if (changed) {
      currentWord.current = i;
      if (i < 0) unpaint("hl-spoken");
      else {
        // A new range each time: WebKit repaints only the new extent when one is moved in place,
        // so text behind a rewind stayed lit until something else repainted it.
        spoken.current = skeletonRange(index, words.pos[0]!, words.end[i]!);
        paint("hl-spoken", [spoken.current], UNDER);
      }
    }
    // A folded transcript keeps its place; the card's box scrolls, not the page.
    const el = cardMode ? followBox() : scrollRef.current;
    if (!el) return;
    if (!following.current) return updateAway();
    if (!changed && !force) return;
    const by = pull(wordRect(Math.max(0, i), true)!, followBand(), "word", force);
    if (by !== null) el.scrollTo({ top: el.scrollTop + by, behavior: first ? "auto" : "smooth" });
    setAway(null);
  };
  /** While following, keeps the spoken sentence in view, a third of the way down when it moves. */
  const showSentence = (force = false) => {
    const el = scrollRef.current;
    if (!el || !sentence.current) return;
    if (!following.current) return updateAway();
    layOut(sentence.current.startContainer);
    const by = pull(sentence.current.getBoundingClientRect(), band(), "sentence", force);
    if (by !== null) el.scrollTo({ top: el.scrollTop + by, behavior: still() ? "auto" : "smooth" });
    setAway(null);
  };
  const follow = () => {
    following.current = true;
    followTalk(p.id);
    setAway(null);
    requestAnimationFrame(() => (words ? sync(true) : showSentence(true)));
  };
  const seekTo = (t: number, play = false) => {
    player.seek(t);
    if (play) player.play();
    follow();
  };
  /** The player as its own buttons and bar drive it: a seek there follows again too (D49). */
  const driven: Player = { ...player, seek: (t) => seekTo(t), skip: (by) => seekTo(player.time() + by) };

  // Every frame while playing; once per change (a seek, a resume) while paused.
  useEffect(() => {
    if (!words || !player.started) return;
    if (!player.playing) return void sync();
    let raf = 0;
    const tick = () => {
      sync();
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [words, player.started, player.playing, player.elapsed]);

  // Any scroll he makes turns following off (D49); scrolls made by sync() never pass through here.
  useEffect(() => {
    // With a video card only scrolling its transcript stops following: the page below is his to read.
    const el = cardMode && !listen ? boxRef.current : scrollRef.current;
    if (!el || (!words && !listen)) return;
    return onHisScroll(el, () => void (following.current = false));
  }, [words, !!listen, cardMode, vc.open, vc.transcript]);

  // Where he scrolled the card's transcript to himself is kept, as his place in the page is: it opened at the top each
  // time. Following the speaker, the player's own time says where he is; Play follows them again.
  const reopened = useRef(false);
  /** The box's scrolling is his own, since the last jump to a passage (`markPlace`): one he looks up is not his place. */
  const his = useRef(false);
  useEffect(() => {
    if (player.playing && reopened.current) (reopened.current = false), follow();
  }, [player.playing]);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!ready || !cardMode || !box) return;
    if (!p.jumpTo && toPlace(box, box, load(talkKey) ?? "")) (following.current = false), (reopened.current = true);
    his.current = false;
    return onHisScroll(box, () => void (his.current = true));
  }, [ready, cardMode, talkKey]);

  // The finish step and the eye hide the video too (D34.4); stop the sound with it.
  useEffect(() => {
    if (hidden && player.playing) player.toggle();
    if (hidden) stopListening();
  }, [hidden]);

  /** From the first sentence in view, or from `after`, a heading he chose. */
  function startListening(after?: HTMLElement) {
    const el = docEl.current;
    if (!speechAvailable()) return p.notify("This Mac can’t read aloud here. Check Spoken Content in System Settings › Accessibility, then try again.", "error");
    const list = el ? sentences(el) : [];
    if (!list.length) return p.notify("There’s no text in this source to read aloud.", "error");
    const rate = Math.min(MAX_RATE, Math.max(MIN_RATE, Number(load(LISTEN_RATE)) || 1));
    speaker.current?.pause();
    speaker.current = new Speaker(list, rate, {
      sentence: (i) => {
        sentence.current = list[i]!;
        paint("hl-listen", [list[i]!], MARKS);
        showSentence();
      },
      word: () => pulse("listen"),
      end: stopListening,
      error: (why) => {
        stopListening();
        p.notify(`Reading aloud stopped: ${speechTrouble(why)}. Press ${label(keys.listen)} to start again from here.`, "error");
      },
    });
    following.current = true;
    setListen({ playing: true, rate });
    // From the first sentence in view: scrolling while it was stopped is how he picks the place.
    const from = after ? list.findIndex((r) => after.contains(r.startContainer) || !!(after.compareDocumentPosition(r.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING)) : -1;
    speaker.current.play(from >= 0 ? from : firstFrom(list, band().top));
  }
  /** Stops and keeps the place: the page is where the voice was, and that is saved as he left it. */
  function stopListening() {
    speaker.current?.pause();
    speaker.current = null;
    sentence.current = null;
    unpaint("hl-listen");
    setListen(null);
    setAway(null);
  }
  const togglePause = () => {
    if (!listen || !speaker.current) return;
    if (listen.playing) speaker.current.pause();
    else speaker.current.play();
    setListen({ ...listen, playing: !listen.playing });
  };
  const setListenRate = (r: number) => {
    if (!listen || !speaker.current) return;
    const rate = Math.min(MAX_RATE, Math.max(MIN_RATE, Math.round(r * 20) / 20));
    save(LISTEN_RATE, String(rate));
    speaker.current.setRate(rate, listen.playing);
    setListen({ ...listen, rate });
  };
  // Leaving the source, or opening another, stops the voice.
  useEffect(() => () => stopListening(), [p.id]);

  const changes = useLibraryChanges();
  const filling = useFilling(p.id);
  const [comeback, setComeback] = useState<{ to: number; from?: number } | null>(null);
  const [tries, setTries] = useState(0);
  const [readingSource] = useState(() => readerSource({
    // The note was requested alongside the source, so retry it after the same local scan.
    recheck: async () => { await rereadLocal(); notes.retry(); },
    run: ore, show: setDoc, error: setError, highlights: hl, drafts: unsavedNotes,
    giveUp: () => setGaveUp(true),
    first: (d) => {
      // Read the last visit before opening stamps it. A remount after a text change keeps the question.
      // Where the page opens, a jump there or not: the furthest he has read without one may be chapters away.
      const to = Number(load(`ore.stopped.${d.id}`)) || Number(load(`ore.read.${d.id}`)) || d.reached;
      if (comebackDue(d, to) && to) comebacks.set(d.id, { to, at: Date.now() });
      const kept = comebacks.get(d.id);
      setComeback(kept && Date.now() - kept.at < COMEBACK_KEEP_MS ? { to: kept.to } : null);
    },
  }));
  useEffect(() => readingSource.open(p.id, {
    reload: p.reload, changed: p.onChanged, warn: (why) => p.notify(why, "error"),
  }, tries), [readingSource, p.id, changes, tries]);

  // A Feed post being read is not enriched until he keeps it.
  const waiting = !!doc && !doc.preview && !doc.enriched_at && !doc.prequestions?.length && !gaveUp;
  /** His first highlight kept a Feed post: it is a source now, and its prequestions are on the way. */
  const keptBy = useRef<string | null>(null);
  const keptFromFeed = (ann: Annotation) => {
    if (!ann.kept_from_feed) return;
    keptBy.current = ann.id;
    markKept();
  };
  useEffect(() => {
    if (!waiting) return;
    let n = 0;
    const t = setInterval(() => {
      if (++n > 45) return setGaveUp(true);
      void readingSource.check(p.id);
    }, 4000);
    return () => clearInterval(t);
  }, [waiting, p.id]);

  /** Runs enrich again in the foreground, so a failure shows its reason. */
  /** A reimport, or a PDF's tables read into its text, has landed: show it, and its toast's Undo and Redo swap
   *  exactly that one's `step`, never the newest stash, which may be a later reimport's (run only from the history,
   *  which says so if it fails). Without a step nothing was kept to undo. */
  const reimported = (id: string, what: string, step?: string) => {
    p.reload();
    p.onChanged();
    const swap = step ? () => ore("reimport", id, "--undo", "--step", step).then(() => (p.reload(), p.onChanged())) : undefined;
    p.notify(what, "info", swap, swap);
  };
  /** What a reimport left out, for its toast: highlights removed, questions kept with their passage gone. */
  const lostText = (r: { removed?: unknown[]; unplaced?: unknown[] }) => {
    const n = r.removed?.length ?? 0;
    const q = r.unplaced?.length ?? 0;
    const removed = n ? `${n} ${n === 1 ? "highlight is" : "highlights are"} no longer in it, so ${n === 1 ? "it was" : "they were"} removed.` : "";
    const unplaced = q ? `${q === 1 ? "A question’s passage is" : `${q} questions’ passages are`} no longer in it; ${q === 1 ? "the question is" : "the questions are"} kept.` : "";
    return [removed, unplaced].filter(Boolean).join(" ").replace(/\.$/, "");
  };

  /** The PDF's tables and formulas were read into its text: show it, with the way back. */
  const tablesRead = (r: { changed: boolean; regions: number; step?: string; removed?: unknown[]; unplaced?: unknown[] }) => {
    // With no change to the text, only the progress line goes. Remounting the Reader
    // here took back a page he had turned to in Original while the scan was out.
    if (!r.changed) {
      setDoc((cur) => cur && { ...cur, tables: "read", tables_error: undefined, tables_step: undefined });
      p.onChanged();
      return;
    }
    const lost = lostText(r);
    reimported(p.id, `Read this PDF's headings, tables and formulas into the text${lost ? `. ${lost}` : ""}`, r.step);
  };

  const retryEnrich = async () => {
    setRetrying(true);
    const id = p.id;
    // One run per source, whoever asked: a source left and opened again while it runs waits on the same one.
    let run = enriching.get(id);
    if (!run) enriching.set(id, (run = drafting(id, ore("enrich", id)).finally(() => enriching.delete(id))));
    try {
      await run;
      const d = (await ore<Item[]>("ls")).find((i) => i.id === p.id);
      if (d) setDoc((cur) => cur && { ...cur, prequestions: d.prequestions ?? [], skills: d.skills, suggested_skill: d.suggested_skill, enriched_at: d.enriched_at, enrich_error: undefined, enrich_skipped: undefined });
      p.onChanged();
    } catch (e) {
      setDoc((cur) => cur && { ...cur, enrich_error: errorText(e) });
    } finally {
      setRetrying(false);
    }
  };

  // Opened again while its Try again still runs: it shows the wait, then the result (F185).
  useEffect(() => void (enriching.has(p.id) && retryEnrich()), [p.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const notifyNow = useRef(p.notify);
  notifyNow.current = p.notify;
  /** For the tables in the text (D200); a Feed post being read is not a source yet, so it makes no exercises. */
  const tables = useMemo(() => (doc && !doc.preview ? { item: doc.id, notify: ((...a) => notifyNow.current(...a)) as Notify } : null), [doc?.id, doc?.preview]);
  /** Where he left this source, read once as it opens; `placed` once the page is there, ahead of the rest of a long text. */
  // Only with a distance saved too: back at the very top there is no block to save, so the place is an older one.
  const savedPlace = useMemo(() => (Number(load(scrollKey) ?? 0) > 0 ? (load(placeKey) ?? undefined) : undefined), [placeKey, scrollKey]);
  const placed = useRef("");
  /** Puts the page back at that place, while he has not moved from it. */
  const holdPlaced = useRef(() => {});
  const stopHold = useRef(() => {});
  useEffect(() => () => stopHold.current(), []);
  const onPlaced = useCallback((hold: () => void, scroll: HTMLElement, doc: HTMLElement) => {
    placed.current = placeKey;
    holdPlaced.current = hold;
    stand(scroll, doc); // `scrollRef` is not set yet
  }, [placeKey]);
  /** To the passage; `y` down the page (1: a place from his other device, so its share of this page) when the text has none such. */
  const goTo = (el: HTMLElement, text: HTMLElement | null, place: string | null | undefined, y: number, pos: number) => {
    if (!(text && place && toPlace(el, text, place))) el.scrollTop = y > 1 ? y : pos * (el.scrollHeight - el.clientHeight);
  };
  const stand = (el: HTMLElement, text: HTMLElement | null) => standAt(p.id, el.scrollTop, text && placeAt(el, text));
  const onReady = useCallback((el: HTMLElement) => {
    docEl.current = el;
    idx.current = indexText(el);
    clearTimeout(drawnSoon.current);
    setReady(true);
  }, []);
  // A long text still being drawn behind what he reads (slabs.ts): what is drawn so far already has his highlights
  // and takes a jump, each slab by its own index, so neither waits for the whole book (F948). `drawnTick` says
  // a slab came onto the page or one asked for was drawn (the text's "slabs" event), a few times a second at
  // most: counted at every slice drawn, the count itself made the book a quarter slower to draw.
  const drawing = useRef<HTMLElement | null>(null);
  const drawnSoon = useRef(0);
  const [drawnTick, setDrawnTick] = useState(0);
  const onDrawn = useCallback((el: HTMLElement) => {
    if (drawing.current === el) return;
    drawing.current = el;
    const tick = () => {
      if (idx.current || drawnSoon.current || drawing.current !== el) return;
      drawnSoon.current = window.setTimeout(() => ((drawnSoon.current = 0), setDrawnTick((n) => n + 1)), 120);
    };
    el.addEventListener("slabs", tick); // gone with the page it is on
    tick();
  }, []);
  useEffect(() => void (slabIndex.current = new WeakMap()), [body]);
  useEffect(() => () => clearTimeout(drawnSoon.current), []);
  const slabIndex = useRef(new WeakMap<HTMLElement, TextIndex>());
  /** Before the whole text is drawn: the index of the one slab holding `exact` at `start` of the body, and the
   *  stretch of the body that slab is, once it is drawn. `want` asks for it to be drawn next. A passage over two
   *  slabs, in the folded front matter, or moved since it was saved waits for the whole text. */
  const partOf = (all: HTMLElement[], exact: string, start: number, want = false): { index: TextIndex; span: [number, number] } | null => {
    if (body === undefined || shownBody === undefined || !exact || !body.startsWith(exact, start)) return null;
    const cut = body.length - shownBody.length;
    const s = slabAt(all, start - cut);
    if (!s || start + exact.length - cut > Number(s.dataset.to)) return null;
    if (!slabDrawn(s)) return want ? (drawNext(s), null) : null;
    // A slab out of the page has nothing to tint yet: its highlights are found when it comes near, or with the whole text.
    if (!want && isParked(s)) return null;
    let index = slabIndex.current.get(s);
    if (!index) slabIndex.current.set(s, (index = indexText(s)));
    return { index, span: [Number(s.dataset.from) + cut, Number(s.dataset.to) + cut] };
  };
  const jumpMark = useRef<{ range: Range; tick: number; ready: boolean } | null>(null);
  /** Where he was before a jump made while the text was still being drawn, for the way back once it is whole. */
  const earlyFrom = useRef<{ was: ReturnType<typeof placeHeld>; look: boolean } | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (p.jumpTo?.startsWith("find:")) {
      // The words, then (on a line of its own) the passage the result showed them in: Find starts there. A video's
      // transcript folded away opens, since Find looks only at what shows (Codex UX sweep 10).
      const [query = "", near] = p.jumpTo.slice(5).split("\n");
      showTranscriptFor(null, query);
      unfoldFor(docEl.current, query);
      setFind((f) => ({ open: true, focus: f.focus + 1, query, near }));
    }
    else if (p.jumpTo?.startsWith("note:")) {
      const query = p.jumpTo.slice(5);
      p.onShowSide("note", true);
      // An exercise made from the note: no words to find in it.
      if (!query) return;
      cancelNoteFind.current = onceFound(() => readerRef.current?.querySelector<HTMLElement>(".mynotes-text"), query, () => setFind((f) => ({ open: true, focus: f.focus + 1, query, note: true })));
      return cancelNoteFind.current;
    }
  }, [ready, p.jumpTo]);

  /** A folded transcript just opened to show a passage: the reader's resize watcher leaves the scroll alone once. */
  const unfolded = useRef(false);

  /** He has clicked somewhere since the source opened: the text drawn after that leaves his focus where he put it. */
  const clicked = useRef(false);
  useEffect(() => {
    const down = () => void (clicked.current = true);
    addEventListener("pointerdown", down, true);
    return () => removeEventListener("pointerdown", down, true);
  }, []);
  useLayoutEffect(() => {
    if (!ready || !scrollRef.current) return;
    // The passage he left at the top (F444); the distance down the page for a place saved before that. A quote
    // no longer in the source (citedRange null) jumps nowhere, so it opens there too.
    const y = Number(load(scrollKey) ?? 0);
    const jumps = !!p.jumpTo && !(body !== undefined && citedRange(body, p.jumpTo) === null);
    // Not again when the page went there as it opened: he may have read on since.
    // Nor when he has moved while a long text was being drawn (a scroll, a jump): he is where he means to be.
    if (y > 0 && placed.current !== placeKey && scrollRef.current.scrollTop < 1) {
      goTo(scrollRef.current, docEl.current, load(placeKey), y, Number(load(`ore.pos.${p.id}`)));
      stand(scrollRef.current, docEl.current);
    }
    // Opened on a passage (a search result, an exercise's quote): his own place is where the chip goes back to.
    way.current = wayBack(() => scrollRef.current?.clientHeight ?? 0);
    way.current.put(scrollRef.current.scrollTop, performance.now());
    origin.current = null;
    setBackTo(null);
    const before = earlyFrom.current;
    earlyFrom.current = null;
    if (before) {
      // He jumped while the text was being drawn: if he is still away, the way back starts from where he was
      // then. The page and ⌘[ ⌘] are left as they are.
      const from = before.was.top();
      const here = scrollRef.current.scrollTop;
      if (Math.abs(here - from) >= scrollRef.current.clientHeight / 2) {
        const now = performance.now();
        way.current.put(from, now);
        way.current.jump(from, now, before.look);
        way.current.scroll(here, now);
        origin.current = before.was;
        setBackTo(way.current.dir(here));
      }
    } else if (y > 0 && jumps) markPlace(true);
    // A long text is drawn in slices, and can be ready a second after it opened: a click into the note meanwhile keeps
    // the keys there, or what he types next lands in the source (CI, F396).
    if (clicked.current && document.activeElement && document.activeElement !== document.body) return;
    // Nor when the keys went to the tutor beside it, as they do by keyboard from a passage it cited (F2200), or to Find (⌘F).
    if (document.activeElement?.closest(".tutor, .find-bar")) return;
    // A box open over the source (⌘N pressed again while what he just added opens) keeps the keys; the
    // source takes them when the box goes and leaves them nowhere.
    const text = scrollRef.current;
    const boxOpen = () => !!document.querySelector('[aria-modal="true"]');
    if (!boxOpen()) return void text.focus({ preventScroll: true });
    const gone = new MutationObserver(() => {
      if (boxOpen()) return;
      gone.disconnect();
      if (!document.activeElement || document.activeElement === document.body) text.focus({ preventScroll: true });
    });
    gone.observe(document.body, { childList: true, subtree: true });
    return () => gone.disconnect();
  }, [ready, scrollKey]);
  // Focus left nowhere as this source opens (the one before it held the keys and is gone, as a Feed post's does when
  // the next one's opens) is taken at once: by the opening page, then by the text's page the frame it replaces it.
  // `ready` comes a paint later at best, and on a slow machine keys had no place for a quarter second and more
  // (F962). The Mac only: the iPhone opens a source on a page of its own (Collected, a note)
  // that takes focus itself, and the text under it can't.
  const openingRef = useRef<HTMLDivElement>(null);
  const titleRef = useCallback((el: HTMLElement | null) => land(p.id, el), [p.id]);
  useLayoutEffect(() => {
    if (!PHONE && (!document.activeElement || document.activeElement === document.body) && !document.querySelector('[aria-modal="true"]')) (doc && !error ? scrollRef.current : openingRef.current)?.focus({ preventScroll: true });
  }, [!doc, !!error]);

  const beside = (t: EventTarget | null) => t instanceof Element && !!readerRef.current?.contains(t) && !!t.closest(".mynotes");
  // A field taken off the page with the keyboard still in it (its page closed) sends no focusout in WebKit.
  useEffect(() => {
    if (writing && !beside(document.activeElement)) setWriting(false);
  });
  useEffect(() => {
    if (!PHONE) return;
    const focus = (e: FocusEvent) => setWriting(beside(e.type === "focusin" ? e.target : e.relatedTarget));
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", focus);
    return () => {
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", focus);
    };
  }, []);
  // Paint highlights with the CSS Custom Highlight API; the Markdown DOM is never mutated.
  useEffect(() => {
    const index = idx.current;
    if (!(ready ? index : drawnTick) || body === undefined || !src) return;
    /** The index to look a passage up in: the whole text's, or before that its own slab's. */
    const slabs = !ready && drawing.current ? slabsIn(drawing.current) : [];
    const where = (exact: string, start: number, want = false) => (ready && index ? { index, span: undefined } : partOf(slabs, exact, start, want));
    const map = ranges.current;
    // Draw a linked mark's slab first. Its popup waits for the complete text below.
    const target = !ready && p.jumpTo?.startsWith("ann:") ? p.jumpTo.slice(4) : p.jumpTo;
    for (const a of anns) {
      if (map.has(a.id)) continue;
      const start = a.anchor?.start ?? a.start;
      const at = where(a.exact, start, !ready && !!target && isAnn(a, target));
      const r = at && rangeFor(at.index, src, body, { ...a, start }, at.span);
      if (r) map.set(a.id, r);
    }
    const by: Record<Intent, Range[]> = { keep: [], card: [], question: [], apply: [] };
    const painted: { a: Annotation; r: Range }[] = [];
    for (const a of anns) {
      const r = map.get(a.id);
      if (r) {
        // A card typed with nothing selected only marks where he was: a margin icon, no tint.
        // A highlight still being inked in has no tint yet: the ink is the tint.
        if (!a.point && !inking.current.has(r)) by[tintOf(marksOf(a))].push(r);
        painted.push({ a, r });
      }
    }
    // The same list kept as is (a popup opening reruns this): the margin marks then don't redraw.
    const next = hidden ? [] : painted;
    setPainted((cur) => (cur.length === next.length && cur.every((x, i) => x.a === next[i]!.a && x.r === next[i]!.r) ? cur : next));
    // Hidden behind the quiz, highlight colors would show where the answers are (D52). Hidden by the eye they
    // stay, as bands of colour under the blur: where he was.
    for (const i of INTENTS) {
      // Above hl-spoken, so a highlight in a playing transcript keeps its own text colour.
      paint(`hl-${i}`, (closedBook && !reveal) || writing || noteOver ? [] : by[i], MARKS);
    }
    const active = popup && map.get(popup.id);
    // The passage a jump marked stays marked when this runs again only because more of a long text was drawn.
    const m = jumpMark.current;
    const still = !active && m && jumped.current === p.jumpTo && (m.tick !== drawnTick || m.ready !== ready) ? m.range : null;
    if (m) jumpMark.current = still ? { range: m.range, tick: drawnTick, ready } : null;
    paint("hl-active", active ? [active] : still ? [still] : [], MARKS);
    // `q:start:end` is a quote a card points to (D99), not a highlight; a citation adds `:n`, a count, so each
    // click is a new jump. No jump (back or forward) forgets the last, so the same one can go again.
    if (!p.jumpTo) jumped.current = undefined;
    // A quote no longer in the source (reimported since) is null: it opens unmarked, never on other words.
    const q = p.jumpTo ? citedRange(body, p.jumpTo) : undefined;
    const cited = q && jumped.current !== p.jumpTo ? where(body.slice(...q), q[0], true) : null;
    const jump = jumped.current === p.jumpTo ? undefined : q ? (cited ? rangeFor(cited.index, src, body, { exact: body.slice(...q), prefix: "", suffix: "", start: q[0] }, cited.span) : undefined) : q === undefined && target ? map.get(target) : undefined;
    const el = scrollRef.current;
    if (jump && el) {
      jumped.current = p.jumpTo;
      dropEarlyLink();
      markPlace(hasPlace());
      toThird(jump);
      // The page's own hold starts once the text is ready: until then a picture loading above pushed the words away.
      if (!ready && drawing.current) {
        const { hold, stop } = heldUntilMoved(el, drawing.current, () => toThird(jump));
        holdPlaced.current = hold;
        stopHold.current = stop;
      }
      paint("hl-active", [jump], MARKS);
      jumpMark.current = { range: jump, tick: drawnTick, ready };
      if (target === p.jumpTo) toMoment.current = { at: p.jumpTo!, range: jump };
    }
  }, [ready, drawnTick, anns, body, popup?.id, hidden, writing, noteOver, repaint, p.jumpTo]);
  useEffect(() => () => unpaintAll(), []);
  const toMoment = useRef<{ at: string; range: Range } | null>(null);
  // A ⌘K match in a highlight or its note: land on it with its popup open, once its range is painted.
  const landed = useRef<string | undefined>(undefined);
  useEffect(() => {
    const at = p.jumpTo;
    if (!at) landed.current = undefined; // asked for again later, it lands again
    if (!ready || !at?.startsWith("ann:") || landed.current === at) return;
    // A saved chat's citation to a highlight he has since removed: say so, never a press that does nothing.
    const id = at.slice(4);
    const mark = annOf(id);
    if (/^ann:[0-9A-HJKMNP-TV-Z]{26}$/i.test(at) && !mark) return void ((landed.current = at), p.notify("That highlight was removed, so there is nothing to open.", "info"));
    const range = rangeOf(id);
    if (!range && mark?.anchor !== null) return;
    landed.current = at;
    if (range) toMoment.current = { at, range };
    if (range && jumped.current === at) openPopup(id, range);
    else jumpToHighlight(id);
  }, [painted, p.jumpTo, ready]);
  // In something that plays, the player goes to the passage's moment too, paused: Play then starts at the words an
  // exercise or a citation sent him to, not where he last listened (real-use round 4). Once per jump, when the
  // word times and the player are both there (they come after the text).
  useEffect(() => {
    const m = toMoment.current;
    if (!m || !words || !idx.current || !player.ready) return;
    toMoment.current = null;
    if (m.at !== p.jumpTo) return;
    const w = wordAtOffset(words, skeletonOffset(idx.current, m.range.startContainer, m.range.startOffset));
    // Only a recording at rest: one that plays keeps playing where it is, and YouTube's player starts by itself
    // on a seek before its first Play.
    if (w >= 0 && audio && !player.playing) player.seek(words.time[w]!, true);
  }, [words, player.ready, p.jumpTo, drawnTick, ready, painted]);

  // A new text size or width reflows the page: keep the passage at the top where it was (Books).
  useEffect(() => keepPlace(() => {
    // A long text still being drawn too: what is drawn so far is where he reads.
    const text = docEl.current ?? drawing.current;
    const back = scrollRef.current && text ? placeOf(scrollRef.current, text) : () => {};
    return () => (back(), wayPut());
  }), []);
  const syncPlace = useRef<(() => void) | null>(null);
  // So does a narrower pane (window resize, side panel opened or dragged): the place is taken on
  // each scroll and put back after each resize.
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!ready || !scroll) return;
    let held: ReturnType<typeof placeHeld> | null = null;
    // How far down the page the text starts: what lies above it (the head, the prequestions) moves his place.
    const textTop = () => (docEl.current && pageRef.current ? docEl.current.getBoundingClientRect().top - pageRef.current.getBoundingClientRect().top : 0);
    let textAt = 0;
    let topAt = 0;
    const take = () => {
      if (docEl.current) held = placeHeld(scroll, docEl.current);
      textAt = textTop();
      topAt = scroll.scrollTop;
    };
    // A picture above him may have loaded with the observer below not yet told: his place is put back before it is
    // taken, here and on a scroll event that finds the page where it was. Taken first, it was the passage the
    // picture had pushed down to, and the observer then held him there (F2267). On a scroll that is now, not left to
    // the observer: the same scroll lays the text out around him (slabs.ts), and the place is taken again on that.
    holdPlaced.current();
    take();
    const onScroll = () => {
      if (Math.abs(scroll.scrollTop - topAt) < 1) {
        if (!held || unfolded.current || Math.abs(held.top() - topAt) < 1) return;
        held.back(), wayPut();
      }
      take();
    };
    syncPlace.current = onScroll;
    // A book's front matter opened for a passage in it (`unfold`) grows the page the same way.
    const onUnfold = () => {
      unfolded.current = true;
      requestAnimationFrame(() => requestAnimationFrame(() => void (unfolded.current = false)));
    };
    docEl.current?.addEventListener("unfold", onUnfold);
    const ro = new ResizeObserver((changed) => {
      // The page alone changed and the text starts where it did: the change is below him (room made for a jump).
      if (changed.every((c) => c.target === pageRef.current) && Math.abs(textTop() - textAt) < 1) return;
      // Not when the page grew because a folded transcript opened to show a passage: the passage is where he
      // was taken, and putting the old place back threw it off the window (Codex UX sweep 12).
      if (unfolded.current) unfolded.current = false;
      else held?.back(), wayPut();
      take();
    });
    ro.observe(scroll);
    // The text growing or shrinking under him too: a picture above his place that loads late pushes it down,
    // and WebKit does not hold the page still for it as Chromium does (F444). And what lies above the text: the
    // source's head changes height too, as the library is read again (F2236).
    if (docEl.current) ro.observe(docEl.current);
    if (pageRef.current) ro.observe(pageRef.current);
    scroll.addEventListener("scroll", onScroll, { passive: true });
    const doc = docEl.current;
    // And once the text he scrolled to is laid out (slabs.ts): taken on the scroll alone, a place in text still
    // parked was a guess, and the next reflow put the page there (F969).
    doc?.addEventListener("slabs", take);
    return () => {
      syncPlace.current = null;
      doc?.removeEventListener("slabs", take);
      doc?.removeEventListener("unfold", onUnfold);
      ro.disconnect();
      scroll.removeEventListener("scroll", onScroll);
    };
  }, [ready]);

  // Supporting passages after a quiz answer: all lightly tinted, the current one strong and
  // scrolled a third of the way down, like find on a page (D55).
  useEffect(() => {
    const index = idx.current;
    const el = scrollRef.current;
    unpaint("hl-evidence");
    unpaint("hl-evidence-on");
    setEvidence([]);
    if (!reveal || !ready || !index || !el || body === undefined || !src) return;
    const rs = reveal.quotes.map((q) => rangeFor(index, src, body, q));
    setEvidence(rs);
    const cur = rs[reveal.at];
    paint("hl-evidence", rs.filter((r, i): r is Range => !!r && i !== reveal.at), UNDER);
    if (cur) {
      paint("hl-evidence-on", [cur], UNDER);
      leave(hasPlace()); // looked up: his reading place stays where he stopped
      toThird(cur, "smooth");
    }
  }, [reveal, ready, body]);

  // Icons in the left margin (Marks): a gem on each key point and a ? on each question (a plain highlight's
  // tint says enough, D118), and one per "In the source" passage while a quiz answer is open, so the
  // passing orange tint is not mistaken for a highlight.
  const marks = useMemo<Mark[]>(() => {
    const hl = painted.filter(({ a }) => a.intent !== "keep").map(({ a, r }) => ({
      key: a.id,
      kind: a.intent,
      kinds: marksOf(a),
      range: r,
      open: () => {
        fresh.current = null;
        openPopup(a.id, r);
      },
    }));
    const ev = evidence.flatMap((r, i) => (r ? [{ key: `ev${i}`, kind: "evidence" as const, range: r, open: () => setReveal((v) => v && { ...v, at: i }) }] : []));
    return [...hl, ...ev];
  }, [painted, evidence]);

  const spots = useMemo(() => {
    const el = docEl.current;
    const index = idx.current;
    if (!ready || !el || !index || !src || body === undefined) return null;
    return findChapterEnds(body, src, index, el, doc?.type);
  }, [ready, src, body, doc?.type]);
  const recalled = useMemo(() => new Set((doc?.chapter_recalls ?? []).map((c) => c.n)), [doc?.chapter_recalls]);

  // Opening the source note puts the caret in it; closing writes what is pending.
  /** A PDF's own file, for the Original tab (D202); any other source has only the two tabs. */
  const pdf = doc?.source_file && /\.pdf$/i.test(doc.source_file) ? doc.source_file : null;
  /** A PowerPoint deck's own file: its Original tab shows the slide (D307). */
  const deck = doc?.source_file && /\.pptx$/i.test(doc.source_file) ? doc.source_file : null;
  const sideTab: SideTab = p.sideTab === "original" && !pdf && !deck ? "note" : p.sideTab;
  const notesShown = p.notesOpen && !closedBook && sideTab === "note";
  const questionsShown = p.notesOpen && !closedBook && sideTab === "questions";
  const originalShown = p.notesOpen && !closedBook && sideTab === "original";
  const panelShown = notesShown || questionsShown || originalShown;
  /** Whether the source's text is out of the page (below): nothing in it can be measured then. */
  const shelved = () => !!docEl.current?.classList.contains("shelved");
  /** iPhone: while he writes in the note, the source's text, a page away off screen, is out of the page; its box keeps its
   *  height, so the scroll, his place and Continue reading stay put. WebKit otherwise did work over the whole text on every
   *  key (not its layout or drawing): half a second a letter beside his 638 KB book, 350 ms in cloud WebKit against 20 ms.
   *  Only once the note has slid over it, and back as he leaves the field (a swipe back blurs first). A recording or
   *  video follows its words on the page, so that text stays. */
  useEffect(() => {
    const el = docEl.current;
    if (!PHONE || !writing || !panelShown || !ready || video || !el) return;
    const back = () => {
      el.classList.remove("shelved");
      el.style.height = el.style.boxSizing = "";
    };
    const t = setTimeout(() => {
      [el.style.boxSizing, el.style.height] = ["border-box", `${el.getBoundingClientRect().height}px`];
      el.classList.add("shelved");
    }, 300); // --t-4, the slide
    // A turn of the phone reflows the text to another height: it comes back rather than hold a stale one.
    window.addEventListener("resize", back);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", back);
      back();
    };
  }, [writing, panelShown, ready, video]);
  /** The page of the original being read: the last page mark (`Body`) that has passed the top third of the view. */
  const [page, setPage] = useState(1);
  const pageInView = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !ready) return 1;
    const marks = docEl.current?.querySelectorAll<HTMLElement>("[data-page]") ?? [];
    const line = el.getBoundingClientRect().top + el.clientHeight / 3;
    let lo = 0, hi = marks.length; // the marks are in reading order: find the first one still below the line
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((marks[mid]!.nextElementSibling?.getBoundingClientRect().top ?? Infinity) <= line) lo = mid + 1;
      else hi = mid;
    }
    // A deck scrolled to its end is on its last slide, though that short slide's mark never reaches the line.
    // (A PDF's page is long, so its end shows the page above too, and the line decides.)
    if (deck && marks.length && el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2) lo = marks.length;
    return lo ? Number(marks[lo - 1]!.dataset.page) : 1;
  }, [ready, deck]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!originalShown || !ready || !el) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      setPage(pageInView());
    };
    const onScroll = () => (frame ||= requestAnimationFrame(read));
    read();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [originalShown, ready, shownBody, pageInView]);
  /** The passage he clicked while the Original tab shows a PDF: the tab lights where it sits on its page (D315). */
  const [lit, setLit] = useState<{ page: number; text: string } | null>(null);
  /** The passage to light once the Original tab opens: Show on the page from a highlight's popup. */
  const litNext = useRef<{ page: number; text: string } | null>(null);
  /** The page of the original a node of the text sits on: the last page mark before it (none before page 1's words). */
  const markPageOf = (node: Node) => {
    let on = 1;
    for (const m of docEl.current?.querySelectorAll<HTMLElement>("[data-page]") ?? []) {
      if (!(m.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
      on = Number(m.dataset.page);
    }
    return on;
  };
  useEffect(() => {
    const el = docEl.current;
    setLit(litNext.current);
    litNext.current = null;
    if (!originalShown || !pdf || !ready || !el) return;
    const onClick = (e: Event) => {
      // A plain click on words: a drag is a highlight, and a link, a button or a picture has its own click.
      if (!getSelection()?.isCollapsed || !(e.target instanceof Element) || e.target.closest("a, button, img, input, textarea, [contenteditable]")) return;
      const block = e.target.closest("p, li, h1, h2, h3, h4, h5, h6, blockquote, td, th, figcaption, pre");
      if (!block || !el.contains(block)) return;
      // A formula's drawing holds its letters several times over, and none as the page has them: the words around it find the place.
      const words = block.cloneNode(true) as Element;
      for (const m of words.querySelectorAll(".katex, .katex-error")) m.replaceWith(" ");
      const text = words.textContent?.trim();
      if (!text) return;
      setLit({ page: markPageOf(block), text });
    };
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
  }, [originalShown, pdf, ready, shownBody]);

  /** Show on the page: the Original tab opens beside the text with the highlight lit on its PDF page (D315). */
  const showOnPage = (range: Range) => {
    const at = { page: markPageOf(range.startContainer), text: range.toString().replace(/\s+/g, " ").trim() };
    keepNote();
    setPopup(null);
    if (originalShown) setLit(at);
    else {
      litNext.current = at;
      p.onShowSide("original", true);
    }
  };

  /** The chapter block (D115): the sign opens the source note with the chapter's title and three
   *  prompts, the source hidden (D34.4) until he ends it with ⌘↵ (recorded, then feedback) or Esc
   *  (what he typed stays, nothing is recorded). */
  const openChapter = (c: ChapterEnd) => {
    keepNote();
    setPopup(null);
    setChapterFb(null);
    if (hideBefore.current === null) hideBefore.current = hideSource;
    setHideSource(true);
    setBlock(c);
    p.onShowSide("note", true);
  };
  /** The tutor's exercise (D128.6) opens the same way, under its own heading and prompts. */
  const openPractice = (exercise: { heading: string; prompts: string[] }, done: (text: string | null) => void) => {
    keepNote();
    setPopup(null);
    setChapterFb(null);
    if (hideBefore.current === null) hideBefore.current = hideSource;
    setHideSource(true);
    setBlock({ practice: true, ...exercise, done });
    p.onShowSide("note", true);
  };
  if (p.practiceRef) p.practiceRef.current = closedBook || doc?.preview ? null : openPractice;
  useEffect(() => () => void (p.practiceRef && (p.practiceRef.current = null)), []);
  useEffect(() => {
    const w = p.practiceRef?.pending;
    if (!w || w.item !== p.id || !doc) return;
    p.practiceRef!.pending = null;
    if (p.practiceRef!.current) openPractice(w.exercise, w.done);
    else w.done(null);
  }, [doc]);
  useEffect(() => {
    if (!block || !notesShown || notes.text === null || scaffolded.current === block) return;
    scaffolded.current = block;
    if ("practice" in block) notesField.current?.scaffold(block.heading, block.prompts);
    else notesField.current?.scaffold(block.title ?? `Chapter ${block.n}`, CHAPTER_PROMPTS);
  }, [block, notesShown, notes.text === null]);
  // On the phone, Source over a chapter's recall goes back to the text: the recall ends unrecorded (as Back to the
  // source does), so the text isn't left as dots with no way out (Codex UX sweep 7).
  // Only the note screen closing does it (not a switch to Collected), and only for a chapter (a tutor's exercise stays).
  const blockSeen = useRef(false);
  useEffect(() => {
    if (!block || "practice" in block) return void (blockSeen.current = false);
    if (p.notesOpen) blockSeen.current = true;
    else if (PHONE && blockSeen.current) void endBlock(false);
  }, [block, p.notesOpen]);
  const toggleHide = () => {
    setHideSource((v) => {
      if (!block) save("ore.hidesource", v ? "0" : "1");
      return !v;
    });
  };
  async function endBlock(record: boolean) {
    const c = block;
    if (!c || !doc) return;
    // An empty answer is refused where he is, as a form refuses an empty submit: the block stays open. A chapter's
    // too, now that Done is a button (Codex UX sweep 7): it used to close with nothing recorded and nothing said.
    if (record && notesField.current && !notesField.current.written()) return p.notify("Nothing written, so nothing was sent.", "info");
    const text = notesField.current?.settle() ?? null;
    setBlock(null);
    scaffolded.current = null;
    setHideSource(hideBefore.current ?? false);
    hideBefore.current = null;
    // The exercise's answer stays in his note as he wrote it; the tutor gets it for feedback.
    if ("practice" in c) {
      void notes.flush();
      return c.done(record ? text : null);
    }
    const title = c.title ?? `Chapter ${c.n}`;
    if (!record || !text) return void scrollRef.current?.focus({ preventScroll: true });
    if (!PHONE) setChapterFb({ n: c.n, title }); // the phone has no feedback to wait for: it speaks once the recall is saved
    let at: string;
    try {
      // The recall comes back inside the note's text: never over a draft that failed to save.
      if (!(await notes.flush())) throw new Error("your note’s last edit isn’t saved yet.");
      const id = doc.id;
      const record = async () => {
        const r = await ore<{ recall: { text: string; at: string } }>("recall", id, opt("chapter", String(c.n)), opt("text", text), opt("heading", title));
        noteWritten(id);
        setDoc((cur) => cur && cur.id === id ? { ...cur, chapter_recalls: [...(cur.chapter_recalls ?? []).filter((x) => x.n !== c.n), { n: c.n, ...r.recall }] } : cur);
        return r.recall.at;
      };
      // Not a `change` (change.ts): its failure is said in its own words, and closes the feedback.
      at = await whileOut(record());
      // On the history (Codex UX sweep 7): ⌘Z offers the chapter again; what he wrote stays in his note. A feedback
      // still on its way for it is dropped; ⇧⌘Z records it again and asks for feedback again.
      p.notify(`Recalled “${title}”`, "quiet", () => ore("recall", id, opt("chapter", String(c.n)), "--undo").then(() => {
        setChapterFb((f) => (f?.n === c.n ? null : f));
        setDoc((cur) => cur && cur.id === id ? { ...cur, chapter_recalls: (cur.chapter_recalls ?? []).filter((x) => x.n !== c.n) } : cur);
      }), () => record().then((at) => void feedbackFor(c.n, title, at)));
    } catch (e) {
      p.notify(`Recall not saved: ${errorText(e)}`, "error");
      setChapterFb(null);
      return;
    }
    await feedbackFor(c.n, title, at);
  }
  async function feedbackFor(n: number, title: string, at: string, quiet = false) {
    if (!doc) return;
    setChapterFb({ n, title, at, quiet });
    // One panel for every recall: an answer that comes after a newer one, or once he has closed it, doesn't take it.
    const show = (got: { feedback: ChapterFeedback } | { error: string }) => setChapterFb((f) => (f?.at === at ? { ...f, ...got } : f));
    if (PHONE) return; // no AI runs there (D78.3): the line says so
    const key = `${doc.id} ${at}`;
    try {
      // One ask a recall, though he leaves the source and opens it again meanwhile.
      if (!asking.has(key)) asking.set(key, ore<ChapterFeedback>("recall", doc.id, opt("chapter", String(n)), "--feedback").finally(() => asking.delete(key)));
      const f = await asking.get(key)!;
      show({ feedback: f });
      // The answer comes without the AI stamp the file keeps; the next read of the source brings it, and nothing here reads it.
      setDoc((cur) => cur && { ...cur, chapter_recalls: (cur.chapter_recalls ?? []).map((x) => (x.at === at ? { ...x, feedback: f as NonNullable<typeof x.feedback> } : x)) });
    } catch (e) {
      show({ error: errorText(e) });
    }
  }
  // A recall written on the phone, or whose feedback had not come when Ore closed, never got any and nothing said so
  // (month rehearsal). The Mac asks when he opens the source: the latest one without, so it is about what he read last.
  // The latest reply he has not dismissed stands there when he comes back (mind M38), on the iPhone too.
  const askedAgain = useRef(false);
  const dismissedKey = `ore.recall-dismissed.${p.id}`;
  useEffect(() => {
    if (!spots || askedAgain.current) return;
    askedAgain.current = true;
    const all = [...(doc?.chapter_recalls ?? [])].sort((a, b) => b.at.localeCompare(a.at));
    const last = (!PHONE && all.find((c) => !c.feedback)) || all[0];
    const end = last && spots.find((c) => c.n === last.n);
    if (!end) return;
    const title = end.title ?? `Chapter ${end.n}`;
    if (last.feedback) last.at > (load(dismissedKey) ?? "") && setChapterFb({ n: end.n, title, quiet: true, feedback: last.feedback });
    else if (!PHONE) void feedbackFor(end.n, title, last.at, true);
  }, [spots]);
  const dismissFb = () => {
    const fb = chapterFb;
    setChapterFb(null);
    // Only a reply he has seen: the wait put away, it still shows once it has come. An older chapter's reply put away
    // later leaves the newest one put away.
    if (!fb?.feedback) return;
    const was = load(dismissedKey) ?? "";
    save(dismissedKey, [was, doc?.chapter_recalls?.find((c) => c.n === fb.n)?.at ?? ""].sort()[1]!);
    p.notify("Feedback dismissed", "info", async () => (save(dismissedKey, was), setChapterFb(fb)));
  };
  // It sits under the whole note: the wait comes into view as he presses Done, and the feedback with it, unless he
  // has scrolled up from the wait since.
  const fbBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = fbBox.current, side = sideBody.current;
    if (box && side && !chapterFb?.quiet && (!chapterFb?.feedback || box.getBoundingClientRect().top < side.getBoundingClientRect().bottom)) box.scrollIntoView({ block: "nearest" });
  }, [chapterFb]);
  /** The passage selected when he pressed Q: it goes with what he writes toward an answer (D75). */
  const [sideQuote, setSideQuote] = useState<string | null>(null);
  /** Collected's filter (D219), cleared for each source. */
  const [sideFilter, setSideFilter] = useState("");
  const [sideFiltering, setSideFiltering] = useState(false);
  const sideFilterShown = sideFiltering || !!sideFilter;
  const sideFilterButton = useRef<HTMLButtonElement>(null);
  useFocusBack(sideFilterShown, sideFilterButton);
  useEffect(() => {
    setSideFilter("");
    setSideFiltering(false);
  }, [p.id]);
  const firstNotes = useRef(true);
  useEffect(() => {
    if (firstNotes.current) return void (firstNotes.current = false);
    if (!notesShown) void notes.flush();
  }, [notesShown, notes.flush]);
  const lastOpen = useRef(notesShown);
  const lastClosed = useRef(closedBook);
  useEffect(() => {
    // The panel coming back after the quiz or a chapter recall isn't him opening the note: focus goes to the source.
    const back = lastClosed.current && !closedBook;
    lastClosed.current = closedBook;
    if (lastOpen.current === notesShown) return;
    lastOpen.current = notesShown;
    // A Find in the note alone goes with it, however it is left. Its text can still be loading off screen.
    if (!notesShown) {
      cancelNoteFind.current?.();
      setFind((f) => f.note ? { open: false, focus: f.focus, query: "" } : f);
    }
    // An arrow along the panel's tabs opened or left the note: the keys stay on the tabs, for the next arrow
    // (F1578). A click on a tab holds no keyboard ring, so the note still takes the caret.
    if (document.activeElement?.matches(`.side-tabs [role=tab][data-tab="${sideTab}"]:focus-visible`)) return;
    // On the phone the note opens to read; the keyboard waits for a tap, as in Notes: focus goes to the note's page, not
    // the source's, now a screen to the left (Codex sweep 3, a11y).
    if (notesShown && PHONE) readerRef.current?.querySelector<HTMLElement>(".mynotes-text")?.focus({ preventScroll: true });
    else if (notesShown && !back) {
      // A note still loading has no editor to take the caret yet: it takes it when it is there (below).
      if (notesField.current) notesField.current.focus();
      else wantsNote.current = document.activeElement?.closest(".side-tabs [role=tab]") ?? document.body;
    }
    // The panel leaving for Finish isn't him closing the note either: the recall box has the caret, and keeps it
    // (F1004).
    else if (!questionsShown && !closedBook) scrollRef.current?.focus({ preventScroll: true });
  }, [notesShown, questionsShown, closedBook]);
  // He pressed N while the note was loading: the caret goes into it once it is there, unless he has since
  // put it somewhere else. Left in the reader, his typing ran the page's keys (real-use round 5).
  const wantsNote = useRef<Element | null>(null);
  const noteLoading = notes.text === null || notes.dir === null;
  useEffect(() => {
    if (!notesShown) return void (wantsNote.current = null);
    if (noteLoading || !wantsNote.current) return;
    const from = wantsNote.current;
    wantsNote.current = null;
    const at = document.activeElement;
    if (!at || at === from || at === document.body || at === scrollRef.current) notesField.current?.focus();
  }, [noteLoading, notesShown]);


  /** Writes what he typed in the popup's note, however it closes: a click away, Esc, another
   *  highlight, leaving the source. Only Remove (and a selection dropped untouched) throws it away. */
  function keepNote(pop = popupNow.current) {
    const ann = pop && annOf(pop.id);
    if (!pop || !ann) return;
    // Include fields he edited then hid. A field he never edited cannot overwrite a change
    // from another window. A concurrent edit keeps both versions, just as for a single note.
    for (const field of FIELDS) {
      let note = pop.words[field].trim();
      const saved = markText(ann, field);
      if (note === pop.was[field].trim() || note === saved) {
        unsavedNotes.delete(draftKey(pop.id, field));
        continue;
      }
      if (saved !== pop.was[field] && saved) {
        if (!note) continue;
        note = `${saved}\n\n${note}`;
        p.notify(`The ${FIELD_NAME[field].toLowerCase()} changed elsewhere while you typed. Both are kept.`, "info");
      }
      void hl.setNote(pop.id, note, field);
      // Still open (the phone leaving the app): what it saved is what it now stands over.
      setPopup((cur) => cur && sameId(cur.id, pop.id) ? {
        ...cur, was: { ...cur.was, [field]: note }, words: { ...cur.words, [field]: note },
      } : cur);
    }
  }

  useEffect(() => () => keepNote(), [p.id]);
  // On the phone leaving the app saves it too, as Notes does: iOS may end the app before he comes back.
  const keepNoteNow = useRef(keepNote);
  keepNoteNow.current = keepNote;
  useEffect(() => {
    if (!PHONE) return;
    const hidden = () => document.hidden && keepNoteNow.current();
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, []);

  function closePopup(keep = true) {
    if (keep) {
      keepNote();
      if (popupNow.current) settle(popupNow.current.id, popupNow.current.words.keep);
    }
    setPopup(null);
    scrollRef.current?.focus({ preventScroll: true });
  }

  /** Settle (D129, Tyler's pick A, 2026-11-07): when the popup closes on a highlight he gave a type or a note,
   *  the popup lifts away, its margin mark swells once and the passage glows once. Only transform
   *  and opacity animate, on inert copies, so the next selection or key never waits; skipped under reduced motion. */
  function settle(id: string, note: string) {
    const ann = annOf(id);
    const page = pageRef.current;
    if (!ann || !page || (ann.intent === "keep" && !note.trim())) return;
    if (still()) return;
    const pop = popupRef.current;
    if (pop) {
      const ghost = pop.cloneNode(true) as HTMLElement;
      const from = pop.querySelectorAll("textarea"), to = ghost.querySelectorAll("textarea");
      to.forEach((t, i) => (t.value = from[i]?.value ?? ""));
      ghost.removeAttribute("role");
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      ghost.classList.add("leaving");
      page.appendChild(ghost);
      requestAnimationFrame(() => ghost.classList.add("gone"));
      setTimeout(() => ghost.remove(), 200);
    }
    // After the close renders: the margin may redraw its marks as the popup goes.
    requestAnimationFrame(() => {
      const mark = page.querySelector<HTMLElement>(`.mark-icon[data-key="${CSS.escape(id)}"]`);
      if (!mark) return;
      mark.classList.add("settle");
      setTimeout(() => mark.classList.remove("settle"), 360);
    });
    const range = rangeOf(id);
    if (range) {
      const box = page.getBoundingClientRect();
      const glow = document.createElement("div");
      glow.className = `settle-glow ${ann.intent}`;
      for (const r of range.getClientRects()) {
        if (!r.width) continue;
        const bit = document.createElement("i");
        Object.assign(bit.style, { top: `${r.top - box.top}px`, left: `${r.left - box.left}px`, width: `${r.width}px`, height: `${r.height}px` });
        glow.appendChild(bit);
      }
      page.appendChild(glow);
      setTimeout(() => glow.remove(), 740);
    }
  }


  /** Ink (D467, for D240's dots): a highlight's colour fills along its lines as one pen would, each line
   *  starting where the last ended; over a type it had (`from`), the new colour takes the old one's place. The real
   *  tint waits under an inert overlay until the stroke is done. */
  function ink(range: Range, intent: Intent, from?: Intent) {
    const page = pageRef.current;
    if (!page || still()) return;
    const rects = [...range.getClientRects()].filter((r) => r.width);
    if (!rects.length || rects[0]!.top > innerHeight || rects.at(-1)!.bottom < 0) return;
    const box = page.getBoundingClientRect(), all = rects.reduce((n, r) => n + r.width, 0);
    // A long passage's stroke is a faster one: never much over a moment.
    const ms = motionMs("--t-moment", 600) + Math.min(rects.length - 1, 5) * 60;
    const words = range.startContainer.parentElement;
    const el = document.createElement("div");
    el.className = "ink";
    el.dir = words ? getComputedStyle(words).direction : "";
    let drawn = 0;
    for (const r of rects) {
      for (const [kind, type] of [["new", intent], ...(from ? [["old", from]] : [])]) {
        const line = document.createElement("i");
        line.className = `${kind} ${type}`;
        Object.assign(line.style, { top: `${r.top - box.top}px`, left: `${r.left - box.left}px`, width: `${r.width}px`, height: `${r.height}px`, animationDelay: `${(drawn / all) * ms}ms`, animationDuration: `${(r.width / all) * ms}ms` });
        el.appendChild(line);
      }
      drawn += r.width;
    }
    inking.current.add(range);
    page.appendChild(el);
    setTimeout(() => {
      inking.current.delete(range);
      // The tint first, then the stroke over it goes: on a busy Mac the words stood bare in between.
      flushSync(() => setRepaint((n) => n + 1));
      el.remove();
    }, ms + 20);
  }

  /** A highlight given a type: its mark glides out of the words to the margin (D240). Inert until then, so no key or
   *  click waits on it. One that had a mark already keeps it where it stands. */
  function glideMark(id: string) {
    const page = pageRef.current, range = rangeOf(id);
    const find = () => page?.querySelector<HTMLElement>(`.mark-icon[data-key="${CSS.escape(id)}"]`);
    if (!page || !range || find() || still()) return;
    let tries = 0;
    const since = performance.now();
    requestAnimationFrame(function land() {
      const mark = find(), words = range.getClientRects()[0];
      // The mark is drawn a frame or two after the type changes (the margin measures first).
      if (!mark) return void ((++tries < 6 || performance.now() - since < 100) && requestAnimationFrame(land));
      if (!words) return;
      const at = mark.getBoundingClientRect(), rtl = at.left > words.right;
      const css = getComputedStyle(document.documentElement);
      mark.animate([{ translate: `${(rtl ? words.right - 24 : words.left + 24) - at.left}px 0`, opacity: 0 }, { translate: "0 0" }], { duration: motionMs("--t-moment", 600), easing: css.getPropertyValue("--ease-out").trim() || "ease-out" });
    });
  }

  /** Where the popup sits for a highlight, in the page's coordinates, kept inside the page. */
  function placeFor(range: Range, room: number) {
    const page = pageRef.current;
    if (!page) return null;
    const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
    const box = page.getBoundingClientRect();
    // Below the passage when there is no room above it, in the text he can see under a pinned player
    // or, on the iPhone, under the bar at the top.
    const below = rect.top - ((video || PHONE) && scrollRef.current ? band().top : 0) < room;
    const top = (below ? rect.bottom + 8 : rect.top - 8) - box.top;
    return { top, left: leftFor(rect.left + rect.width / 2, box), below };
  }

  /** The popup's centre across the page, kept inside it. */
  function leftFor(x: number, box: DOMRect) {
    // Half the widest popup (a long note's, .popup.wide), plus room; on a page narrower than that, its middle,
    // where a popup is as wide as the page lets it be (styles.css, .popup).
    const half = Math.min(230, box.width / 2);
    // The phone page starts at x=0 and carries the popup as it slides back from the note.
    // Subtracting its moving left edge here leaves the popup off screen when the slide ends.
    if (PHONE) return innerWidth / 2;
    // The floating tutor stands over the page's right: the popup ends before it, over the page's own margin if it must.
    const chat = p.floatingTutor ? document.querySelector(".tutor.float")?.getBoundingClientRect().left : undefined;
    const pane = scrollRef.current?.getBoundingClientRect();
    if (chat === undefined || !pane) return Math.min(Math.max(x - box.left, half), box.width - half);
    return Math.max(Math.min(x - box.left, box.width - half, chat - 8 - box.left - half), pane.left - box.left + half);
  }

  /** Beside the passage when there is room, either in the page's gutter or below all the
   *  content of an open source note. Collected, the original, the outline and the tutor keep
   *  their space. A fixed popup can cross the page's scroll edge without moving its field. */
  function marginForHighlight(line: DOMRect, view: { top: number; bottom: number }, height: number) {
    if (PHONE || p.floatingTutor || !docEl.current || !scrollRef.current || !line.width) return null;
    const size = { width: popupRef.current?.offsetWidth ?? 360, height };
    const top = view.top + 8, bottom = view.bottom - 8;
    const left = docEl.current.getBoundingClientRect().right + 24;
    const right = scrollRef.current.getBoundingClientRect().right - 44;
    const gutter = marginPlace(line, {
      left, right, top, bottom: left + size.width > innerWidth - 76 ? Math.min(bottom, innerHeight - 76) : bottom,
    }, size);
    if (gutter) return gutter;
    const side = sideBody.current;
    if (!notesShown || !side?.querySelector(".ProseMirror") || !side.lastElementChild) return null;
    const panel = side.getBoundingClientRect();
    return marginPlace(line, {
      left: Math.max(left, panel.left + 8), right: panel.right - 8,
      top: Math.max(top, panel.top + 8, side.lastElementChild.getBoundingClientRect().bottom + 16),
      bottom: Math.min(bottom, panel.bottom - 76), // the tutor button
    }, size);
  }

  /** The highlight popup's place beside the passage, or in the page (D112, `popupPlace`). */
  function popupAt(range: Range, aim: Aim = {}) {
    const page = pageRef.current;
    if (!page) return null;
    const rects = [...range.getClientRects()].filter((r) => r.width > 0);
    const first = rects[0] ?? range.getBoundingClientRect();
    const box = page.getBoundingClientRect();
    const view = scrollRef.current ? band() : { top: 0, bottom: innerHeight };
    if (PHONE) {
      // The bars float over the scroller. A new Question field can push the next tap
      // under Back, even when the popup still fits inside the scroller itself.
      const bar = page.closest(".phone-source")?.querySelector(".phone-bar");
      const tools = readerRef.current?.querySelector(".phone-tools");
      if (bar) view.top = Math.max(view.top, bar.getBoundingClientRect().bottom);
      if (tools) view.bottom = Math.min(view.bottom, tools.getBoundingClientRect().top);
    }
    const height = popupRef.current?.offsetHeight ?? 80;
    const last = rects.at(-1) ?? first;
    const place = marginForHighlight(aim.up === false ? last : first, view, height);
    if (place) return { ...place, below: true };
    const at = popupPlace(first, last, view, height, aim);
    return { top: at.y - box.top, left: leftFor(at.x, box), below: at.below, pointer: undefined };
  }

  /** Where the pointer was when the popup opened, its `y` down the page, kept so a reflow moves it the same way. */
  const aimRef = useRef<Aim>({});

  function openPopup(id: string, range: Range, aim: Aim = {}) {
    // A long text still being drawn has his highlights' tints, but the popup is drawn once it is whole: none is
    // opened unseen, to take his keys.
    if (!ready) return;
    if (popup && popup.id !== id) keepNote();
    aimRef.current = aim.y === undefined || !pageRef.current ? aim : { ...aim, y: aim.y - pageRef.current.getBoundingClientRect().top };
    const at = popupAt(range, aim);
    if (!at) return;
    const a = annOf(id);
    if (!a) return;
    const was = wordsOf(a);
    const words = { ...was };
    for (const field of FIELDS) {
      const d = unsavedNotes.get(draftKey(id, field));
      if (d && d.was === was[field]) words[field] = d.note;
    }
    // Dragging an edge repositions this popup without resetting any field.
    setPopup((cur) => cur && sameId(cur.id, id) ? { ...cur, ...at } : { id, ...at, was, words });
    setTip(null);
  }

  // The page narrows when the source note or sidebar opens and the text reflows: follow the highlight.
  const inMargin = popup?.pointer !== undefined;
  useEffect(() => {
    const page = pageRef.current;
    if (!popup?.id || !page) return;
    // Its first size is measured here, so its side is settled only after that.
    let settled = false;
    const reposition = () => {
      const range = rangeOf(popup.id);
      // The text moved under the pointer: keep the side, centre on the passage again. A passage taller than the view
      // keeps it by the pointer: this runs as it opens too, and put it at the passage's end, off the phone's screen.
      const { up, y } = aimRef.current;
      // Scrolled out of sight in a box of its own (a transcript, a table), it leaves the popup by the edge it went under.
      if (!range || !inBox(range.getBoundingClientRect(), range)) return;
      const top = page.getBoundingClientRect().top;
      const keep = settled;
      settled = true;
      setPopup((cur) => {
        if (!cur || !sameId(cur.id, popup.id)) return cur;
        const at = popupAt(range, !keep ? { up, y: y === undefined ? y : y + top } : cur.below ? { up, y: cur.top + top - GAP, was: "below" } : { up, was: "above" });
        return at ? { ...cur, ...at } : cur;
      });
    };
    const obs = new ResizeObserver(reposition);
    obs.observe(page);
    if (popupRef.current) obs.observe(popupRef.current);
    const scroll = scrollRef.current;
    const side = notesShown && !PHONE ? sideBody.current : null;
    if (scroll && !PHONE) obs.observe(scroll);
    if (side?.lastElementChild) obs.observe(side.lastElementChild);
    if (inMargin) scroll?.addEventListener("scroll", reposition);
    side?.addEventListener("scroll", reposition);
    const at = rangeOf(popup.id), own = at && ownBox(at);
    own?.addEventListener("scroll", reposition);
    return () => {
      obs.disconnect();
      own?.removeEventListener("scroll", reposition);
      scroll?.removeEventListener("scroll", reposition);
      side?.removeEventListener("scroll", reposition);
    };
  }, [popup?.id, inMargin, notesShown, p.floatingTutor]);

  // A note past four lines widens the popup once, 360 to 440px, so a dense note wraps less; it never narrows back
  // under him while it is open. The phone's popup already spans the screen.
  useLayoutEffect(() => {
    if (!popup || popup.wide || PHONE || !popupRef.current) return;
    const fields = popupRef.current.querySelectorAll("textarea");
    if ([...fields].some((el) => el.scrollHeight > 4 * parseFloat(getComputedStyle(el).lineHeight) + 12)) setPopup((cur) => cur && { ...cur, wide: true });
  }, [popup?.words, popup?.wide]);

    /** A passage a question may be answered by (D75): scrolled a third of the way down and tinted for a moment. */
  function jumpToQuote(m: { quote: string; start?: number }) {
    const el = scrollRef.current;
    const index = idx.current;
    if (!el || !index || body === undefined || !src) return;
    const r = rangeFor(index, src, body, { exact: m.quote, prefix: "", suffix: "", start: m.start ?? 0 });
    if (!r) return p.notify("Couldn’t find that passage in the text any more.", "error");
    markPlace(true);
    toThird(r, "smooth");
    paint("hl-evidence-on", [r], UNDER);
    window.setTimeout(() => unpaint("hl-evidence-on"), 2400);
  }

  /** From the Collected tab (D64): scroll the passage a third of the way down the text in view (below a
   *  video's player) and open its popup, whose ▶ plays from there. */
  function jumpToHighlight(id: string, opened = false) {
    const el = scrollRef.current;
    const range = rangeOf(id);
    if (!el) return;
    // In a video's folded transcript: it opens first, so the passage is in sight beside its note (Codex UX sweep 10).
    // Two frames: the reader keeps its place as the opened transcript grows the page (its resize watcher), and the
    // jump comes after that, or the place it kept wins and the popup opens off the window (Codex UX sweep 11).
    if (!opened && range && showTranscriptFor(range.startContainer)) return void requestAnimationFrame(() => requestAnimationFrame(() => jumpToHighlight(id, true)));
    // Its passage gone from the text (a reimport): say so, never a click that does nothing.
    if (!range) {
      // A quote and Show where it was asked can reach the same gap. Bring one warning back to the front.
      if (annOf(id)?.anchor === null) p.notify("The passage it was marked on is no longer in this source. Find the words and mark them again.", "error", undefined, undefined, undefined, false, "unplaced-passage");
      return;
    }
    markPlace(true);
    toThird(range);
    fresh.current = null;
    openPopup(id, range);
  }

  /** The highlight after or before the open one, or the nearest past the middle of the page with none open. */
  function stepMark(by: 1 | -1) {
    const view = scrollRef.current?.getBoundingClientRect();
    if (!view) return;
    const all = annsRef.current.flatMap((a) => {
      const r = rangeOf(a.id);
      return r ? [{ id: a.id, r }] : [];
    }).sort((a, b) => a.r.compareBoundaryPoints(Range.START_TO_START, b.r));
    const at = all.findIndex((a) => sameId(a.id, popup?.id ?? null));
    const middle = view.top + view.height / 2;
    const next = at >= 0 ? all[at + by] : by > 0 ? all.find((a) => a.r.getBoundingClientRect().top > middle) : all.findLast((a) => a.r.getBoundingClientRect().bottom < middle);
    if (!next) return p.notify(!all.length ? "No highlights in this source yet" : by > 0 ? "That’s the last highlight" : "That’s the first highlight");
    if (popup) closePopup();
    jumpToHighlight(next.id);
  }

  /** A jump from Collected to the passage; on the phone, on the source's page once it has slid back in. */
  function onSource(run: () => void) {
    if (!PHONE) return run();
    p.onCloseSide();
    // Let the close commit even without a slide. Leaving this source detaches its scroller.
    setTimeout(() => { if (scrollRef.current) run(); }, still() ? 0 : 320);
  }

  /** Where he is, as a source offset: the word being spoken, or the block a third of the way down. */
  function here(): number | null {
    const index = idx.current;
    const el = scrollRef.current;
    if (!index || !src || !doc || !docEl.current || !el || shelved()) return null;
    let range: Range | null;
    // A video he has played: the word being spoken. Before it plays, the text he is looking at.
    // In a book with its audiobook, only while it plays: paused, he reads on by eye, and that is his place.
    if (words && player.started && currentWord.current >= 0 && (asTranscript || player.playing)) {
      const i = currentWord.current;
      range = skeletonRange(index, words.pos[i]!, words.end[i]!);
    } else {
      // Below a video's player, which covers the top of the text.
      const view = band();
      const b = startBlock(blocksOf(docEl.current), view.top, view.bottom - view.top);
      range = b && textRange(b, b);
    }
    return range ? (sourceQuote(src, doc.body, index, range)?.start ?? null) : null;
  }

  /** Where he stands, the word spoken in a video he has played or in text the last block in view, and how far he has
   *  read: body offsets. A finish covers the further of the two (D100). */
  function noteReached() {
    const index = idx.current;
    if (!index || !src || !doc || !docEl.current || !scrollRef.current || shelved()) return;
    let range: Range | null = null;
    if (words && (asTranscript || player.playing)) {
      if (!player.started || currentWord.current < 0) return;
      range = skeletonRange(index, words.pos[currentWord.current]!, words.end[currentWord.current]!);
    } else {
      const view = band();
      const last = lastBlockBefore(docEl.current, view.bottom - 24);
      range = last ? textRange(last, last) : null;
    }
    const q = range && sourceQuote(src, doc.body, index, range);
    if (!q) return;
    save(`ore.stopped.${p.id}`, String(q.start + q.exact.length));
    // How far he has read, for the tutor (D382) and Finish: the furthest of these, but not while he is off on a trip
    // through the source (a jump to a later chapter, a long flick down), which is looking ahead, not reading.
    const read = `ore.read.${p.id}`;
    if (!way.current.going && q.start + q.exact.length > (Number(load(read)) || 0)) save(read, String(q.start + q.exact.length));
  }
  useEffect(() => {
    if (!player.playing) return;
    const t = window.setInterval(noteReached, 5000);
    return () => window.clearInterval(t);
  }, [player.playing, words]);

  /** A key point of his own ("Card here", Tyler, 2026-10-29; D118): a line he types, anchored where he is now, drafted from the whole source. */
  function cardHere() {
    if (popup) closePopup();
    setCollectedKind(null);
    // A draft he kept stays anchored where he started it, one kept across a relaunch too.
    const restored = adding === null ? keptLine() : null;
    if (adding === null && restored === null) hereAt.current = here();
    focusAdd.current = true;
    setAdding((cur) => cur ?? restored ?? "");
    setAddAsk((n) => n + 1);
    p.onShowSide("questions", true);
  }

  async function addPoint(line: string) {
    const at = hereAt.current ?? here();
    if (at === null || !doc) {
      setAdding(line);
      return p.notify("Couldn’t tell where you are in the text. Scroll to the part it’s about, then press Enter again.", "error");
    }
    try {
      keptFromFeed(await hl.point(["highlight", p.id, "--at", String(at), opt("note", line)], { id: hl.standIn(), item: doc.id, ts: "", rev: 0, intent: "card", exact: "", prefix: "", suffix: "", start: at, end: at, note: line, status: "open", point: true }));
    } catch (e) {
      focusAdd.current = true;
      setAdding(line);
      p.notify(errorText(e), "error");
    }
  }

  // D15: a selection becomes a Keep highlight at once; the popup only refines it.
  /** Makes the highlight; its id (a stand-in until the write is back), or undefined when there is nothing to highlight. */
  function createHighlight(sel: Range, intent: Intent = "keep", aim?: Aim, popupToo = true, how?: "looked-up" | "heard"): string | undefined {
    const index = idx.current;
    if (!doc || !src || !index) return;
    const range = pastStamp(wholeMath(sel)); // a formula is highlighted whole, as it is saved, and a transcript's time is not
    const text = range.toString();
    if (!text.trim()) return;
    unfoldAcross(range); // notes folded between its ends are in it: he sees what it holds
    const q = sourceQuote(src, doc.body, index, range);
    const exact = q?.exact ?? text.trim();
    // Never without a place: the core saves the match nearest it, not the first one in the source; Collected lists it under its heading at once.
    const start = q?.start ?? sourceHint(src, index, range);
    const args = ["highlight", p.id, opt("exact", exact), "--intent", intent, "--start", String(start)];
    if (how) args.push(`--${how}`);
    const lookedUp = how === "looked-up";
    const tmp = hl.standIn();
    // Words already highlighted keep their colour: the popup opens on the highlight they have.
    const had = [...ranges.current.values()].some((r) => r.compareBoundaryPoints(Range.START_TO_START, range) <= 0 && r.compareBoundaryPoints(Range.END_TO_END, range) >= 0);
    ranges.current.set(tmp, range);
    if (!had) ink(range, intent);
    if (way.current.looking && !lookedUp) {
      way.current.marked(scrollRef.current?.scrollTop ?? 0);
      savePlace.current();
    }
    let moveRange: ((on: boolean) => void) | undefined;
    hl.create(args, { id: tmp, item: doc.id, ts: "", rev: 0, intent, exact, prefix: "", suffix: "", start, end: start + exact.length, status: "open", ...(lookedUp && { looked_up: true }), ...(how === "heard" && { heard: true }) }, {
      moved: (on) => moveRange?.(on),
      // The save is back: the passage's place moves to the saved id, before the list does.
      saved: (ann, was) => {
        if (!was || was.start !== ann.start || was.end !== ann.end) tick.saved();
        keptFromFeed(ann);
        if (fresh.current === tmp) fresh.current = was ? null : ann.id; // one he had is not a selection to drop
        const r = ranges.current.get(tmp);
        // Grown or moved on another screen since this one drew it, it is where the library had it.
        const drawn = annOf(ann.id);
        const newer = drawn && drawn.rev > ann.rev && rangeOfAnn(drawn);
        if (newer) { // read again since the save, it keeps the place it has now; Undo's is found from its words
          ranges.current.delete(tmp);
          ranges.current.set(ann.id, newer);
          moveRange = () => (ranges.current.delete(ann.id), setRepaint((n) => n + 1));
          return;
        }
        const old = (was && !(drawn?.exact === was.exact && drawn.start === was.start) && rangeOfAnn(was)) || ranges.current.get(ann.id);
        ranges.current.delete(tmp);
        if (r) ranges.current.set(ann.id, r);
        // The passage was already highlighted (`was`): the core gave that highlight back, so the popup edits it.
        // Selected past its edge, the highlight grew to cover both (core): its range becomes both ranges.
        if (was && r && old && (was.start !== ann.start || was.end !== ann.end)) {
          const both = union(old, r);
          ranges.current.set(ann.id, both);
          moveRange = moveBetween(ann.id, old, both);
        } else if (was && old) ranges.current.set(ann.id, old);
      },
      shown: (ann, existing) => {
        setPopup((cur) => {
          if (cur?.id !== tmp) return cur;
          if (!existing) return { ...cur, id: ann.id };
          const was = wordsOf(ann);
          const words = { ...was };
          for (const field of FIELDS) if (cur.words[field] !== cur.was[field]) {
            words[field] = cur.words[field];
            was[field] = cur.was[field];
          }
          return { ...cur, id: ann.id, was, words };
        });
        if (existing && intent !== "keep" && !hasMark(ann, intent)) void setIntentOf(ann.id, intent);
      },
      failed: (e) => {
        ranges.current.delete(tmp);
        setPopup((cur) => (cur?.id === tmp ? null : cur));
        p.notify(placeError(e), "error");
      },
    });
    if (intent !== "keep") glideMark(tmp);
    if (popupToo) {
      if (intent === "question" || intent === "apply") focusField.current = intent;
      openPopup(tmp, range, aim);
      fresh.current = tmp;
    }
    return tmp;
  }

  /** A passage chosen with the mouse or the keyboard: inside a highlight he already made, that one opens
   *  (with the type he keyed) instead of stacking a second; otherwise it becomes a new highlight. */
  const holderOf = (r: Range) => holding(ranges.current, pastStamp(r));
  function highlightRange(r: Range, intent?: Intent, aim?: Aim, snap = false) {
    const inside = holderOf(r);
    if (inside) {
      fresh.current = null;
      openPopup(inside[0], inside[1], aim);
      if (intent) toggleMark(inside[0], intent);
    } else createHighlight(snap ? snapRange(r) : r, intent, aim);
  }

  // The quiz's "In the source" passage as a key point, in one click: inside a highlight he made, that
  // one is marked (or unmarked); otherwise the passage becomes a new key point highlight.
  const passage = reveal ? evidence[reveal.at] : null;
  const holder = passage ? holderOf(passage) : undefined;
  const passageKey = !!holder && anns.some((a) => a.id === holder[0] && hasMark(a, "card"));
  function keyPassage() {
    if (holder) void setIntentOf(holder[0], "card", !passageKey);
    else if (passage) createHighlight(passage.cloneRange(), "card", undefined, false);
  }

  /** ↑ ↓ step the focus a block at a time and ⇧ widens it, the head kept a third of the way down. The
   *  first press, or one after he scrolled it out of view, starts at the block a third of the way down. */
  function moveFocus(by: 1 | -1, widen: boolean) {
    const el = scrollRef.current;
    const d = docEl.current;
    if (!el || !d) return;
    const blocks = blocksOf(d);
    const view = el.getBoundingClientRect();
    const r = focus && boxOf(focus.head);
    const at = focus && r && r.bottom > view.top && r.top < view.bottom && shown(focus.head) ? blocks.indexOf(focus.head) : -1;
    if (at < 0) {
      const start = startBlock(blocks, view.top, view.height);
      if (start) setFocus({ anchor: start, head: start });
      return;
    }
    const head = blocks[Math.max(0, Math.min(blocks.length - 1, at + by))]!;
    setFocus({ anchor: widen ? focus!.anchor : head, head });
    if (words) following.current = false;
    // Keyboard-driven, so no animation (AGENTS.md, motion).
    layOut(head);
    showCell(head);
    el.scrollTop += boxOf(head).top - (view.top + view.height / 3);
  }

  /** Some of the focus is in view. Jumped or scrolled away from (Find, the outline), it is no longer what he means. */
  function focusSeen() {
    const view = scrollRef.current?.getBoundingClientRect();
    if (!focus || !view) return false;
    const [first, last] = focusSpan(focus);
    if (boxOf(first).top >= view.bottom || boxOf(last).bottom <= view.top) return false;
    // In a table scrolled in its own box, the frame shows while any cell of it does.
    if (shown(first) || shown(last)) return true;
    const blocks = blocksOf(docEl.current!);
    return blocks.slice(blocks.indexOf(first), blocks.indexOf(last) + 1).some(shown);
  }

  /** H or 0–3 on the focus: highlights its text as that type, as a mouse selection would (D15). */
  /** While something plays or is read aloud: the sentence just said becomes a highlight, and it plays on. Nobody is
   *  quick enough for the word itself, so it goes back a few seconds and out to whole sentences at once, and the AI then
   *  widens it to the whole point (`fullPoint`). */
  function highlightSaid(intent: Intent = "keep") {
    const index = idx.current;
    const el = docEl.current;
    if (!index || !el) return;
    let said: Range | null = sentence.current;
    if (words) {
      const now = player.time();
      const at = wordAtTime(words, now);
      if (at < 0) return p.notify("Nothing has been said yet.");
      const back = (s: number) => skeletonRange(index, words.pos[Math.max(0, wordAtTime(words, now - s))]!, words.end[at]!);
      said = wholeSentences(sentences(el), back(3)) ?? back(12);
    }
    if (!said) return;
    const inside = holderOf(said);
    if (inside) return p.notify("That is highlighted already.");
    createHighlight(said.cloneRange(), intent, undefined, false, "heard");
    p.notify(`Highlighted “${brief(said.toString().replace(/\s+/g, " ").trim())}”`);
  }
  function highlightFocus(intent: Intent) {
    if (!focus) return;
    const [first, last] = focusSpan(focus);
    const r = textRange(first, last);
    if (!r) return;
    // Inside one highlight but not all of it: that highlight is reselected to the focused text, its note and type
    // kept (F111, Tyler 2026-12-06: ends change by reselecting). Past its edge it grows, as a mouse selection does.
    const inside = holderOf(r);
    const was = inside?.[1];
    if (inside && was && (r.compareBoundaryPoints(Range.START_TO_START, was) !== 0 || r.compareBoundaryPoints(Range.END_TO_END, was) !== 0)) {
      fresh.current = null;
      setFocus({ anchor: focus.head, head: focus.head });
      return void dropEdge(inside[0], r, was.cloneRange());
    }
    highlightRange(r, intent);
    // He asked for it by key: Esc closes the popup and keeps the highlight.
    fresh.current = null;
    setFocus({ anchor: focus.head, head: focus.head });
  }

  const annotate = hl.annotate;

  /** A digit that just set the type from an empty note (D133), and how to take that change back. */
  const typeKey = useRef<{ id: string; field: string; key: string; at: number; undo?: () => void } | null>(null);
  /** "1." in an empty note starts a numbered list, not a type change then a stray "." (D133 sets the type on
   *  0–3 while the note is empty): the "." or ")" right after the digit takes the change back and writes both. */
  function numbered(e: KeyboardEvent) {
    const key = typeKey.current;
    typeKey.current = null;
    if (!key || !sameId(key.id, popup?.id) || (e.key !== "." && e.key !== ")") || performance.now() - key.at > 1500) return false;
    // A shortcut can move the caret into a new field or hide the one he was in.
    // Put that field back before inserting the list marker, even if it was unmounted.
    if (key.undo) flushSync(key.undo);
    const note = popupRef.current?.querySelector<HTMLTextAreaElement>(`[data-field="${key.field}"]`);
    if (!note) return false;
    note.focus();
    if (!document.execCommand("insertText", false, key.key + e.key)) {
      note.setRangeText(key.key + e.key, 0, 0, "end");
      note.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return true;
  }

  /** One mark at a time, or 1 to leave only the plain highlight. */
  function toggleMark(id: string, want: Intent) {
    const a = annOf(id);
    if (!a) return;
    const on = want === "keep" || !hasMark(a, want);
    if (on && want !== "keep") focusField.current = want === "card" ? "keep" : want;
    void setIntentOf(id, want, on);
  }

  function setIntentOf(id: string, intent: Intent, enabled = true) {
    const a = annOf(id), range = rangeOf(id), next = enabled ? intent : "keep";
    if (a && range) {
      const was = tintOf(marksOf(a)), now = tintOf(marksAfter(a, intent, enabled));
      if (was !== now) ink(range, now, was);
    }
    const done = hl.setIntent(id, intent, enabled, (back) => {
      const key = typeKey.current;
      if (key && !key.undo) key.undo = back;
    });
    if (next !== "keep") glideMark(id);
    return done;
  }


  /** Where a highlight this screen hasn't drawn yet sits on the page: one made or grown on another screen since. */
  const rangeOfAnn = (a: Annotation) => (idx.current && src && doc?.body !== undefined ? rangeFor(idx.current, src, doc.body, { ...a, start: a.anchor?.start ?? a.start }) : null);
  const rangeNow = useRef(rangeOfAnn);
  rangeNow.current = rangeOfAnn;

  // Highlights made by ear, here or on the iPhone, where no AI runs: each grows to the whole point once, one after
  // another, while he listens on. Once the AI can't answer, the rest wait for the next time he opens the source.
  const widening = useRef({ asked: new Set<string>(), next: [] as string[], busy: false });
  const draggingNow = useRef<string | null>(null);
  draggingNow.current = dragging ? pickedId : null;
  async function widenNext() {
    const w = widening.current;
    if (w.busy) return;
    w.busy = true;
    for (let id = w.next.shift(); id; id = w.next.shift()) {
      const of = id;
      try {
        const at = await hl.fullPoint(of, () => sameId(draggingNow.current, of));
        if (!at) continue;
        const r = rangeNow.current(at);
        if (r) ranges.current.set(of, r);
        else ranges.current.delete(of); // not drawn yet: found from its words
        setRepaint((n) => n + 1);
      } catch {
        w.next.length = 0;
      }
    }
    w.busy = false;
  }
  useEffect(() => {
    if (PHONE || !ready) return;
    const w = widening.current;
    for (const a of anns) if (a.heard && !a.widened && !a.id.startsWith("pending-") && !w.asked.has(a.id)) w.asked.add(a.id), w.next.push(a.id);
    if (w.next.length) void widenNext();
  }, [anns, ready]);
  useEffect(() => () => void (widening.current.next.length = 0), []);

  function moveBetween(id: string, from: Range, to: Range) {
    return (on: boolean) => {
      ranges.current.set(idOf(id), on ? to : from);
      setRepaint((n) => n + 1);
      setPopup((cur) => (sameId(cur?.id, id) ? null : cur));
    };
  }

  /** An edge let go: the passage is saved where it now ends, and the popup comes back beside it. */
  async function dropEdge(id: string, edge: Range, was: Range) {
    const range = pastStamp(wholeMath(edge)); // an edge let go in a formula takes all of it, as it is saved
    const index = idx.current;
    const a = annOf(id);
    const same = range.compareBoundaryPoints(Range.START_TO_START, was) === 0 && range.compareBoundaryPoints(Range.END_TO_END, was) === 0;
    if (same || !a || !doc || !src || !index) return openPopup(id, was);
    unfoldAcross(range);
    const q = sourceQuote(src, doc.body, index, range);
    if (!q) {
      ranges.current.set(id, was);
      setRepaint((n) => n + 1);
      openPopup(id, was);
      return p.notify("Couldn’t place the highlight there. Try ending it on a nearby word.", "error");
    }
    const from: Span = { exact: a.exact, start: a.start, range: was };
    const to: Span = { exact: q.exact, start: q.start, range };
    // Resized, it is a highlight he worked on: Esc now keeps it, as Enter does. A move that fails puts
    // the edge back, and the highlight is untouched again.
    const wasFresh = sameId(fresh.current, id);
    if (wasFresh) fresh.current = null;
    ranges.current.set(id, range);
    setRepaint((n) => n + 1);
    openPopup(id, range);
    try {
      await hl.resize(id, from, to, (at, failed) => {
        ranges.current.set(idOf(id), at.range);
        setRepaint((n) => n + 1);
        setPopup((cur) => (!sameId(cur?.id, id) ? cur : failed && cur ? { ...cur, ...popupAt(at.range) } : null));
        if (failed && wasFresh && fresh.current === null) fresh.current = idOf(id);
      });
    } catch (e) {
      p.notify(placeError(e), "error");
    }
  }


  /** The highlight that kept a Feed post (D107), still a plain one with no note: taken away, the post is not saved
   *  again, unless something else of his is in it, which the library checks (real-use round 10). Every way of
   *  removing it asks, not only Delete on the popup it was made in: opened again, or removed on the iPhone, it left
   *  an empty source in his library (real-use round 15). */
  const keptOnly = (id: string) => !!keptBy.current && sameId(keptBy.current, id) && annOf(id)?.intent === "keep" && !written(annOf(id), popup?.id === id ? popup : null)
    // With another highlight in the post the library keeps it: this one is then removed like any other, with Undo.
    && annsRef.current.length === 1;
  const letGo = async () => {
    keptBy.current = null;
    const r = await ore<{ preview: boolean }>("feed", "unkeep", p.id).catch(() => null);
    if (r?.preview) (setDoc((cur) => cur && { ...cur, preview: new Date().toISOString() }), p.onChanged());
  };

  /** `undoable` false: a selection made only to point (Start from here) goes quietly. */
  async function remove(undoable = true) {
    if (!popup) return;
    const id = popup.id;
    const only = keptOnly(id);
    // Its last words are saved first, so an Undo brings them back with it.
    if (undoable && !only) keepNote();
    else for (const field of FIELDS) unsavedNotes.delete(draftKey(id, field));
    closePopup(false);
    // Known to be going at once, so words he selects next wait for it (highlights.ts).
    if (!undoable) {
      await hl.remove(id, false);
      return only ? letGo() : undefined;
    }
    let rid: string;
    try {
      rid = await realId(id);
    } catch {
      return; // creating it failed; already cleaned up
    }
    // The one that kept a post goes quietly: an Undo would put a highlight on a post that is no longer kept.
    await hl.remove(rid, !only);
    if (only) await letGo();
  }

  /** Removes a saved highlight from outside its popup (the Collected tab's menu); Undo brings it back. */
  async function removeSaved(id: string) {
    const only = keptOnly(id);
    if (popup?.id === id) {
      if (!only) keepNote();
      closePopup(false);
    }
    const rid = await realId(id).catch(() => null); // after the note, which waits for the same save
    if (!rid || !annOf(rid)) return; // never saved, or gone meanwhile
    await hl.remove(rid, !only);
    if (only) await letGo();
  }

  // A selection can still have a temporary ID. Keep only the saved highlight's ID in
  // notes.md, and wait for the open editor so even a note with an outstanding save is safe.
  const [quoting, setQuoting] = useState<SourceQuote | null>(null);
  const quoteInNote = async (id: string) => {
    if (!doc) return;
    if (popup) closePopup();
    const highlight = await realId(idOf(id)).catch(() => null);
    if (!readerRef.current) return;
    const a = highlight && annOf(highlight);
    if (!a || !highlight) return p.notify("Couldn’t quote this highlight. Select the passage again.", "error");
    const start = a.anchor?.start ?? a.start;
    const heading = headingAt(sourceHeadings(doc.body), start, doc.body);
    setQuoting({ target: { kind: "item", id: p.id, highlight, title: heading?.title || doc.title }, words: passagesIn(doc.body)(a.exact, start) });
    p.onShowSide("note", true);
  };
  useEffect(() => {
    if (!quoting) return;
    if (notesShown && !notes.error && noteLoading) return;
    if (notesShown && notesField.current) notesField.current.quote(quoting);
    else p.notify("Couldn’t add the quote. Open the source note and try again.", "error");
    setQuoting(null);
  }, [quoting, notesShown, noteLoading, notes.error]);
  const quoteAction = (id: string): MenuAction[] => PHONE || closedBook || block ? [] : [
    { id: "quote-note", label: "Quote in source note", icon: <NotePencil size={15} />, run: () => void quoteInNote(id) },
  ];

  /** A highlight's menu in the Collected tab: its type, copy, remove, as in its popup. */
  const highlightActions = (a: Annotation): MenuAction[] => [
    { id: "open", label: "Open", run: () => onSource(() => jumpToHighlight(a.id)) },
    {
      id: "type",
      label: "Type",
      run: () => {},
      sub: INTENTS.map((i) => ({ id: i, label: LABEL[i], icon: <Mark i={i} />, checked: hasMark(a, i), run: () => void setIntentOf(a.id, i, i === "keep" || !hasMark(a, i)) })),
    },
    { id: "copy", label: "Copy with source", run: () => copyHighlight(a.id) },
    ...quoteAction(a.id),
    // One with a note takes his words with it: on the iPhone it asks first.
    written(a) ? askFirst({ id: "remove", label: "Remove highlight", danger: true, divider: true, run: () => void removeSaved(a.id) }, "Remove it and its note") : { id: "remove", label: "Remove highlight", danger: true, divider: true, run: () => void removeSaved(a.id) },
  ];

  /** The highlight under a right-click in the text (D366): its tools, as Apple Books puts them,
   *  so the popup keeps only what he does to every highlight (its kind and note). */
  const menuHl = useRef<string | null>(null);
  const menuNative = (e: ReactPointerEvent) => {
    // A highlight under the pointer gets its own menu, also while its words are still selected (just made);
    // a selection reaching past it keeps the Mac's menu, so plain text is copied, looked up, spoken as anywhere.
    const hit = PHONE ? null : hitTest(ranges.current, e.clientX, e.clientY);
    menuHl.current = hit && withinHighlight(hit) ? hit : null;
    const at = getSelection()?.isCollapsed === false && !menuHl.current ? null : objectAt(e.target, docEl.current ?? drawing.current);
    menuObject.current = PHONE && at?.kind !== "link" ? null : at;
    return !menuHl.current && !menuObject.current;
  };
  const withinHighlight = (id: string) => {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return true;
    // Its words alone, give or take the space a drag picks up at an end.
    const r = rangeOf(id), s = sel.getRangeAt(0);
    return !!r && r.compareBoundaryPoints(Range.END_TO_START, s) < 0 && r.compareBoundaryPoints(Range.START_TO_END, s) > 0 && r.toString().includes(s.toString().trim());
  };
  /** The link, picture or equation under a right-click with no words selected (a link's on a hold too): reader-object.ts. */
  const menuObject = useRef<TextObject | null>(null);
  const objectActions = (): MenuAction[] => {
    const at = menuObject.current;
    return !at ? [] : objectMenu(at, {
      have: at.kind === "link" ? p.linkedSource?.(at.href) : undefined,
      open: (id) => p.onOpenLesson(id),
      add: p.onAddLink,
      section: (head) => sectionActions(titleOf(head), head),
      moment: (t) => (doc?.url && momentUrl(doc.url, t) !== doc.url ? momentUrl(doc.url, t) : undefined),
      browse: (href) => void openUrl(href).catch((e) => p.notify(`Couldn’t open the link: ${errorText(e)}`, "error")),
      copied: (done, said) => void done.then(() => p.notify(said), (e) => p.notify(`Couldn’t copy it: ${errorText(e)}`, "error")),
      note: PHONE || closedBook || block || !doc || doc.preview ? undefined : (img) => {
        setQuoting({ target: { kind: "item", id: p.id, title: doc.title }, picture: { src: img.dataset.src!, alt: img.alt } });
        p.onShowSide("note", true);
      },
    });
  };
  /** A web page's address at a passage of it; the source's own where it has no page to scroll (a PDF, a video). */
  const linkAt = (words: string) => (doc && !["pdf", "epub", "youtube"].includes(doc.type) && !doc.video && !doc.transcript ? passageUrl(doc.url, words) : doc?.url);
  const copyPlain = (text: string, said: string) => void navigator.clipboard.writeText(text).then(() => p.notify(said), (e) => p.notify(`Couldn’t copy it: ${errorText(e)}`, "error"));
  /** A heading's menu, in the text and in the outline: its section runs to the next heading as high. */
  const sectionActions = (title: string, head?: HTMLElement): MenuAction[] => {
    if (!doc) return [];
    const heads = sourceHeadings(doc.body), same = heads.filter((h) => h.title === title);
    // Two sections of one name ("Summary"): the one at this heading's count.
    const before = head && docEl.current ? [...docEl.current.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")].filter((h) => titleOf(h) === title).indexOf(head) : 0;
    const at = same[Math.max(0, before)] ?? same[0], link = linkAt(title);
    return [
      ...(at ? [{ id: "copy", label: "Copy section", run: () => {
        const text = doc.body.slice(at.start, heads.find((h) => h.start > at.start && h.level <= at.level)?.start)
          // A footnote's mark, and no regular expression in code: one the text has a note for.
          .replace(/\[\^([^\]\n]+)\](?!:)/g, (mark, id: string) => (doc.body.includes(`[^${id}]:`) ? "" : mark)).trim();
        copyPlain(`${text}\n\n— ${citeSources([{ title: doc.title, url: link }]).text}`, "Section copied");
      } }] : []),
      ...(link && link !== doc.url ? [{ id: "link", label: "Copy link to this section", run: () => copyPlain(link, "Link copied") }] : []),
      ...(!video && !PHONE && head?.isConnected ? [{ id: "listen", label: "Listen from here", run: () => startListening(head) }] : []),
    ];
  };
  const textMenu = (): MenuAction[] => {
    const id = menuHl.current;
    const range = id ? rangeOf(id) : null;
    const things = objectActions();
    if (!id || !range) return things;
    const el = range.startContainer.nodeType === 1 ? (range.startContainer as Element) : range.startContainer.parentElement;
    const heading = !!el?.closest("h1, h2, h3, h4, h5, h6");
    const cut = !!el && (!asTranscript || cardMode) && !el.closest(".video-card") && !annOf(id)?.point;
    return [
      ...things,
      ...(pdf ? [{ id: "page", label: "Show on the page", run: () => showOnPage(range) }] : []),
      ...(spokenAt(id) !== null ? [{ id: "play-here", label: "Play from here", run: () => startHere(id) }] : []),
      ...(lookable(range.toString()) ? [{ id: "look-up", label: "Explain", hint: label(keys["look-up"]), run: () => lookUp(range, { id }) }] : []),
      { id: "copy-highlight", label: "Copy with source", hint: label(keys.copy), run: () => copyHighlight(id) },
      ...(linkAt(range.toString()) !== doc?.url ? [{ id: "link", label: "Copy link to this passage", run: () => copyPlain(linkAt(range.toString())!, "Link copied") }] : []),
      ...quoteAction(id),
      ...(cut ? [{ id: "cut-text", label: heading ? "Remove this section from the text" : "Remove this from the text", hint: label(keys["cut-text"]), divider: true, run: () => void cutOut(id) }] : []),
      { id: "remove", label: "Remove highlight", hint: label(keys.remove), danger: true, divider: !cut, run: () => void removeSaved(id) },
    ];
  };

  /** Removes junk from the text (D111): every block the highlight touches, or from a heading, its whole
   *  section. A fresh, untouched Keep was only a way to point, so it goes quietly first; a highlight he had
   *  goes with the text (its cards stay). Undo puts the text and its highlights back. */
  async function cutOut(id = popup?.id) {
    if (!id || !doc) return;
    const range = rangeOf(id);
    const section = !!(range && (range.startContainer.nodeType === 1 ? (range.startContainer as Element) : range.startContainer.parentElement)?.closest("h1, h2, h3, h4, h5, h6"));
    const ann = annOf(id);
    const untouched = sameId(fresh.current, id) && ann?.intent === "keep" && !written(ann, popup?.id === id ? popup : null);
    if (popup) closePopup(false);
    const d = doc;
    try {
      const rid = await realId(id);
      const a = annsRef.current.find((x) => x.id === rid) ?? ann;
      if (!a) return;
      if (untouched && !hl.existed(rid)) {
        hl.forget(rid);
        await annotate(rid, "--status", "deleted");
      }
      // Not a `change` (change.ts): what its toast says (the words and highlights that went) comes from the write.
      const c = await whileOut(ore<{ id: string; words: number; section: boolean; removed: unknown[] }>("cut", d.id, "--from", String(a.start), "--to", String(a.end), ...(section ? ["--section"] : [])));
      p.reload();
      p.onChanged();
      const n = c.removed.length;
      const what = `Removed ${c.section ? "the section, " : ""}${c.words} ${c.words === 1 ? "word" : "words"}${n ? ` and ${n} ${n === 1 ? "highlight" : "highlights"}` : ""}`;
      const step = (flag: string) => () => ore("cut", d.id, flag, c.id).then(() => (p.reload(), p.onChanged()));
      p.notify(what, "made", step("--undo"), step("--redo"));
    } catch (e) {
      p.notify(errorText(e), "error");
    }
  }

  /** "Start from here" (D49): plays from the highlight's first word. A fresh, untouched selection
   *  was only a way to point, so its Keep highlight goes; an existing highlight stays. */
  function startHere(id = popup?.id) {
    const t = id ? spokenAt(id) : null;
    if (!id || t === null) return;
    const ann = annOf(id);
    const drop = popup?.id === id && sameId(fresh.current, id) && ann?.intent === "keep" && !written(ann, popup);
    seekTo(t, true);
    if (drop) void remove(false);
    else if (popup) closePopup();
  }


  /** Explain (D97) on a word: a term he had to look up is one he didn't know, so it stays highlighted,
   *  marked looked up, and the plan weighs it at the finish (D318). With no highlight there
   *  (the key on the word under the pointer), it becomes a plain one. */
  function lookUp(range: Range, from: { id: string } | null) {
    let ann: string | null = null;
    if (from) {
      ann = from.id;
      closePopup();
      if (!annOf(from.id)?.looked_up) void realId(from.id).then((id) => hl.lookedUp(id));
    } else if (!holderOf(range)) {
      // Inside a passage he highlighted, no second highlight is stacked on it (the passage is his mark).
      ann = createHighlight(range, "keep", undefined, false, "looked-up") ?? null;
    }
    // Explain is taller than the highlight popup: below the term unless there's room above.
    const at = placeFor(range, 380);
    if (!at) return;
    const word = range.toString().replace(/\s+/g, " ").trim();
    // Where it sits in the body: the AI reads its paragraph, and the rest of the source is searched for it.
    const q = src && doc && idx.current ? sourceQuote(src, doc.body, idx.current, range) : null;
    const again = q && doc ? againIn(doc.body, q.start + q.exact.length, word) : { sections: [], later: false };
    paint("hl-lookup", [range], MARKS);
    setLookup({ word, range, ann, ...at, start: q?.start, again });
    void define(word).then((text) => setLookup((cur) => (cur?.range === range ? { ...cur, text } : cur)));
  }

  function closeLookUp() {
    unpaint("hl-lookup");
    setLookup(null);
    scrollRef.current?.focus({ preventScroll: true });
  }

  /** The word becomes a Card highlight, so its sentence goes to the draft as context (D20) and the
   *  popup opens on it with the note field ready, as choosing Card does. */
  async function makeCard() {
    if (!lookup) return;
    const { range, ann } = lookup;
    closeLookUp();
    if (!ann) {
      createHighlight(range, "card");
      requestAnimationFrame(() => noteRef.current?.focus());
      return;
    }
    const id = await realId(ann);
    openPopup(id, rangeOf(id) ?? range);
    requestAnimationFrame(() => noteRef.current?.focus());
    if (!annOf(id) || !hasMark(annOf(id)!, "card")) await setIntentOf(id, "card");
  }

  /** Learn this (D97): the term becomes his question, worded `question` (a Keep he had there turns into
   *  it); with `id`, rewords that question. Quietly: the Explain popover stays open on it. */
  async function askOn(question: string, id: string | null): Promise<string | null> {
    const range = lookup?.range;
    try {
      if (!id && lookup?.ann) id = await realId(lookup.ann);
      if (id) {
        const was = annOf(id);
        let had: Annotation | undefined; // what the write replaced, which another screen may have changed since this one read it
        setAnns((l) => l.map((a) => (id && isAnn(a, id) ? withMarkText(withMarks(a, [...marksOf(a), "question"]), "question", question) : a)));
        try {
          ({ had } = await annotate<Annotation>(id, "--mark", "question", "--enabled", "true", "--field", "question", opt("note", question)));
        } catch (e) {
          // Not saved: the highlight keeps what it was.
          // One entry: either id can match a stand-in and its saved copy, and only one is this highlight on screen.
          if (was) setAnns((l) => { const i = l.findIndex((a) => id && isAnn(a, id)); return i < 0 ? l : l.map((a, k) => (k === i ? { ...was, id: a.id } : a)); });
          throw e;
        }
        const from = had && markText(had, "question"), added = !!had && !hasMark(had, "question");
        if (had && from !== undefined && (added || from !== question)) {
          const s = hl.spanStep(id, had, had, undefined, added ? "question" : undefined, from !== question ? { from, to: question } : undefined);
          p.notify("Question saved", "quiet", s.remove, s.bring);
        }
        return id;
      }
      const index = idx.current;
      if (!range || !doc || !src || !index) return null;
      unfoldAcross(range);
      const q = sourceQuote(src, doc.body, index, range);
      const args = ["highlight", p.id, opt("exact", q?.exact ?? range.toString().trim()), "--intent", "question", opt("note", question)];
      if (q) args.push("--start", String(q.start));
      const { had, ...made } = await ore<Annotation>(...args);
      let ann: Annotation = made;
      keptFromFeed(ann);
      // The passage was already highlighted: the core gave that one back, so it becomes the question.
      if (!hasMark(ann, "question") || markText(ann, "question") !== question) ann = await annotate<Annotation>(ann.id, "--mark", "question", "--enabled", "true", "--field", "question", opt("note", question));
      delete ann.had;
      const to = (had && rangeOfAnn(ann)) ?? range;
      ranges.current.set(ann.id, to);
      setAnns((l) => [...l.filter((a) => a.id !== ann.id), ann]);
      setLookup((cur) => cur && cur.range === range ? { ...cur, ann: ann.id } : cur);
      if (!had) {
        const s = hl.step(ann.id);
        p.notify("Question added", "quiet", s.remove, s.bring);
        return ann.id;
      }
      // On a passage highlighted before, Undo takes back the question and the words it took in, never the highlight.
      const from = markText(had, "question"), added = !hasMark(had, "question"), old = rangeOfAnn(had);
      const grew = had.start !== ann.start || had.exact !== ann.exact;
      if (!grew && !added && from === question) return ann.id; // asked already: nothing to take back
      const s = hl.spanStep(ann.id, had, ann, old ? moveBetween(ann.id, old, to) : undefined, added ? "question" : undefined, from !== question ? { from, to: question } : undefined);
      p.notify("Question added", "quiet", s.remove, s.bring);
      return ann.id;
    } catch (e) {
      p.notify(errorText(e), "error");
      return null;
    }
  }

  // Typing with the highlight popup open writes its note, as Notion's comment box does (Tyler, 2026-11-08): the
  // first letter moves focus into the note and lands there. Caught first, so no single-letter shortcut (C, Q, N…)
  // sees it. 1–4 still set the type, and Tab, Backspace, Enter and Esc keep their meaning.
  useEffect(() => {
    if (!popup || PHONE) return;
    const onKey = (e: KeyboardEvent) => {
      const note = noteRef.current;
      const t = e.target as HTMLElement;
      if (p.blocked || !note || t === note || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.key.length !== 1 || e.key === " ") return;
      if (!note.value && INTENTS.some((i) => is(e, i))) return;
      e.stopImmediatePropagation();
      toEnd(note);
      if (numbered(e)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [popup, p.blocked]);

  // With the change that shows, not after it is drawn: Esc on a fresh Explain still met the keys from before it, and left the source.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (p.blocked || closedBook) return;
      const t = e.target as HTMLElement;
      if (t.closest?.(".popover")) return; // the speed popover handles its own keys and Esc
      // The Feed beside a post (D289) keeps its own keys, but Esc there with nothing picked closes the post, as from the post.
      const col = t.closest?.(".feed-col");
      if (col && !(e.key === "Escape" && !col.querySelector(".row.sel"))) return;
      const inNote = t instanceof HTMLTextAreaElement && !!popupRef.current?.contains(t);
      const inField = !inNote && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      const inSide = !!t.closest?.(".margin, .mynotes");
      if (is(e, "hide-source")) {
        e.preventDefault();
        toggleHide();
        return;
      }
      if (block && is(e, "finish")) {
        e.preventDefault();
        void endBlock(true);
        return;
      }
      if (block && e.key === "Escape" && !t.closest?.(".note-menu")) {
        e.preventDefault();
        void endBlock(false);
        return;
      }
      // Not while typing: ⌘↵ out of habit in a note must never open the quiz (2026-10-31).
      if (is(e, "finish-source") && !inField && !inNote && !doc?.preview) {
        e.preventDefault();
        keepNote();
        setPopup(null);
        p.setFinishing(true);
        return;
      }
      if (is(e, "filter") && !PHONE) {
        e.preventDefault();
        openFind();
        return;
      }
      if (isLoose(e, "bigger") || isLoose(e, "smaller")) {
        e.preventDefault();
        (isLoose(e, "bigger") ? bigger : smaller)();
        return;
      }
      const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
      if (p.onStep && !video && !inField && !inNote && !popup && (is(e, "next-post") || is(e, "prev-post"))) {
        e.preventDefault();
        p.onStep(is(e, "next-post") ? 1 : -1);
        return;
      }
      if (video && player.ready && !inField && !inNote && !ownsMediaKey(t, e.key)) {
        // Space ← →, and YouTube's K J L beside them (D195).
        const act = is(e, "play") || is(e, "play-alt")
          ? player.toggle
          : is(e, "back") || is(e, "back-alt")
            ? () => seekTo(player.time() - 15)
            : is(e, "forward") || is(e, "forward-alt")
              ? () => seekTo(player.time() + 30)
              : is(e, "back-5") || is(e, "forward-5")
                ? () => seekTo(player.time() + (is(e, "back-5") ? -5 : 5))
              : talkParts.length && (is(e, "part-prev") || is(e, "part-next"))
                ? () => {
                  const to = sectionStep(talkParts, player.time(), is(e, "part-next") ? 1 : -1);
                  if (to !== undefined) seekTo(to);
                }
              : is(e, "slower")
                ? () => player.setRate(player.rate - 0.25)
                : is(e, "faster")
                  ? () => player.setRate(player.rate + 0.25)
                  : null;
        if (act) {
          e.preventDefault();
          act();
          return;
        }
      }
      // Not while the highlight popup is open: a letter typed there is the start of a thought, not a command.
      if (!video && !PHONE && !popup && !inField && !inNote && doc && is(e, "listen")) {
        e.preventDefault();
        if (listen) stopListening();
        else startListening();
        return;
      }
      if (listen && !inField && !inNote && !t.closest?.("button, [role=slider]")) {
        const act = is(e, "play") ? togglePause : is(e, "slower") ? () => setListenRate(listen.rate - 0.25) : is(e, "faster") ? () => setListenRate(listen.rate + 0.25) : null;
        if (act) {
          e.preventDefault();
          act();
          return;
        }
      }
      if (doc && !inField && !inNote && !p.finishing && (is(e, "lesson-prev") || is(e, "lesson-next"))) {
        const at = (p.lessons ?? []).findIndex((l) => l.id === doc.id);
        const to = p.lessons?.[at + (is(e, "lesson-next") ? 1 : -1)];
        if (at >= 0 && to) {
          e.preventDefault();
          p.onOpenLesson(to.id);
          return;
        }
      }
      if ((!popup && !inField && !inNote && is(e, "original")) || is(e, "reveal")) {
        e.preventDefault();
        if (doc) void (is(e, "original") ? openOriginal(doc) : revealInFinder(doc)).catch((err) => p.notify(errorText(err), "error"));
        return;
      }
      if (doc && is(e, "link") && doc.url) {
        e.preventDefault();
        copyLink(doc);
        return;
      }
      if (doc && is(e, "path")) {
        e.preventDefault();
        copyPath(doc);
        return;
      }
      // ⌘C with nothing selected: the open highlight, the Collected row the keys are on, or else the source, with where it came from.
      if (doc && !inField && !inNote && is(e, "copy") && !window.getSelection()?.toString()) {
        e.preventDefault();
        const row = document.querySelector<HTMLElement>(".cp :is([data-ann], [data-q]):focus-visible")?.dataset;
        const one = popup?.id ?? row?.ann ?? row?.q;
        if (one && annOf(one)) copyHighlight(one);
        else copy(citeSources([doc]), "Copied as Markdown");
        return;
      }
      if (doc && !popup && !inField && !inNote && (is(e, "rename") || is(e, "archive") || (is(e, "pin") && !doc.archived_at))) {
        e.preventDefault();
        if (is(e, "rename")) editHead(setRenaming);
        else if (is(e, "pin")) pinRef.current();
        else p.onArchive(doc);
        return;
      }
      if (!inField && !inNote && is(e, "collected")) {
        e.preventDefault();
        if (popup) closePopup();
        p.onShowSide("questions");
        return;
      }
      if (!inField && !inNote && is(e, "questions")) {
        // A highlight just made, or one open in the popup, is the passage his answer is about.
        e.preventDefault();
        const quote = popup ? annOf(popup.id)?.exact : null;
        if (popup) closePopup();
        if (quote) {
          setCollectedKind(null);
          setSideQuote(quote.replace(/\s+/g, " ").trim());
        }
        p.onShowSide("questions", !!quote);
        return;
      }
      if (!popup && !inField && is(e, "section")) {
        e.preventDefault();
        margin.current?.focusNearest();
        return;
      }
      if (!PHONE && !inField && !inNote && is(e, "look-up")) {
        e.preventDefault();
        if (lookup) return closeLookUp();
        const range = popup ? rangeOf(popup.id) : pointer.current && docEl.current && wordAt(pointer.current.x, pointer.current.y, docEl.current);
        // The key follows the popup's Explain button: a term, not a passage (a 2000-character highlight isn't one).
        if (range && !lookable(range.toString())) p.notify("Explain works on a word or a short phrase. Select up to three words, then try again.");
        else if (range) lookUp(range, popup);
        return;
      }
      if (lookup) {
        if (inField) return;
        if (is(e, "card")) {
          e.preventDefault();
          void makeCard();
        } else if (plain && e.key === "Escape") {
          e.preventDefault();
          closeLookUp();
        }
        return;
      }
      // Arrows inside a menu, list or slider are theirs.
      const ownsArrows = e.defaultPrevented || !!t.closest?.("[role=menu], [role=listbox], [role=slider], [role=tablist], [cmdk-root]");
      if (!PHONE && !inField && !inNote && !inSide && !ownsArrows && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        if (popup) closePopup();
        moveFocus(e.key === "ArrowDown" ? 1 : -1, e.shiftKey);
        return;
      }
      if (!PHONE && doc && !inField && !inNote && !inSide && !ownsArrows && (is(e, "next-section") || is(e, "prev-section"))) {
        e.preventDefault();
        if (popup) closePopup();
        stepSection(is(e, "next-section") ? 1 : -1);
        return;
      }
      if (!PHONE && doc && !inField && !inNote && !inSide && !ownsArrows && (is(e, "next-mark") || is(e, "prev-mark"))) {
        e.preventDefault();
        stepMark(is(e, "next-mark") ? 1 : -1);
        return;
      }
      // 1 with nothing selected: Card here, a line of his own from this spot.
      if (!popup && !inField && !inNote && is(e, "card") && !window.getSelection()?.toString() && !focusSeen()) {
        e.preventDefault();
        cardHere();
        return;
      }
      if (!popup && !inField && !inNote && !inSide && is(e, "highlight") && !focusSeen() && !window.getSelection()?.toString() && (listen || (words && player.started))) {
        e.preventDefault();
        highlightSaid();
        return;
      }
      if (focus && !popup && !inField && !inNote && !inSide) {
        const intent = is(e, "highlight") ? "keep" : INTENTS.find((i) => is(e, i));
        if (intent && focusSeen()) {
          e.preventDefault();
          highlightFocus(intent);
          return;
        }
        if (plain && e.key === "Escape") {
          e.preventDefault();
          setFocus(null);
          return;
        }
      }
      if (popup) {
        if (inField) return;
        const onMark = t.matches(".intents .intent") && popupRef.current?.contains(t);
        if ((inNote || onMark) && e.key === "Tab") {
          e.preventDefault();
          const controls = [...popupRef.current!.querySelectorAll<HTMLElement>(".intents button, textarea")];
          controls[(controls.indexOf(t) + (e.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus();
          return;
        }
        if (onMark && (e.key === "Enter" || e.key === " ")) return; // native button activation
        if (inNote) {
          // While the note is empty its type keys still switch type (Card focuses it, then 2 makes it a Question);
          // once he has typed, digits are text.
          const typed = INTENTS.find((i) => is(e, i));
          if (typed && !t.value) {
            e.preventDefault();
            typeKey.current = { id: popup.id, field: t.dataset.field ?? "keep", key: e.key, at: performance.now() };
            toggleMark(popup.id, typed);
          } else if (plain && !e.shiftKey && e.key === "Enter" && !e.isComposing) {
            e.preventDefault();
            closePopup();
          } else if (plain && e.key === "Escape") {
            e.preventDefault();
            closePopup();
          }
          return;
        }
        const intent = INTENTS.find((i) => is(e, i));
        if (intent) {
          e.preventDefault();
          if (!noteRef.current?.value) typeKey.current = { id: popup.id, field: "keep", key: e.key, at: performance.now() };
          toggleMark(popup.id, intent);
        } else if (is(e, "note")) {
          e.preventDefault();
          noteRef.current?.focus();
        } else if (is(e, "remove")) {
          e.preventDefault();
          void remove();
        } else if (is(e, "cut-text") && canCut) {
          e.preventDefault();
          void cutOut();
        } else if (plain && (e.key === "Escape" || e.key === "Enter")) {
          // Esc closes the popup and keeps the highlight, as Enter does (Tyler, 2026-12-01: it used to take a
          // highlight he had just made away with no word); Delete or ⌘Z takes one back.
          e.preventDefault();
          closePopup();
        }
        return;
      }
      if (plain && e.key === "Escape") {
        // A layer over the source took this Esc (a citation's list in the tutor): it is not also Back. The note's
        // editor takes its own Esc too and still leaves for the source, so only Back is held.
        const taken = escTaken(e);
        e.preventDefault();
        if (inField || inSide) scrollRef.current?.focus({ preventScroll: true });
        // The find bar is the top layer even when focus has left its field: Esc closes it, not the source.
        else if (find.open) closeFind();
        else if (!taken) p.onBack();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onScroll = () => {
    lastScroll.current = performance.now();
    if (tip) setTip(null);
    // The page moving a selection clear of the highlight bar is no scroll of his: the bars stay.
    if (PHONE && scrollRef.current && performance.now() < clearing.current) lastTop.current = scrollRef.current.scrollTop;
    else if (PHONE && scrollRef.current && performance.now() - lastTouch.current < 2000) {
      // The bars go as he scrolls down to read and come back at either end; a scroll back up to reread leaves
      // them away, and a single tap on the text brings them (Books, D156). Only his finger's scroll: coming
      // back to a saved place or a jump to a passage keeps them.
      const el = scrollRef.current;
      const moved = el.scrollTop - lastTop.current;
      if (Math.abs(moved) > 8) {
        if (el.scrollTop <= 40 || el.scrollTop + el.clientHeight >= el.scrollHeight - 40) setBarsHidden(false);
        else if (moved > 0) setBarsHidden(true);
        lastTop.current = el.scrollTop;
      }
    }
    if ((words || listen) && !following.current) updateAway();
    clearTimeout(scrollTimer.current);
    savePlace.current = () => {
      scrollTimer.current = 0;
      const el = scrollRef.current;
      if (!el || way.current.looking || earlyFrom.current?.look || shelved()) return;
      // A long text still being drawn behind what he reads: his place is kept all the same, where it can be told
      // without the text above it (a block counted within its slab).
      const text = docEl.current ?? el.querySelector<HTMLElement>("article.doc");
      const place = text && placeAt(el, text);
      if (!docEl.current && slabOfPlace(place) === null) return;
      if (!docEl.current) return keepSpot(p.id, { scroll: el.scrollTop, place, pos: null });
      // How far down he is, for Continue reading on Home (D58). A transcript in its own box counts at its whole length:
      // as far as he has scrolled it, or all of it once it is above him.
      const box = followBox();
      const more = box ? box.scrollHeight - box.clientHeight : 0;
      const talk = box && box.getBoundingClientRect().bottom > el.getBoundingClientRect().top ? box.scrollTop : more;
      const said = box && his.current && !following.current ? placeAt(box, box) : null;
      keepSpot(p.id, { scroll: el.scrollTop, place, talk: said, pos: (el.scrollTop + talk) / Math.max(1, el.scrollHeight - el.clientHeight + more) }, !doc?.preview);
      noteReached();
      // Read on from where it opened: `to` is another screen's foot when he stopped on his other device.
      if (comeback && Math.abs(Number(load(`ore.stopped.${p.id}`)) - (comeback.from ??= Number(load(`ore.stopped.${p.id}`)))) > COMEBACK_READ_ON_CHARS) endComeback();
    };
    scrollTimer.current = window.setTimeout(() => savePlace.current(), 150);
  };
  // He left inside that wait (a jump, then straight out): the place is saved as he goes, while the text is
  // still on the page, or he comes back to the place before it.
  useLayoutEffect(() => () => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current), savePlace.current();
    sendPlaces();
  }, [p.id]);
  // The app itself going away inside that wait (a quit, a reload, the iPhone app put away) runs no cleanup: the
  // place is saved as the page hides, or a jump made a moment before is forgotten (real-use round 11).
  useEffect(() => {
    const flush = () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current), savePlace.current();
      return sendPlaces();
    };
    // The Mac's window left for the iPhone: the place goes before he picks it up.
    addEventListener("blur", flush);
    const off = onLeave(flush);
    return () => (off(), removeEventListener("blur", flush));
  }, []);
  // He read on in this source on his other device while it stood open here: the page goes there, with the way back
  // offered. Not while he does something with what is on it now, or came for a passage: then as he leaves the source.
  const busy = useRef((): boolean => false);
  busy.current = () => !!scrollTimer.current || way.current.looking || find.open || shelved() || !!popup || !getSelection()?.isCollapsed ||
    player.playing || !!listen?.playing || !!document.activeElement?.closest("input, textarea, [contenteditable=true]");
  useEffect(() => {
    const came = (e: Event) => {
      const at = (e as CustomEvent<Place>).detail;
      if (at.id !== p.id) return;
      const el = scrollRef.current, text = docEl.current;
      if (!el || !text || busy.current()) return e.preventDefault();
      way.current.take(el.scrollTop, performance.now()); // back to here, not to where an earlier trip began
      markPlace();
      goTo(el, text, at.place, 1, at.talk && !at.place ? 0 : at.pos); // down the transcript alone, the page is at its top
      const box = followBox();
      if (box && at.talk && toPlace(box, box, at.talk)) (following.current = false), (reopened.current = true);
      stand(el, text);
    };
    addEventListener(PLACE_CAME, came);
    return () => (removeEventListener(PLACE_CAME, came), takeRefused(p.id));
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The text is whole: where he has moved to meanwhile counts now, then a place that came meanwhile.
  useEffect(() => {
    if (ready) savePlace.current(), takeRefused(p.id);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // A press anywhere off the popup closes it and keeps the highlight (Notion, Readwise Reader): in the
  // margins beside the text and around the page too, not only on the page (whose press closes it below).
  // A menu the popup opens in a portal is still the popup.
  useEffect(() => {
    if (!popup) return;
    const down = (e: globalThis.MouseEvent) => {
      const t = e.target as Element;
      if (pageRef.current?.contains(t) || popupRef.current?.contains(t) || t.closest?.("[data-radix-popper-content-wrapper]")) return;
      keepNote();
      setPopup(null);
    };
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  });

  const pressedAt = useRef({ x: 0, y: 0 });
  /** Lets go of the window's ear for a press's release outside the page (below). */
  const disarm = useRef(() => {});
  useEffect(() => () => disarm.current(), []);
  const onMouseDown = (e: MouseEvent) => {
    // A right-click on a highlight opens its menu: WebKit would first select the word under it, as for Look Up.
    if (!PHONE && (e.button === 2 || e.ctrlKey)) {
      const hit = hitTest(ranges.current, e.clientX, e.clientY);
      if (hit && withinHighlight(hit)) e.preventDefault();
    }
    // WebKit starts no selection from a link, draggable or not (`canStartSelection`): for the moment it decides, the
    // link is plain text. It is a link again right after, or by the release if that is sooner, so a click follows it.
    const link = !PHONE && e.button === 0 && docEl.current?.contains(e.target as Node) && (e.target as Element).closest("a[href]");
    if (link) {
      const href = link.getAttribute("href")!;
      link.removeAttribute("href");
      const back = () => link.setAttribute("href", href);
      setTimeout(back);
      addEventListener("pointerup", back, { capture: true, once: true });
    }
    // A click that is not the third of a triple: the double click's sentence is kept now, quietly (no popup,
    // and the selection this click starts is left alone).
    const word = wordWait.current;
    if (word && e.detail !== 3) {
      dropWord();
      word.quiet();
    }
    pressedAt.current = { x: e.clientX, y: e.clientY };
    // A drag begun in the text and let go past the page (the margin beside it, Codex sweep 5): the page never hears
    // that release, so the window hands it on, and a selection wholly in the source is highlighted all the same.
    // Only this press's own release: a press that ends some other way (a native drag of the words, a cancelled
    // pointer, the window losing focus) or the next press lets go of it, as does leaving the source.
    disarm.current();
    if (e.button === 0) {
      const page = e.currentTarget;
      const up = (ev: globalThis.MouseEvent) => {
        off();
        if (!page.contains(ev.target as Node) && !window.getSelection()?.isCollapsed) mouseUp.current(ev);
      };
      const ends = ["dragend", "pointercancel", "pointerdown", "blur"] as const;
      const off = () => {
        window.removeEventListener("mouseup", up, true);
        for (const t of ends) window.removeEventListener(t, off, true);
        disarm.current = () => {};
      };
      window.addEventListener("mouseup", up, true);
      for (const t of ends) window.addEventListener(t, off, true);
      disarm.current = off;
    }
    if (e.button === 0 && !e.ctrlKey && !PHONE && docEl.current?.contains(e.target as Node) && !popupRef.current?.contains(e.target as Node)) turnWhileDragging(e.clientY);
    setFocus(null); // the mouse takes over from the keyboard focus
    if (popup && !popupRef.current?.contains(e.target as Node)) {
      keepNote();
      setPopup(null);
    }
    // The skill picker in Learn this opens in a portal: a click there is still inside the popover.
    if (lookup && !lookupRef.current?.contains(e.target as Node) && !(e.target as Element).closest?.("[data-radix-popper-content-wrapper]")) closeLookUp();
    setTip(null);
  };

  // A drag that selects past the bottom of the text, held there a moment, turns the page and selects on into
  // the next screen of it (Books, Kindle); at the top, the one before (edge-turn.ts). Off the pane the Mac's
  // own drag scrolling takes over.
  const dragTurn = useRef<(() => void) | null>(null);
  const turnWhileDragging = (from: number) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    dragTurn.current?.();
    const turn = edgeTurn({
      scroller,
      band,
      extend: (x, y) => {
        const sel = window.getSelection();
        const el = docEl.current;
        const c = document.caretRangeFromPoint?.(x, y);
        if (!sel?.rangeCount || !el || !c || !sel.anchorNode || !el.contains(sel.anchorNode) || !el.contains(c.startContainer)) return;
        sel.extend(c.startContainer, c.startOffset);
      },
    });
    // The way he is selecting: below where he pressed it runs on, above it runs back.
    const move = (e: globalThis.MouseEvent) => (e.buttons & 1 ? turn.aim(e.clientX, e.clientY, e.clientY >= from ? 1 : -1) : end());
    const end = () => {
      turn.stop();
      if (dragTurn.current === end) dragTurn.current = null;
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", end, true);
    };
    dragTurn.current = end;
    document.addEventListener("mousemove", move);
    // Before the page's mouseup, so the highlight it keeps is the selection as it stands.
    document.addEventListener("mouseup", end, true);
  };
  useEffect(() => () => dragTurn.current?.(), []);

  // One click opens a link (Safari, Readwise Reader): the web in his browser, a footnote or heading
  // in this page. A drag across one selects text instead: no link opens while text is selected.
  const earlyLink = useRef<(() => void) | null>(null);
  /** He went elsewhere since: a link still waiting for its place no longer pulls him there. */
  const dropEarlyLink = () => void (earlyLink.current = null);
  const followLink = (href: string, from?: Element) => {
    const dec = (t: string) => {
      try {
        return decodeURIComponent(t);
      } catch {
        return t;
      }
    };
    // A local file, a script or data link: the page's text keeps it inert, with no address left to name.
    if (!href) return p.notify("Ore doesn’t open this kind of link (a file on the computer or a script).", "error");
    if (href.startsWith("#")) {
      // A long text still being drawn: where the link goes may not be there yet.
      if (!docEl.current) return void (earlyLink.current = () => followLink(href, from));
      const id = href.slice(1);
      const el = docEl.current;
      const ids = el ? Array.from(el.querySelectorAll("[id]")).filter((n) => n.id === id || n.id === dec(id)) : [];
      // A book's chapters number their footnotes from 1 again: a mark goes to the next note with its
      // number, a note back to the last mark before it.
      const byId = (from && (id.startsWith("fnref-") ? ids.findLast((n) => n.compareDocumentPosition(from) & Node.DOCUMENT_POSITION_FOLLOWING) : noteFor(from))) || ids[0];
      const heads = !byId && el ? Array.from(el.querySelectorAll("h1, h2, h3, h4, h5, h6")) : [];
      const heading = heads[headingFor(heads.map((h) => h.textContent ?? ""), dec(id))];
      // A book's link to a page or a figure names the line there by its first words.
      const lines = !byId && !heading && el ? Array.from(el.querySelectorAll("p, li:not(:has(> p))")) : [];
      const line = lines[lineFor(lines.map((l) => l.textContent ?? ""), dec(id))];
      let to = byId ?? heading ?? line;
      // A figure's caption, or a table's saved as a picture, shows under its picture (or pictures), not alone.
      if (line && /^.{0,20}\b(?:fig|table)/i.test(line.textContent!)) for (let b; (b = blockBefore(to!)) && b.querySelector("img") && !b.textContent!.trim(); ) to = b;
      if (to) {
        markPlace(hasPlace() && (to !== heading || lookedUp(heading!.textContent ?? "")));
        unfold(to);
        layOut(to);
        return to.scrollIntoView({ block: to === byId || to === line ? "center" : "start" });
      }
      // The phone can't reimport (D78): the step is the Mac's.
      return p.notify(`That part of the page wasn’t saved with it.${doc?.reimport ? (PHONE ? " Reimport the source on your Mac to fetch it again." : " Reimport the source from its ⋯ menu to fetch it again.") : ""}`, "error");
    }
    if (/^(?:https?|mailto):/i.test(href)) return void openUrl(href).catch((e) => p.notify(`Couldn’t open the link: ${errorText(e)}`, "error"));
    p.notify(`This links to “${dec(href)}”, a file beside the original that isn’t in Ore. ${PHONE ? "Add it from Add a link › Choose a file to read it here." : `Add it with ${label(keys.file)} to read it here.`}`, "error");
  };
  /** ← → with a figure open: the one before or after it in the text, which the page goes to as well. */
  const stepFigure = async (img: HTMLImageElement, by: 1 | -1) => {
    const all = Array.from(docEl.current?.querySelectorAll<HTMLImageElement>("img") ?? []);
    for (let i = all.indexOf(img) + by; all[i]; i += by) {
      const to = all[i]!;
      layOut(to);
      to.loading = "eager";
      await to.decode().catch(() => {});
      const fig = to.isConnected && !to.closest(".video-card") ? zoomable(to, docEl.current) : null;
      // An icon or an emoji in the line is no figure.
      if (!fig || fig.from.width < 80 || fig.from.height < 40) continue;
      to.scrollIntoView({ block: "center" });
      return setZoom({ img: to, from: to.getBoundingClientRect(), stepped: true });
    }
  };
  const onClick = (e: MouseEvent) => {
    const fig = zoomable(e.target, docEl.current) ?? coverOf(e.target);
    // A picture that links to its own file is inside a link: the click must not also follow it.
    if (fig) return e.preventDefault(), setZoom(fig);
    const a = (e.target as Element).closest?.("a[href]");
    if (!a || !(docEl.current ?? drawing.current)?.contains(a)) return;
    e.preventDefault();
    if (window.getSelection()?.isCollapsed === false) return;
    // On a touch screen a footnote's mark shows its note where it is, as Books does.
    if (a.matches("a.fn") && matchMedia("(hover: none)").matches) return showNote(a, true);
    followLink(a.getAttribute("href")!, a);
  };

  // A jump inside the source (the outline, a footnote, a heading link) keeps where he was: ⌘[ goes back
  // there and ⌘] to the jump again before they leave the source, as Safari's anchor history and Books'
  // Back to page do. Caught first, so the app's view history only takes over once these run out.
  /** Each a passage, not a distance down the page: the text above it can be laid out at another height since (slabs.ts). */
  type Stop = { at: number; /** He was there to look something up: going to it again is no more. */ look: boolean; put: () => void };
  const stop = (el: HTMLElement): Stop => {
    // A line above him can change in the same frame as the press, before ResizeObserver. Hold the
    // passage before history and the chip take his place, on the way out and on the way back.
    syncPlace.current?.();
    const at = el.scrollTop, text = docEl.current ?? drawing.current;
    return { at, look: way.current.looking, put: text ? placeHeld(el, text).put : () => void (el.scrollTop = at) };
  };
  const places = useRef<{ back: Stop[]; fwd: Stop[] }>({ back: [], fwd: [] });
  // Reader handles Go before the library does. Publish both the passage stack and
  // the return chip so the native menu never takes a working shortcut away.
  const { onPassages } = p;
  const [backTo, setBackTo] = useState<"up" | "down" | null>(null);
  const publishPlaces = () => onPassages?.({
    id: p.id, back: !!places.current.back.length || (!!origin.current && way.current.from !== null),
    forward: !!places.current.fwd.length,
  });
  useEffect(() => { publishPlaces(); }, [backTo, onPassages, p.id]);
  /** He has read here before: a passage looked up in a source he never opened is where he starts. */
  const hasPlace = () => Number(load(scrollKey) ?? 0) > 0;
  /** `look`: the jump is to look something up, so his reading place stays (`way-back.ts`). */
  const markPlace = (look = false) => {
    const el = scrollRef.current;
    if (!el) return;
    his.current = false;
    const from = stop(el);
    if (places.current.back.at(-1)?.at !== from.at) places.current = { back: [...places.current.back, from], fwd: [] };
    // Before a long text is whole there is no way back to keep yet: where he was is kept for it (the first jump's).
    if (!docEl.current && drawing.current) earlyFrom.current = { was: earlyFrom.current?.was ?? placeHeld(el, drawing.current), look };
    leave(look);
    publishPlaces();
  };
  // Back to where you were (D375, `way-back.ts`): the place a trip through the source started from
  // (the jumps above, a highlight from Collected, a search result, a long scroll), offered as a chip until he
  // is back or reads on, as Kindle and Books do. `origin` puts that passage back at the top (a place, not a
  // distance: the pane narrows when Collected opens); `rested` is where the page last stood still.
  const way = useRef(wayBack(() => scrollRef.current?.clientHeight ?? 0));
  const origin = useRef<ReturnType<typeof placeHeld> | null>(null);
  const rested = useRef<ReturnType<typeof placeHeld> | null>(null);
  const showWay = () => {
    const el = scrollRef.current;
    if (!way.current.going) origin.current = null;
    else origin.current ??= rested.current;
    setBackTo(el && origin.current && way.current.from !== null ? way.current.dir(el.scrollTop) : null);
  };
  /** Just before the page jumps. */
  const leave = (look = false) => {
    const el = scrollRef.current;
    if (!el || !docEl.current) return;
    if (!way.current.going) origin.current = placeHeld(el, docEl.current);
    way.current.jump(el.scrollTop, performance.now(), look);
  };
  /** To the questions he reads for: a look, so his reading place stays where it is. */
  const askPreq = () => (markPlace(hasPlace()), setPreqAsk((n) => n + 1));
  /** The page was put back in place after a reflow: no move of his. */
  const wayPut = () => scrollRef.current && way.current.put(scrollRef.current.scrollTop, performance.now(), origin.current?.top());
  const goBack = () => {
    const el = scrollRef.current;
    if (!el || !origin.current) return;
    if (popup) closePopup();
    places.current = { back: [], fwd: [stop(el)] };
    origin.current.put();
    way.current.take(el.scrollTop, performance.now());
    rested.current = origin.current; // off again before the page has come to rest: from here
    origin.current = null;
    setBackTo(null);
    publishPlaces();
    el.focus({ preventScroll: true });
  };
  // Rename and Edit author from the menu or a key, down the page: their field is in the head, so the head comes into
  // view (it opened off the screen with the whole title selected, and the next key replaced it unseen). Esc or Enter
  // goes back to where he was; a click away leaves him where he clicked, with the chip to go back.
  const headFrom = useRef<{ place: ReturnType<typeof placeHeld>; trip: boolean; looking: boolean; early: typeof earlyFrom.current } | null>(null);
  const editHead = (set: (on: boolean) => void) => {
    const el = scrollRef.current, text = docEl.current ?? drawing.current;
    if (el && text && el.scrollTop > 0) {
      headFrom.current = { place: placeHeld(el, text), trip: way.current.going, looking: way.current.looking, early: earlyFrom.current };
      if (!docEl.current) earlyFrom.current = { was: earlyFrom.current?.was ?? headFrom.current.place, look: true }; // as markPlace
      leave(true);
      el.scrollTop = 0;
    }
    set(true);
  };
  // Under a title of many lines in a narrow pane the author's field is still out of view: to the middle, clear of the chip.
  useLayoutEffect(() => {
    const el = scrollRef.current, field = el?.querySelector(".title-edit, .author-edit");
    if (!el || !field) return;
    const f = field.getBoundingClientRect(), pane = el.getBoundingClientRect();
    if (f.top < pane.top || f.bottom > pane.bottom) el.scrollTop += (f.top + f.bottom - pane.top - pane.bottom) / 2;
  }, [renaming, authoring]);
  const closeHead = (set: (on: boolean) => void, byKey: boolean) => {
    const from = headFrom.current, el = scrollRef.current;
    headFrom.current = null;
    if (!from || !byKey || !el) return set(false);
    flushSync(() => set(false)); // the title is back at its own height before his place under it is found
    from.place.put();
    if (!docEl.current) earlyFrom.current = from.early;
    if (from.trip) {
      way.current.resume(from.looking);
      wayPut();
    } else {
      way.current.take(el.scrollTop, performance.now());
      origin.current = null;
      setBackTo(null);
    }
    el.focus({ preventScroll: true });
  };
  // Not on the iPhone, whose AI runs on the Mac for now: Remind me could only fail there. Not over Back to current.
  const endComeback = () => {
    comebacks.delete(p.id);
    if (!document.activeElement || document.activeElement === document.body || document.activeElement.closest(".comeback")) scrollRef.current?.focus({ preventScroll: true });
    setComeback(null);
  };
  // The way back takes its place in the same render, before the effect forgets the question.
  useEffect(() => void (comeback && backTo && endComeback()), [backTo, comeback]); // eslint-disable-line react-hooks/exhaustive-deps
  const comebackShown = !!comeback && !backTo && !PHONE && ready && !closedBook && !listen && !away;
  const chipShown = !!backTo && !closedBook && !listen && !words && !(PHONE && panelShown);
  // The toasts stand above the chip: told to them (Toast.tsx), who move only while a toast shows.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("ore:way-back", { detail: chipShown }));
    return () => void window.dispatchEvent(new CustomEvent("ore:way-back", { detail: false }));
  }, [chipShown]);
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  useEffect(() => {
    const el = scrollRef.current;
    if (!ready || !el) return;
    let t = 0;
    const rest = () => {
      way.current.settle(el.scrollTop);
      if (docEl.current) rested.current = placeHeld(el, docEl.current);
      showWay();
    };
    const onScroll = () => {
      // Read aloud or played, the page follows the voice: that is no trip of his.
      // So is the page moving a selection clear of the highlight bar.
      if ((following.current && (words || speaker.current)) || performance.now() < clearing.current) way.current.put(el.scrollTop, performance.now());
      else way.current.scroll(el.scrollTop, performance.now());
      showWay();
      clearTimeout(t);
      t = window.setTimeout(rest, 300);
    };
    rest();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(t);
      el.removeEventListener("scroll", onScroll);
    };
  }, [ready, p.id, words]);
  // One Find is one trip: the place he opened it from, not each match stepped through.
  const findMarked = useRef(false);
  useEffect(() => void (findMarked.current = false), [find.open]);
  useEffect(() => {
    places.current = { back: [], fwd: [] };
    const onKey = (e: KeyboardEvent) => {
      const by = is(e, "nav-back") ? "back" : is(e, "nav-forward") ? "fwd" : null;
      const el = scrollRef.current;
      // Only from the text: in a diagram beside it ⌘[ is Send backward.
      const t = e.target as Node;
      const chip = by === "back" && !!origin.current && way.current.from !== null;
      if (!by || !el || zoomed.current || inTextField(e) || (t !== document.body && !el.contains(t)) || !(chip || places.current[by].length)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      // The chip's key: all the way back to where the trip started, not one stop at a time.
      if (chip) return goBackRef.current();
      const to = places.current[by].pop()!;
      places.current[by === "back" ? "fwd" : "back"].push(stop(el));
      leave(to.look);
      to.put();
      publishPlaces();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [p.id]);

  // A double click's sentence (D224) waits out the Mac's double-click time (0.5 s by default): a third
  // click makes it the paragraph, one highlight and one step, as Books acts on the final selection.
  const wordWait = useRef<{ timer: number; quiet: () => void } | null>(null);
  const dropWord = () => {
    if (wordWait.current) clearTimeout(wordWait.current.timer);
    wordWait.current = null;
  };
  useEffect(() => dropWord, []);
  // A drag over the text before a long source has finished mounting (its offsets aren't known yet) is
  // kept and highlighted once it has, if the words are still selected, never dropped (Codex sweep 4).
  const early = useRef<MouseEvent | globalThis.MouseEvent | null>(null);
  const onMouseUp = (e: MouseEvent | globalThis.MouseEvent) => {
    const el = docEl.current;
    if (!ready && e.button === 0 && !e.ctrlKey && !popupRef.current?.contains(e.target as Node) && !lookupRef.current?.contains(e.target as Node)) early.current = e;
    if (!ready || !el || closedBook || popupRef.current?.contains(e.target as Node) || lookupRef.current?.contains(e.target as Node)) return;
    // Right-click (or ⌃-click) opens the Mac's own menu, whose Look Up needs the word selected: no Keep.
    if (e.button !== 0 || e.ctrlKey) return;
    const stamp = video && (e.target as HTMLElement).closest?.<HTMLElement>(".ts");
    if (stamp) return seekTo(Number(stamp.dataset.t), true);
    const sel = window.getSelection();
    // A drag begun in the card's transcript and let go past its edge ends at the last line he sees there: beyond it is
    // the rest of the talk, out of sight.
    const box = followBox();
    const b = box?.getBoundingClientRect();
    if (sel && !sel.isCollapsed && b && box!.contains(sel.anchorNode) && (e.clientY > b.bottom || e.clientY < b.top)) {
      const c = e.clientY > b.bottom ? document.caretRangeFromPoint(b.right - 20, b.bottom - 6) : document.caretRangeFromPoint(b.left + 90, b.top + 6);
      if (c && box!.contains(c.startContainer)) sel.extend(c.startContainer, c.startOffset);
    }
    if (sel && !sel.isCollapsed && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (el.contains(r.startContainer) && el.contains(r.endContainer)) {
        // The paragraph replaces a double click's word only now that it will be highlighted: a triple
        // click whose selection runs past the text (the last paragraph, in WebKit) keeps the sentence.
        dropWord();
        const up = sel.focusNode === r.startContainer && sel.focusOffset === r.startOffset;
        const exact = e.altKey;
        // A double click keeps its word's sentence, ⌥ just the word (D224); a double click dragged on
        // selects by words, as the Mac does, and keeps what it covers; one on a highlight opens that one.
        const dragged = Math.hypot(e.clientX - pressedAt.current.x, e.clientY - pressedAt.current.y) > 3;
        const sentence = e.detail === 2 && !exact && !dragged && !holderOf(r);
        const range = sentence ? sentenceRange(r) : r.cloneRange();
        const aim = { x: e.clientX, y: e.clientY, up };
        const keep = () => {
          // Whole words, unless he held ⌥ for part of one.
          highlightRange(range, undefined, aim, !exact);
          // After the click, so a link under the mouse does not open; and only the selection it highlighted: a drag
          // begun since (a quick second one, on a busy Mac this runs late) keeps the selection it is making.
          setTimeout(() => {
            const now = sel.rangeCount ? sel.getRangeAt(0) : null;
            const same = !!now && now.compareBoundaryPoints(Range.START_TO_START, range) === 0 && now.compareBoundaryPoints(Range.END_TO_END, range) === 0;
            // One that runs past the text is no drag in it (a triple click on the last paragraph, in WebKit): cleared too.
            // One wholly outside the text is his caret in a field, the popup's note already typed in: clearing it left
            // the rest of his words going nowhere (F2266).
            const past = !!now?.intersectsNode(el) && !(el.contains(now.startContainer) && el.contains(now.endContainer));
            if (same || past) sel.removeAllRanges();
          }, 0);
        };
        if (e.detail === 2) {
          // The sentence shows selected at once, while a third click may still make it the paragraph.
          if (sentence) sel.removeAllRanges(), sel.addRange(range);
          const timer = window.setTimeout(() => (dropWord(), keep()), 500);
          const quiet = () => void (holderOf(range) || createHighlight(exact ? range : snapRange(range), "keep", undefined, false));
          wordWait.current = { timer, quiet };
        } else keep();
      }
      return;
    }
    if (words && idx.current && e.altKey) {
      const c = document.caretRangeFromPoint(e.clientX, e.clientY);
      const i = c ? wordAtOffset(words, skeletonOffset(idx.current, c.startContainer, c.startOffset)) : -1;
      if (i >= 0) seekTo(words.time[i]!, true);
      return;
    }
    // A link or a figure inside a highlight opens the link or the figure; the rest of the highlight opens its popup.
    if (zoomable(e.target, el) || (e.target as Element).closest?.("a[href]")) return;
    const id = hitTest(ranges.current, e.clientX, e.clientY);
    const range = id && ranges.current.get(id);
    if (id && range) {
      fresh.current = null;
      openPopup(id, range, { x: e.clientX, y: e.clientY });
    }
  };
  const mouseUp = useRef(onMouseUp);
  mouseUp.current = onMouseUp;
  useEffect(() => {
    const e = early.current;
    early.current = null;
    if (ready && e && !window.getSelection()?.isCollapsed) onMouseUp(e);
    const go = earlyLink.current;
    dropEarlyLink();
    if (ready) go?.();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // iPhone: a selection made with the touch handles fires no mouseup, so once it settles the four
  // highlight types show at the bottom of the screen (under the selection, iOS's Copy bar covers
  // them), as Apple Books shows its colours after a selection. One tap makes that type of highlight
  // and opens its popup. They act on pointerdown: a tap clears the selection before any click.
  const [touchSel, setTouchSel] = useState<"moving" | "ready" | null>(null);
  // The settled selection: iOS clears it when the button is touched, before any click arrives.
  const touchRange = useRef<Range | null>(null);
  useEffect(() => {
    if (!PHONE) return;
    let timer = 0;
    // The bar waits for his finger to lift: come up under a long press still held, the lift lands on the bar and
    // iOS runs the selection from there back to the start of the text (F2374).
    let down = false;
    let waiting: StaticRange | null = null;
    /** The selection at its last change, to tell a handle he moves from a new selection. */
    let seen: Range | null = null;
    const selected = () => {
      const sel = window.getSelection();
      const el = docEl.current;
      if (!sel || sel.isCollapsed || !sel.rangeCount || !el) return null;
      const r = sel.getRangeAt(0);
      return el.contains(r.startContainer) && el.contains(r.endContainer) ? r : null;
    };
    const offer = () => {
      timer = 0;
      const held = waiting;
      waiting = null;
      const r = selected();
      if (!r) return setTouchSel(null);
      // The handles may have moved before selectionchange arrives. A live Range would move with them.
      if (held && (r.startContainer !== held.startContainer || r.startOffset !== held.startOffset ||
          r.endContainer !== held.endContainer || r.endOffset !== held.endOffset)) return settle();
      if (down) return void (waiting = new StaticRange(r));
      touchRange.current = r.cloneRange();
      setTouchSel("ready");
    };
    const settle = () => {
      clearTimeout(timer);
      timer = 0;
      waiting = null;
      const now = selected();
      // A handle moved before the bar first came up: the page stays under it, as it does after (below).
      if (now && seen && !down && keepsEnd(seen, now) && String(seen) !== String(now)) cleared.current = seen;
      seen = now?.cloneRange() ?? null;
      if (!now) return setTouchSel(null);
      // Clear the full-width bar as soon as the handle moves. Waiting for the colours left the
      // bottom line under a button, so dragging to it could no longer turn the page.
      setTouchSel("moving");
      timer = window.setTimeout(offer, 300);
    };
    // The page moving the selection clear of the bar (below) is no scroll of his: the bar stays.
    const scrolled = () => performance.now() > clearing.current && settle();
    const moved = () => { if (waiting || timer) settle(); };
    const pressed = () => { down = true; moved(); };
    const lifted = (e: globalThis.TouchEvent) => {
      down = e.touches.length > 0;
      if (e.type === "touchcancel") return moved();
      // Let the lift finish before showing the bar, without waiting another 300 ms on the same words.
      if (!down && waiting) timer = window.setTimeout(offer, 0);
    };
    document.addEventListener("selectionchange", settle);
    document.addEventListener("scroll", scrolled, true);
    document.addEventListener("touchstart", pressed, { passive: true });
    document.addEventListener("touchmove", moved, { passive: true });
    document.addEventListener("touchend", lifted);
    document.addEventListener("touchcancel", lifted);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", settle);
      document.removeEventListener("scroll", scrolled, true);
      document.removeEventListener("touchstart", pressed);
      document.removeEventListener("touchmove", moved);
      document.removeEventListener("touchend", lifted);
      document.removeEventListener("touchcancel", lifted);
    };
  }, []);
  // The bar is drawn where a word low on the screen is: a long press there left the word and its handles under
  // the bar, where they can't be seen or dragged, and the next press on the word made a highlight
  // (F2374). The page moves up until the selection's end and its handle are above the bar.
  const touchBar = useRef<HTMLDivElement>(null);
  /** Until when a scroll is the page's own move, not his: it leaves the bar, the top bars and his way back alone. */
  const clearing = useRef(0);
  /** The selection the page last looked at: one end still where it was is a handle he moved, and the page stays. */
  const cleared = useRef<Range | null>(null);
  const barShown = touchSel === "ready" && !popup && !closedBook;
  useLayoutEffect(() => {
    const bar = touchBar.current;
    const scroller = scrollRef.current;
    const r = touchRange.current;
    if (!touchSel) {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) cleared.current = null;
      return;
    }
    if (!barShown || !bar || !scroller || !r) return;
    const was = cleared.current;
    cleared.current = r;
    // A handle he drags keeps the other end: the page moving under his finger would run the selection on.
    if (was && keepsEnd(was, r)) return;
    const rects = [...r.getClientRects()].filter((b) => b.width > 0 && b.height > 0);
    const first = rects[0];
    const end = rects.at(-1);
    // An end past the foot of the screen is a long passage: the page stays, as it does under the Copy bar.
    if (!first || !end || end.bottom > window.innerHeight) return;
    // A message such as “Added” sits above the bar. Older toasts peek out above the newest.
    let top = bar.getBoundingClientRect().top;
    for (const toast of document.querySelectorAll(".toasts .toast")) top = Math.min(top, toast.getBoundingClientRect().top);
    const by = Math.min(
      end.bottom + HANDLE - top,
      scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop,
      // A tall selection keeps its start on screen.
      first.top - scroller.getBoundingClientRect().top - HANDLE,
    );
    if (by <= 0) return;
    clearing.current = performance.now() + 1000;
    scroller.addEventListener("scrollend", () => void (clearing.current = performance.now() + 50), { once: true });
    scroller.scrollBy({ top: by, behavior: still() ? "instant" : "smooth" });
  }, [touchSel, barShown]);
  // iPhone: a selection handle held at the bottom of the text a moment turns the page and the selection runs on
  // into the next screen, as in Books; its start held at the top turns back (edge-turn.ts). The handles fire no
  // touch events, so the edge that moved is read from each change of the selection.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!PHONE || !scroller) return;
    let was: Range | null = null;
    let side: "start" | "end" = "end";
    /** The selection as this effect last set it: its own change is no move of his. */
    let mine: Range | null = null;
    const turn = edgeTurn({
      scroller,
      band,
      edge: 72, // a finger's handle, and the home indicator below it
      again: false,
      extend: (x, y) => {
        const sel = window.getSelection();
        const c = document.caretRangeFromPoint?.(x, y);
        const el = docEl.current;
        if (!sel?.rangeCount || !c || !el || !el.contains(c.startContainer)) return;
        const r = sel.getRangeAt(0).cloneRange();
        if (side === "end") r.setEnd(c.startContainer, c.startOffset);
        else r.setStart(c.startContainer, c.startOffset);
        if (r.collapsed) return;
        sel.setBaseAndExtent(r.startContainer, r.startOffset, r.endContainer, r.endOffset);
        mine = r;
        was = r.cloneRange();
      },
    });
    const onChange = () => {
      const sel = window.getSelection();
      const el = docEl.current;
      const r = sel?.rangeCount ? sel.getRangeAt(0) : null;
      if (!r || r.collapsed || !el || !el.contains(r.startContainer) || !el.contains(r.endContainer)) {
        was = null;
        return turn.stop();
      }
      const same = (a: Range | null) => !!a && r.compareBoundaryPoints(Range.START_TO_START, a) === 0 && r.compareBoundaryPoints(Range.END_TO_END, a) === 0;
      if (same(mine)) return void (mine = null);
      mine = null;
      // Only a handle he moved turns the page: a new selection (a long press on the last line) never does.
      const prev = was;
      was = r.cloneRange();
      if (!prev) return void (side = "end");
      const sameStart = r.compareBoundaryPoints(Range.START_TO_START, prev) === 0;
      const sameEnd = r.compareBoundaryPoints(Range.END_TO_END, prev) === 0;
      if (sameStart && sameEnd) return;
      side = !sameStart && sameEnd ? "start" : "end";
      const rects = [...r.getClientRects()].filter((b) => b.width > 0 && b.height > 0);
      const b = side === "end" ? rects.at(-1) : rects[0];
      if (!b) return;
      turn.aim(side === "end" ? b.right - 1 : b.left + 1, b.top + b.height / 2, side === "end" ? 1 : -1);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      turn.stop();
      document.removeEventListener("selectionchange", onChange);
    };
  }, [!!doc]); // the pane mounts with the source

  const highlightSelection = (intent: Intent) => {
    const r = touchRange.current;
    touchRange.current = null;
    setTouchSel(null);
    if (!r || r.collapsed) return;
    // Inside a highlight he already made, that one opens with its note, as on the Mac (it made a second, empty one
    // inside the first: real-use round 15). A kind he tapped is given to it; plain Highlight leaves its kind.
    const inside = holderOf(r);
    if (inside) {
      const ann = annsRef.current.find((a) => a.id === inside[0]);
      fresh.current = null;
      openPopup(inside[0], inside[1]);
      if (intent !== "keep" && ann && !hasMark(ann, intent)) void setIntentOf(inside[0], intent);
    } else createHighlight(snapRange(r), intent);
    window.getSelection()?.removeAllRanges();
  };

  // iPhone: a double tap on a paragraph highlights all of it and opens its popup (D224), Remove a tap
  // away. Only on plain text: a link, a figure, a timestamp or a highlight keeps its own single tap, so
  // none of them waits to see if a second comes. A tap that stops a scroll, or one that moves, is no tap.
  // A single tap on plain text shows or hides the bars (Books, D156), once no second tap has come.
  const tapAt = useRef<{ t: number; x: number; y: number } | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const lastScroll = useRef(0);
  const barsTap = useRef(0);
  useEffect(() => () => clearTimeout(barsTap.current), []);
  const plainText = (x: number, y: number) => {
    const el = docEl.current;
    const target = document.elementFromPoint(x, y);
    return !!el && !!target && el.contains(target) && !target.closest("a[href], .ts, button, input, textarea, [contenteditable]") && !zoomable(target, el) && !hitTest(ranges.current, x, y);
  };
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0]!;
    const now = performance.now();
    tapAt.current = e.touches.length === 1 && now - lastScroll.current > 150 ? { t: now, x: t.clientX, y: t.clientY } : null;
    if (!tapAt.current) lastTap.current = null;
  };
  const onTouchMove = (e: TouchEvent) => {
    const s = tapAt.current;
    const t = e.touches[0]!;
    if (s && Math.hypot(t.clientX - s.x, t.clientY - s.y) > 10) tapAt.current = lastTap.current = null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const s = tapAt.current;
    const prev = lastTap.current;
    tapAt.current = null;
    const now = performance.now();
    clearTimeout(barsTap.current);
    if (!s || now - s.t > 300 || !ready) return void (lastTap.current = null);
    lastTap.current = { t: now, x: s.x, y: s.y };
    if (!prev || now - prev.t > 350 || Math.hypot(s.x - prev.x, s.y - prev.y) > 24 || closedBook) {
      // A tap that closes the popup or a selection only closes it.
      if (!closedBook && !popup && window.getSelection()?.isCollapsed !== false && plainText(s.x, s.y)) barsTap.current = window.setTimeout(() => setBarsHidden((h) => !h), 350);
      return;
    }
    lastTap.current = null;
    if (!plainText(s.x, s.y)) return;
    const c = document.caretRangeFromPoint(s.x, s.y);
    const r = c && paragraphRange(c.startContainer);
    if (!r) return;
    e.preventDefault(); // no click, so the new highlight's popup is not taken for a tap on it
    window.getSelection()?.removeAllRanges();
    highlightRange(r, undefined, { x: s.x, y: s.y, up: false });
  };

  const onMouseMove = (e: MouseEvent) => {
    pointer.current = { x: e.clientX, y: e.clientY };
    if (popup || e.buttons) return;
    // A footnote's mark shows its note on hover (Wikipedia's previews); a click still goes to it.
    const mark = (e.target as Element).closest?.("a.fn");
    if (mark) return showNote(mark);
    if (frame.current) return;
    const { clientX: x, clientY: y } = e;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const id = hitTest(ranges.current, x, y);
      const ann = id && annOf(id);
      const note = ann && previewWords(ann);
      setTip((cur) => (id && note ? (cur?.id === id ? cur : { id, x, y, text: note }) : null));
    });
  };

  const showNote = (mark: Element, tapped = false) => {
    if (tapped) dropEarlyLink();
    // A long book still being drawn: its own note may not be there yet, and another chapter's has the same number.
    if (!docEl.current) return void (tapped && (earlyLink.current = () => showNote(mark)));
    const text = noteText(mark);
    if (!text) return;
    const r = mark.getBoundingClientRect();
    setTip((cur) => (cur?.id === `fn:${mark.id}` ? cur : { id: `fn:${mark.id}`, x: r.left - 12, y: r.bottom - 18 + 6, text }));
  };

  const openFind = () => {
    // The words just selected are the ones to look for (an editor's ⌘F); typing replaces them.
    const words = popup && sameId(fresh.current, popup.id) ? (rangeOf(popup.id)?.toString().replace(/\s+/g, " ").trim() ?? "") : "";
    if (popup) closePopup();
    setFind((f) => ({ ...f, open: true, focus: f.focus + 1, note: false, ...(words && words.length <= 60 ? { query: words, near: undefined } : {}) }));
  };
  const closeFind = () => {
    setFind((f) => ({ ...f, open: false }));
    (PHONE && notesShown ? sideBody : scrollRef).current?.focus({ preventScroll: true });
  };

  const copyLink = (item: Item) => copyLinks([item], p.notify);
  const copyPath = (item: Item) =>
    navigator.clipboard.writeText(pathOf(item)).then(() => p.notify("Path copied"), (e) => p.notify(errorText(e), "error"));
  const copy = (c: Cited, done: string) => copyCited(c).then(() => p.notify(done), (e) => p.notify(errorText(e), "error"));
  /** Pin or unpin the open source (⌥⌘P or its ⋯ menu), shown at once. */
  const pin = () => {
    if (doc) void sourceList.pin(doc);
  };
  const pinRef = useRef(pin);
  pinRef.current = pin;
  /** A highlight as a quote with its source (Readwise), and his note under it. */
  const copyHighlight = (id: string) => {
    const a = annOf(id);
    if (doc && a) void copy(citeQuote(quoteIn(doc.body)(a.exact, a.anchor?.start ?? a.start), { title: doc.title, url: spokenAt(id) === null ? linkAt(a.exact) : momentUrl(doc.url, spokenAt(id)) }, previewWords(a, popup?.id === id ? popup.words : undefined)), "Copied with source");
  };

  /** Every highlight, key point and question of his in this source, in reading order under its headings. */
  const copyMarks = () => {
    if (!doc) return;
    const quote = quoteIn(doc.body), heads = sourceHeadings(doc.body), at = (a: Annotation) => a.anchor?.start ?? a.start;
    const marks = anns.filter((a) => a.status !== "deleted").sort((a, b) => at(a) - at(b)).map((a) => ({
      heading: headingAt(heads, at(a), doc.body)?.title,
      ...(a.point ? {} : { quote: quote(a.exact, at(a)) }),
      words: [previewWords(a)].filter(Boolean),
    }));
    void copy(citeMarks(doc, marks), `Copied ${count(marks.length, "highlight")}`);
  };

  /** The open source’s rename, filing, pin and move are the lists’ (list-actions.ts), this page's one source as the list:
   *  shown at once, on the history. Counted in the window's store from when it is asked (store.ts): a read of this
   *  source begun around it keeps the skills as he set them, and this page and the lists read its row again once it
   *  settles. The Questions list reads again once one has landed (`filed`). */
  const [filed, setFiled] = useState(0);
  const sourceList = sourceActions({
    ore,
    here: true,
    skills: p.skills,
    items: (f) => setDoc((cur) => (cur ? { ...cur, ...f([cur])[0] } : cur)),
    archived: () => {},
    change: (c) => change(p.notify, { out: (w) => windowStore.writing(sourceKeys(c.sources ?? [p.id]), w), ...c, write: (on) => c.write(on).then(() => setFiled((n) => n + 1)) }),
    reloadSkills: p.onSkillsChanged,
  });

  /** Sets the author by hand, in place where the byline sits (Readwise Reader's "Edit metadata"): one
   *  that ingest and its PDF metadata missed. Empty clears it. Optimistic, on the history. */
  async function reauthor(id: string, before: string | undefined, a: string | undefined) {
    if ((a ?? "") === (before ?? "")) return true;
    return change(p.notify, {
      message: a ? `Author set to “${a}”` : "Author removed",
      kind: "quiet",
      key: id,
      show: (on) => setDoc((cur) => (cur && cur.id === id ? { ...cur, author: on ? a : before } : cur)),
      // `ore edit` counts against its row (store.ts): the lists read it again once it lands.
      out: (w) => windowStore.writing(sourceKeys([id]), w),
      write: (on) => ore("edit", id, "--author", (on ? a : before) ?? ""),
    });
  }

  /** Fetches the original again (a file: reads its kept copy again) and puts its new text in this source (Readwise's "Re-import"): highlights
   *  follow their passage, the ones whose passage is gone are removed (their cards stay), with Undo. */
  const reimport = async () => {
    if (!doc) return;
    const d = doc;
    p.notify(`Reimporting “${d.title}”…`, "progress");
    try {
      const r = await ore<{ changed: boolean; removed: unknown[]; unplaced?: unknown[]; step?: string }>("reimport", d.id);
      if (!r.changed) return p.notify(`${inQuotes(d.title)} is already up to date`);
      const lost = lostText(r);
      reimported(d.id, lost ? `Reimported. ${lost}` : "Reimported with the latest text", r.step);
    } catch (e) {
      p.notify(errorText(e, "reimport"), "error");
    }
  };

  /** A book's audiobook (docs/design/audiobook-sync.md): he picks the recording, the Mac hears it, and the book
   *  then plays as a recording does. A recording it already has is replaced. */
  const audiobook = async () => {
    if (!doc) return;
    const d = doc;
    const replacing = !!audio?.book;
    // Refused before any wait starts: said in a toast of its own, never in place of the book being heard.
    const busy = audiobookBusy();
    if (busy || !p.progress) return void (busy && p.notify(busy, "error"));
    const progress = p.progress;
    let paths: string[] | null;
    try {
      paths = await pickAudiobook();
    } catch (e) {
      return void p.notify(errorText(e), "error");
    }
    if (!paths) return;
    // Asked again after the picker, which another add may have outrun; nothing awaits between here and `addAudiobook`.
    const after = audiobookBusy();
    if (after) return void p.notify(after, "error");
    try {
      // Minutes pass here, and he may be in another source by then: the book reads itself again (`useAudiobookChanged`).
      // Its own step on ⌘Z: Undo takes the audiobook away (kept aside, as Remove does) and Redo puts it back, never the
      // change before it (F994). Worded from the add's end, so not a `change()`; and not `whileOut`,
      // which would hold every ⌘Z for the minutes the Mac listens (as a page's text, D219, isn't). A recording that
      // replaced another has no Undo: the one it replaced is already the one kept aside, and taking the new one away
      // would drop it for good.
      const step = (flag: string) => () => ore("audiobook", d.id, flag).then(() => audiobookChanged(d.id));
      // Ended in its own toast, in place of the wait: Show opens the book again from wherever he went meanwhile.
      const show = () => p.onOpenLink({ kind: "item", id: d.id });
      if (await addAudiobook(d.id, paths, progress)) p.notify(`${inQuotes(d.title)} plays with its audiobook`, "info", replacing ? undefined : step("--remove"), replacing ? undefined : step("--restore"), show, false, AUDIOBOOK_SLOT);
    } catch (e) {
      p.notify(errorText(e), "error", undefined, undefined, undefined, false, AUDIOBOOK_SLOT);
    }
  };

  /** Takes the audiobook away; Undo puts it back (it waits outside the library's files, `ore audiobook --restore`). */
  const removeAudiobook = () => {
    if (!doc) return;
    const id = doc.id;
    void change(p.notify, { message: "Removed the audiobook", key: id, write: (on) => ore("audiobook", id, on ? "--remove" : "--restore"), settled: () => audiobookChanged(id) });
  };

  /** An episode's own page text, added below its transcript in one step (D219), with Undo and Redo as a
   *  cut's. Snipd's episode screen: the show notes are one tap from the player, never in its way. */
  const [addingPage, setAddingPage] = useState(false);
  const addPageText = async () => {
    if (!doc || addingPage) return;
    const d = doc;
    setAddingPage(true);
    try {
      const c = await ore<{ id: string; words: number }>("page-text", d.id);
      p.reload();
      p.onChanged();
      const step = (flag: string) => () => ore("page-text", d.id, flag, c.id).then(() => (p.reload(), p.onChanged()));
      p.notify(`Added the page’s text, ${c.words} ${c.words === 1 ? "word" : "words"}`, "made", step("--undo"), step("--redo"));
      // Still adding until the reload replaces this view with the source as it is now (page_text gone),
      // so the button never shows again in between to be clicked twice.
    } catch (e) {
      setAddingPage(false);
      p.notify(errorText(e), "error");
    }
  };

  /** Files the source under exactly `skills` (its exercises follow), with Undo naming the one that changed. */
  const fileUnder = (skills: string[], changed: Skill) => doc && sourceList.refile(doc, skills, doc.skills, changed);
  /** A skill typed into the skill picker: made at once, so the picker can tick it. */
  const createSkill = async (name: string) => {
    try {
      const made = await ore<Skill>("skills", "add", opt("name", name), opt("collection", ""));
      p.onSkillsChanged();
      skillMade(made, p.notify, () => (p.onSkillsChanged(), p.onChanged()));
      return made;
    } catch (e) {
      p.notify(errorText(e), "error");
    }
  };

  const selected = popup && annOf(popup.id);
  const fields = FIELDS.filter((field) => field === "keep" || (selected && hasMark(selected, field)));
  const popupRange = popup && rangeOf(popup.id);
  // Junk can be cut from the text, but not from a transcript: its words are timed to the video (D111).
  const popupEl = popupRange && (popupRange.startContainer.nodeType === 1 ? (popupRange.startContainer as Element) : popupRange.startContainer.parentElement);
  const canCut = !!popupEl && (!asTranscript || cardMode) && !popupEl.closest(".video-card") && !annOf(popup?.id)?.point;
  const inHeading = !!popupEl?.closest("h1, h2, h3, h4, h5, h6");
  /** The open source's actions, Readwise Reader's document menu: ⋯ at the top right, right-click on
   *  the title, and ⌘K, each with its shortcut. */
  // D179: once he is reading, the prequestions fold away at the top; the toolbar keeps them in reach.
  const readingFor = !!doc && !doc.preview && !(doc.chat && !PHONE) && doc.status !== "done" && !!doc.prequestions?.length && (doc.status === "reading" || anns.length > 0);
  // Nothing to finish while its text is still owed (an episode coming in, D227).
  const canFinish = !!doc && doc.status !== "done" && !doc.preview && !(doc.owed?.length && !doc.body.trim());
  // One row on the phone, whose sheet they would push Archive out of.
  const copies: MenuAction[] = !doc ? [] : [
    ...(doc.url ? [{ id: "link", label: "Copy link", hint: label(keys.link), run: () => copyLink(doc) }] : []),
    { id: "copy", label: "Copy as Markdown", hint: label(keys.copy), paletteOnly: !PHONE, run: () => void copy(citeSources([doc]), "Copied as Markdown") },
    ...(anns.length ? [{ id: "copy-marks", label: "Copy highlights", run: copyMarks }] : []),
    ...(notes.text?.trim() ? [{ id: "copy-note", label: "Copy source note", run: () => void notes.flush().then(() => copyNote({ item: doc.id }, p.notify)) }] : []),
  ];
  const actions: MenuAction[] = !doc
    ? []
    : [
        ...(doc.preview ? [{ id: "keep", label: "Keep as source", run: keepPost }] : []),
        { id: "rename", label: "Rename…", hint: label(keys.rename), run: () => editHead(setRenaming) },
        { id: "author", label: doc.author ? "Edit author…" : "Add author…", run: () => editHead(setAuthoring) },
        ...(doc.archived_at ? [] : [{ id: "pin", label: doc.pinned_at ? "Unpin" : "Pin to top", hint: label(keys.pin), run: pin }]),
        ...group([
        ...(doc.status === "done"
          ? [{ id: "toread", label: "Move to To read", run: () => void sourceList.moveTo(doc, "reading") }]
          : !canFinish ? []
          : [{ id: "finish", label: "Finish source", hint: label(keys["finish-source"]), run: () => p.setFinishing(true) }]),
        ...(p.onReview ? [{ id: "review-source", label: "Review this source", run: () => p.onReview!(doc) }] : []),
        ...(p.onExercises && !doc.preview ? [{ id: "exercises", label: "Edit exercises…", run: () => p.onExercises!(doc) }] : []),
        { id: "card-here", label: "Add a key point here…", hint: label(keys.card), run: cardHere },
        ...(video || PHONE ? [] : [{ id: "listen", label: listen ? "Stop listening" : "Listen", hint: label(keys.listen), run: () => (listen ? stopListening() : startListening()) }]),
        { id: "collected", label: questionsShown ? "Close collected" : "Collected", hint: label(keys.collected), run: () => p.onShowSide("questions") },
        ]),
        ...group([
        ...(doc.url || doc.source_file ? [{ id: "original", label: "Open original", hint: label(keys.original), run: () => void openOriginal(doc).catch((e) => p.notify(errorText(e), "error")) }] : []),
        ...(PHONE && copies.length > 1 ? [{ id: "copy", label: "Copy", run: () => {}, sub: copies }] : copies),
        { id: "path", label: "Copy path", hint: label(keys.path), run: () => copyPath(doc) },
        { id: "reveal", label: "Reveal in Finder", hint: label(keys.reveal), run: () => void revealInFinder(doc).catch((e) => p.notify(errorText(e), "error")) },
        ]),
        ...group([
        // A file (a PDF, a recording, a Word file) is read again from the copy kept with it, so a better reader reaches it.
        // Not on the phone: it can't fetch a page (its CSP) or reread an original (not in its library), D78; like Listen.
        ...(!PHONE && doc.reimport ? [{ id: "reimport", label: "Reimport", run: () => void reimport() }] : []),
        ...(doc.page_text && !PHONE ? [{ id: "page-text", label: "Add the page’s text", run: () => void addPageText() }] : []),
        // Heard on the Mac only (the iPhone plays what synced). Not on a source with sound of its own.
        ...(!PHONE && !asTranscript && !doc.owed?.length && !doc.preview ? [{ id: "audiobook", label: audio?.book ? "Replace audiobook…" : "Add audiobook…", run: () => void audiobook() }] : []),
        ...(!PHONE && audio?.book ? [{ id: "audiobook-remove", label: "Remove audiobook", run: removeAudiobook }] : []),
        ]),
        ...(PHONE ? [] : [{ id: "find", label: "Find in source…", hint: label(keys.filter), paletteOnly: true, run: openFind }]),
        ...(p.skills.length
          ? [{
              id: "skills",
              label: "Skills",
              // The skill picker in the header does this on the Mac; the phone has no picker there.
              paletteOnly: !PHONE,
              run: () => {},
              sub: p.skills.map((k) => ({
                id: k.id,
                label: k.name,
                icon: <SkillIcon icon={k.icon} color={k.color} dot className="palette-icon" />,
                checked: doc.skills.includes(k.id),
                run: () => void fileUnder(doc.skills.includes(k.id) ? doc.skills.filter((s) => s !== k.id) : [...doc.skills, k.id], k),
              })),
            }]
          : []),
        ...(p.onImportance
          ? [{
              id: "importance",
              label: "Importance",
              run: () => {},
              sub: sourceImportanceActions({ skills: doc.skills, priority: p.priority }, p.skills, (level) => p.onImportance!({ ...doc, priority: p.priority }, level)),
            }]
          : []),
        ...(focus ? [{ id: "highlight", label: "Highlight focused text", hint: label(keys.highlight), paletteOnly: true, run: () => highlightFocus("keep") }] : []),
        // The open highlight's own tools, also in ⌘K (three ways to every action); its popup has the buttons.
        ...(popup && !PHONE
          ? [
              { id: "copy-highlight", label: "Copy highlight with source", paletteOnly: true, run: () => copyHighlight(popup.id) },
              ...quoteAction(popup.id).map((a) => ({ ...a, paletteOnly: true })),
              ...(canCut ? [{ id: "cut-text", label: inHeading ? "Remove this section from the text" : "Remove this from the text", hint: label(keys["cut-text"]), paletteOnly: true, run: () => void cutOut() }] : []),
              { id: "remove-highlight", label: "Remove highlight", hint: label(keys.remove), paletteOnly: true, run: () => void remove() },
            ]
          : []),
        { id: "side-panel", label: panelShown ? "Hide side panel" : "Show side panel", hint: label(keys["side-panel"]), paletteOnly: true, run: p.onToggleSide },
        { id: "notes", label: notesShown ? "Close source note" : "Open source note", hint: label(keys.notes), paletteOnly: true, run: () => p.onShowSide("note") },
        // On the phone the PDF's own page is a page of its own, beside the source as the note is (Back returns).
        ...(pdf || deck ? [{ id: "original-page", label: PHONE ? (deck ? "Original slide" : "Original page") : originalShown ? (deck ? "Close original slide" : "Close original page") : deck ? "Original slide beside the text" : "Original page beside the text", paletteOnly: !PHONE, run: () => p.onShowSide("original") }] : []),
        ...(readingFor ? [{ id: "reading-for", label: "Show prequestions", paletteOnly: true, run: askPreq }] : []),
        { id: "archive", label: doc.archived_at ? "Restore" : "Archive", hint: label(keys.archive), danger: !doc.archived_at, divider: true, run: () => p.onArchive(doc) },
      ];
  p.actionsRef.current = closedBook ? [] : actions;
  // The phone has no Finder, no side panel and no sidebar to pin to yet.
  const menuActions = actions.filter((a) => !a.paletteOnly);
  const shownActions = PHONE ? phoneSourceActions(menuActions, !!doc?.url) : menuActions;

  if (error)
    return (
      <div className="reader">
        {/* The same block as Home's and the list's failure: what went wrong, Try again, and the way out. */}
        <div className="empty-state err" role="alert" ref={openingRef} tabIndex={-1}>
          <p>{error}</p>
          {!/no longer in your library/.test(error) && (
            <button className="pill-btn" onClick={() => (setError(null), setTries((n) => n + 1))}>
              Try again
            </button>
          )}
          {!PHONE && <p className="empty-out"><kbd>Esc</kbd> back to sources</p>}
        </div>
      </div>
    );
  if (!doc)
    return (
      <div className="reader">
        {/* Its title and author stand where they will be, from the row he clicked (Linear and Notion draw
            the page's head before its body), so the open is never an empty pane.
            Its own class: `.doc-head` means the source is read and its title can be worked.
            It takes focus as the text's scroller does, so focus given to the reader while it opens lands (F873). */}
        <div className="reader-pane">
        <div className="reader-scroll" ref={openingRef} tabIndex={-1} role={PHONE ? undefined : "region"} aria-label={PHONE ? undefined : p.known?.title ?? "Source"}>
          <div className="page">
            {p.known && (
              <header className="doc-opening">
                <h1 ref={titleRef}>{p.known.title}</h1>
                {p.known.author && <div className="chips"><span className="byline"><span className="by">{p.known.author}</span></span></div>}
              </header>
            )}
            {/* Shows only if opening takes a beat, so a quick open doesn't flash it. */}
            <p className="loading reader-loading"><Working label="Opening…" /></p>
          </div>
        </div>
        </div>
        {p.notesOpen && !PHONE && <SidePanelFrame />}
      </div>
    );

  const keyboardPassage = focus && !closedBook && focusSpan(focus);
  // A file on the Mac can't open on the phone; a web page opens in Safari.
  const source = PHONE && !doc.url ? null : originalLabel(doc);
  const published = pubDate(doc.published);
  const collected = (
    <Collected
      anns={anns}
      kind={collectedKind}
      ready={ready}
      rectOf={(id) => rangeOf(id)?.getBoundingClientRect()}
      onOpen={(intent) => {
        if (popup) closePopup();
        setCollectedKind(intent ?? null);
        if (sideBody.current && questionsShown) sideBody.current.scrollTop = 0;
        p.onShowSide("questions", true);
      }}
      fit={fit}
    />
  );
  const lower = (name: string) => name.trim().toLowerCase();
  // Not the skill it is in already: a course filed it, or he did, after the AI named one.
  const suggested = doc.skills.some((s) => lower(p.skills.find((k) => k.id === s)?.name ?? s) === lower(doc.suggested_skill?.name ?? "")) ? undefined : doc.suggested_skill;
  /** Accept or dismiss the skill enrich suggested, with Undo: `ore suggested-skill undo` takes back just
   *  what the accept filed (and a skill it made), and the suggestion returns either way. */
  const suggestion = async (action: "accept" | "dismiss", undoable = true) => {
    const id = doc.id;
    const was = doc.suggested_skill;
    if (!was) return;
    const takeBack = (record: object) => async () => {
      const m = await ore<Item>("suggested-skill", id, "undo", JSON.stringify(record));
      setDoc((cur) => cur && cur.id === id ? { ...cur, skills: m.skills, suggested_skill: m.suggested_skill } : cur);
      p.onSkillsChanged();
      p.onChanged();
    };
    try {
      if (action === "accept") {
        // Not a `change` (change.ts): what its toast says, and what its Undo takes back, come from the write.
        const r = await whileOut(ore<{ skill: Skill; created: boolean; item: Item; undo: object }>("suggested-skill", id, "accept"));
        setDoc((cur) => cur && cur.id === id ? { ...cur, skills: r.item.skills, suggested_skill: undefined } : cur);
        p.onSkillsChanged();
        if (undoable) p.notify(r.created ? `Created skill ${r.skill.name}` : `Filed under ${r.skill.name}`, "info", takeBack(r.undo), () => suggestion("accept", false));
      } else {
        await whileOut(ore("suggested-skill", id, "dismiss"));
        setDoc((cur) => cur && cur.id === id ? { ...cur, suggested_skill: undefined } : cur);
        if (undoable) p.notify(`Dismissed suggested skill ${was.name}`, "info", takeBack({ suggestion: was }), () => suggestion("dismiss", false));
      }
      p.onChanged();
    } catch (e) {
      // A redo's failure goes back to the history, which says so; a first try says it here.
      if (!undoable) throw e;
      p.notify(errorText(e), "error");
    }
  };
  /** Opens a video's transcript that is folded away, for `node` when it is inside it, or for `query` when its words
   *  are in it (Codex UX sweep 10): not saved as his choice, and not scrolled to the spoken word, so where he was
   *  taken stays in sight. True when it had to open. */
  function showTranscriptFor(node: Node | null, query?: string): boolean {
    const box = boxRef.current;
    if (!box || !box.hidden) return false;
    if (node && !box.contains(node)) return false;
    // Search matches the words apart (F443): each of them is in the transcript.
    const text = (box.textContent ?? "").toLowerCase();
    if (!node && !(query?.trim() && query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => text.includes(w)))) return false;
    // Once: the resize comes within a frame of the transcript showing, and a later one (the window, a picture) keeps his place.
    unfolded.current = true;
    requestAnimationFrame(() => requestAnimationFrame(() => void (unfolded.current = false)));
    foldCard({ open: true, transcript: true }, false);
    return true;
  }
  /** Folds the whole card or its transcript, kept for this source. Folding the card pauses the video;
   *  opening the transcript brings the spoken word back into it. */
  const foldCard = (next: typeof vc, his = true) => {
    setVc(next);
    if (!his) return;
    try {
      localStorage.setItem(`ore.videoCard.${p.id}`, JSON.stringify(next));
    } catch {}
    if (!next.open && player.playing) player.toggle();
    if (next.open && next.transcript && words) requestAnimationFrame(follow);
  };
  const videoCard: VideoCard | undefined = cardMode
    ? {
        box: boxRef,
        onScroll,
        open: vc.open,
        transcript: vc.transcript,
        head: (
          <div className="vc-head" data-noindex>
            <div className="vc-bar">
              <Hint text={vc.open ? "Fold the video away" : "Show the video"}>
                <button className="vc-fold" aria-expanded={vc.open} onClick={() => foldCard({ ...vc, open: !vc.open })}>
                  {vc.open ? <CaretDown size={13} weight="bold" aria-hidden="true" /> : <CaretRight size={13} weight="bold" aria-hidden="true" />}
                  Video
                </button>
              </Hint>
              {vc.open && (
                <Hint text={vc.transcript ? "Hide the transcript" : "Show the transcript as it plays"}>
                  <button className="vc-toggle" aria-pressed={vc.transcript} onClick={() => foldCard({ ...vc, transcript: !vc.transcript })}>
                    <Subtitles size={15} aria-hidden="true" />
                    Transcript
                  </button>
                </Hint>
              )}
            </div>
            {/* Folded by CSS, not unmounted, so the player keeps its place in the video. */}
            <VideoPlayer
              player={driven}
              ticks={ticks}
              sections={talkParts} menu={momentMenu} onHighlight={words ? () => highlightSaid() : undefined}
              title={doc.title}
              onFinish={() => p.setFinishing(true)}
              // Open on YouTube goes to the video, not the page that plays it (a course's lesson; Codex UX sweep 10).
              onOpen={() => void (playerLink(doc) ? openUrl(playerLink(doc)!) : openOriginal(doc)).catch((e) => p.notify(errorText(e), "error"))}
            />
          </div>
        ),
        foot: away && vc.open && vc.transcript ? (
          <div className="vc-foot" data-noindex>
            <BackToCurrent dir={away} onClick={follow} />
          </div>
        ) : undefined,
      }
    : undefined;

  const phoneNoteFind = PHONE && find.note;
  const findBar = find.open && !closedBook && (
    <FindBar
      // Text read in order: the source and, when it is open, the note. Collected has its own filter, and the
      // Original tab is a picture of the page (D219).
      roots={() => [...(find.note ? [] : [pageRef.current]), notesShown ? sideBody.current : null]}
      scope={find.note ? "note" : notesShown ? "source and note" : "source"}
      within={readerRef.current}
      query={find.query}
      near={find.near}
      late={!!find.note && p.jumpTo === `note:${find.query}`}
      onQuery={(query) => setFind((f) => ({ ...f, query, near: undefined }))}
      focus={find.focus}
      onClose={closeFind}
      onJump={() => {
        if (words) following.current = false;
        dropEarlyLink();
        // A search result's own words, not a Find he typed here.
        if (!findMarked.current) markPlace(hasPlace() && !!find.query && !!p.jumpTo?.startsWith(`find:${find.query}`));
        findMarked.current = true;
      }}
    />
  );

  return (
    <div className={`reader${closedBook ? " quizzing" : ""}${PHONE && panelShown ? " noting" : ""}${barsHidden && !find.open ? " bars-hidden" : ""}`} ref={readerRef}>
      {/* On the phone the page slid away is out of reach of VoiceOver and Tab, as a pushed screen's is. */}
      <div className={`reader-pane${hidden ? " hidden-src" : ""}`} inert={PHONE && panelShown}>
      {/* Learn this's Read now (D97): back to the passage he left, as Books offers after following a link. ⌘[ too. */}
      {p.back && !closedBook && (
        <Hint text="Back to the passage you left" keys="nav-back" side="top">
          <button className="back-current side-quest-back" onClick={p.back.go}>
            <ArrowLeft size={13} aria-hidden="true" />
            Back to <b>{p.back.title}</b>
          </button>
        </Hint>
      )}
      {!closedBook && (
        <div className={`reader-tools${PHONE || panelShown ? "" : " by-toggle"}`} ref={setTools}>
          {listen && (
            <div className="listen-bar" role="group" aria-label="Listening">
              <Hint text={listen.playing ? "Pause" : "Play"} keys="play">
                {/* Reading aloud is running: the lamp (D263), its ring following each word as it is spoken. */}
                <button className={`ctl${listen.playing ? " lamp" : ""}`} aria-label={listen.playing ? "Pause" : "Play"} onClick={togglePause}>
                  {listen.playing && <LampRing level={() => 0.35 + 0.65 * glow("listen")} />}
                  {listen.playing ? <Pause size={15} weight="fill" /> : <Play size={15} weight="fill" />}
                </button>
              </Hint>
              <Hint text="Highlight what was just said" keys="highlight">
                <button className="ctl" aria-label="Highlight what was just said" onClick={() => highlightSaid()}>
                  <Highlighter size={15} aria-hidden="true" />
                </button>
              </Hint>
              <Speed rate={listen.rate} onRate={setListenRate} />
              <Hint text="Stop listening" keys="listen">
                <button className="ctl" aria-label="Stop listening" onClick={stopListening}>
                  <X size={14} />
                </button>
              </Hint>
            </div>
          )}
          {/* A Feed post isn't saved until he keeps something from it; this says so, where Finish sits. */}
          {doc?.preview && (
            <>
              <Hint text="Not in your library yet. A highlight, a note or Keep as source keeps it; leave with none and it’s gone.">
                <span className="unsaved">Not saved</span>
              </Hint>
              {/* The iPhone's bar has room for one word beside "Not saved"; a narrow Mac window has room for none
                  (the bar ran under the top bar's radio), and its ⋯ keeps the post there. */}
              <button className={`pill-btn small${PHONE ? "" : " keep-post"}`} aria-label="Keep as source" onClick={keepPost}>{PHONE ? "Keep" : "Keep as source"}</button>
            </>
          )}
          {/* What he has collected sits in the toolbar (Reeder's article tools), never over the text he reads. */}
          {readingFor && !PHONE && <ReadingFor qs={doc.prequestions} onOpen={askPreq} />}
          {!PHONE && collected}
          {/* Not on the phone: its note is a page of its own, the source already out of sight. */}
          {!PHONE && (
            <Hint text={hideSource ? "Show the source" : "Hide the source while you write"} keys="hide-source">
              <button className={`width-toggle${hideSource ? " on" : ""}`} aria-label={hideSource ? "Show the source" : "Hide the source"} aria-pressed={hideSource} onClick={toggleHide} ref={eyeRef}>
                {hideSource ? <EyeSlash size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </Hint>
          )}
          {!PHONE && canFinish && (
            <Hint text="Quiz yourself, then finish" keys="finish-source">
              <button className="note-toggle" onClick={() => p.setFinishing(true)}>
                Finish
              </button>
            </Hint>
          )}
          {PHONE && <ReadingLooks />}
          <MoreButton className="width-toggle" label="Source actions" actions={shownActions} />
        </div>
      )}
      {/* The right side panel's toggle, mirroring the sidebar's at the window's top right (Notion, Arc).
          Its dot says a source note waits behind it. */}
      {!PHONE && !closedBook && (
        <Hint text={panelShown ? "Hide side panel" : "Show side panel"} keys="side-panel">
          <button
            className={`panel-toggle${!panelShown && notes.text?.trim() ? " has" : ""}`}
            aria-label={panelShown ? "Hide side panel" : "Show side panel"}
            aria-expanded={panelShown}
            onClick={p.onToggleSide}
          >
            <SidebarRight size={16} aria-hidden="true" />
          </button>
        </Hint>
      )}
      {!phoneNoteFind && findBar}
      {barShown && (
        <div ref={touchBar} className="touch-highlight" role="group" aria-label="Highlight as">
          {INTENTS.map((i) => {
            const Glyph = ICON[i];
            return (
              <button key={i} className={i} onPointerDown={(e) => {
                  e.preventDefault();
                  highlightSelection(i);
                }}>
                <Glyph size={18} weight="fill" aria-hidden="true" /> {LABEL[i]}
              </button>
            );
          })}
        </div>
      )}
      <HideVeil hidden={hidden} eye={eyeRef} />
      {/* Only the words hide (F118): the toolbar above them, with Show the source, stays in reach of VoiceOver. */}
      <div className="reader-scroll" ref={scrollRef} data-whole={ready || undefined} tabIndex={-1} role={PHONE ? undefined : "region"} aria-label={PHONE ? undefined : doc.title} aria-hidden={hidden || undefined} onScroll={onScroll} onTouchMove={PHONE ? () => (lastTouch.current = performance.now()) : undefined}>
        {/* The live region is in place before the first key moves the passage box. */}
        {!PHONE && <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {announcedPassage}
        </div>}
        <WithMenu actions={textMenu} native={menuNative} hold>
        <div className={`page${asTranscript ? " video" : ""}${cardMode ? " vcard" : ""}${video && player.started ? " listening" : ""}`} ref={pageRef} onMouseDown={onMouseDown} onMouseUp={onMouseUp} onClick={onClick} onMouseMove={onMouseMove} {...(PHONE ? { onTouchStart, onTouchMove, onTouchEnd } : {})} onMouseLeave={() => !matchMedia("(hover: none)").matches && setTip(null)}>
          <header className="doc-head">
            {/* A book's cover or a PDF's first page at the top (D77): the picture is the source. A page's
                og:image or site logo only repeats what the title says, and a video's picture is its player. */}
            {doc.thumbnail && (doc.type === "pdf" || doc.type === "epub" || (!doc.transcript && !!doc.owed?.length)) && <Thumb item={doc} className="doc-thumb" />}
            {doc.course && p.lessons && p.lessons.length > 1 && <CourseLine id={doc.id} course={doc.course} lessons={p.lessons} onOpen={p.onOpenLesson} onUpdate={p.onUpdateCourse} />}
            {renaming ? (
              <TitleField className="title-edit" value={doc.title} onSave={(t) => sourceList.retitle(doc.id, doc.title, t)} onClose={(byKey) => closeHead(setRenaming, byKey)} />
            ) : (
              <WithMenu actions={PHONE ? [] : shownActions}>
                {/* One click renames it in place, as the skill page's name does (Notion's page title);
                    a drag across it still selects the words to copy. */}
                <h1
                  // By its own first letter, as each block of the text is: an Arabic or Hebrew title reads from the right.
                  dir="auto"
                  ref={titleRef}
                  className={PHONE ? (wholeTitle ? "whole" : undefined) : "renamable"}
                  // On the phone a long title stops at four lines; a tap shows the rest, and another folds it.
                  onClick={() => (PHONE ? setWholeTitle((v) => !v) : getSelection()?.isCollapsed !== false && setRenaming(true))}
                >
                  {doc.title}
                </h1>
              </WithMenu>
            )}
            {(doc.author || authoring || published || doc.skills.length > 0 || suggested || source || !PHONE) && (
              <div className="chips">
                {/* Who, when and its skills wrap as one group, so the original link after them starts flush when it drops to a line of its own. */}
                <span className="byline">
                  {(!PHONE || doc.author || authoring || published) && <span className="who">
                  {authoring ? (
                    <TitleField className="author-edit" label="Author" placeholder="Author" value={doc.author ?? ""} fit onSave={(a) => reauthor(doc.id, doc.author, a.replace(/\s+/g, " ").trim() || undefined)} onClose={(byKey) => closeHead(setAuthoring, byKey)} />
                  ) : (
                    doc.author ?
                    (PHONE ? (
                      <span className="by">{doc.author}</span>
                    ) : (
                      <Hint text={<EditAuthor name={doc.author} of={authorRef} />}>
                        <button className="by" ref={authorRef} onClick={() => setAuthoring(true)}>
                          {doc.author}
                        </button>
                      </Hint>
                    )) : (
                      // None found on import (D210): a faint empty field where the name goes, one click fills it (Notion's empty property).
                      !PHONE && (
                        <Hint text="Add author">
                          <button className="by-add" ref={authorRef} onClick={() => setAuthoring(true)}>
                            Author
                          </button>
                        </Hint>
                      )
                    )
                  )}
                  {published && <span className="when">{published}</span>}
                  </span>}
                  {PHONE ? (
                    doc.skills.map((s) => <SkillChip key={s} pill skill={p.skills.find((k) => k.id === s) ?? { id: s, name: s }} />)
                  ) : suggested && !doc.skills.length ? null : (
                    // In no skill, a suggested one stands in the skill's place by itself: the faint "Skill" beside it read as empty and filled at once. Dismissed, the blank is back.
                    <SkillPicker skills={p.skills} value={doc.skills} title={doc.title} onChange={(next, _, k) => void fileUnder(next, k)} onCreate={createSkill} blank="Skill">
                      {doc.skills.length > 0 &&
                        doc.skills.map((s) => <SkillChip key={s} pill skill={p.skills.find((k) => k.id === s) ?? { id: s, name: s }} />)}
                    </SkillPicker>
                  )}
                  {suggested && (
                    <span className="chip suggested">
                      <Hint text={`Suggested skill${suggested.hook ? `: ${suggested.hook}` : ""}. Click to file this source under it.`}>
                        <button onClick={() => void suggestion("accept")}>+ {suggested.name}</button>
                      </Hint>
                      <Hint text="Dismiss">
                        <button className="x" aria-label={`Dismiss suggested skill ${suggested.name}`} onClick={() => void suggestion("dismiss")}>
                          ×
                        </button>
                      </Hint>
                    </span>
                  )}
                </span>
                {/* Where it's from, last on the byline (D210): one click opens the original. */}
                {source && (
                  <Hint text={doc.url ? "Open the original page" : "Open the original file"} keys="original">
                    <button className="source" onClick={() => void openOriginal(doc).catch((e) => p.notify(errorText(e), "error"))}>
                      {source} ↗
                    </button>
                  </Hint>
                )}
              </div>
            )}
          </header>
          {video && !cardMode && (
            <div className="player-pin" ref={playerRef}>
              <VideoPlayer
                player={driven}
                audio={!!audio}
                book={!!audio?.book}
                owed={!!doc.owed?.length}
                ticks={ticks}
                sections={talkParts} menu={momentMenu} onHighlight={words ? () => highlightSaid() : undefined}
                title={doc.title}
                onFinish={() => p.setFinishing(true)}
                onOpen={() => void openOriginal(doc).catch((e) => p.notify(errorText(e), "error"))}
              />
              {away === "up" && <BackToCurrent dir="up" onClick={follow} />}
            </div>
          )}
          {/* The phone can't write prequestions (AI runs on the Mac): it shows the ones the Mac wrote. */}
          {/* No text, nothing to ask before reading it. */}
          {!doc.preview && <TablesLine key={doc.id} doc={doc} onRead={tablesRead} />}
          {doc.page_text && !PHONE && (
            <div className="page-text">
              {addingPage ? (
                <Working label="Adding the page’s text…" />
              ) : (
                <Hint text="Adds the episode page’s own text below the transcript">
                  <button className="page-text-btn" onClick={() => void addPageText()}>
                    Add the page’s text
                  </button>
                </Hint>
              )}
            </div>
          )}
          {/* A chat he had elsewhere (D339): he has read it, so nothing is asked before it. Its first step
              is what he remembers of it, closed-book, before he carries it on. */}
          {doc.chat && !PHONE && doc.status !== "done" && !p.finishing && (
            <section className="preq">
              <div className="preq-head failed">
                What do you remember from this chat?
                <Hint text="Recall it from memory, then finish" keys="finish-source">
                  <button className="preq-retry" onClick={() => p.setFinishing(true)}>
                    Recall
                  </button>
                </Hint>
              </div>
            </section>
          )}
          {/* For a chat only when its questions couldn't be written, which this block says and offers again: the finish asks them. */}
          {!(doc.chat && !PHONE && !(gaveUp && !doc.prequestions?.length)) && !doc.preview && (!PHONE || !!doc.prequestions?.length) && (!!doc.body.trim() || !!doc.prequestions?.length) && <Prequestions key={doc.prequestions?.length ?? 0} doc={doc} waiting={waiting || retrying} onRetry={gaveUp && !retrying ? () => void retryEnrich() : undefined} notify={p.notify} ask={preqAsk} onKept={(i, text) => setDoc((cur) => cur && { ...cur, prequestions: cur.prequestions?.map((q, j) => (j === i ? { ...q, before: text || undefined } : q)) })} />}
          {away === "up" && !video && (
            <div className="follow-up">
              <BackToCurrent dir="up" onClick={follow} />
            </div>
          )}
          <TableCtx.Provider value={tables}>
            <Body key={doc.id} place={savedPlace} onPlaced={onPlaced} onDrawn={onDrawn} markdown={shownBody ?? ""} video={asTranscript} dir={doc.dir} cells={/\.ipynb$/i.test(doc.source_file ?? "")} pages={!!pdf || !!deck} book={doc.type === "epub"} onReady={onReady} card={videoCard} />
          </TableCtx.Provider>
          {!doc.body.trim() && (
            <p className="doc-empty">
              {doc.owed?.length ? (doc.owed_error
                ? `Couldn’t get the transcript: ${doc.owed_error}${!doc.reimport ? "" : PHONE ? " On your Mac, choose ⋯ → Reimport." : " Reimport tries again."}`
                : filling ? <FillingLine filling={filling} /> : doc.type === "youtube" ? "The transcript comes in when Ore is open on your Mac. Watch it above meanwhile." : PHONE && doc.fills_here === false ? "The transcript comes in when Ore is open on your Mac. This iPhone can’t hear speech." : "This episode’s transcript is on its way: its audio is downloaded, then heard.") : video ? "This video has no transcript, so there’s no text to highlight. Watch it above and write what you took from it in the source note." : `No text was saved for this source.${doc.url ? " Open the original from ⋯ to read it." : " Archive it from ⋯ and add the text again."}`}
            </p>
          )}
          {PHONE && ready && canFinish && !closedBook && (
            <div className="phone-finish">
              <button onClick={() => p.setFinishing(true)}>Finish</button>
            </div>
          )}
          <div className="page-room" />
          {/* Back after a break (D408): where he stopped, asked at the foot of the text. */}
          {comebackShown && (
            <Comeback
              item={p.id}
              to={comeback.to}
              onClose={endComeback}
            />
          )}
          {/* Back to where you were: in the scrolling text, so a wheel or a finger on it still scrolls the page. */}
      {chipShown && (
          <div className="follow-down for-way-back">
        <Hint text="Go back" keys="nav-back" side="top">
          <button className="back-current way-back" onClick={goBack}>
            {backTo === "up" ? <CaretUp size={12} aria-hidden="true" /> : <CaretDown size={12} aria-hidden="true" />}
            Back to where you were
          </button>
        </Hint>
          </div>
      )}
          {away === "down" && !cardMode && (
            <div className="follow-down">
              <BackToCurrent dir="down" onClick={follow} />
            </div>
          )}
          {/* The margin's marks wait for the whole text: on the page while a long book was drawn, they made the drawing a sixth slower. */}
          {ready && <Marks marks={marks} />}
          {ready && popup && !hidden && docEl.current && ranges.current.has(popup.id) && (() => {
            const a = anns.find((x) => sameId(x.id, popup.id));
            if (!a || a.point || popup.id.startsWith("pending-")) return null;
            const id = popup.id;
            return (
              <Grab
                range={rangeOf(id)!}
                intent={a.intent}
                root={docEl.current}
                onDragging={setDragging}
                onChange={(r) => {
                  ranges.current.set(id, r);
                  setRepaint((n) => n + 1);
                }}
                onDrop={(r, was) => void dropEdge(id, r, was)}
                band={band}
              />
            );
          })()}
          {keyboardPassage && <FocusBox from={keyboardPassage[0]} to={keyboardPassage[1]} />}
          {spots && !closedBook && (
            <Margin
              chapters={spots}
              recalled={recalled}
              handle={margin}
              onChapter={openChapter}
            />
          )}
          {popup && (
            <div
              className={`popup${popup.wide ? " wide" : ""}${inMargin ? " in-margin" : ""}`}
              ref={popupRef}
              role="dialog"
              aria-label="Highlight"
              style={{ top: popup.top, left: popup.left, transform: popup.below ? "translateX(-50%)" : "translate(-50%, -100%)", visibility: dragging ? "hidden" : undefined, "--pointer": inMargin ? `${popup.pointer}px` : undefined } as CSSProperties}
            >
              <div className="intents">
                {INTENTS.filter((i) => i !== "keep").map((i) => {
                  const Glyph = ICON[i];
                  const checked = !!selected && hasMark(selected, i);
                  return (
                    <Hint key={i} text={MEANS[i]} keys={i} side="top">
                      <button
                        aria-pressed={checked}
                        className={`intent ${i}${checked ? " on" : ""}`}
                        onClick={() => toggleMark(popup.id, i)}
                      >
                        <Glyph size={14} aria-hidden="true" />
                        {LABEL[i]}
                        <Check size={12} className="mark-tick" aria-hidden="true" />
                      </button>
                    </Hint>
                  );
                })}
              </div>
              <div className="highlight-fields">
                {fields.map((field) => (
                  <label key={field}>
                    {fields.length > 1 && <span>{FIELD_NAME[field]}</span>}
                    <Grow
                      ref={field === "keep" ? noteRef : undefined}
                      className="field"
                      aria-label={FIELD_NAME[field]}
                      data-field={field}
                      value={showBullets(popup.words[field])}
                      onChange={(e) => {
                        const note = fromBullets(e.target.value);
                        setPopup((cur) => cur && { ...cur, words: { ...cur.words, [field]: note } });
                        // iOS can suspend the app before it saves. Keep each draft separately.
                        const id = idOf(popup.id);
                        if (!id.startsWith("pending-")) unsavedNotes.set(draftKey(id, field), { note, was: popup.was[field] });
                      }}
                      onKeyDown={(e) => {
                        // The input method owns this key, including WebKit's final Return after compositionend.
                        if (e.nativeEvent.isComposing || e.keyCode === 229) return e.stopPropagation();
                        if (numbered(e.nativeEvent)) e.preventDefault();
                        else if (e.key === " " && !e.metaKey && !e.altKey && !e.ctrlKey && bulletOnSpace(e.currentTarget)) e.preventDefault();
                        else if (e.key === "Enter" && e.shiftKey && !e.metaKey && !e.altKey && !e.ctrlKey && breakList(e.currentTarget)) e.preventDefault();
                      }}
                      placeholder={PLACEHOLDER[field === "keep" && selected && hasMark(selected, "card") ? "card" : field]}
                    />
                  </label>
                ))}
              </div>
              {/* The iPhone has no right-click: its tools stay in the popup, under the note. */}
              {PHONE && (
                <div className="popup-tools">
                  <Hint text="Copy with source" keys="copy" side="right">
                    <button tabIndex={-1} className="intent icon" aria-label="Copy with source" onClick={() => copyHighlight(popup.id)}>
                      <Copy size={14} aria-hidden="true" />
                    </button>
                  </Hint>
                  {canCut && (
                    <Hint text={inHeading ? "Remove this section from the text" : "Remove this from the text"} keys="cut-text" side="right">
                      <button tabIndex={-1} className="intent icon" aria-label={inHeading ? "Remove section" : "Remove text"} onClick={() => void cutOut()}>
                        <Eraser size={14} aria-hidden="true" />
                      </button>
                    </Hint>
                  )}
                  <Hint text="Remove highlight" keys="remove" side="right">
                    {written(selected ?? undefined, popup) && sure === popup.id ? (
                      <button tabIndex={-1} className="intent remove sure" onClick={() => void remove()}>Remove it and its note</button>
                    ) : (
                      <button tabIndex={-1} className="intent remove" aria-label="Remove highlight" onClick={() => (written(selected ?? undefined, popup) ? setSure(popup.id) : void remove())}>
                        <Trash size={13} aria-hidden="true" />
                      </button>
                    )}
                  </Hint>
                  {spokenAt(popup.id) !== null && (
                    <Hint text="Play from here" side="right">
                      <button tabIndex={-1} className="intent icon extra" aria-label="Play from here" onClick={() => startHere()}>
                        <Play size={14} aria-hidden="true" />
                      </button>
                    </Hint>
                  )}
                </div>
              )}
            </div>
          )}
          {lookup && doc && (
            <Explain
              key={lookup.word + (lookup.start ?? "")}
              ref={lookupRef}
              word={lookup.word}
              item={p.id}
              start={lookup.start}
              dict={lookup.text}
              again={lookup.again}
              top={lookup.top}
              left={lookup.left}
              below={lookup.below}
              skills={p.skills}
              sourceSkills={doc.skills}
              onCreateSkill={createSkill}
              onEarlier={(at) => {
                const quote = doc.body.slice(at, at + lookup.word.length);
                closeLookUp();
                jumpToQuote({ quote, start: at });
              }}
              onMakeCard={() => void makeCard()}
              onAsk={askOn}
              onLearning={() => {
                // The source list is taller than the explanation: below the term unless there's room above.
                const at = placeFor(lookup.range, 460);
                if (at) setLookup((cur) => cur && { ...cur, ...at });
              }}
              onAdd={(urls, skills, question, now) => p.onLearnAdd?.(urls, skills, question, now, { id: p.id, title: doc.title })}
              onClose={closeLookUp}
            />
          )}
        </div>
        </WithMenu>
      </div>
      {/* After the text, so Tab reaches the outline once the source's own head is behind him. */}
      {!closedBook && !asTranscript && !PHONE && <Position menu={sectionActions} scroll={scrollRef} doc={docEl.current} ready={ready} onJump={() => (dropEarlyLink(), markPlace())} early={{ doc: drawing.current, text: shownBody ?? "", tick: drawnTick }} />}
      {tip && !popup && (
        // A preview stays on screen at a phone's width too. A highlight note's is at most six lines
        // (styles.css), above the pointer when there is no room below; a footnote's is whole, below its
        // mark. Never over an open popup.
        <div
          className={tip.id.startsWith("fn:") ? "tip note" : "tip"}
          style={{
            left: Math.max(12, Math.min(tip.x + 12, innerWidth - Math.min(tip.id.startsWith("fn:") ? 360 : 320, innerWidth - 24) - 12)),
            ...(tip.id.startsWith("fn:") || tip.y + 18 + TIP_HEIGHT <= innerHeight ? { top: tip.y + 18 } : { bottom: innerHeight - tip.y + 10 }),
          }}
        >
          {tip.text}
        </div>
      )}
      {PHONE && !closedBook && !find.open && (
        <div className="phone-tools" role="group" aria-label="Reading tools" inert={barsHidden || !!touchSel}>
          {!asTranscript && <ReadingSections menu={sectionActions} was={Number(load(`ore.pos.${p.id}`)) || 0} scroll={scrollRef} doc={docEl.current} ready={ready} onJump={() => (dropEarlyLink(), markPlace())} early={{ doc: drawing.current, text: shownBody ?? "", tick: drawnTick }} />}
          {collected}
          <button className={`phone-note-tool${notes.text?.trim() ? " has" : ""}`} onClick={() => p.onShowSide("note")}>
            <NotePencil size={16} aria-hidden="true" />Note
          </button>
          {readingFor && <PhoneReadingFor qs={doc.prequestions} onOpen={askPreq} />}
          <button aria-label="Find in source" onClick={openFind}>
            <MagnifyingGlass size={16} aria-hidden="true" />Find
          </button>
        </div>
      )}
      </div>
      {/* On the phone the recall's panel covers the whole source: only a scrap of this showed beside it. */}
      {closedBook && hidden && !PHONE && (
        <div className="hidden-chip">
          <EyeSlash size={15} aria-hidden="true" />
          Source hidden while you answer
        </div>
      )}
      {/* On the phone the note stays beside the source, a swipe away, so each keeps its place. */}
      {(panelShown || (PHONE && !closedBook)) && (
        <SidePanel
          away={PHONE && !panelShown}
          tab={sideTab}
          onTab={(t) => p.onShowSide(t, true)}
          onFold={PHONE ? undefined : p.onCloseSide}
          original={!!pdf || !!deck}
          tool={questionsShown && !PHONE && <SearchButton label="Filter collected" button={sideFilterButton} pressed={sideFilterShown} onClick={() => (sideFilterShown ? (setSideFilter(""), setSideFiltering(false)) : setSideFiltering(true))} />}
          bar={
            phoneNoteFind && notesShown ? findBar : questionsShown && !PHONE && sideFilterShown && (
              <SearchField
                className="side-filter"
                label="Filter collected"
                value={sideFilter}
                onChange={setSideFilter}
                open={sideFiltering}
                setOpen={setSideFiltering}
                onKeys={(e) => {
                  // ↓ or ↵ moves into the rows, as a skill page's search does (D203).
                  if (e.key !== "ArrowDown" && e.key !== "Enter") return;
                  e.preventDefault();
                  sideBody.current?.querySelector<HTMLElement>(COLLECTED_ROW)?.focus();
                }}
              />
            )
          }
          bodyRef={sideBody} onBodyMouseDown={sideTab === "note" ? clickBelow(notesField) : undefined}>
          {originalShown && pdf ? (
            <Suspense fallback={null}>
              <Original key={pdf} file={pdf} page={page} pageInView={pageInView} lit={lit} />
            </Suspense>
          ) : originalShown && deck ? (
            <Suspense fallback={null}>
              <Slides file={deck} slide={page} canOpen={!PHONE || !!doc.url} />
            </Suspense>
          ) : notesShown || (PHONE && !questionsShown) ? (
            <SourceNoteBody
              id={p.id}
              notes={notes}
              editorRef={notesField}
              scroller={sideBody}
              targets={p.targets}
              onOpen={p.onOpenLink}
              tail={
                <>
                {/* The pointer's and the finger's way to end a chapter's recall (D115), as ⌘↵ and Esc do (Codex UX sweep 7):
                    Done records it and asks for feedback; Back to the source keeps what he wrote and records nothing. */}
                {block && (
                  <div className="block-end">
                    <Hint text="Done" keys="finish">
                      <button className="pill-btn small" onClick={() => void endBlock(true)}>Done</button>
                    </Hint>
                    <Hint text={<>Back to the source <kbd>Esc</kbd></>}>
                      <button className="quiz-ghost" onClick={() => (void endBlock(false), PHONE && p.onCloseSide())}>Back to the source</button>
                    </Hint>
                  </div>
                )}
                {chapterFb && (
                  <div ref={fbBox} className="chapter-fb" data-asked={!chapterFb.quiet || undefined} role="status">
                    <div className="quiz-kicker">
                      {chapterFb.title}
                      <Hint text="Dismiss">
                        <button aria-label="Dismiss the feedback" onClick={dismissFb}>
                          <X size={12} aria-hidden="true" />
                        </button>
                      </Hint>
                    </div>
                    {!chapterFb.feedback && !chapterFb.error && (PHONE ? (
                      <p className="quiet">Your recall is saved. Feedback comes when you open this on your Mac.</p>
                    ) : (
                      <p className="loading">
                        <Working label="Reading your recall against the chapter…" />
                      </p>
                    ))}
                    {chapterFb.error && (
                      <p className="err">
                        Feedback failed: {chapterFb.error}
                        <button className="retry" onClick={() => void feedbackFor(chapterFb.n, chapterFb.title, chapterFb.at!)}>
                          Retry
                        </button>
                      </p>
                    )}
                    {chapterFb.feedback && (
                      <>
                        <p><ExerciseText text={chapterFb.feedback.feedback} inline /></p>
                        {chapterFb.feedback.missed.length > 0 && (
                          <ul>
                            {chapterFb.feedback.missed.map((m, i) => (
                              <li key={i}><ExerciseText text={m} inline /></li>
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                  </div>
                )}
                </>
              }
            />
          ) : (
            <>
              {/* The phone's page names itself, as Sources and Settings do (F451); the Mac's panel has its tab. */}
              {PHONE && <h1 className="phone-side-title">Collected</h1>}
              <CollectedPanel
                anns={anns}
                body={doc.body}
                kind={collectedKind}
                onKind={setCollectedKind}
                fit={fit}
                timeOf={timeOf}
                adding={adding}
                onAdding={(on) => (on ? cardHere() : (setAdding(null), keyDrafts.delete(p.id)))}
                onEdit={setAdding}
                addAsk={addAsk}
                focusAdd={focusAdd}
                onAdd={(line) => void addPoint(line)}
                onJump={(id) => onSource(() => jumpToHighlight(id))}
                onAsk={ask.begin}
                actions={highlightActions}
                filter={sideFilter}
                questions={{
                  item: doc.id,
                  skills: doc.skills.map((s) => p.skills.find((k) => k.id === s) ?? { id: s, name: s }),
                  quote: sideQuote,
                  onClearQuote: () => setSideQuote(null),
                  onJumpQuote: (m) => onSource(() => jumpToQuote(m)),
                  onJumpHighlight: (id) => onSource(() => jumpToHighlight(id)),
                  quoteAction,
                  notify: p.notify,
                  ask,
                  marked: `${filed}|${annWrites}|${anns.filter((a) => hasMark(a, "question")).map((a) => a.id).join()}`,
                }}
              />
            </>
          )}
        </SidePanel>
      )}
      {p.finishing ? (
        <Finish
          doc={doc}
          skills={p.skills}
          // A chat he had elsewhere he was in to its end, however far he has scrolled it here; what he highlighted he read.
          reached={doc.chat ? undefined : finishedTo(doc, Math.max(Number(load(`ore.read.${p.id}`)), Number(load(`ore.stopped.${p.id}`))), anns.filter(visible))}
          blocked={p.blocked}
          setReveal={setReveal}
          keyPoint={passage ? { on: passageKey, toggle: keyPassage } : undefined}
          onCancel={(saved) => {
            p.setFinishing(false);
            // What this Finish saved, which the next one starts from.
            if (saved) setDoc((cur) => cur && cur.id === doc.id ? { ...cur, ...saved } : cur);
            // The iPhone's Finish leaves its quiz to the Mac (F738), which opens at the end he read to.
            sendPlaces();
            scrollRef.current?.focus({ preventScroll: true });
          }}
          onDone={p.onDone}
          onMarked={p.onFinishRecorded}
          nextLesson={nextUp && { title: nextUp.title, open: () => (p.onChanged(), p.onOpenLesson(nextUp.id)) }}
          notify={p.notify}
          notes={notes.text}
          flushNotes={notes.flush}
          onNotes={() => noteWritten(doc.id)}
          highlightsSaved={hl.allSaved}
        />
      ) : null}
      {zoom && (PHONE ? <FigureView key={zoom.img.dataset.src ?? zoom.img.src} img={zoom.img} from={zoom.from} stepped={zoom.stepped} onStep={zoom.max === undefined ? (by) => void stepFigure(zoom.img, by) : undefined} onClose={() => setZoom(null)} /> : <FigureZoom key={zoom.img.dataset.src ?? zoom.img.src} fig={zoom} onStep={zoom.max === undefined ? (by) => void stepFigure(zoom.img, by) : undefined} item={doc?.id ?? ""} notify={p.notify} onClose={() => setZoom(null)} />)}
    </div>
  );
}

/** Eleven Reader's pill: shown while he has scrolled away from the spoken text, pointing to it. */
/** A highlight type's mark in its Type submenu, in the type's own colour, as on the highlight popup. */
function Mark({ i }: { i: Intent }) {
  const Glyph = ICON[i];
  return <Glyph className={`menu-mark ${i}`} aria-hidden="true" />;
}

function BackToCurrent({ dir, onClick }: { dir: "up" | "down"; onClick: () => void }) {
  return (
    <button className={`back-current ${dir}`} onClick={onClick}>
      {dir === "up" ? <CaretUp size={12} aria-hidden="true" /> : <CaretDown size={12} aria-hidden="true" />}
      Back to current
    </button>
  );
}

/** D179: the prequestions stay in reach while he reads. A pretest pays off for the answers he finds while
 *  reading (St Hilaire & Carpenter 2020), and the block at the top of the source is out of sight a screen
 *  down. Hover or focus lists them with his guesses; a click goes to the block. Copied from Linear's hover
 *  previews: a glance without leaving where he is. */
function ReadingFor({ qs, onOpen }: { qs: NonNullable<Doc["prequestions"]>; onOpen: () => void }) {
  return (
    <HoverCard.Root openDelay={150} closeDelay={150}>
      <HoverCard.Trigger asChild>
        <button className="collected-chip reading-for" onClick={onOpen}>
          {readingFor(qs.length)}
        </button>
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content className="reading-for-card" side="bottom" align="end" sideOffset={6} collisionPadding={8} aria-label="What you’re reading for">
          <ol>
            {qs.map((q, i) => (
              <li key={i}>
                <ExerciseText text={q.q} inline />
                {q.before && <span>{q.before}</span>}
              </li>
            ))}
          </ol>
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

/** The phone keeps study within one tap of ⋯. Leave every other action in reach, including one a
 *  particular source adds, like a PDF's original page. Archive and Restore stay last, on their own. */
function phoneSourceActions(actions: MenuAction[], url: boolean): MenuAction[] {
  const quick: Record<string, string> = { finish: "Finish", "review-source": "Review", "card-here": "Key point", collected: "Collected" };
  const study: MenuAction[] = [], source: MenuAction[] = [], tools: MenuAction[] = [], archive: MenuAction[] = [];
  for (const action of actions) {
    const { id } = action;
    if (["reveal", "path", "pin"].includes(id) || (id === "original" && !url)) continue;
    if (id === "archive") {
      archive.push(action);
      continue;
    }
    const row = { ...action, divider: false };
    if (quick[id]) study.push({ ...row, sheetQuick: quick[id], icon: id === "collected" ? <Stack /> : row.icon });
    else if (["keep", "rename", "author", "toread", "skills", "importance"].includes(id)) source.push(row);
    else tools.push(row);
  }
  if (study[0]) study[0].sheetHeading = "Study";
  if (source[0]) source[0].sheetHeading = "Source";
  if (tools[0]) tools[0].sheetHeading = "Tools";
  return [...study, ...source, ...tools, ...archive];
}

/** D179 on the iPhone: Questions shows his guesses in a sheet. A tap returns to where he answers. */
function PhoneReadingFor({ qs, onOpen }: { qs: NonNullable<Doc["prequestions"]>; onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useSwipeDown(box, close, open);
  return (
    <>
      <button className="reading-for" aria-label={readingFor(qs.length)} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <Question size={16} aria-hidden="true" />Questions
      </button>
      {open && sheetLayer(
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && letDown(box.current, close)}>
          <Trap>
            <div ref={box} className="panel sheet reading-for-sheet" role="dialog" aria-modal="true" aria-label="What you’re reading for" tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
              <h2>Reading for</h2>
              <div className="pick-list">
                {qs.map((q, i) => (
                  <button key={i} className="pick-row" onClick={() => { close(); onOpen(); }}>
                    <span className="name">
                      <ExerciseText text={q.q} inline />
                      {q.before && <span>{q.before}</span>}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </Trap>
        </div>,
      )}
    </>
  );
}

/** Prequestion guesses typed but not yet stored, by source and question (a rewritten question is another key):
 *  quitting the app mid-line keeps them for when he comes back (for a day, `kept`); Enter or a click away stores one. */
const preqDrafts = kept<string>("ore.preq-drafts");

/** "What do you already know?" — short attempts before reading, stored and never scored (D18). Question rows; the one
 *  you are on opens an answer line, Enter stores it and opens the next unanswered one. */
function Prequestions({ doc, waiting, onRetry, notify, ask, onKept }: {
  doc: Doc; waiting: boolean; onRetry?: () => void; notify: Notify;
  /** Bumps when he asks for the block from the toolbar's Reading for chip or ⌘K (D179): it opens and comes into view. */
  ask: number;
  /** A guess he stored, so the Reading for chip shows it too. */
  onKept: (i: number, text: string) => void;
}) {
  const qs = doc.prequestions ?? [];
  const section = useRef<HTMLElement>(null);
  // Only an ask made while this block is up: a remount (the questions arrive, another source) is not one.
  const asked = useRef(ask);
  useEffect(() => {
    if (ask === asked.current) return;
    asked.current = ask;
    setOpen(true);
    section.current?.scrollIntoView({ block: "center" });
    section.current?.querySelector<HTMLElement>(".preq-head")?.focus({ preventScroll: true });
  }, [ask]);
  const draftKey = (i: number) => `${doc.id}\n${qs[i]?.q}`;
  const [vals, setVals] = useState(() => qs.map((q, i) => preqDrafts.get(draftKey(i)) ?? q.before ?? ""));
  const [saved, setSaved] = useState(() => qs.map((q) => q.before ?? ""));
  // One answer line open at a time (Perplexity "Related"): the rest stay visible as things to read for.
  // Coming back with a guess he hadn't stored opens its line again.
  const [at, setAt] = useState(() => {
    const left = qs.findIndex((_, i) => preqDrafts.get(draftKey(i)) !== undefined);
    return left >= 0 ? left : qs.findIndex((q) => !q.before);
  });
  const edit = (i: number, text: string) => {
    setVals((v) => v.map((x, j) => (j === i ? text : x)));
    if (text === (saved[i] ?? "")) preqDrafts.delete(draftKey(i));
    else preqDrafts.set(draftKey(i), text);
  };
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  // The answer line takes focus only when he opened it (click, or Enter on the one before), never on page load,
  // so the reader's single-key shortcuts keep working.
  const focusLine = useRef(false);
  // Open while they can still do their work: before he starts reading. Once he has highlighted or is reading,
  // the block folds to its one line so the text comes first; one click opens it again.
  const [open, setOpen] = useState(() => qs.some((_, i) => preqDrafts.get(draftKey(i)) !== undefined) || (qs.some((q) => !q.before) && doc.status !== "reading" && !doc.annotations?.length));
  // The row he just answered plays a short check-in, so the move from typing to answered reads as done.
  const [just, setJust] = useState(-1);
  /** What each line last sent to be stored: a blur and the click that caused it store a guess once. */
  const sent = useRef<string[]>([]);
  /** Enter, ? or Esc already settled the line: the blur their focus move causes stores nothing more. */
  const settled = useRef(false);
  // Every hook is above this line: a source that leaves Done (Move to To read) shows its questions again, and a
  // hook below an early return then ran for the first time and took the reader down (real-use round 5).
  if (!qs.length && !waiting && !onRetry) return null;
  // Once read, unanswered prequestions are moot (they work before reading); answered ones stay to compare.
  if (doc.status === "done" && !qs.some((q) => q.before)) return null;
  if (!qs.length && onRetry)
    return (
      <section className="preq">
        <div className="preq-head failed">
          What do you already know?
          {/* Added with no enrich on its way: nothing failed, they just aren't written yet. */}
          <span className="quiet">{doc.enrich_skipped ? "No prequestions yet" : "Couldn’t write prequestions"}</span>
          <button className="preq-retry" onClick={onRetry}>
            {doc.enrich_skipped ? "Write them" : "Try again"}
          </button>
        </div>
        {doc.enrich_error && <p className="preq-why">{errorText(doc.enrich_error)}</p>}
      </section>
    );

  // Saved at once so the row turns answered (check + his guess) the moment he moves on; rolled back if it fails.
  const keep = (i: number, text: string) => {
    const t = text.trim();
    if (t) preqDrafts.delete(draftKey(i));
    if (!t || t === saved[i] || t === sent.current[i]) return !!t;
    sent.current[i] = t;
    const was = saved[i] ?? "";
    setVals((v) => v.map((x, j) => (j === i ? t : x)));
    setSaved((v) => v.map((x, j) => (j === i ? t : x)));
    setJust(i);
    onKept(i, t);
    ore("prequestion", doc.id, String(i + 1), "--before", t).catch((e) => {
      onKept(i, was);
      sent.current[i] = was;
      setSaved((v) => v.map((x, j) => (j === i ? was : x)));
      preqDrafts.set(draftKey(i), t);
      notify(errorText(e), "error");
    });
    return true;
  };
  const nextQuestion = (i: number) => qs.findIndex((_, j) => j > i && !vals[j]);
  const store = (i: number, text: string) => {
    if (!keep(i, text)) return;
    settled.current = true;
    const next = nextQuestion(i);
    focusLine.current = next >= 0;
    setAt(next);
    if (next < 0) rows.current[i]?.focus();
  };
  const close = (i: number) => {
    settled.current = true;
    edit(i, saved[i] ?? "");
    setAt(-1);
    rows.current[i]?.focus();
  };

  return (
    <section className={PHONE ? "preq" : "preq preq-steps"} ref={section}>
      <button className="preq-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <CaretRight className={`caret${open ? " open" : ""}`} size={12} aria-hidden="true" />
        What do you already know?
        {waiting && <span className="quiet"><Working label="Writing prequestions…" slow="Usually under a minute." /></span>}
      </button>
      {open && qs.length > 0 && (
        <ol className="preq-body">
          {qs.map((q, i) => {
            const done = !!saved[i];
            // Leave the whole answer, including its actions, to store the guess (D211, F1010).
            const leave = () => {
              if (settled.current || !document.hasFocus()) return;
              settled.current = true;
              keep(i, vals[i] ?? "");
            };
            const field = at === i && (
              <Grow
                ref={(el) => {
                  if (el && focusLine.current) {
                    focusLine.current = false;
                    el.focus();
                  }
                }}
                className="field preq-input"
                value={vals[i] ?? ""}
                placeholder="Your best guess…"
                aria-label={spoken(q.q)}
                onChange={(e) => ((settled.current = false), edit(i, e.target.value))}
                onFocus={() => (settled.current = false)}
                onKeyDown={(e) => {
                  if (e.key === "?" && !vals[i]) {
                    e.preventDefault();
                    store(i, "no idea");
                  } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    store(i, vals[i] ?? "");
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    close(i);
                  }
                }}
              />
            );
            return (
              <li key={i} className={`preq-row${at === i ? " open" : ""}${done ? " done" : ""}${just === i ? " just" : ""}`}>
                <button
                  ref={(el) => {
                    rows.current[i] = el;
                  }}
                  className="preq-q"
                  aria-expanded={at === i}
                  onClick={(e) => {
                    if (at === i) return e.currentTarget.parentElement?.querySelector("textarea")?.focus();
                    // Moving to another question keeps the guess he typed here, like Enter does.
                    if (at >= 0) keep(at, vals[at] ?? "");
                    focusLine.current = true;
                    setAt(i);
                  }}
                >
                  {done ? <Check className="preq-icon" size={16} weight="bold" aria-label="Answered" /> : <AskIcon className="preq-icon" size={12} aria-hidden="true" />}
                  <span className="preq-text"><ExerciseText text={q.q} inline /></span>
                  {done && at !== i && <span className="preq-said">{saved[i]}</span>}
                </button>
                {field && (
                  <div className="preq-answer"
                    onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) leave(); }}
                    onKeyDown={(e) => {
                      if (e.key !== "Escape") return;
                      e.preventDefault();
                      e.stopPropagation();
                      close(i);
                    }}
                  >
                    {field}
                    <div className="preq-actions" onMouseDown={(e) => e.preventDefault()}>
                      {(!PHONE || !vals[i]) && <Hint text={<>Record “no idea” <kbd>?</kbd></>} off={!!vals[i]} through>
                        <button disabled={!!vals[i]} onClick={() => store(i, "no idea")}>
                          No idea {!PHONE && <kbd aria-hidden="true">?</kbd>}
                        </button>
                      </Hint>}
                      {!PHONE && <Hint text={<>Save <kbd>↵</kbd> New line <kbd>⇧↵</kbd></>} off={!vals[i]?.trim()} through>
                        <button disabled={!vals[i]?.trim()} onClick={() => store(i, vals[i] ?? "")}>
                          {nextQuestion(i) >= 0 ? "Save & next" : "Save"} <kbd aria-hidden="true">↵</kbd>
                        </button>
                      </Hint>}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** Where a lesson sits in its course (D79), above its title: the course's name opens its lessons to
 *  jump to one, and ‹ › go to the previous and next lesson. */
function CourseLine({ id, course, lessons, onOpen, onUpdate }: { onUpdate?: (url: string) => void; id: string; course: NonNullable<Item["course"]>; lessons: Item[]; onOpen: (id: string) => void }) {
  const at = lessons.findIndex((l) => l.id === id);
  if (at < 0) return null;
  const prev = lessons[at - 1];
  const next = lessons[at + 1];
  return (
    <div className="course-line">
      <DropdownMenu.Root modal={false}>
        <Hint text="Lessons in this course">
          <DropdownMenu.Trigger asChild>
            <button className="course-name">
              <span>{course.title}</span>
              <CaretDown size={10} weight="bold" aria-hidden="true" />
            </button>
          </DropdownMenu.Trigger>
        </Hint>
        <DropdownMenu.Portal>
          <DropdownMenu.Content ref={more} className="popover menu-list course-lessons" align="start" sideOffset={4} collisionPadding={8} onPointerDownOutside={closesOnly}>
            {lessons.map((l) => (
              <DropdownMenu.Item key={l.id} className={`menu-item${l.id === id ? " here" : ""}`} onSelect={() => l.id !== id && onOpen(l.id)}>
                <span className="part">{l.course!.part}</span>
                <span className="menu-label">{l.title}</span>
                {l.status === "done" && <Check size={11} weight="bold" aria-label="Done" />}
              </DropdownMenu.Item>
            ))}
            {onUpdate && course.url && (
              <>
                <DropdownMenu.Separator className="menu-sep" />
                <DropdownMenu.Item className="menu-item" onSelect={() => onUpdate(course.url!)}>
                  <span className="part"><ArrowClockwise size={12} aria-hidden="true" /></span>
                  <span className="menu-label">Get missing and new lessons</span>
                </DropdownMenu.Item>
              </>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <span className="course-at">
        {/* Its number as the lessons' menu and the course itself have it: counted here, a lesson that didn't come in moved the rest up. */}
        Lesson {course.part} of {lessons.at(-1)!.course!.part}
      </span>
      <span className="course-step">
        <Hint text={prev ? `Previous: ${prev.title}` : "First lesson"} keys="lesson-prev">
          <button aria-label="Previous lesson" disabled={!prev} onClick={() => prev && onOpen(prev.id)}>
            <CaretLeft size={13} weight="bold" aria-hidden="true" />
          </button>
        </Hint>
        <Hint text={next ? `Next: ${next.title}` : "Last lesson"} keys="lesson-next">
          <button aria-label="Next lesson" disabled={!next} onClick={() => next && onOpen(next.id)}>
            <CaretRight size={13} weight="bold" aria-hidden="true" />
          </button>
        </Hint>
      </span>
    </div>
  );
}
