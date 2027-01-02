import { ANSWER_CHANGED } from "../../../packages/core/src/marks";
import { Stale } from "./history";
import { store } from "./store";
import { AskIcon, Plus, X } from "./icons";
import { useCallback, useEffect, useRef, useState, type Dispatch, type ReactNode, type KeyboardEvent as ReactKeyboardEvent, type SetStateAction } from "react";
import { Grow } from "./Grow";
import { askFirst, MoreButton, WithMenu, type MenuAction } from "./Menu";
import { Hint } from "./Hint";
import { inTextField, is, label, useKeymap, keepKeysIn } from "./keys";
import { change, valueChange } from "./change";
import { citeAnswer, copyCited } from "./cite";
import { toEnd } from "./typeahead";
import { Working } from "./Working";
import { ore, opt, removeEntry, rereadLocal, PHONE, whileOut, type Annotation, type CardFull, type Question, type QuestionList, type Skill } from "./ore";
import { SkillSaid } from "./Skills";
import { rankScore } from "./match";
import { errorText, focusQuietly, kept, usable, useFocusBack, useFocusWhileMounted, useLibraryChanges, wakeOnLanding, type Notify } from "./util";
import { spokenPassage } from "./math-md";
import { passageText } from "./text";
import { Formulas } from "./ExerciseText";

// D75: answering a question where the answer turns up. One answer model on the skill page and in the
// reader: pieces of his answer ("contributions"), each naming the source it was written from, so
// writing from a source is what links it to the question. Answered closes it; Answered + card also
// has the next enrich draft a card from his answer (offer, never require).

/** His question in one line: a highlight's question is his note, or its passage as the page shows it;
 *  a question he typed is his own text, kept as typed ("__init__", "*args"). */
export const questionText = (q: Pick<Question, "exact" | "typed" | "note">, passage?: string) => q.note?.trim() || (typedQuestion(q) ? q.exact.replace(/\s+/g, " ").trim() : passage ?? passageText(q.exact));

export const typedQuestion = (q: Pick<Question, "typed">): boolean => q.typed;

/** `again` is the call that saved it, run again by ⇧⌘Z after an undo. */
type Saved = { question: Annotation & { answers?: Question["answers"] }; added?: string; again?: string[] };

const changedSince = (e: unknown): never => {
  const message = errorText(e);
  throw message.includes(ANSWER_CHANGED) ? new Stale(message) : e;
};

/** Unsent answers, per question, kept when the box closes and when the app is opened again. */
export const drafts = kept<string>("ore.answer-drafts", 30 * 24 * 3600_000);
/** A piece's correction whose save failed as its box closed (its question folded), by question and piece. */
const pieceDrafts = new Map<string, string>();

type AnswerProps = {
  q: Question;
  /** The source he is reading, credited with what he writes. */
  item?: string;
  /** The passage he had selected, kept with his words. */
  quote?: string | null;
  onSaved: (s: Saved, how: "contribution" | "done" | "card", words: string) => void;
  /** A piece of his answer rewritten or removed and saved: the page reads the question again (Codex UX sweep 2). */
  onRewrite?: () => void;
  /** Invalidate list reads made before this answer or correction lands. */
  onWriting?: (write: Promise<unknown>) => void;
  notify: Notify;
};

/** The questions being answered now: saves the correction still open in one, or null when it has none. */
const openPieces = new Map<string, () => Promise<boolean> | null>();

/** His answer to one question while a screen shows it: what he is typing, its pieces, each rewritten in place, and
 *  the send. The answer box in the Reader and a skill's Questions both run on it. */
