import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { change } from "./change";
import { escTaken } from "./Hint";
import { is } from "./keys";
import { WithMenu, type MenuAction } from "./Menu";
import { ore, opt, type CardFull } from "./ore";
import { EditCard } from "./Review";
import { onBackdrop, Trap } from "./Trap";
import { errorText, useFocusWhileMounted, useLibraryChanges, type Notify } from "./util";

type Card = Pick<CardFull, "id" | "state" | "kind" | "question" | "answer" | "rubric">;
type Text = { question: string; answer: string; points: string };
const textOf = (c: Card): Text => ({ question: c.question, answer: c.answer, points: c.rubric.join("\n") });

/** The exercises of one source or skill, to reword or retire outside a review (Tyler, 2026-12-01: a few clicks
 *  away, never in his face): opened from that source's or skill's menu, never shown on its page. A row opens
 *  Review's own editor; its right-click retires it. Every step is on the history. */
export function Exercises({ of, notify, onClose }: { of: { item: string } | { skill: string }; notify: Notify; onClose: () => void }) {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Text>({ question: "", answer: "", points: "" });
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useFocusWhileMounted(panel);
  const changes = useLibraryChanges();
  const key = "item" in of ? `--item=${of.item}` : `--skill=${of.skill}`;
  useEffect(() => {
    let live = true;
    ore<Card[]>("cards", key).then(
      (all) => live && (setError(""), setCards(all.filter((c) => c.state !== "retired"))),
      (e) => live && setError(errorText(e)),
    );
    return () => void (live = false);
  }, [key, changes]);

  const put = (id: string, t: Text) => setCards((cs) => cs && cs.map((c) => (c.id === id ? { ...c, question: t.question, answer: t.answer, rubric: t.points.split("\n").map((p) => p.trim()).filter(Boolean) } : c)));
  const points = (t: Text) => t.points.split("\n").map((p) => p.trim()).filter(Boolean);
  const ok = !!draft.question.trim() && !!draft.answer.trim();
  const save = async (c: Card) => {
    const was = textOf(c), now = { ...draft, points: points(draft).join("\n") };
    if (!ok || (c.kind === "prompt" && !points(draft).length)) return;
    if (now.question === was.question && now.answer === was.answer && now.points === was.points) return setEditing(null);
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
    if (saved) setEditing(null);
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
  const edit = (c: Card) => (setDraft(textOf(c)), setEditing(c.id));
  const actions = (c: Card): MenuAction[] => [
    { id: "edit-card", label: "Edit exercise", run: () => edit(c) },
    { id: "retire-card", label: "Retire exercise", divider: true, run: () => void retire(c) },
  ];
  const onKeyDown = (e: ReactKeyboardEvent) => {
    const open = cards?.find((c) => c.id === editing);
    if (open && is(e.nativeEvent, "finish")) return e.preventDefault(), void save(open);
    if (e.key !== "Escape" || escTaken(e.nativeEvent)) return;
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    // Esc throws the edit away (D211), then closes the list.
    if (editing) setEditing(null);
    else onClose();
  };
  return (
    <div className="overlay" onMouseDown={onBackdrop(onClose)}>
      <Trap>
        <div ref={panel} tabIndex={-1} className="panel exercises" role="dialog" aria-modal="true" aria-label="Exercises" onKeyDown={onKeyDown}>
          {error ? (
            <p className="exercises-none" role="alert">Couldn’t read the exercises: {error}</p>
          ) : !cards ? null : !cards.length ? (
            <p className="exercises-none">No exercises yet.</p>
          ) : (
            <ul className="exercises-list">
              {cards.map((c) => (
                <li key={c.id}>
                  {editing === c.id ? (
                    <EditCard draft={draft} setDraft={setDraft} points={c.kind === "prompt"} ok={ok} busy={busy} onSave={() => void save(c)} onCancel={() => setEditing(null)} />
                  ) : (
                    <WithMenu actions={() => actions(c)}>
                      <button className="exercise-row" onClick={() => edit(c)}>
                        <span className="exercise-q">{c.question}</span>
                        <span className="exercise-a">{c.answer}</span>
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
