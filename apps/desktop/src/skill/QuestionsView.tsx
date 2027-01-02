// His questions: the list at the left, one open at the right. What he has so far, the readings that may answer it, and
// his answer in one breath, which goes into the note at the part it belongs to.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ExerciseText } from "../ExerciseText";
import { Grow } from "../Grow";
import { HeadSearch } from "../HeadSearch";
import { Hint } from "../Hint";
import { ArrowRight, Check, Plus, TryIcon } from "../icons";
import { is, keepKeysIn, label, useKeymap } from "../keys";
import { askFirst, MoreButton, WithMenu, type MenuAction } from "../Menu";
import { ranked } from "../match";
import { ore, opt, PHONE, type AddedSource, type Question, type Research, type Skill } from "../ore";
import { addedAgain, importHistory } from "../import-actions";
import { announce, AskQuestion, copyQuestion, Piece, questionText, QuestionWords, typedQuestion, useAnswer, type useQuestionDraft, type useQuestions } from "../Questions";
import { spokenPassage } from "../math-md";
import { SkillSaid } from "../Skills";
import { passageText } from "../text";
import { errorText, settleFocus, type Notify } from "../util";
import { useLate, Working } from "../Working";
import { DIG, type NotePart } from "../../../../packages/core/src/note-parts";
import { day } from "./drawn";
import { NewRow, QuestionMark } from "./Marks";
import { moveRow, toFirstRow } from "./rows";
import { partFor, plain } from "./Margin";
import { Picture, useSources } from "./sources";
import { byNear, soFar } from "./questions-near";

type Edits = { setStatus: (q: Question, s: "open" | "done") => unknown; remove: (q: Question) => unknown; reword: (q: Question, text: string) => Promise<boolean> };
type Common = {
  skill: Skill;
  qs: ReturnType<typeof useQuestions>;
  edits: Edits;
  parts: NotePart[];
  cites: string[][];
  /** Null until it is read. */
  noteText: string | null;
  append: (t: string, heading?: string, at?: number, stepless?: boolean) => Promise<boolean>;
  strike: (line: string) => Promise<void>;
  onSource: (id: string, at?: string) => void;
  onPart: (i: number, words?: string) => void;
  onReview: (item: string) => void;
  /** Opens the add form in Tries on his answer. None on an archived skill. */
  onTry?: (question: string, plan: string) => void;
  onAdded: () => void;
  notify: Notify;
};

const opening = (words: string) => plain(words).slice(0, 48).toLowerCase();
/** The sources a line is signed with. */
const SIGNED = / \((?:(?:, )?\[[^\]]*\]\([^)]*\))+\)$/;
/** The bullet that says just this. */
const bulletOf = (text: string, words: string) => text.split("\n").find((l) => /^- /.test(l) && plain(l.slice(2).replace(SIGNED, "")).toLowerCase() === opening(words));
/** Whether the note has these words: a few of them only as a line of their own. */
const holds = (text: string, words: string): boolean =>
  opening(words).length < 8 ? !!bulletOf(text, words) : plain(text).toLowerCase().includes(opening(words));
/** The part whose lines hold these words, wherever he has moved them since. */
function partHolding(text: string, parts: NotePart[], words: string): number {
  if (!holds(text, words)) return -1;
  const want = opening(words), bullet = want.length < 8 && plain(bulletOf(text, words)!.slice(2));
  return parts.findIndex((p) => (bullet ? p.lines.some((l) => plain(l) === bullet) : plain(p.lines.join(" ")).toLowerCase().includes(want)));
}