export function useAnswer({ q, item, quote, onSaved, onRewrite, onWriting, notify }: AnswerProps) {
  const [text, setTextState] = useState(() => drafts.get(q.id) ?? "");
  const setText = (t: string) => {
    setTextState(t);
    if (t) drafts.set(q.id, t);
    else drafts.delete(q.id);
  };
  const [busy, setBusy] = useState(false);
  // A Key point, a previous answer or a use may already have made the
  // exercise. The scheduler keeps it, so don't offer to make another.
  /** Undefined until the exercises are read; null when it has none. */
  const [card, setCard] = useState<CardFull | null | undefined>();
  useEffect(() => {
    let live = true;
    ore<CardFull[]>("cards", opt("item", q.item)).then((cards) => {
      if (live) setCard(cards.find((c) => c.annotation === q.id || c.also?.includes(q.id)) ?? null);
    }, () => {});
    return () => { live = false; };
  }, [q]);
  const t = text.trim();
  /** His answer as last saved here: a piece he rewrites shows at once, before the list reloads. */
  const [answers, setShown] = useState(q.answers);
  // Kept as it changes, not as a render saw it: an Undo or Redo runs `rewrite` from the render that made its step,
  // after an Undo has given a removed piece a new ts (review of #442).
  const now = useRef(answers);
  const setAnswers = (f: (l: Question["answers"]) => Question["answers"]) => setShown((now.current = f(now.current)));
  // A rewrite still out keeps what he sees: a re-read that landed before it would show the words before it.
  const out = useRef(0);
  useEffect(() => void (out.current || setAnswers(() => q.answers)), [q.answers]);
  const hasAnswer = answers.length > 0;
  /** Rewrites one piece of his answer (Notion: click the text, type); empty removes it. On the history.
   *  False when the save failed (his words are put back in the piece's field). */
  const rewrite = (ts: string, to: string, from: string): Promise<boolean> => {
    const gone = !to;
    const was = now.current.find((c) => c.ts === ts);
    if (!was) return Promise.resolve(false);
    const index = now.current.indexOf(was);
    // A removed piece comes back as it was written (its source, passage and ts, so the steps before still find it),
    // at the end of his answer. An Undo shows it once its write has landed, never before: a click on it would edit a
    // piece the library does not have yet (F476).
    let at = ts;
    let refused = false;
    let saved: Saved["question"] | undefined;
    const answer = (...args: string[]) => ore<Saved["question"]>("answer", q.id, ...args).catch(changedSince);
    // `before` becomes the words last saved once this write's turn comes: an edit before it may have failed.
    const value = { field: `answer ${q.id} ${ts}`, before: from as unknown, after: to as unknown };
    const words = (on: boolean) => String(on ? value.after : value.before);
    return change(notify, {
      value,
      message: gone ? "Removed from your answer" : "Changed your answer",
      kind: gone ? "info" : "quiet",
      key: `answer ${q.id}`,
      show: (on) =>
        setAnswers((l) => {
          if (!gone) return l.map((c) => (c.ts === at ? { ...c, text: words(on) } : c));
          if (on) return ((refused = false), l.filter((c) => c.ts !== at));
          // A removal that failed: only this piece goes back, where it was. Another saved meanwhile keeps its words.
          if (!refused || l.some((c) => c.ts === at)) return l;
          return [...l.slice(0, index), { ...was, text: words(false), ts: at }, ...l.slice(index)];
        }),
      // Count queued writes too so an older list cannot replace the edit (F476).
      out: (write) => {
        const done = () => { out.current--; };
        out.current++;
        onWriting?.(write);
        void write.then(done, done);
      },
      write: async (on) => {
        saved = undefined;
        if (!gone) saved = await answer(opt("edit", at), opt("text", words(on)), opt("if-text", words(!on)));
        else if (on) saved = await answer(opt("remove", at), opt("if-text", words(false))).catch((e) => ((refused = true), Promise.reject(e)));
        else {
          saved = await answer(opt("text", words(false)), opt("at", at), ...(was.item ? [opt("item", was.item)] : []), ...(was.quote ? [opt("quote", was.quote)] : []));
          const back = (at = saved.answers?.at(-1)?.ts ?? at);
          setAnswers((l) => (l.some((c) => c.ts === back) ? l : [...l, { ...was, text: words(false), ts: back }]));
        }
      },
      settled: () => {
        const r = saved;
        // Another change to this answer is still to be written: what this one's write gave back is older than it.
        if (!r || out.current) return;
        setAnswers((l) => r.answers?.map((c) => ({ ...c, item_title: l.find((x) => x.ts === c.ts)?.item_title })) ?? []);
        onRewrite?.();
      },
    });
  };

  /** Piece edits still open, by piece: saved before the answer is sent or the box closes, so a correction
   *  is never dropped. False when one failed (its field stays open with his words). */
  const editing = useRef(new Map<string, { to: string; from: string; close: () => void }>());
  const commitPieces = async () => {
    for (const [ts, e] of [...editing.current]) {
      const to = e.to.trim();
      if (to !== e.from && !(await rewrite(ts, to, e.from))) return false;
      editing.current.delete(ts); // saved: an unmount in the same batch must not write it again
      e.close();
    }
    return true;
  };
  // The box going away with a piece still being edited (its question folded, the page left) is a tap away from it:
  // the correction is saved (D211), never dropped (Codex UX sweep 2). Read at unmount, so the latest is kept.
  const commitNow = useRef(async () => {});
  commitNow.current = async () => {
    // One that fails keeps his words for when the question opens again (the piece opens on them).
    const keys = [...editing.current].filter(([, e]) => e.to.trim() !== e.from).map(([ts]) => `${q.id} ${ts}`);
    for (const [ts, e] of editing.current) if (e.to.trim() !== e.from) pieceDrafts.set(`${q.id} ${ts}`, e.to);
    if (await commitPieces()) for (const k of keys) pieceDrafts.delete(k);
  };
  useEffect(() => () => void commitNow.current(), []);
  // Mark answered can come from the question's row too, and takes the pieces off the page: it saves an open one first.
  useEffect(() => {
    const save = () => (editing.current.size ? commitPieces() : null);
    openPieces.set(q.id, save);
    return () => void (openPieces.get(q.id) === save && openPieces.delete(q.id));
  });

  const send = async (how: "contribution" | "done" | "card") => {
    if (busy || (how === "contribution" && !t) || (how === "card" && !t && !hasAnswer)) return;
    setBusy(true);
    if (!(await commitPieces())) return setBusy(false);
    const args = ["answer", q.id];
    if (t) {
      args.push(opt("text", t));
      if (item) args.push(opt("item", item));
      if (quote) args.push(opt("quote", quote));
    }
    if (how === "done") args.push("--done");
    if (how === "card") args.push("--card");
    try {
      const write = ore<Saved["question"]>(...args);
      onWriting?.(write);
      const question = await write;
      // What he typed while it saved is his next piece: only the words sent go.
      if (drafts.get(q.id)?.trim() === t) drafts.delete(q.id);
      setTextState((now) => (now.trim() === t ? "" : now));
      setBusy(false);
      onSaved({ question, added: t ? question.answers?.at(-1)?.ts : undefined, again: args }, how, t);
    } catch (e) {
      notify(errorText(e), "error");
      setBusy(false);
    }
  };

  return {
    text, setText, busy, answers, hasAnswer, send, commitPieces,
    /** The exercise he already has from it: another is not offered. */
    card,
    /** What `Piece` needs to rewrite one of `answers`. */
    piece: (c: Question["answers"][number]) => ({
      text: c.text,
      kept: pieceDrafts.get(`${q.id} ${c.ts}`),
      onSave: (to: string) => rewrite(c.ts, to, c.text).then((ok) => (ok && pieceDrafts.delete(`${q.id} ${c.ts}`), ok)),
      onEditing: (e: { to: string; from: string; close: () => void } | null) => void (e ? editing.current.set(c.ts, e) : editing.current.delete(c.ts)),
    }),
  };
}

