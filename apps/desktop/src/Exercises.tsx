import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { change } from "./change";
import { ExerciseText } from "./ExerciseText";
import { escTaken, Hint } from "./Hint";
import { is } from "./keys";
import { WithMenu, type MenuAction } from "./Menu";
import { ore, opt, type CardFull } from "./ore";
import { X } from "./icons";
import { EditCard, editDrafts, sameText } from "./Review";
import { onBackdrop, Trap } from "./Trap";
import { errorText, typedLast, useFocusWhileMounted, useLibraryChanges, type Notify } from "./util";

// Typing in one exercise should not parse every other row's Markdown and formulas again.
const RowText = memo(ExerciseText);

type Card = Pick<CardFull, "id" | "state" | "kind" | "question" | "answer" | "rubric" | "item">;
type Text = { question: string; answer: string; points: string };
const textOf = (c: Card): Text => ({ question: c.question, answer: c.answer, points: c.rubric.join("\n") });

/** The exercises of one source or skill, to reword or retire outside a review (Tyler, 2026-12-01: a few clicks
 *  away, never in his face): opened from that source's or skill's menu, never shown on its page. A row opens
 *  Review's own editor; its right-click retires it. Every step is on the history. */
export function Exercises({ of, sourceOf, notify, onClose }: { of: { item: string } | { skill: string }; sourceOf?: (item: string) => string | undefined; notify: Notify; onClose: () => void }) {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Text>({ question: "", answer: "", points: "" });
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [again, setAgain] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  useFocusWhileMounted(panel);
  // The editor replaces its row. On a keyboard close the trap can already have put focus on
  // the sheet itself. Give it back to the row, unless he moved to another control during Save.
  const previousEditor = useRef<string | null>(null);
  useLayoutEffect(() => {
    const id = previousEditor.current;
    previousEditor.current = editing;
    if (id && !editing && typedLast() && (document.activeElement === document.body || document.activeElement === panel.current)) {
      panel.current?.querySelector<HTMLButtonElement>(`.exercise-row[data-id="${CSS.escape(id)}"]`)?.focus();
    }
  }, [editing]);
  const changes = useLibraryChanges();
  const key = "item" in of ? `--item=${of.item}` : `--skill=${of.skill}`;
  useEffect(() => {
    let live = true;
    // A read that takes a moment says so: an empty sheet looked broken (real-use round 16).
    const wait = setTimeout(() => live && setSlow(true), 400);
    ore<Card[]>("cards", key).then(
      (all) => live && (setError(""), setCards(all.filter((c) => c.state !== "retired"))),
      (e) => live && setError(errorText(e)),
    ).finally(() => (clearTimeout(wait), live && setSlow(false)));
    return () => void ((live = false), clearTimeout(wait));
  }, [key, changes, again]);

  const put = (id: string, t: Text) => setCards((cs) => cs && cs.map((c) => (c.id === id ? { ...c, question: t.question, answer: t.answer, rubric: t.points.split("\n").map((p) => p.trim()).filter(Boolean) } : c)));
  const points = (t: Text) => t.points.split("\n").map((p) => p.trim()).filter(Boolean);
  const draftPoints = points(draft);
  const ok = (c: Card) => !!draft.question.trim() && !!draft.answer.trim() && (c.kind !== "prompt" || draftPoints.length > 0);
  const save = async (c: Card) => {
    const was = textOf(c), now = { ...draft, points: draftPoints.join("\n") };
    if (!ok(c)) return;
    if (now.question === was.question && now.answer === was.answer && now.points === was.points) return cancel();
    setBusy(true);
    // Only what changed is written, so a field edited elsewhere meanwhile keeps its edit (F174).
    const write = (to: Text, from: Text) => {
      const set = [
        ...(to.question !== from.question ? [opt("question", to.question)] : []),
        ...(to.answer !== from.answer ? [opt("answer", to.answer)] : []),
        ...(to.points !== from.points ? points(to).map((p) => opt("point", p)) : []),
      ];
      // Key points can be changed, never emptied (`card set`): an exercise that had none keeps the ones he gave it.
      return set.length ? ore("card", "set", c.id, ...set) : Promise.resolve();
    };
    const saved = await change(notify, { message: "Exercise edit", kind: "quiet", key: c.id, show: (on) => put(c.id, on ? now : was), write: (on) => (on ? write(now, was) : write(was, now)) });
    setBusy(false);
    if (saved) (editDrafts.delete(c.id), setEditing(null));
  };
  const retire = (c: Card) => {
    const at = cards?.findIndex((x) => x.id === c.id) ?? 0;
    return change(notify, {
      message: "Exercise retired",
      key: c.id,
      show: (on) => setCards((cs) => cs && (on ? cs.filter((x) => x.id !== c.id) : cs.some((x) => x.id === c.id) ? cs : [...cs.slice(0, at), c, ...cs.slice(at)])),
      write: (on) => (on ? ore("card", "retire", c.id) : ore("card", "restore", c.id, opt("state", c.state))),
    });
  };
  // An edit he has not saved (typed, or its save failed) is Review's own kept draft: the editor opens on it again,
  // here or in Review, even after Ore reopens (F1076; real-use round 16), until it saves or he throws it away.
  /** The saved text the editor opened over: a draft is kept as typed over that, so saved text that changes
   *  meanwhile (the phone, the CLI) wins when it is opened again, as in Review. */
  const loaded = useRef<Text>({ question: "", answer: "", points: "" });
  const edit = (c: Card) => {
    const was = (loaded.current = textOf(c)), mine = editDrafts.get(c.id);
    if (mine && !sameText(mine.was, was)) editDrafts.delete(c.id);
    setDraft(mine && sameText(mine.was, was) ? { question: mine.question, answer: mine.answer, points: mine.points } : was);
    setEditing(c.id);
  };
  const open = cards?.find((c) => c.id === editing);
  const typed = !!editing && !sameText(draft, loaded.current);
  useEffect(() => {
    if (!editing || busy) return;
    if (typed) editDrafts.set(editing, { ...draft, was: loaded.current });
    else editDrafts.delete(editing);
  }, [editing, draft, typed, busy]);
  const cancel = () => (editing && editDrafts.delete(editing), setEditing(null));
  const actions = (c: Card): MenuAction[] => [
    { id: "edit-card", label: "Edit exercise", run: () => edit(c) },
    { id: "retire-card", label: "Retire exercise", divider: true, run: () => void retire(c) },
  ];
  const moveRow = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.nativeEvent.isComposing) return;
    const rows = [...panel.current!.querySelectorAll<HTMLButtonElement>(".exercise-row")];
    e.preventDefault();
    rows[rows.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
  };
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (open && is(e.nativeEvent, "finish")) return e.preventDefault(), void save(open);
    if (e.key !== "Escape" || escTaken(e.nativeEvent)) return;
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    // Esc throws the edit away (D211), then closes the list.
    if (editing) cancel();
    else onClose();
  };
  return (
    <div className="overlay" onMouseDown={onBackdrop(() => !typed && !busy && onClose())}>
      <Trap>
        <div ref={panel} tabIndex={-1} className="panel exercises" role="dialog" aria-modal="true" aria-label="Exercises" onKeyDown={onKeyDown}>
          <header className="exercises-head">
            <h2>Exercises</h2>
            <Hint text={<>Close <kbd>Esc</kbd></>}>
              <button tabIndex={0} className="skill-recall-close" aria-label="Close" onClick={() => !busy && onClose()}>
                <X size={14} weight="bold" aria-hidden="true" />
              </button>
            </Hint>
          </header>
          {error ? (
            <div className="exercises-none" role="alert">
              <span>Couldn’t read the exercises: {error}</span>
              <button tabIndex={0} className="settings-btn" onClick={() => (setError(""), setAgain((n) => n + 1))}>Try again</button>
            </div>
          ) : !cards ? (
            slow && <p className="exercises-none" role="status">Opening…</p>
          ) : !cards.length ? (
            <p className="exercises-none">No exercises yet.</p>
          ) : (
            <ul className="exercises-list">
              {cards.map((c) => (
                <li key={c.id}>
                  {editing === c.id ? (
                    <EditCard draft={draft} setDraft={setDraft} points={c.kind === "prompt"} ok={ok(c)} busy={busy} onSave={() => void save(c)} onCancel={cancel} />
                  ) : (
                    <WithMenu actions={() => actions(c)}>
                      <button tabIndex={0} className="exercise-row" data-id={c.id} onKeyDown={moveRow} onClick={() => edit(c)}>
                        <span className="exercise-q"><RowText text={c.question} inline="button" /></span>
                        <span className="exercise-a"><RowText text={c.answer} inline="button" /></span>
                        {/* A skill's exercises come from many sources, some worded alike: which one a row is from. */}
                        {"skill" in of && sourceOf?.(c.item ?? "") && <span className="exercise-from">{sourceOf(c.item!)}</span>}
                      </button>
                    </WithMenu>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Trap>
    </div>
  );
}
