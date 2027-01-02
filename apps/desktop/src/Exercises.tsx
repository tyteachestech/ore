import { ExerciseText } from "./ExerciseText";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { change } from "./change";
import { escTaken, Hint } from "./Hint";
import { inTextField, is, label, useKeymap } from "./keys";
import { askFirst, WithMenu, type MenuAction } from "./Menu";
import { useMore } from "./more";
import { ore, opt, PHONE, type CardFull } from "./ore";
import { CaretRight, MagnifyingGlass, X } from "./icons";
import { citeExercise, citeExercises, copyCited } from "./cite";
import { EditCard, editDrafts, sameText } from "./Review";
import { letDown, sheetLayer, useSwipeDown } from "./phone/sheet";
import { onBackdrop, Trap } from "./Trap";
import { errorText, useFocusWhileMounted, useLibraryChanges, type Notify } from "./util";

type Card = Pick<CardFull, "id" | "state" | "kind" | "question" | "answer" | "rubric" | "item" | "annotation">;
type Text = { question: string; answer: string; points: string };
const CROWDED = 8;
/** The exercises whose question, answer or source holds every word of `find`. */
export function matching<C extends Pick<Card, "question" | "answer" | "item">>(cards: C[], find: string, sourceOf?: (item: string) => string | undefined): C[] {
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length ? cards.filter((c) => {
    const all = `${c.question} ${c.answer} ${sourceOf?.(c.item ?? "") ?? ""}`.toLowerCase();
    return words.every((w) => all.includes(w));
  }) : cards;
}
const textOf = (c: Card): Text => ({ question: c.question, answer: c.answer, points: c.rubric.join("\n") });

/** The exercises of one source or skill, to reword or retire outside a review (Tyler, 2026-12-01: a few clicks
 *  away, never in his face): opened from that source's or skill's menu, never shown on its page. A row opens
 *  Review's own editor; its right-click retires it. Every step is on the history. */