/** The answer box under a question. ↵ adds what he wrote to the answer and keeps the question open;
 *  Answered closes it; ⌘↵ closes it and asks for a card. Esc closes the box and keeps the draft. */
function AnswerBox({ onClose, ...p }: AnswerProps & { onClose: () => void }) {
  const { q, quote } = p;
  const keys = useKeymap();
  const { text, setText, busy, answers, hasAnswer, send, commitPieces, card, piece } = useAnswer(p);
  const already = !!card;
  const t = text.trim();
  const field = useRef<HTMLTextAreaElement>(null);
  useFocusWhileMounted(field);
  const onKeyDown = (e: ReactKeyboardEvent) => {
    // Keys typed here never reach the reader (finish, Esc back to sources) or the page.
    keepKeysIn(e); // ⌘Z still reaches the app history
    // Enter that picks a word from an input method (Japanese, Chinese) is still typing; WKWebView
    // sends that Enter as keyCode 229 with isComposing false.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (is(e.nativeEvent, "finish")) {
      e.preventDefault();
      void send(already ? "done" : "card");
    } else if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      void send("contribution");
    } else if (e.key === "Escape") {
      e.preventDefault();
      void commitPieces().then((ok) => ok && onClose());
    }
  };

  return (
    <div className="qa-box">
      {hasAnswer && (
        <ul className="qa-answers">
          {answers.map((c) => (
            <Piece key={c.ts} from={c.item_title} {...piece(c)} />
          ))}
        </ul>
      )}
      {quote && <blockquote className="qa-quote">{quote}</blockquote>}
      <Grow
        ref={field}
        className="field"
        aria-label={`Your answer to ${questionText(q, spokenPassage(q.exact))}`}
        placeholder={hasAnswer ? "Add to your answer…" : "Your answer, in your own words…"}
        value={text}
        readOnly={busy}
        rows={3}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="qa-actions">
        <button onClick={() => void send("contribution")} disabled={busy || !t}>
          {hasAnswer ? "Add" : "Save"} <kbd>↵</kbd>
        </button>
        <button onClick={() => void send("done")} disabled={busy}>
          Answered
        </button>
        {already ? <span>This passage already has an exercise.</span> : <Hint text="Answered, and draft an exercise from your answer for review">
          <button className="primary" onClick={() => void send("card")} disabled={busy || (!t && !hasAnswer)}>
            Answered + exercise <kbd>{label(keys.finish)}</kbd>
          </button>
        </Hint>}
      </div>
    </div>
  );
}

/** One piece of his answer: one click edits it in place, Enter saves, Esc puts it back, and saving it
 *  empty removes it (with Undo), as a Notion block does. A blur keeps the field and what he typed; a
 *  failed save opens it again with his words. */
