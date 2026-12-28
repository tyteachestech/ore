// His questions: the list at the left, one open at the right. What he has so far, the readings that may answer it, and
// his answer in one breath, which goes into the note at the part it belongs to.
import { useEffect, useMemo, useState } from "react";
import { change } from "../change";
import { ExerciseText } from "../ExerciseText";
import { Grow } from "../Grow";
import { HeadSearch } from "../HeadSearch";
import { Hint } from "../Hint";
import { ArrowRight, AskIcon, Check, Plus } from "../icons";
import { is, keepKeysIn, label, useKeymap } from "../keys";
import { askFirst, MoreButton, WithMenu, type MenuAction } from "../Menu";
import { ranked } from "../match";
import { ore, opt, type AddedSource, type CardFull, type Question, type Research, type Skill } from "../ore";
import { announce, AskQuestion, Piece, questionText, typedQuestion, type useQuestions } from "../Questions";
import { passageText } from "../text";
import { errorText, kept, type Notify } from "../util";
import { useLate, Working } from "../Working";
import type { NotePart } from "../../../../packages/core/src/note-parts";
import { day } from "./drawn";
import { partFor, plain } from "./Margin";
import { Picture, useSources } from "./sources";
import { byNear, soFar } from "./Strip";

const drafts = kept<string>("ore.skill-answer-drafts", 30 * 24 * 3600_000);
type Edits = { setStatus: (q: Question, s: "open" | "done") => unknown; remove: (q: Question) => unknown };
type Common = {
  skill: Skill;
  qs: ReturnType<typeof useQuestions>;
  edits: Edits;
  parts: NotePart[];
  cites: string[][];
  noteText: string;
  append: (t: string, heading: string, at?: number, stepless?: boolean) => Promise<boolean>;
  strike: (line: string) => Promise<void>;
  onSource: (id: string, at?: string) => void;
  onPart: (i: number, words?: string) => void;
  onReview: (item: string) => void;
  onAdded: () => void;
  notify: Notify;
};

/** The part whose lines hold these words, wherever he has moved them since. */
export function partHolding(text: string, parts: NotePart[], words: string): number {
  const want = plain(words).slice(0, 48).toLowerCase();
  return want.length < 8 || !plain(text).toLowerCase().includes(want) ? -1 : parts.findIndex((p) => plain(p.lines.join(" ")).toLowerCase().includes(want));
}

export function QuestionsView({ one, open, onOpen, asking, onAsking, ...c }: Common & { /** The iPhone: the list or the one that is open, never both. */ one?: boolean; open: string | null; onOpen: (id: string | null) => void; asking: boolean; onAsking: (on: boolean) => void }) {
  const all = c.qs.qs ?? [];
  const loading = !c.qs.failed && (c.qs.qs === null || c.qs.retrying);
  const late = useLate(loading, 300);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const find = query.trim();
  /** Searched (D203): by the question first, then its source and what he has answered. */
  const found = useMemo(() => (find ? ranked(all, find, (q) => [questionText(q), q.item_title, ...q.answers.map((a) => a.text)]) : all), [all, find]);
  const live = find ? found.filter((q) => q.status !== "done") : byNear(all);
  const done = found.filter((q) => q.status === "done");
  const q = all.find((x) => x.id === open) ?? live[0] ?? done[0];
  const row = (x: Question) => (
    <button key={x.id} className="desk-row" aria-current={one === undefined && x === q ? "true" : undefined} onClick={() => onOpen(x.id)} data-kind="question">
      {x.status === "done" ? <Check size={15} aria-label="Answered" /> : <AskIcon size={15} aria-hidden="true" />}
      <span><span className="t">{questionText(x)}</span>{x.status !== "done" && soFar(x) && <span className="s">{soFar(x)}</span>}</span>
    </button>
  );
  return (
    <div className="desk-split" data-one={one}>
      {one !== true && <nav className="desk-list" aria-label="Questions" data-tone="question">
        <div className="desk-list-head"><h2>Questions</h2>
          {(all.length > 6 || searching) && <HeadSearch label="Search questions" value={query} onChange={setQuery} open={searching} setOpen={setSearching} onKeys={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "Enter") return;
            e.preventDefault();
            e.currentTarget.closest(".desk-list")?.querySelector<HTMLElement>(".desk-row")?.focus();
          }} />}
          <Hint text="Ask a question"><button className="icon-btn" aria-label="Ask a question" onClick={() => onAsking(true)}><Plus size={14} weight="bold" aria-hidden="true" /></button></Hint>
        </div>
        {asking && <AskQuestion skills={[c.skill.id]} notify={c.notify} onDone={(added) => (onAsking(false), added && (c.qs.reload(), c.onAdded()))} />}
        {c.qs.failed && <div className="empty-state err" role="alert"><p>{c.qs.failed}</p><button className="pill-btn" onClick={c.qs.retry}>Try again</button></div>}
        {loading && late && <p className="quiet"><Working label="Loading questions…" /></p>}
        {find && !found.length && <p className="quiet">No questions match “{find}”.</p>}
        {live.map(row)}
        {done.length > 0 && <h3>Answered</h3>}
        {done.map(row)}
      </nav>}
      {one === false && (q || asking) ? null : q ? <One key={q.id} q={q} onStay={() => onOpen(q.id)} {...c} /> : c.qs.qs && !asking && (
        <div className="desk-none"><p>What do you want to be able to answer about {c.skill.name}?</p><button className="pill-btn" onClick={() => onAsking(true)}>Ask a question</button></div>
      )}
    </div>
  );
}