export function QuestionsView({ one, query: asked, open, onOpen, asking, onAsking, ask, enter, onEntered, ...c }: Common & { /** The question Answer on the overview opened: its field has the caret. */ enter?: string | null; onEntered?: () => void; /** The iPhone: the list or the one that is open, never both. */ one?: boolean; /** The iPhone's sheet has the search in its own head. */ query?: string; open: string | null; onOpen: (id: string | null) => void; asking: boolean; onAsking: (on: boolean) => void; /** Held by the page, so its words outlive this list. */ ask?: ReturnType<typeof useQuestionDraft> }) {
  const all = c.qs.qs ?? [];
  const loading = !c.qs.failed && (c.qs.qs === null || c.qs.retrying);
  const late = useLate(loading, 300);
  /** The question whose own words are open to edit. */
  const [wording, setWording] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const find = (asked ?? query).trim();
  /** Searched (D203): by the question first, then its source and what he has answered. */
  const found = useMemo(() => (find ? ranked(all, find, (q) => [questionText(q), q.item_title, ...q.answers.map((a) => a.text)]) : all), [all, find]);
  const live = find ? found.filter((q) => q.status !== "done") : byNear(all);
  const done = found.filter((q) => q.status === "done");
  const q = all.find((x) => x.id === open) ?? (one ? undefined : live[0] ?? done[0]);
  // The iPhone shows one at a time: the one he had open gone (deleted), he is back on the list, not on another question.
  const lost = one === true && !!open && !loading && !!c.qs.qs && !all.some((x) => x.id === open);
  useLayoutEffect(() => { if (lost) onOpen(null); }, [lost]);
  // Opened, or the row he was on is gone (its source archived): the list has the keys, not nothing.
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    if (one === undefined && document.activeElement === document.body) (list.current?.querySelector<HTMLElement>(".desk-row[aria-current]") ?? list.current)?.focus({ preventScroll: true });
  }, [q?.id]);
  const row = (x: Question) => (
    <WithMenu key={x.id} actions={questionActions(x, { ...c, onEdit: () => (onOpen(x.id), setWording(x.id)) })} hold>
    <button className="desk-row" data-find="" onKeyDown={moveRow} aria-current={one === undefined && x === q ? "true" : undefined} onClick={() => onOpen(x.id)} data-kind="question">
      <QuestionMark q={x} size={22} />
      <span><span className="t">{questionText(x)}</span>{x.status !== "done" && soFar(x) && <span className="s">{soFar(x)}</span>}</span>
    </button>
    </WithMenu>
  );
  return (
    <div className="desk-split" data-one={one}>
      {one !== true && <nav className="desk-list" aria-label="Questions" data-tone="question" ref={list} tabIndex={-1}>
        {asked === undefined && <div className="desk-list-head">{PHONE && <h2>Questions</h2>}
          {!PHONE && <NewRow label="Ask a question" onClick={() => onAsking(true)} />}
          {(all.length > 6 || searching) && <HeadSearch label="Search questions" value={query} onChange={setQuery} open={searching} setOpen={setSearching} onKeys={toFirstRow} />}
          {PHONE && <Hint text="Ask a question"><button className="icon-btn" aria-label="Ask a question" onClick={() => onAsking(true)}><Plus size={14} weight="bold" aria-hidden="true" /></button></Hint>}
        </div>}
        {asking && <AskQuestion editor={ask} skills={[c.skill.id]} notify={c.notify} onClose={() => onAsking(false)} onChanged={() => (c.qs.reload(), c.onAdded())} />}
        {c.qs.failed && <div className="empty-state err" role="alert"><p>{c.qs.failed}</p><button className="pill-btn" onClick={c.qs.retry}>Try again</button></div>}
        {loading && late && <p className="quiet"><Working label="Loading questions…" /></p>}
        {find && !found.length && <p className="quiet">No questions match “{find}”.</p>}
        {live.map(row)}
        {done.length > 0 && <h3>Answered</h3>}
        {done.map(row)}
      </nav>}
      {one === false && (q || asking || find) ? null : q ? <One key={q.id} q={q} wording={wording === q.id} onWording={(on) => setWording(on ? q.id : null)} enter={enter === q.id} onEntered={onEntered} onStay={() => onOpen(q.id)} {...c} /> : c.qs.qs && !asking && (
        <div className="desk-none"><p>What do you want to be able to answer about <SkillSaid skill={c.skill} />?</p><button className="pill-btn" onClick={() => onAsking(true)}>Ask a question</button></div>
      )}
    </div>
  );
}