export function Piece({ text, from, kept, onSave, onEditing }: {
  text: string;
  from?: string;
  /** A correction whose save failed as its box closed: it opens on it again. */
  kept?: string;
  onSave: (to: string) => Promise<boolean>;
  /** The edit open now (null: none), for the box to save before it sends or closes. */
  onEditing: (e: { to: string; from: string; close: () => void } | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(kept ?? null);
  useEffect(() => {
    onEditing(draft === null ? null : { to: draft, from: text, close: () => setDraft(null) });
    return () => onEditing(null);
  }, [draft, text]);
  // Closed by Enter or Esc, focus goes back to the piece; emptied (it goes), to the answer field it belongs to.
  const piece = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLElement | null>(null);
  useFocusBack(draft !== null, piece, answer);
  const box = (li: HTMLLIElement | null) => void (li && (answer.current = li.closest(".qa-box, .desk-one")?.querySelector<HTMLElement>(".field:not(.qa-piece-edit)") ?? null));
  if (draft === null)
    return (
      <li ref={box}>
        <button ref={piece} className="qa-piece" aria-label={`Edit: ${text}`} onClick={() => setDraft(text)}>
          {text}
        </button>
        {from && <span className="qa-from"> · {from}</span>}
      </li>
    );
  const done = () => {
    const to = draft.trim();
    const typed = draft;
    // Emptied, the piece goes: focus goes on to the answer field now, not to a piece about to leave.
    if (!to && answer.current) focusQuietly(answer.current);
    setDraft(null);
    if (to !== text) void onSave(to).then((ok) => ok || setDraft(typed));
  };
  return (
    <li ref={box}>
      <Grow
        autoFocus
        className="field qa-piece-edit"
        aria-label="Edit this part of your answer"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          keepKeysIn(e); // ⌘Z still reaches the app history
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            done();
          } else if (e.key === "Escape") {
            e.preventDefault();
            setDraft(null);
          }
        }}
      />
    </li>
  );
}

/** The toast and its Undo after a save from AnswerBox. */
export function announce(q: Question, s: Saved, how: "contribution" | "done" | "card", notify: Notify, onUndone: () => void) {
  // The piece he added: a redo adds it again under its own time, unless another piece took it.
  let added = s.added, off = false; // off: taken back already, by an Undo whose second write failed
  const words = s.question.answers?.find((a) => a.ts === added)?.text;
  // Run only from the history, which puts the step back and says why if a write fails.
  const undo = async () => {
    // The piece first: it may have changed since, and then the question stays answered too.
    if (added && !off) await ore("answer", q.id, opt("remove", added), ...(words === undefined ? [] : [opt("if-text", words)])).catch(changedSince);
    off = true;
    if (how !== "contribution") await ore("annotate", q.id, "--field=question", "--status", q.status);
    onUndone();
  };
  const redo = async () => {
    const r = await ore<Saved["question"]>(...s.again!, ...(added ? [opt("at", added)] : []));
    if (added) added = r.answers?.at(-1)?.ts;
    off = false;
    onUndone();
  };
  notify(how === "contribution" ? "Added to your answer" : how === "card" ? "Answered. Exercise requested" : "Answered", "info", undo, s.again ? redo : undefined);
}

/** The skill and Collected share one list request and retry. Reads and writes go through the window's store under
 *  `questions` (store.ts), whichever screen made the write: a first read waits for question writes still out (one
 *  made in the Reader just before the skill page opened), and a read crossed by one is dropped and read again once
 *  it saved. */
