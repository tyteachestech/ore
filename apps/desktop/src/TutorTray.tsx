import { useId, useLayoutEffect, useRef, type RefObject } from "react";
import { closestCenter, DndContext, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, CaretRight, Clock, DotsSix, FileText, Paperclip, Pause, PencilSimple, Trash } from "./icons";
import { Grow } from "./Grow";
import { dropWithin } from "./drag";
import { Hint } from "./Hint";
import { still } from "./SideCursor";
import { MoreButton, WithMenu, type MenuAction } from "./Menu";
import type { Mention } from "./mentions";
import type { ChatFile, TutorChat, TutorDraft } from "./Tutor";

type Queued = NonNullable<TutorDraft["queued"]>[number];
const draftTitle = (q: TutorDraft) => q.input || (q.files?.length ? "Attachments" : "Selected words");
type Field = RefObject<HTMLTextAreaElement | null>;
type Props = { chat: TutorChat; busy: boolean; field: Field; openDraft: (id: string) => void };

/** One target per question, even while a queued question has its editor open. Stay in this list. */
function focusRow(from: Element | null, index: number) {
  const target = from?.closest("ol")?.querySelectorAll<HTMLElement>(".tray-body, .tray-edit textarea")[index];
  target?.focus();
  return target;
}

/** The two lists sit outside the transcript. Only questions under Queued will go on their own. */
export function TutorTray({ chat, busy, field, openDraft }: Props) {
  const { queued, saved } = chat.draft;
  const draftPrefix = useId();
  const tray = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const paused = !busy && queued?.[0]?.editing !== undefined;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  // A long list extends beyond the scrolled tray. Both edges bound a real drop.
  const overQueued = dropWithin(() => tray.current, dropWithin(() => list.current, closestCenter));
  const previous = useRef(queued);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = queued;
    const el = tray.current;
    const row = list.current?.lastElementChild;
    if (!el || !queued?.length || !(row instanceof HTMLElement)) return;
    // The tray scrolls. Its end may hold saved drafts after the last queued question.
    const last = queued.at(-1)!;
    if (!before?.some((q) => q.id === last.id)) {
      const top = row.offsetTop;
      const heading = el.querySelector(".tray-head")?.clientHeight ?? 0;
      el.scrollTop = Math.min(top - heading, top + row.offsetHeight - el.clientHeight + 5);
    } else if (before.length > queued.length && !el.contains(document.activeElement)) el.scrollTop = 0;
  }, [queued]);
  if (!queued?.length && !saved?.length) return null;

  return (
    <section ref={tray} className="tutor-tray" aria-label="Unsent questions">
      {!!queued?.length && (
        <div className="tray-section">
          <div className="tray-head">
            <h3>{paused ? <Pause size={15} aria-label="Paused while editing" /> : <Clock size={15} aria-hidden="true" />}Queued</h3>
          </div>
          <DndContext sensors={sensors} collisionDetection={overQueued}
            onDragEnd={({ active, over }) => { if (over) chat.moveWaiting(String(active.id), String(over.id)); }}>
            <SortableContext items={queued} strategy={verticalListSortingStrategy}>
              <ol ref={list} aria-label="Send order">
                {queued.map((q, i) => <WaitingMessage key={q.id} chat={chat} q={q} index={i} field={field} />)}
              </ol>
            </SortableContext>
          </DndContext>
        </div>
      )}
      {!!saved?.length && (
        <div className="tray-section">
          <div className="tray-head">
            <h3><FileText size={15} aria-hidden="true" />Saved drafts</h3>
          </div>
          <ol aria-label="Saved drafts">
            {saved.map((q, i) => (
              <li key={q.id}>
                <div className="ask-saved" role="group" aria-label={`Saved draft ${i + 1}`}>
                  <button className="tray-body" aria-label={`Open draft ${i + 1} — ${draftTitle(q)}`}
                    aria-describedby={hasContext(q.place, q.files) ? `${draftPrefix}-${i}` : undefined}
                    disabled={chat.attaching} onClick={() => openDraft(q.id)}
                    onKeyDown={(e) => {
                      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                      e.preventDefault();
                      e.stopPropagation();
                      focusRow(e.currentTarget, i + (e.key === "ArrowUp" ? -1 : 1));
                    }}>
                    <span>
                      <span className="tray-question">{marked(draftTitle(q), q.mentions)}</span>
                      <MessageContext place={q.place} files={q.files} id={`${draftPrefix}-${i}`} />
                    </span>
                    <CaretRight className="tray-open" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function hasContext(place?: TutorDraft["place"], files?: ChatFile[]) {
  return !!(place?.title || place?.scope?.name || place?.selected || files?.length);
}

function MessageContext({ place, files, id }: { place?: TutorDraft["place"]; files?: ChatFile[]; id: string }) {
  if (!hasContext(place, files)) return null;
  const title = place?.title || place?.scope?.name;
  return (
    <span className="tray-context" id={id}>
      {title && <span className="tray-source">{title}</span>}
      {files?.map((f) => <span className="tray-file" key={f.path}><Paperclip size={12} aria-hidden="true" />{f.name}</span>)}
      {place?.selected && <span className="tray-quote">“{place.selected}”</span>}
    </span>
  );
}

function WaitingMessage({ chat, q, index, field }: { chat: TutorChat; q: Queued; index: number; field: Field }) {
  const items = chat.draft.queued!;
  const row = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const moved = useRef(false);
  const context = useId();
  const { setNodeRef, setActivatorNodeRef, listeners, transform, transition, isDragging } = useSortable({
    id: q.id, disabled: items.length < 2,
  });
  // A reply can finish while the keyboard is on one of the waiting questions.
  useLayoutEffect(() => {
    const el = row.current;
    return () => { if (el?.contains(document.activeElement)) field.current?.focus(); };
  }, [field]);
  useLayoutEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    (editor.current ?? target.current)?.focus();
  }, [index]);
  const earlier = items[index - 1];
  const later = items[index + 1];
  const move = (other?: Queued) => {
    if (!other) return;
    moved.current = true;
    chat.moveWaiting(q.id, other.id);
  };
  const start = () => chat.editWaiting(q.id, q.turn.message);
  const finish = (save: boolean) => {
    if (save && !q.editing?.trim()) return;
    chat.finishWaiting(q.id, save);
    // The question may be sent immediately, in which case the composer is next.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) (target.current ?? field.current)?.focus();
    });
  };
  const neighbour = (by: number) => focusRow(row.current, index + by);
  const remove = () => {
    if (!neighbour(1) && !neighbour(-1)) field.current?.focus();
    chat.removeWaiting(q.id);
  };
  const actions: MenuAction[] = [
    { id: "edit", label: "Edit", hint: "↵", icon: <PencilSimple />, run: start },
    ...(earlier ? [{ id: "earlier", label: "Move earlier", hint: "⌥↑", icon: <ArrowUp />, run: () => move(earlier) }] : []),
    ...(later ? [{ id: "later", label: "Move later", hint: "⌥↓", icon: <ArrowDown />, run: () => move(later) }] : []),
    { id: "remove", label: "Remove", hint: "⌫", icon: <Trash />, run: remove },
  ];
  const place = { ...q.turn, scope: q.page[0] };
  const details = <MessageContext place={place} files={q.turn.files} id={context} />;
  const description = hasContext(place, q.turn.files) ? context : undefined;
  return (
    <li ref={setNodeRef} className={isDragging ? "tray-dragging" : undefined}
      style={{ transform: CSS.Translate.toString(transform && { ...transform, x: 0 }), transition: still() ? "none" : transition }}>
      <div ref={row} className="ask-queued" role="group" aria-label={`Waiting message ${index + 1}`}>
        <span className="tray-grip" aria-hidden="true" ref={setActivatorNodeRef} {...listeners}>
          {index + 1}{items.length > 1 && <DotsSix size={16} aria-hidden="true" />}
        </span>
        {q.editing === undefined ? (
          <>
            <WithMenu actions={actions} keepFocus>
              <Hint text={<>Edit question <kbd>↵</kbd></>}>
                <button className="tray-body" ref={target} aria-label={`Edit the waiting message — ${q.turn.message}`} aria-describedby={description}
                  onClick={start} onKeyDown={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                      e.preventDefault();
                      e.stopPropagation();
                      const by = e.key === "ArrowUp" ? -1 : 1;
                      if (e.altKey) move(items[index + by]);
                      else neighbour(by);
                    } else if (!e.altKey && (e.key === "Backspace" || e.key === "Delete")) {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!e.repeat) remove();
                    }
                  }}>
                  <span className="tray-question">{marked(q.turn.message, q.turn.mentions ?? [])}</span>
                  {details}
                </button>
              </Hint>
            </WithMenu>
            <MoreButton label={`Options for question ${index + 1}`} className="icon-btn tray-more" actions={actions} keepFocus />
          </>
        ) : (
          <div className="tray-edit" onKeyDown={(e) => {
            if (e.key !== "Escape" || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat) finish(false);
          }}>
            <Grow ref={editor} className="field" aria-label="Edit waiting message" aria-describedby={description} autoFocus value={q.editing}
              onChange={(e) => chat.editWaiting(q.id, e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || e.key !== "Enter" || e.shiftKey) return;
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat) finish(true);
              }} />
            {details}
            {!q.editing.trim() && <span role="alert">Type a question or cancel.</span>}
            <div className="waiting-actions">
              {items.length > 1 && <>
                <Hint text="Move earlier"><button className="icon-btn" aria-label="Move up" disabled={!earlier} onClick={() => move(earlier)}><ArrowUp size={14} aria-hidden="true" /></button></Hint>
                <Hint text="Move later"><button className="icon-btn" aria-label="Move down" disabled={!later} onClick={() => move(later)}><ArrowDown size={14} aria-hidden="true" /></button></Hint>
              </>}
              <Hint text={<>Cancel <kbd>Esc</kbd></>}><button className="pill-btn" aria-label="Cancel editing" onClick={() => finish(false)}>Cancel</button></Hint>
              <Hint text={<>Save <kbd>↵</kbd></>}><button className="pill-btn" aria-label="Save waiting message" disabled={!q.editing.trim()} onClick={() => finish(true)}>Save</button></Hint>
            </div>
          </div>
        )}
      </div>
    </li>
  );
}

/** His message with each @name it points at in the accent colour. */
export function marked(text: string, mentions: Mention[]) {
  if (!mentions.length) return text;
  const names = mentions.map((m) => `@${m.name}`).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");
  return text.split(re).map((part, i) => (names.includes(part) ? <span key={i} className="tutor-at">{part}</span> : part));
}
