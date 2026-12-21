import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { change } from "./change";
import { escTaken, Hint } from "./Hint";
import { is } from "./keys";
import { WithMenu, type MenuAction } from "./Menu";
import { ore, opt, PHONE, type CardFull } from "./ore";
import { X } from "./icons";
import { cn } from "@/lib/utils";
import { X as LX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { EditCard, editDrafts, sameText } from "./Review";
import { onBackdrop, Trap } from "./Trap";
import { errorText, useFocusWhileMounted, useLibraryChanges, type Notify } from "./util";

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
  const ok = !!draft.question.trim() && !!draft.answer.trim();
  const save = async (c: Card) => {
    const was = textOf(c), now = { ...draft, points: points(draft).join("\n") };
    if (!ok || (c.kind === "prompt" && !points(draft).length)) return;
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
        <div ref={panel} tabIndex={-1} className={cn("panel exercises", !PHONE && "rounded-lg border border-solid border-border bg-background font-sans shadow-lg [&_.exercise-a]:text-muted-foreground [&_.exercise-from]:text-xs [&_.exercise-from]:text-muted-foreground [&_.exercise-row]:rounded-md [&_.exercise-row:hover]:bg-accent/50 [&_.exercises-none]:text-sm [&_.exercises-none]:text-muted-foreground")} role="dialog" aria-modal="true" aria-label="Exercises" onKeyDown={onKeyDown}>
          <header className={cn("exercises-head", !PHONE && "[&_h2]:font-sans [&_h2]:text-lg [&_h2]:font-semibold")}>
            <h2>Exercises</h2>
            <Hint text={<>Close <Kbd>Esc</Kbd></>}>
              {PHONE ? (
                <button className="skill-recall-close" aria-label="Close" onClick={() => !busy && onClose()}>
                  <X size={14} weight="bold" aria-hidden="true" />
                </button>
              ) : (
                <Button variant="ghost" size="icon-sm" className="skill-recall-close size-7 text-muted-foreground" aria-label="Close" onClick={() => !busy && onClose()}>
                  <LX aria-hidden="true" />
                </Button>
              )}
            </Hint>
          </header>
          {error ? (
            <div className="exercises-none" role="alert">
              <span>Couldn’t read the exercises: {error}</span>
              {PHONE ? (
                <button className="settings-btn" onClick={() => (setError(""), setAgain((n) => n + 1))}>Try again</button>
              ) : (
                <Button variant="outline" size="sm" className="settings-btn font-sans" onClick={() => (setError(""), setAgain((n) => n + 1))}>Try again</Button>
              )}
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
                    <EditCard draft={draft} setDraft={setDraft} points={c.kind === "prompt"} ok={ok} busy={busy} onSave={() => void save(c)} onCancel={cancel} />
                  ) : (
                    <WithMenu actions={() => actions(c)}>
                      <button className="exercise-row" onClick={() => edit(c)}>
                        <span className="exercise-q">{c.question}</span>
                        <span className="exercise-a">{c.answer}</span>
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