export function useQuestions(scope: "skill" | "item", id: string, marked?: string) {
  const [qs, setQs] = useState<Question[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [version, setVersion] = useState(0);
  const changes = useLibraryChanges();
  const reload = useCallback(() => setVersion(v => v + 1), []);
  const checkLocal = useRef(false);
  const retry = () => {
    checkLocal.current = true;
    setRetrying(true);
    reload();
  };
  const reads = useRef(store.reader()).current;
  const writing = useCallback((write: Promise<unknown>) => {
    wakeOnLanding()(write);
    void store.writing(["questions"], write);
  }, []);
  useEffect(() => store.follow("questions", reload), [reload]);

  useEffect(() => {
    let live = true;
    if (scope === "skill") setFailed(null);
    queueMicrotask(async () => {
      if (!live) return;
      let read: { lands: () => boolean } | undefined;
      const stale = () => !live || !read?.lands();
      try {
        // Only an explicit retry reopens files the phone stopped asking for.
        if (checkLocal.current) {
          checkLocal.current = false;
          await rereadLocal();
        }
        await store.landed(["questions"]);
        if (!live) return;
        read = reads.begin(["questions"]);
        const { questions, warning } = await ore<QuestionList>("questions", opt(scope, id), "--with-status");
        if (stale()) return;
        // Collected keeps just-answered questions in place until the next visit.
        if (scope === "item") setQs(cur => questions.filter(q => q.status !== "done" || cur?.some(c => c.id === q.id)));
        else setQs(questions);
        setFailed(warning);
      } catch (e) {
        if (read ? stale() : !live) return;
        setFailed(scope === "item" ? `Couldn’t load your questions: ${errorText(e)}` : errorText(e));
      }
      setRetrying(false);
    });
    return () => { live = false; };
  }, [scope, id, version, changes, marked, reload, reads]);
  return { qs, setQs, failed, retrying, reload, retry, writing };
}

/** Mark answered / Reopen and Delete on a list of questions, the same on the skill page and in the
 *  reader. Status goes on the history quietly (Things: completing a to-do is undoable); delete shows
 *  its toast with Undo, and Undo puts it back where it was. */
export function useQuestionEdits(setQs: Dispatch<SetStateAction<Question[] | null>>, notify: Notify, writing: (write: Promise<unknown>) => void) {
  const setStatus = useCallback(
    async (q: Question, status: "open" | "done") => {
      const open = openPieces.get(q.id)?.();
      if (open && !(await open)) return; // it says why, and keeps his words
      const was = q.status === "done" ? "done" : "open";
      return change(notify, {
        message: status === "done" ? "Marked answered" : "Reopened",
        kind: "quiet",
        key: q.id,
        out: writing,
        show: (on) => setQs((l) => l && l.map((x) => (x.id === q.id ? { ...x, status: on ? status : q.status } : x))),
        write: (on) => ore("annotate", q.id, "--field=question", "--status", on ? status : was),
      });
    },
    [notify, setQs, writing],
  );
  const remove = useCallback(
    (q: Question) => {
      let at = -1;
      return change(notify, {
        message: "Question deleted",
        key: q.id,
        out: writing,
        // Undo puts it back where it was.
        show: (on) =>
          setQs((l) => {
            if (!l) return l;
            const i = l.findIndex((x) => x.id === q.id);
            if (on) return i < 0 ? l : ((at = i), l.filter((x) => x.id !== q.id));
            const to = at < 0 ? l.length : at;
            return i < 0 ? [...l.slice(0, to), q, ...l.slice(to)] : l;
          }),
        write: removeEntry(q.id, "question"),
      });
    },
    [notify, setQs, writing],
  );
  /** His question in other words (a typo, a sharper one). Saved on the question, so what he typed first stays in its file
   *  and his answers stay with it. */
  const reword = useCallback(
    (q: Question, text: string): Promise<boolean> => {
      const was = q.note?.trim() ?? "", to = text.trim();
      if (!to || to === questionText(q)) return Promise.resolve(true);
      return change(notify, valueChange({
        field: `question ${q.id}`, before: was, after: to,
        message: "Changed the question",
        kind: "quiet",
        key: q.id,
        out: writing,
        show: (v) => setQs((l) => l && l.map((x) => (x.id === q.id ? { ...x, note: v || undefined } : x))),
        write: async (v, from) => {
          // Reworded elsewhere since (the iPhone, its source's page): those words stand.
          const r = await ore<{ stands?: true }>("annotate", q.id, "--field=question", opt("note", v), opt("if-note", from));
          if (r?.stands) throw new Stale("Left as it is: the question was changed since");
        },
      }));
    },
    [notify, setQs, writing],
  );
  return { setStatus, remove, reword };
}

/** His question's words, edited in place: Enter or clicking away saves, Esc keeps the old ones. A save that fails leaves
 *  what he typed in the field. */
export function QuestionWords({ q, className = "", onSave, onClose }: { q: Question; className?: string; onSave: (text: string) => Promise<boolean>; onClose: () => void }) {
  const [text, setText] = useState(() => questionText(q));
  const done = useRef(false);
  const save = () => {
    if (done.current) return;
    done.current = true;
    void onSave(text).then((ok) => (ok ? onClose() : (done.current = false)));
  };
  return (
    <Grow
      autoFocus
      className={`field q-words ${className}`}
      aria-label="Your question"
      value={text}
      onFocus={(e) => e.currentTarget.setSelectionRange(text.length, text.length)}
      onChange={(e) => setText(e.target.value.replace(/\s*\n\s*/g, " "))}
      onBlur={() => document.hasFocus() && save()}
      onKeyDown={(e) => {
        keepKeysIn(e); // ⌘Z still reaches the app history
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Enter") (e.preventDefault(), save());
        else if (e.key === "Escape") (e.preventDefault(), (done.current = true), onClose());
      }}
    />
  );
}

/** A question with his answer so far, for another app. */
export const copyQuestion = (q: Question, notify: Notify) =>
  copyCited(citeAnswer(questionText(q), q.answers.map((a) => a.text))).then(() => notify("Copied as Markdown"), (e) => notify(errorText(e), "error"));

type QuestionDraft = { text: string; busy?: boolean; error?: string };

/** The Reader keeps the draft when Collected gives way to the note or another type of mark. */
export function useQuestionDraft(open = false) {
  const [draft, setDraft] = useState<QuestionDraft | null>(open ? { text: "" } : null);
  const begin = () => setDraft((was) => was ?? { text: "" });
  /** Closes a blank field; one that is saving, was refused or has words in it stays. */
  const shut = () => setDraft((was) => (was?.text.trim() ? was : null));
  return { draft, setDraft, begin, shut };
}

/** A question typed in place. Enter or clicking away saves it under these skills. Esc drops it. */
/** `item`: the source he is asking from. A question lives under skills (D75), and is marked as one this source
 *  may answer: Collected lists only this source's questions (D219), so it would vanish as he asked it. */
export function AskQuestion({ skills, item, onClose, onChanged, notify, editor }: {
  skills: string[];
  item?: string;
  onClose?: () => void;
  onChanged: () => void;
  notify: Notify;
  editor?: ReturnType<typeof useQuestionDraft>;
}) {
  // The skill page opens the field itself. In the Reader it can already hold a refused question.
  const local = useQuestionDraft(true);
  const { draft, setDraft } = editor ?? local;
  const { text = "", busy, error } = draft ?? {};
  const cancel = () => (setDraft(null), onClose?.());
  // Asked (Enter) or dropped (Esc), focus goes back to the + that opened it; opened with nothing focused (a
  // click in WebKit, a key), to the panel's own Ask a question. A click away leaves it where it landed.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  const field = useRef<HTMLInputElement>(null);
  // Enter or Esc marks it; the give-back runs as the field goes (this unmounts), one tick later, and only if
  // focus is still on nothing then: a press or a focus elsewhere meanwhile wins. Nothing polls.
  const giving = useRef(false);
  const giveBack = () => void (giving.current = true);
  useEffect(() => {
    const f = field.current;
    const panel = f?.closest<HTMLElement>(".collected, .cp") ?? f?.closest<HTMLElement>(".skill-page") ?? f?.closest<HTMLElement>("section");
    return () => {
      if (!giving.current) return;
      setTimeout(() => {
        if (document.activeElement && document.activeElement !== document.body) return;
        // Ask one disappears while editing. Afterward the filter may leave only Clear.
        const plus = panel?.querySelector<HTMLElement>("button[aria-label='Ask a question'], button[aria-label='Add a question'], .desk-new, .qp-empty button, .cp-tools button:only-of-type");
        const to = opener && opener !== document.body && usable(opener) ? opener : plus;
        if (usable(to)) focusQuietly(to);
      });
    };
  }, [opener]);
  const add = async () => {
    if (!text.trim() || busy) return;
    const pending = { text, busy: true };
    setDraft(pending);
    try {
      // Not a `change` (change.ts): a failure is said in the field, not a toast, and its step needs the id the write
      // gives. Counted as one change being written instead, so a ⌘Z meanwhile waits for its step (F481).
      const r = await whileOut((async () => {
        const r = await ore<{ annotation: { id: string } }>("snippet", opt("text", text.trim()), "--intent=question", ...skills.map((s) => opt("skill", s)));
        // Two writes: if the second fails, the first is taken back, so a retry never leaves a question nobody can see.
        if (item)
          await ore("match", item, r.annotation.id).catch(async (e) => {
            await ore("annotate", r.annotation.id, "--status", "deleted").catch(() => {});
            throw e;
          });
        return r;
      })());
      // Asking goes on the history: ⌘Z takes the question back, ⇧⌘Z asks it again.
      const set = (status: string) => ore("annotate", r.annotation.id, "--status", status).then(() => onChanged());
      notify("Question added", "quiet", () => set("deleted"), () => set("open"));
      // The sheet can reopen with a new field while this save is out. Only close our own.
      setDraft((current) => current === pending ? null : current);
      if (field.current) {
        giveBack();
        onClose?.();
      }
      onChanged();
    } catch (e) {
      setDraft((current) => current === pending ? { text, error: errorText(e) } : current);
    }
  };
  return (
    <div className="q-ask">
      <input
        ref={field}
        autoFocus={!text}
        className="field"
        aria-label="New question"
        placeholder="What do you want to find out?"
        value={text}
        readOnly={busy}
        onChange={(e) => setDraft({ text: e.target.value })}
        onBlur={() => !busy && !error && document.hasFocus() && (text.trim() ? void add() : cancel())}
        onKeyDown={(e) => {
          keepKeysIn(e); // ⌘Z still reaches the app history
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter") {
            e.preventDefault();
            void add();
          } else if (e.key === "Escape") {
            e.preventDefault();
            giveBack();
            cancel();
          }
        }}
      />
      {error && <div className="ask-err">{error}</div>}
    </div>
  );
}