/** What he can do to a question, from its row and on its page. */
export function questionActions(q: Question, { edits, onSource, notify, onEdit }: Pick<Common, "onSource" | "notify"> & { edits: Edits; /** Opens its words to edit. */ onEdit?: () => void }, more: MenuAction[] = []): MenuAction[] {
  const done = q.status === "done";
  return [
    ...(typedQuestion(q) ? [] : [{ id: "open", label: "Open passage", run: () => onSource(q.item, q.id) }]),
    ...(onEdit ? [{ id: "edit", label: "Edit question…", run: onEdit }] : []),
    ...more,
    { id: "copy", label: "Copy as Markdown", run: () => void copyQuestion(q, notify) },
    { id: "status", label: done ? "Reopen" : "Mark answered", run: () => void edits.setStatus(q, done ? "open" : "done") },
    askFirst({ id: "delete", label: "Delete question", danger: true, divider: true, run: () => void edits.remove(q) }, "Delete this question"),
  ];
}

function One({ q, wording, onWording, enter, onTry, onEntered, onStay, skill, qs, edits, parts, cites, noteText, append, strike, onSource, onPart, onReview, onAdded, notify }: Common & { q: Question; wording: boolean; onWording: (on: boolean) => void; enter: boolean; onEntered?: () => void; /** It stays open as it moves to Answered. */ onStay: () => void }) {
  const keys = useKeymap();
  const done = q.status === "done";
  // Answered or opened again, the field or button he pressed goes: the keys stay with the question.
  const page = useRef<HTMLElement>(null);
  const was = useRef(done);
  useEffect(() => {
    if (!enter) return;
    const field = page.current?.querySelector<HTMLElement>(".desk-write .field");
    field?.focus({ preventScroll: true });
    field?.parentElement?.scrollIntoView({ block: "nearest" }); // with its buttons
    onEntered?.();
  }, []);
  useEffect(() => {
    if (was.current === done) return;
    was.current = done;
    if (document.activeElement && document.activeElement !== document.body && !page.current?.contains(document.activeElement)) return;
    settleFocus(() => page.current?.closest(".desk-split")?.querySelector<HTMLElement>(".desk-row[aria-current]") ?? page.current?.querySelector<HTMLElement>("header button"));
  }, [done]);
  const credited = new Set(q.answers.map((a) => a.item));
  const may = q.matches.filter((m) => !credited.has(m.item));
  const own = typedQuestion(q);
  const sources = useSources(useMemo(() => [q.item, ...q.answers.flatMap((a) => a.item ?? []), ...q.matches.map((m) => m.item)], [q]));
  const home = partFor(cites, [...q.answers.map((a) => a.item).reverse(), own ? undefined : q.item, ...q.matches.map((m) => m.item)]);
  const [part, setPart] = useState<number | null>(null);
  // A dig kept in the note is a recall under its date, no part an answer belongs to.
  const homes = parts.flatMap((p, i) => (DIG.test(p.heading) ? [] : [i]));
  const goes = part ?? (homes.includes(home) ? home : homes.at(-1) ?? -1);
  /** A note with no heading takes it too, after his words there (or before the first dig). */
  const takes = noteText !== null;
  // Signed with the sources its pieces came from. The one he only asked it in may say the opposite.
  const line = (words: string, pieces: { item?: string }[] = q.answers) => {
    const from = [...new Map(pieces.flatMap((a) => (a.item ? [[a.item, sources.get(a.item)?.title ?? q.answers.find((b) => b.item === a.item)?.item_title] as const] : [])))];
    const links = from.flatMap(([id, title]) => (title ? [`[${title.replace(/[[\]]/g, "")}](ore:item/${id})`] : []));
    return `- ${words.replace(/\s*\n\s*/g, " ")}${links.length ? ` (${links.join(", ")})` : ""}`;
  };
  const to = { heading: parts[goes]?.heading, at: goes >= 0 ? goes : undefined };
  const toNote = (words: string) => append(line(words), to.heading, to.at);
  const a = useAnswer({
    q, notify, onRewrite: qs.reload, onWriting: qs.writing,
    onSaved: (saved, how, words) => {
      // Its line in the note is part of the answer: one Undo takes back both.
      const put = how !== "contribution" && words && takes ? { line: line(words, saved.question.answers), ...to } : null; // its pieces as saved: one he has just removed is out
      let added: Promise<boolean> | undefined;
      const step: Notify = !put ? notify : (message, kind, undo, redo) => notify(
        message, kind,
        undo && (async () => (await undo(), void ((await added) && (await strike(put.line))))),
        redo && (async () => (await redo(), void (await (added = append(put.line, put.heading, put.at, true))))),
      );
      announce(q, saved, how, step, qs.reload);
      qs.reload();
      if (put) added = append(put.line, put.heading, put.at, true);
    },
  });
  const { text, setText, busy, answers, card } = a;
  const t = text.trim();
  const last = answers.at(-1);
  const send = (finish: boolean) => {
    if (busy || !t) return;
    onStay();
    void a.send(!finish ? "contribution" : card ? "done" : "card");
  };

  const [found, setFound] = useState<Research["sources"] | null>(null);
  const [seeking, setSeeking] = useState(false);
  const [adding, setAdding] = useState<Record<string, "busy" | "added">>({});
  const seek = async () => {
    if (seeking) return;
    setSeeking(true);
    try { setFound((await ore<Research>("research", q.id)).sources); } catch (e) { notify(errorText(e, "find sources"), "error"); }
    setSeeking(false);
  };
  // D17: one click adds one source, filed under this skill and linked to the question; never added by itself.
  const add = async (url: string) => {
    if (adding[url]) return;
    const show = (to?: "busy" | "added") => setAdding(({ [url]: _, ...rest }) => (to ? { ...rest, [url]: to } : rest));
    show("busy");
    try {
      const r = await ore<AddedSource>("add", url, opt("skill", skill.id), opt("for", q.id));
      const refresh = async () => { onAdded(); qs.reload(); };
      const { undo, redo } = importHistory([r], ore, refresh);
      show("added");
      // The question stays linked. The Add button changes back only once Undo or Redo has succeeded.
      const message = r.kept ? addedAgain(r.title, r.filed ?? [], !!r.restored, [skill], [skill.id]) : `Added “${r.title}”`;
      notify(message, "info", undo && (() => undo().then(() => show())), redo && (() => redo().then(() => show("added"))));
      await refresh();
    } catch (e) {
      show();
      notify(errorText(e), "error");
    }
  };
  const openQuestion = () => onSource(q.item, q.id);
  const actions = questionActions(q, { edits, onSource, notify, onEdit: () => onWording(true) }, done ? [] : [{ id: "research", label: "Find more to read", run: () => void seek() }]);
  const inNote = done && last ? partHolding(noteText ?? "", parts, last.text) : -1;
  const put = inNote >= 0 || (!!last && holds(noteText ?? "", last.text));
  const pieces = done ? answers.slice(0, -1) : answers;
  const place = goes >= 0 && (
    <MoreButton
      className="desk-goes" align="start" hint="The part of your note it goes in" label={`Goes in: ${plain(parts[goes]?.heading ?? "")}`}
      icon={<>Goes in <b>{plain(parts[goes]?.heading ?? "")}</b></>}
      actions={homes.map((i) => ({ id: String(i), label: plain(parts[i]!.heading), checked: i === goes, run: () => setPart(i) }))}
    />
  );

  return (
    <article className="desk-one" data-kind="question" ref={page}>
      <WithMenu actions={actions}>
        <header>
          <QuestionMark q={q} size={30} />
          {wording ? (
            <QuestionWords q={q} className="desk-words" onSave={(t) => edits.reword(q, t)} onClose={() => (onWording(false), settleFocus(() => page.current?.querySelector<HTMLElement>("header button")))} />
          ) : <h1>{questionText(q)}</h1>}
          <MoreButton label="Question actions" actions={actions} className="icon-btn" />
        </header>
      </WithMenu>
      {!own && <button className="desk-asked" onClick={openQuestion}><q>{passageText(q.exact, true)}</q> <span>{q.item_title}</span></button>}

      {done && last && (
        <section className="desk-answer" aria-label="Your answer">
          {pieces.length > 0 && <div className="then"><h2>First <small>{day(pieces[0]!.ts)}</small></h2><p>{pieces[0]!.text}</p></div>}
          <div className="now"><h2>Now <small>{day(last.ts)}</small></h2><ul className="desk-piece"><Piece {...a.piece(last)} /></ul>{last.item && <button className="desk-asked" onClick={() => onSource(last.item!)}><span>{last.item_title}</span></button>}</div>
          <div className="desk-earned">
            {put ? (
              <button onClick={() => onPart(inNote, last.text)}><Check size={14} aria-hidden="true" /><span>In your note{inNote >= 0 && <>, under <b>{plain(parts[inNote]!.heading)}</b></>}</span><ArrowRight size={13} aria-hidden="true" /></button>
            ) : !busy && takes && (
              <div className="desk-put">{place}<button className="settings-btn" onClick={() => void toNote(last.text)}>Add to your note</button></div>
            )}
            {card && card.state !== "retired" ? (
              <button onClick={() => onReview(q.item)}><Check size={14} aria-hidden="true" /><span>Exercise: <ExerciseText text={card.question} inline /></span><ArrowRight size={13} aria-hidden="true" /></button>
            ) : card === null && q.card && <p><Check size={14} aria-hidden="true" />An exercise is being written from it</p>}
            {onTry && <Hint text="Plan when you’ll use it"><button className="desk-try" onClick={() => onTry(q.id, last.text.replace(/\s+/g, " ").trim())}><TryIcon size={14} aria-hidden="true" /><span>Try it</span><ArrowRight size={13} aria-hidden="true" /></button></Hint>}
          </div>
        </section>
      )}

      {pieces.length > (done ? 1 : 0) && (
        <section>
          <h2>{done ? "How you got there" : "So far"}</h2>
          <ul className="desk-pieces">
            {(done ? pieces.slice(1) : pieces).map((p) => (
              <li key={p.ts}>
                {p.item ? <Hint text={`Open “${p.item_title}”`}><button className="pic" aria-label={`Open ${p.item_title}`} onClick={() => onSource(p.item!)}><Picture item={sources.get(p.item)} /></button></Hint> : <span className="pic own" aria-hidden="true">Your own try</span>}
                <div>
                  <ul className="desk-piece"><Piece {...a.piece(p)} /></ul>
                  {p.quote && <blockquote>{p.quote}</blockquote>}
                  {p.item && <small>{p.item_title}</small>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!done && (
        <section className="desk-write">
          <Grow
            className="field" rows={2} aria-label={`Your answer to ${questionText(q, spokenPassage(q.exact))}`} value={text} readOnly={busy}
            placeholder={pieces.length ? "Put it together in one breath" : "What do you think so far?"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              keepKeysIn(e);
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (is(e.nativeEvent, "finish")) (e.preventDefault(), send(true));
              else if (e.key === "Enter" && !e.shiftKey && !e.metaKey) (e.preventDefault(), send(false));
              else if (e.key === "Escape") (e.preventDefault(), void a.commitPieces(), e.currentTarget.blur());
            }}
          />
          <div className="desk-acts">
            {place}
            <span className="fold-fill" />
            <button className="settings-btn" disabled={busy || !t} onClick={() => send(false)}>Add as a piece <kbd>↵</kbd></button>
            <Hint text="It goes into your note, and an exercise is written from it" side="top">
              <button className="pill-btn small" disabled={busy || !t} onClick={() => send(true)}>That’s my answer <kbd>{label(keys.finish)}</kbd></button>
            </Hint>
          </div>
        </section>
      )}

      {!done && may.length > 0 && (
        <section>
          <h2>May answer it</h2>
          <div className="desk-may">
            {may.map((m) => (
              <button key={m.item} onClick={() => onSource(m.item, m.quote && m.start !== undefined ? `q:${m.start}:${m.start + m.quote.length}\n${m.quote}` : undefined)}>
                <Picture item={sources.get(m.item)} />
                <span className="t">{m.title}</span>
                {m.quote && <q>{m.quote}</q>}
              </button>
            ))}
          </div>
        </section>
      )}
      {!done && (seeking || found || (!may.length && !pieces.length)) && (
        <section>
          {seeking ? <Working label="Finding sources…" /> : !found ? <button className="settings-btn" onClick={() => void seek()}>Find something to read</button> : !found.length ? <p className="quiet">No sources found for this question. <button className="settings-btn" onClick={() => void seek()}>Look again</button></p> : (
            <ul className="desk-found">
              {found.map((s) => (
                <li key={s.url}>
                  <div><b>{s.title}</b><small>{s.site} · {s.type}</small><p>{s.why}</p></div>
                  {adding[s.url] === "busy" ? <Working label="Adding…" slow="A long page or video takes a minute." /> : <button className="settings-btn" disabled={adding[s.url] === "added"} onClick={() => void add(s.url)}>{adding[s.url] === "added" ? "Added" : "Add"}</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

    </article>
  );
}