function One({ q, onStay, skill, qs, edits, parts, cites, noteText, append, strike, onSource, onPart, onReview, onAdded, notify }: Common & { q: Question; /** It stays open as it moves to Answered. */ onStay: () => void }) {
  const keys = useKeymap();
  const done = q.status === "done";
  const credited = new Set(q.answers.map((a) => a.item));
  const may = q.matches.filter((m) => !credited.has(m.item));
  const own = typedQuestion(q);
  const sources = useSources(useMemo(() => [q.item, ...q.answers.flatMap((a) => a.item ?? []), ...q.matches.map((m) => m.item)], [q]));
  const [text, setTextState] = useState(() => drafts.get(q.id) ?? "");
  const setText = (t: string) => (setTextState(t), t ? drafts.set(q.id, t) : drafts.delete(q.id));
  const [busy, setBusy] = useState(false);
  const home = partFor(cites, [...q.answers.map((a) => a.item).reverse(), own ? undefined : q.item, ...q.matches.map((m) => m.item)]);
  const [part, setPart] = useState<number | null>(null);
  const goes = part ?? (home >= 0 ? home : parts.length ? parts.length - 1 : -1);
  // An exercise he already has from it is not asked for again.
  const [card, setCard] = useState<CardFull | null>(null);
  useEffect(() => {
    let live = true;
    ore<CardFull[]>("cards", opt("item", q.item)).then((cs) => live && setCard(cs.find((c) => c.state !== "retired" && (c.annotation === q.id || c.also?.includes(q.id))) ?? null), () => {});
    return () => void (live = false);
  }, [q]);
  const t = text.trim();
  const last = q.answers.at(-1);

  const line = (words: string) => {
    const from = q.answers.findLast((a) => a.item)?.item ?? (own ? undefined : q.item);
    const title = from && (sources.get(from)?.title ?? q.answers.find((a) => a.item === from)?.item_title ?? q.item_title);
    return `- ${words.replace(/\s*\n\s*/g, " ")}${from && title ? ` ([${title.replace(/[[\]]/g, "")}](ore:item/${from}))` : ""}`;
  };
  const toNote = (words: string) => (goes >= 0 ? append(line(words), parts[goes]!.heading, goes) : Promise.resolve(false));
  const send = async (finish: boolean) => {
    if (busy || !t) return;
    setBusy(true);
    onStay();
    const how = !finish ? "contribution" : card ? "done" : "card";
    const args = ["answer", q.id, opt("text", t), ...(finish ? [card ? "--done" : "--card"] : [])];
    try {
      const write = ore<Question>(...args);
      qs.writing(write);
      const saved = await write;
      setText("");
      // Its line in the note is part of the answer: one Undo takes back both.
      const put = finish && goes >= 0 ? { line: line(t), heading: parts[goes]!.heading, at: goes } : null;
      const step: Notify = !put ? notify : (message, kind, undo, redo) => notify(
        message, kind,
        undo && (async () => (await undo(), await strike(put.line))),
        redo && (async () => (await redo(), void (await append(put.line, put.heading, put.at, true)))),
      );
      announce(q, { question: saved, added: saved.answers?.at(-1)?.ts, again: args }, how, step, qs.reload);
      qs.reload();
      if (put) await append(put.line, put.heading, put.at, true);
    } catch (e) {
      notify(errorText(e), "error");
    }
    setBusy(false);
  };
  const rewrite = (a: Question["answers"][number], to: string) => {
    let ts = a.ts;
    return change(notify, {
      message: to ? "Changed your answer" : "Removed from your answer", kind: to ? "quiet" : "info", key: `answer ${q.id}`, out: qs.writing,
      write: async (on) => {
        if (to) return ore("answer", q.id, opt("edit", ts), opt("text", on ? to : a.text));
        if (on) return ore("answer", q.id, opt("remove", ts));
        const r = await ore<Question>("answer", q.id, opt("text", a.text), ...(a.item ? [opt("item", a.item)] : []), ...(a.quote ? [opt("quote", a.quote)] : []));
        ts = r.answers?.at(-1)?.ts ?? ts;
      },
      settled: qs.reload,
    });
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
  const add = async (url: string) => {
    setAdding((a) => ({ ...a, [url]: "busy" }));
    try {
      const r = await ore<AddedSource>("add", url, opt("skill", skill.id), opt("for", q.id));
      setAdding((a) => ({ ...a, [url]: "added" }));
      notify(`Added “${r.title}”`, "info");
      onAdded();
      qs.reload();
    } catch (e) {
      setAdding(({ [url]: _, ...a }) => a);
      notify(errorText(e), "error");
    }
  };
  const openQuestion = () => onSource(q.item, q.id);
  const actions: MenuAction[] = [
    ...(own ? [] : [{ id: "open", label: "Open passage", run: openQuestion }]),
    ...(done ? [] : [{ id: "research", label: "Find more to read", run: () => void seek() }]),
    { id: "status", label: done ? "Reopen" : "Mark answered", run: () => void edits.setStatus(q, done ? "open" : "done") },
    askFirst({ id: "delete", label: "Delete question", danger: true, divider: true, run: () => void edits.remove(q) }, "Delete this question"),
  ];
  const inNote = done && last ? partHolding(noteText, parts, last.text) : -1;
  const pieces = done ? q.answers.slice(0, -1) : q.answers;
  const place = parts.length > 0 && (
    <MoreButton
      className="desk-goes" align="start" hint="The part of your note it goes in" label={`Goes in: ${plain(parts[goes]?.heading ?? "")}`}
      icon={<>Goes in <b>{plain(parts[goes]?.heading ?? "")}</b></>}
      actions={parts.map((p, i) => ({ id: String(i), label: plain(p.heading), checked: i === goes, run: () => setPart(i) }))}
    />
  );

  return (
    <article className="desk-one" data-kind="question">
      <WithMenu actions={actions}>
        <header>
          <h1>{questionText(q)}</h1>
          <MoreButton label="Question actions" actions={actions} className="icon-btn" />
        </header>
      </WithMenu>
      {!own && <button className="desk-asked" onClick={openQuestion}>“{passageText(q.exact, true)}” <span>{q.item_title}</span></button>}

      {done && last && (
        <section className="desk-answer" aria-label="Your answer">
          {pieces.length > 0 && <div className="then"><h2>First <small>{day(pieces[0]!.ts)}</small></h2><p>{pieces[0]!.text}</p></div>}
          <div className="now"><h2>Now <small>{day(last.ts)}</small></h2><p>{last.text}</p></div>
          <div className="desk-earned">
            {inNote >= 0 ? (
              <button onClick={() => onPart(inNote, last.text)}><Check size={14} aria-hidden="true" /><span>In your note, under <b>{plain(parts[inNote]!.heading)}</b></span><ArrowRight size={13} aria-hidden="true" /></button>
            ) : !busy && parts.length > 0 && (
              <div className="desk-put">{place}<button className="settings-btn" onClick={() => void toNote(last.text)}>Add to your note</button></div>
            )}
            {card ? (
              <button onClick={() => onReview(q.item)}><Check size={14} aria-hidden="true" /><span>Exercise: <ExerciseText text={card.question} inline /></span><ArrowRight size={13} aria-hidden="true" /></button>
            ) : q.card && <p><Check size={14} aria-hidden="true" />An exercise is being written from it</p>}
          </div>
        </section>
      )}

      {pieces.length > (done ? 1 : 0) && (
        <section>
          <h2>{done ? "How you got there" : "So far"}</h2>
          <ul className="desk-pieces">
            {(done ? pieces.slice(1) : pieces).map((a) => (
              <li key={a.ts}>
                {a.item ? <Hint text={`Open “${a.item_title}”`}><button className="pic" aria-label={`Open ${a.item_title}`} onClick={() => onSource(a.item!)}><Picture item={sources.get(a.item)} /></button></Hint> : <span className="pic own" aria-hidden="true">Your own try</span>}
                <div>
                  <ul className="desk-piece"><Piece text={a.text} onEditing={() => {}} onSave={(to) => rewrite(a, to)} /></ul>
                  {a.quote && <blockquote>{a.quote}</blockquote>}
                  {a.item && <small>{a.item_title}</small>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!done && (
        <section className="desk-write">
          <Grow
            className="field" rows={2} aria-label="Your answer" value={text} readOnly={busy}
            placeholder={pieces.length ? "Put it together in one breath" : "What do you think so far?"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              keepKeysIn(e);
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (is(e.nativeEvent, "finish")) (e.preventDefault(), void send(true));
              else if (e.key === "Enter" && !e.shiftKey && !e.metaKey) (e.preventDefault(), void send(false));
              else if (e.key === "Escape") (e.preventDefault(), e.currentTarget.blur());
            }}
          />
          <div className="desk-acts">
            {place}
            <span className="fold-fill" />
            <button className="settings-btn" disabled={busy || !t} onClick={() => void send(false)}>Add as a piece <kbd>↵</kbd></button>
            <Hint text="It goes into your note, and an exercise is written from it" side="top">
              <button className="pill-btn small" disabled={busy || !t} onClick={() => void send(true)}>That’s my answer <kbd>{label(keys.finish)}</kbd></button>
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
                  {adding[s.url] === "busy" ? <Working label="Adding…" /> : <button className="settings-btn" disabled={adding[s.url] === "added"} onClick={() => void add(s.url)}>{adding[s.url] === "added" ? "Added" : "Add"}</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

    </article>
  );
}