/** Open questions shown per group before "Show all". */
const CAP = 6;

export type QuestionsProps = {
  /** Mac Collected places this source's questions beside its other marks. */
  context?: { show: boolean; empty: boolean; rows: (rows: Map<string, ReactNode>) => ReactNode };
  item: string;
  /** The source's skills: their names head the list, and a question typed here is filed under them. */
  skills: Pick<Skill, "id" | "name" | "icon" | "color">[];
  quote: string | null;
  onClearQuote: () => void;
  onJumpQuote: (m: { quote: string; start?: number }) => void;
  onJumpHighlight: (id: string) => void;
  /** A question on a passage has the same quote command as its highlight. */
  quoteAction?: (id: string) => MenuAction[];
  notify: Notify;
  /** Shared by the Reader's Question button and the empty list's Ask one. */
  ask?: ReturnType<typeof useQuestionDraft>;
  /** What decides which questions are this source's, as saved (D75): its question highlights and its skills.
   *  The list reads again when it changes. */
  marked?: string;
};

type CollectedQuestions = QuestionsProps & {
  annotations: Annotation[];
  read: (exact: string, start?: number) => string;
  /** Collected's filter (D219): only the questions whose words (or his answer's) match. */
  filter?: string;
};

/** Questions for this source (D75), including matches and their own answer boxes. */
export function QuestionsPanel({ item, skills, quote, onClearQuote, onJumpQuote, onJumpHighlight, quoteAction, notify, ask, marked, filter, annotations, context, read }: CollectedQuestions) {
  const grouped = ask !== undefined;
  const { qs, setQs, failed, retrying, reload, retry, writing } = useQuestions("item", item, marked);
  const [open, setOpen] = useState<string | null>(null);
  const [wording, setWording] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const local = useQuestionDraft();
  const editor = ask ?? local;
  const asking = !!editor.draft;
  const listRef = useRef<HTMLDivElement>(null);
  const { setStatus, remove, reword } = useQuestionEdits(setQs, notify, writing);
  /** A question put back by ⌘Z: once drawn, it takes focus if focus fell to the page meanwhile. It stays owed for a
   *  moment, not one draw: the list read again after the undo draws the row anew, so focus put on the first row fell
   *  to the page with it (F355, CI on #731). He moving focus elsewhere ends it. */
  const refocus = useRef<{ id: string; until: number } | null>(null);
  useEffect(() => {
    const r = refocus.current;
    if (!r) return;
    const a = document.activeElement;
    const lost = !a || a === document.body;
    if (performance.now() > r.until || (!lost && !a.closest(`[data-q="${r.id}"], .qp-empty`))) return void (refocus.current = null);
    const el = listRef.current?.querySelector<HTMLButtonElement>(`[data-q="${r.id}"]`);
    if (el && lost) focusQuietly(el);
  }, [qs]);

  const dismiss = (q: Question) =>
    change(notify, {
      message: "Not answered here",
      out: writing,
      show: (on) => {
        if (on) return void setQs((l) => l && l.map((x) => (x.id === q.id ? { ...x, here: "skill", matches: x.matches.filter((m) => m.item !== item) } : x)));
        // Taken back: the question is put back as it was, and focus that fell to the page as it came (the empty
        // list's Ask one goes when the list fills) lands on it (F355).
        setQs((l) => l && l.map((x) => (x.id === q.id ? { ...x, here: q.here, matches: q.matches } : x)));
        refocus.current = { id: q.id, until: performance.now() + 3000 };
      },
      write: (on) => ore("match", item, q.id, ...(on ? ["--drop"] : [])),
      settled: reload,
    }).then((ok) => ok || reload());

  const find = filter?.trim();
  const byId = new Map(annotations.map((a) => [a.id, a]));
  const fromHere = (q: Question) => q.here === "from" && !q.typed ? read(q.exact, byId.get(q.id)?.anchor?.start ?? q.start) : undefined;
  const titleOf = (q: Question) => questionText(q, fromHere(q) ?? passageText(q.exact, true));
  const excerptOf = (q: Question, match = q.matches.find((m) => m.item === item)) =>
    !context ? "" : match?.quote ? read(match.quote, match.start) : fromHere(q) ?? "";
  const listed = (qs ?? []).filter((q) => !find || rankScore([titleOf(q), q.exact, excerptOf(q), byId.get(q.id)?.note ?? "", ...q.answers.map((a) => a.text)], find) > 0);
  const here = listed.filter((q) => q.here === "match");
  // In Collected only those asked in this source (D219): the skill's others are on its page, and here, under
  // "Key points" and "Highlights" from this source, they read as this source's.
  const rest = listed.filter((q) => q.here !== "match" && (!grouped || q.here === "from"));
  const shown = context || all || find ? rest : rest.slice(0, CAP);
  const show = !context || context.show;
  const order = [...here, ...shown];

  // ↑ ↓ move between questions, as in any list here; Enter or a click opens one.
  const onListKey = (e: ReactKeyboardEvent) => {
    const end = inTextField(e.nativeEvent) ? 0 : toEnd(e);
    if (!end && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = [...(listRef.current?.querySelectorAll<HTMLButtonElement>(".qp-row") ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = end ? rows.at(end < 0 ? 0 : -1) : rows[Math.max(0, Math.min(rows.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))];
    if (next) {
      e.preventDefault();
      e.stopPropagation();
      next.focus();
    }
  };

  const row = (q: Question) => {
    const match = q.matches.find((m) => m.item === item);
    const done = q.status === "done";
    const title = titleOf(q);
    const excerpt = excerptOf(q, match);
    const actions: MenuAction[] = [
      ...(done ? [] : [{ id: "answer", label: "Answer…", run: () => setOpen(q.id) }]),
      ...(match?.quote ? [{ id: "jump", label: "Jump to the passage", run: () => onJumpQuote({ quote: match.quote!, start: match.start }) }] : []),
      ...(q.here === "from" ? [{ id: "asked", label: "Show where it was asked", run: () => onJumpHighlight(q.id) }] : []),
      ...(q.item === item && quoteAction ? quoteAction(q.id) : []),
      ...(match && !done ? [{ id: "dismiss", label: "Not answered here", run: () => void dismiss(q) }] : []),
      ...(done ? [] : [{ id: "edit", label: "Edit question…", run: () => setWording(q.id) }]),
      { id: "copy", label: "Copy as Markdown", run: () => void copyQuestion(q, notify) },
      { id: "status", label: done ? "Reopen" : "Mark answered", run: () => void setStatus(q, done ? "open" : "done") },
      askFirst({ id: "delete", label: "Delete question", danger: true, divider: true, run: () => void remove(q) }, "Delete this question"),
    ];
    return (
      <WithMenu key={q.id} actions={actions} hold>
      <div className={`qp-q${open === q.id ? " open" : ""}${done ? " done" : ""}`}>
        <div className="qp-line">
          {wording === q.id ? <QuestionWords q={q} onSave={(t) => reword(q, t)} onClose={() => {
            setWording(null);
            requestAnimationFrame(() => usable(document.activeElement as HTMLElement) || listRef.current?.querySelector<HTMLButtonElement>(`[data-q="${q.id}"]`)?.focus());
          }} /> : <button className="qp-row" data-q={q.id} aria-expanded={open === q.id} onClick={() => setOpen(open === q.id ? null : q.id)} disabled={done}>
            {context ? <AskIcon className="cp-symbol question" size={20} aria-label="Question" /> : <span className="qp-icon" aria-hidden="true">?</span>}
            <span className="qp-text"><span><Formulas text={title} /></span>{excerpt && excerpt !== title && <span className="cp-quote">“<Formulas text={excerpt} />”</span>}</span>
          </button>}
          {!PHONE && <MoreButton label="Question actions" actions={actions} />}
        </div>
        {PHONE && (
          // No ⋯ on the phone: the actions he needs most stay as links under the question, and a hold has them all (real-use round 20).
          <div className="qp-sub">
            {match?.quote && (
              <button className="qp-link" onClick={() => onJumpQuote({ quote: match.quote!, start: match.start })}>
                Jump to the passage
              </button>
            )}
            {q.here === "from" && (
              <button className="qp-link" onClick={() => onJumpHighlight(q.id)}>
                Asked here
              </button>
            )}
            {match && !done && (
              <button className="qp-link quiet" onClick={() => void dismiss(q)}>
                Not answered here
              </button>
            )}
          </div>
        )}
        {open === q.id && (
          <AnswerBox
            q={q}
            item={item}
            quote={quote}
            notify={notify}
            onRewrite={reload}
            onWriting={writing}
            onClose={() => {
              setOpen(null);
              requestAnimationFrame(() => listRef.current?.querySelector<HTMLButtonElement>(`[data-q="${q.id}"]`)?.focus());
            }}
            onSaved={(s, how) => {
              onClearQuote();
              setQs((l) => l && l.map((x) => (x.id === q.id ? { ...x, status: s.question.status, answers: (s.question.answers ?? []).map((c) => ({ ...c, item_title: c.item === item ? "this source" : x.answers.find((a) => a.ts === c.ts)?.item_title })) } : x)));
              if (how !== "contribution") setOpen(null);
              announce(q, s, how, notify, reload);
            }}
          />
        )}
      </div>
      </WithMenu>
    );
  };

  return (
    <div className="qp" ref={listRef} onKeyDown={grouped ? undefined : onListKey}>
      {quote && !open && (
        <div className="qp-selection">
          <span>
            Your selection goes with your answer: <q>{quote}</q>
          </span>
          <Hint text="Don't use the selection">
            <button className="qp-x" aria-label="Don't use the selection" onClick={onClearQuote}>
              <X size={12} aria-hidden="true" />
            </button>
          </Hint>
        </div>
      )}
      {show && here.length > 0 && (
        <section>
          <h3 className="qp-group">May be answered here</h3>
          {here.map(row)}
        </section>
      )}
      <section>
        {!grouped && (
          <h3 className="qp-group">
            {skills.length ? skills.map((s) => <SkillSaid key={s.id} skill={s} />) : "Your questions"}
            <Hint text="Ask a question">
              <button className="icon-btn" aria-label="Ask a question" onClick={editor.begin}>
                <Plus size={12} weight="bold" aria-hidden="true" />
              </button>
            </Hint>
          </h3>
        )}
        {show && asking && (
          <AskQuestion
            editor={editor}
            skills={skills.map((s) => s.id)}
            item={item}
            notify={notify}
            onChanged={reload}
          />
        )}
        {show && failed && (
          <div className="empty-state err" role="alert">
            <p>{failed}</p>
            <button className="pill-btn" disabled={retrying} onClick={retry}>
              {retrying ? <Working label="Loading questions…" /> : "Try again"}
            </button>
          </div>
        )}
        {show && !failed && (!context || context.empty) && qs && !order.length && !asking && !find && (
          <p className="quiet qp-empty">
            {grouped ? "No open questions from this source." : "No open questions."}{" "}
            <button className="qp-link" onClick={(e) => {
              // As on + Question, give WebKit the actual opener instead of its scroller.
              focusQuietly(e.currentTarget);
              editor.begin();
            }}>
              Ask one
            </button>
          </p>
        )}
        {context ? context.rows(new Map(show ? shown.map((q) => [q.id, row(q)]) : [])) : shown.map(row)}
        {!context && rest.length > CAP && !find && (
          <button className="answered-toggle" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `Show all ${rest.length}`}
          </button>
        )}
      </section>
    </div>
  );
}