export function Exercises({ of, sourceOf, notify: toast, onOpenSource, onClose }: { /** Opens where an exercise came from, at its passage. */ onOpenSource?: (item: string, at?: string) => void } & { of: { item: string } | { skill: string }; sourceOf?: (item: string) => string | undefined; notify: Notify; onClose: () => void }) {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Text>({ question: "", answer: "", points: "" });
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [again, setAgain] = useState(0);
  const [gone, setGone] = useState<Card[]>([]);
  const [showGone, setShowGone] = useState(false);
  const [find, setFind] = useState("");
  const keys = useKeymap();
  /** Why a change failed: on the iPhone the sheet stands over the toast that says it. */
  const [failed, setFailed] = useState("");
  const notify = useCallback<Notify>((...said) => {
    if (PHONE) setFailed(said[1] === "error" ? said[0] : "");
    return toast(...said);
  }, [toast]);
  const panel = useRef<HTMLDivElement>(null);
  const panelRef = useMore(panel);
  useFocusWhileMounted(panel);
  const changes = useLibraryChanges();
  const key = "item" in of ? `--item=${of.item}` : `--skill=${of.skill}`;
  useEffect(() => {
    let live = true;
    // A read that takes a moment says so: an empty sheet looked broken (real-use round 16).
    const wait = setTimeout(() => live && setSlow(true), 400);
    ore<Card[]>("cards", key).then(
      (all) => live && (setError(""), setCards(all.filter((c) => c.state !== "retired")), setGone(all.filter((c) => c.state === "retired"))),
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
      show: (on) => (setGone((cs) => (on ? [c, ...cs.filter((x) => x.id !== c.id)] : cs.filter((x) => x.id !== c.id))), setCards((cs) => cs && (on ? cs.filter((x) => x.id !== c.id) : cs.some((x) => x.id === c.id) ? cs : [...cs.slice(0, at), c, ...cs.slice(at)]))),
      write: (on) => (on ? ore("card", "retire", c.id) : ore("card", "restore", c.id, opt("state", c.state))),
    });
  };
  /** A retired exercise, back in review on the schedule it had: one he answered before comes back as live, by its reviews. */
  const bringBack = (c: Card) => change(notify, {
    message: "Exercise brought back",
    key: c.id,
    show: (on) => (setGone((cs) => (on ? cs.filter((x) => x.id !== c.id) : cs.some((x) => x.id === c.id) ? cs : [c, ...cs])), setCards((cs) => cs && (on ? [...cs.filter((x) => x.id !== c.id), { ...c, state: "draft" }] : cs.filter((x) => x.id !== c.id)))),
    write: (on) => (on ? ore("card", "restore", c.id, opt("state", "draft")) : ore("card", "retire", c.id)),
  });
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
  const shown = cards && matching(cards, find, "skill" in of ? sourceOf : undefined);
  const lost = matching(gone, find, "skill" in of ? sourceOf : undefined);
  const copy = (cs: Card[]) => {
    const out = cs.map((c) => (c.kind === "prompt" ? c : { question: c.question, answer: c.answer }));
    void copyCited(out.length === 1 ? citeExercise(out[0]!) : citeExercises(out)).then(() => notify("Copied as Markdown"), (e) => notify(errorText(e), "error"));
  };
  /** The row the keys are on. */
  const rowAt = () => shown?.find((c) => c.id === (document.activeElement as HTMLElement | null)?.dataset.exercise);
  const field = useRef<HTMLInputElement>(null);
  /** ↑ ↓ walk the rows, from the find field too, as in any Mac list; the top one goes back up to the field. */
  const walk = (by: 1 | -1) => {
    const rows = [...(panel.current?.querySelectorAll<HTMLElement>("[data-exercise]") ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const to = at < 0 ? (by > 0 ? rows[0] : undefined) : rows[at + by];
    if (to) (to.focus(), to.scrollIntoView({ block: "nearest" }));
    else if (at === 0 && by < 0) field.current?.focus();
  };
  const actions = (c: Card): MenuAction[] => [
    { id: "edit-card", label: "Edit exercise", run: () => edit(c) },
    ...("skill" in of && onOpenSource && c.item && sourceOf?.(c.item) ? [{ id: "source", label: "Open in source", run: () => (onClose(), onOpenSource(c.item, c.annotation)) }] : []),
    { id: "copy", label: "Copy as Markdown", hint: label(keys.copy), run: () => copy([c]) },
    ...(shown && shown.length > 1 ? [{ id: "copy-all", label: `Copy all ${shown.length}`, run: () => copy(shown) }] : []),
    PHONE && c.state === "draft"
      ? askFirst({ id: "retire-card", label: "Delete exercise", danger: true, divider: true, run: () => void retire(c) }, "Delete this exercise")
      : { id: "retire-card", label: "Retire exercise", divider: true, run: () => void retire(c) },
  ];
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (open && is(e.nativeEvent, "finish")) return e.preventDefault(), void save(open);
    const plain = !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey, on = rowAt();
    if (!editing && !busy && plain && (e.key === "ArrowDown" || e.key === "ArrowUp")) return e.preventDefault(), walk(e.key === "ArrowDown" ? 1 : -1);
    if (!editing && is(e.nativeEvent, "filter") && field.current) return e.preventDefault(), e.stopPropagation(), field.current.select();
    if (!editing && !inTextField(e.nativeEvent) && getSelection()?.isCollapsed !== false && is(e.nativeEvent, "copy") && shown?.length) return e.preventDefault(), copy(on ? [on] : shown);
    if (on && !busy && !editing && (plain || e.metaKey) && e.key === "Backspace") {
      e.preventDefault();
      const rows = [...panel.current!.querySelectorAll<HTMLElement>("[data-exercise]")], i = rows.indexOf(document.activeElement as HTMLElement);
      (rows[i + 1] ?? rows[i - 1] ?? panel.current)?.focus();
      return void retire(on);
    }
    // Esc clears what he was finding first, as any Mac search field does.
    if (e.key === "Escape" && find && !editing && !escTaken(e.nativeEvent)) return e.preventDefault(), e.stopPropagation(), setFind("");
    if (e.key !== "Escape" || escTaken(e.nativeEvent)) return;
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    // Esc throws the edit away (D211), then closes the list.
    if (editing) cancel();
    else onClose();
  };
  // A sheet on the iPhone. Words he has not saved hold it open, from a pull as from a tap outside (F1176).
  useSwipeDown(panel, onClose, PHONE && !typed && !busy);
  const close = () => letDown(panel.current, onClose);
  return sheetLayer(
    <div className="overlay" onMouseDown={onBackdrop(() => !typed && !busy && close())}>
      <Trap>
        <div ref={panelRef} tabIndex={-1} className={`panel exercises${PHONE ? " sheet" : ""}`} role="dialog" aria-modal="true" aria-label="Exercises" onKeyDown={onKeyDown}>
          <header className="exercises-head">
            <h2>Exercises</h2>
            <Hint text={<>Close <kbd>Esc</kbd></>}>
              <button className="skill-recall-close" aria-label="Close" onClick={() => !busy && close()}>
                <X size={14} weight="bold" aria-hidden="true" />
              </button>
            </Hint>
          </header>
          {failed && <p className="exercises-none err" role="alert">{failed}</p>}
          {cards && cards.length + gone.length > CROWDED && (
            <label className="exercises-find">
              <MagnifyingGlass size={13} aria-hidden="true" />
              <input ref={field} type="search" value={find} placeholder="Find an exercise" aria-label="Find an exercise" spellCheck={false} autoCorrect="off" autoCapitalize="off" onChange={(e) => setFind(e.target.value)} />
            </label>
          )}
          {error ? (
            <div className="exercises-none" role="alert">
              <span>Couldn’t read the exercises: {error}</span>
              <button className="settings-btn" onClick={() => (setError(""), setAgain((n) => n + 1))}>Try again</button>
            </div>
          ) : !cards ? (
            slow && <p className="exercises-none" role="status">Opening…</p>
          ) : !cards.length ? (
            <p className="exercises-none">No exercises yet.</p>
          ) : !shown!.length ? (
            <p className="exercises-none" role="status">No exercise matches “{find.trim()}”.</p>
          ) : (
            <ul className="exercises-list">
              {shown!.map((c) => (
                <li key={c.id}>
                  {editing === c.id ? (
                    <EditCard draft={draft} setDraft={setDraft} points={c.kind === "prompt"} ok={ok} busy={busy} onSave={() => void save(c)} onCancel={cancel} />
                  ) : (
                    <WithMenu actions={() => actions(c)} hold>
                      <button className="exercise-row" data-exercise={c.id} onClick={() => edit(c)}>
                        <span className="exercise-q"><ExerciseText text={c.question} inline /></span>
                        <span className="exercise-a"><ExerciseText text={c.answer} inline /></span>
                        {/* A skill's exercises come from many sources, some worded alike: which one a row is from. */}
                        {"skill" in of && sourceOf?.(c.item ?? "") && <span className="exercise-from">{sourceOf(c.item)}</span>}
                      </button>
                    </WithMenu>
                  )}
                </li>
              ))}
            </ul>
          )}
          {/* Retire is not delete: what he retired outside an Undo's reach is here to bring back. */}
          {cards && lost.length > 0 && (
            <section className="exercises-gone" aria-label="Retired exercises">
              <button className="exercises-more" aria-expanded={showGone || !!find.trim()} onClick={() => setShowGone((v) => !v)}>
                {lost.length} retired <CaretRight size={10} weight="bold" aria-hidden="true" />
              </button>
              {(showGone || !!find.trim()) && (
                <ul className="exercises-list">
                  {lost.map((c) => (
                    <li key={c.id} className="exercise-gone">
                      <span className="exercise-q"><ExerciseText text={c.question} inline /></span>
                      <button className="settings-btn" aria-label={`Bring back “${c.question}”`} onClick={() => void bringBack(c)}>Bring back</button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </Trap>
    </div>
  );
}
