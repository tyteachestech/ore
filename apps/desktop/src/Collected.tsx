import { hasMark, markText, triedText } from "../../../packages/core/src/marks";
import { inTextField, keepKeysIn } from "./keys";
import { toEnd } from "./typeahead";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { Hint } from "./Hint";
import { MoreButton, WithMenu, type MenuAction } from "./Menu";
import { still } from "./still";
import { KeepIcon, AskIcon, KeyPointIcon, TryIcon, CaretRight, Plus, Stack } from "./icons";
import { INTENTS, PHONE, type Annotation, type Intent } from "./ore";
import { codeIn, passagesIn } from "./text";
import { Formulas } from "./ExerciseText";
import { rankScore } from "./match";
import { focusQuietly, load, save } from "./util";
import { QuestionsPanel, type QuestionsProps } from "./Questions";
import { headingAt, sourceHeadings } from "./source-headings";

// D118: one highlight; a key point (`card` in the files) is a highlight he marked to come back, and the AI
// plans the cards from all of them: the day after a sitting while he is still reading (D180), and at the finish.
export const LABEL: Record<Intent, string> = { keep: "Highlight", card: "Key point", question: "Question", apply: "Try it" };
export const ICON: Record<Intent, typeof KeepIcon> = { keep: KeepIcon, card: KeyPointIcon, question: AskIcon, apply: TryIcon };
/** What each mark means, said on hover where he picks it. */
export const MEANS: Record<Intent, string> = {
  keep: "Exercises are planned from your highlights the next day",
  card: "Make sure this comes back in review",
  question: "Something to find out",
  apply: "A technique to try on your own work, then check off",
};
/** Highlights that are a generative step pop on their own (D65); any type pops when he writes a note on it. */
const noted = (a: Annotation, i: Intent) => !!markText(a, i === "card" ? "keep" : i).trim();
const CELEBRATE: Intent[] = ["card", "question", "apply"];
/** How many dots of ore a highlight sends to its chip. */
const ORE = 6;
/** Keyboard entry and movement skip the draft and questions answered this visit. */
export const COLLECTED_ROW = ".cp-row:not(.cp-add), .qp-row:not(:disabled)";
const PLURAL: Record<Intent, string> = { keep: "Highlights", card: "Key points", question: "Questions", apply: "To try" };
const ONE: Record<Intent, string> = { keep: "Highlight", card: "Key point", question: "Question", apply: "To try" };
/** A chip's count in words: "1 Question", "3 Key points". */
export const collectedCount = (i: Intent, n: number) => `${n} ${(n === 1 ? ONE : PLURAL)[i]}`;

type Props = {
  anns: Annotation[];
  /** False until the saved highlights have loaded, so opening a source never pops. */
  ready: boolean;
  /** Where a highlight sits on screen, for the fly-in. */
  rectOf: (id: string) => DOMRect | undefined;
  kind?: Intent | null;
  /** The type whose count he pressed; none for the one count that stands for them all. */
  onOpen: (intent?: Intent) => void;
  /** How much of it fits in the toolbar: a chip per type, one chip for all (as on the phone), or none. */
  fit?: Fit;
};
export type Fit = "all" | "one" | "none";


/** D64: what he has collected in this source, at the bottom center of the reader. Each new
 *  highlight flies into its type's chip, which pops; a click opens the Collected tab. */
export function Collected({ anns, ready, rectOf, onOpen, kind, fit = "all" }: Props) {
  const [pop, setPop] = useState<{ intent: Intent; n: number } | null>(null);
  const chips = useRef(new Map<Intent, HTMLElement>());
  const prev = useRef<Map<string, Annotation> | null>(null);
  const fly = useRef<{ intent: Intent; from: DOMRect } | null>(null);
  /** Bumped for each flight, so a plain highlight's ore flies without the chip's pop. */
  const [flown, setFlown] = useState(0);

  const counts = useMemo(() => {
    const c: Record<Intent, number> = { keep: 0, card: 0, question: 0, apply: 0 };
    for (const a of anns) for (const i of INTENTS) if (hasMark(a, i)) c[i]++;
    return c;
  }, [anns]);

  // Thinking pops, clicking doesn't (D65): a new Card or Question, a highlight changed to one, or a
  // note written on any highlight flies into its type's chip. A plain Keep is listed quietly. A
  // pending id swapped for the saved one changes no count, so it pops only once.
  useEffect(() => {
    if (!ready) return;
    const now = new Map(anns.map((a) => [a.id, a]));
    const before = prev.current;
    prev.current = now;
    if (!before) return;
    const count = (m: typeof now, i: Intent, withText = false) => [...m.values()].filter((v) => hasMark(v, i) && (!withText || noted(v, i))).length;
    const grew = INTENTS.find((i) => (CELEBRATE.includes(i) && count(now, i) > count(before, i)) || count(now, i, true) > count(before, i, true));
    // A plain highlight is still collected (D240): its ore flies to the chip, which counts it without the pop.
    const plain = !grew && count(now, "keep") > count(before, "keep") && now.size > before.size ? anns.find((a) => hasMark(a, "keep") && !before.has(a.id)) : undefined;
    if (!grew && !plain) return;
    const id = grew ? anns.find((a) => {
      const was = before.get(a.id);
      return hasMark(a, grew) && (!was || !hasMark(was, grew) || (noted(a, grew) && !noted(was, grew)));
    })?.id : plain!.id;
    const from = id ? rectOf(id) : undefined;
    if (from && !still()) {
      fly.current = { intent: grew ?? "keep", from };
      setFlown((n) => n + 1);
    }
    if (grew) setPop((p) => ({ intent: grew, n: (p?.n ?? 0) + 1 }));
  }, [anns, ready]);
  useEffect(() => {
    if (!pop) return;
    // A second mark before +1 clears restarts the same pop. Replacing the button
    // would drop a press or keyboard focus when the feedback changes.
    if (!PHONE && pop.n > 1) {
      const chip = chips.current.get(pop.intent);
      for (const a of chip?.getAnimations?.() ?? []) {
        if ("animationName" in a && a.animationName === "collected-pop") a.currentTime = 0;
      }
    }
    const t = setTimeout(() => setPop(null), 1760); // past the "+1" (820ms in, 900ms long: styles.css)
    return () => clearTimeout(t);
  }, [pop]);

  // Ore of the type's colour lifts off the passage and lands in its chip (D240): a few loose dots, one after
  // another, each on its own arc (after render: a first highlight of a type adds the chip).
  useLayoutEffect(() => {
    const f = fly.current;
    const chip = f && chips.current.get(f.intent);
    fly.current = null;
    if (!f || !chip) return;
    const to = (PHONE ? chip.querySelector("svg") ?? chip : chip).getBoundingClientRect();
    const x1 = to.left + (PHONE ? to.width / 2 : 16), y1 = to.top + to.height / 2;
    for (let i = 0; i < ORE; i++) {
      const dot = document.createElement("div");
      dot.className = `collect-fly ${f.intent}`;
      document.body.append(dot);
      const x0 = f.from.left + f.from.width * (0.12 + i * 0.15), y0 = f.from.top + Math.min(f.from.height / 2, 14);
      dot.animate(
        [
          { transform: `translate(${x0}px, ${y0}px) scale(0.4)`, opacity: 0 },
          { transform: `translate(${x0 + (x1 - x0) * 0.4}px, ${Math.min(y0, y1) - 40 - i * 4}px) scale(1)`, opacity: 1, offset: 0.4 },
          { transform: `translate(${x1}px, ${y1}px) scale(0.6)`, opacity: 0.9 },
        ],
        { duration: 800, delay: i * 60, easing: "cubic-bezier(.5,0,.3,1)", fill: "both" }, // held where it lands: let go, it stood in the corner of the window until removed
      ).finished.finally(() => dot.remove());
    }
  }, [flown]);

  const total = anns.length;
  if ((!total && !PHONE) || fit === "none") return null;
  const shown = INTENTS.filter((i) => counts[i] > 0);

  // The phone keeps one Collected button in reach even before his first highlight. A narrow Mac
  // toolbar shares the single count once there is something to show.
  if (PHONE || fit === "one")
    return (
      <div className="collected" role="group" aria-label="Collected in this source">
        <button
          ref={(el) => INTENTS.forEach((i) => void (el ? chips.current.set(i, el) : chips.current.delete(i)))}
          className={`collected-chip all${pop ? " pop" : ""}`}
          aria-label={`${total} collected`}
          onClick={() => onOpen()}
        >
          {/* On the phone only the icon pops. Keep the tap target through the whole animation. */}
          {pop && <span key={`plus-${pop.n}`} className="plus" aria-hidden="true">+1</span>}
          {PHONE && <Stack key={pop?.n} size={16} aria-hidden="true" />}
          {total ? `Collected ${total}` : "Collected"}
        </button>
      </div>
    );

  return (
    <div className="collected" role="group" aria-label="Collected in this source">
      {shown.map((i) => {
        const Glyph = ICON[i];
        const popping = pop?.intent === i;
        return (
          <Hint key={i} text={`${collectedCount(i, counts[i]).toLowerCase()} collected here`} keys="collected" side="top">
            <button
              ref={(el) => void (el ? chips.current.set(i, el) : chips.current.delete(i))}
              className={`collected-chip ${i}${popping ? " pop" : ""}`}
              aria-label={collectedCount(i, counts[i])}
              aria-pressed={kind === i}
              onClick={() => onOpen(i)}
            >
              {popping && <span key={pop.n} className="plus" aria-hidden="true">+1</span>}
              <Glyph size={15} weight="fill" aria-hidden="true" />
              {counts[i]}
            </button>
          </Hint>
        );
      })}
    </div>
  );
}

/** Collected in reading order, grouped by the passage's section. The phone keeps its
 *  folding lists by type. Both use the Reader's jumps, menus and retained drafts. */
export function CollectedPanel({ anns, timeOf, adding, onAdding, onEdit, addAsk, focusAdd, onAdd, onJump, onAsk, questions, actions, filter, body, kind, onKind, fit }: {
  anns: Annotation[];
  /** A video source: the time each highlight is spoken, for the row's right edge. */
  timeOf?: (a: Annotation) => string | null;
  /** The key point field (a line of his own, here) is open, with what he had typed (kept when a save fails). */
  adding: string | null;
  onAdding: (on: boolean) => void;
  /** Each edit of the key point field: kept by the Reader, so closing the group or the tab keeps it. */
  onEdit: (line: string) => void;
  /** Each explicit request opens the group and focuses its field once. A restored draft does neither. */
  addAsk: number;
  focusAdd: RefObject<boolean>;
  onAdd: (line: string) => void;
  onJump: (id: string) => void;
  onAsk: () => void;
  /** The Questions group's own list (answering, matches: D75). */
  questions: QuestionsProps;
  /** A row's ⋯ and right-click menu: the popup's actions, without opening the passage. */
  actions?: (a: Annotation) => MenuAction[];
  /** What the tab's filter holds (D219): only the rows whose passage, note or key point match, every group
   *  open, a group with none hidden. */
  filter?: string;
  body: string;
  kind: Intent | null;
  onKind: (kind: Intent | null) => void;
  fit: Fit;
}) {
  const headings = useMemo(() => PHONE ? [] : sourceHeadings(body, true), [body]);
  const read = useMemo(() => passagesIn(body, true), [body]);
  const passage = (a: Annotation) => read(a.exact, a.anchor?.start ?? a.start);
  const code = useMemo(() => codeIn(body), [body]);
  /** A highlight of nothing but code reads as it does on the page: its letters, its lines. */
  const isCode = (a: Annotation) => code(a.exact, a.anchor?.start ?? a.start);
  const questionProps = { ...questions, annotations: anns, filter, read };
  const [shut, setShut] = useState<Set<string>>(() => new Set((load("ore.collected.shut") ?? "keep").split(",").filter(Boolean)));
  const setOpen = (g: string, open: boolean) => {
    const next = new Set(shut);
    if (open) next.delete(g);
    else next.add(g);
    save("ore.collected.shut", [...next].join(","));
    setShut(next);
  };
  useLayoutEffect(() => {
    if (PHONE && focusAdd.current && shut.has("card")) setOpen("card", true);
  }, [addAsk]);
  const find = filter?.trim() ?? "";
  // Filtered, rows keep reading order: a passage has no title to rank by.
  const sorted = [...anns]
    .sort((a, b) => (a.anchor?.start ?? a.start) - (b.anchor?.start ?? b.start));
  const isShut = (g: string) => !find && shut.has(g);
  const matches = (a: Annotation, i: Intent) => !find ||
    rankScore([markText(a, "keep"), i === "apply" ? markText(a, "apply") : "", passage(a)], find) > 0;
  const of = (i: Intent) => sorted.filter((a) => hasMark(a, i) && matches(a, i));

  const box = useRef<HTMLDivElement>(null);
  // After a type is picked or cleared, the first row of the list as drawn takes focus, once that list is drawn: a
  // frame that came first focused a row the filter then took away, and focus fell to the page (F2234).
  const focusFirst = useRef(false);
  useLayoutEffect(() => {
    if (!focusFirst.current) return;
    focusFirst.current = false;
    const first = box.current?.querySelector<HTMLElement>(COLLECTED_ROW);
    (first ?? box.current?.querySelector<HTMLElement>(".cp-tools button"))?.focus();
  }, [kind]);
  // After Enter or Esc give the keys back to +, or to Clear if the type filter replaced it.
  const addDone = (line: string) => {
    onAdding(false);
    if (line) onAdd(line);
    requestAnimationFrame(() => !box.current?.querySelector(".cp-input") && box.current?.querySelector<HTMLElement>("button[aria-label='Add a key point'], .cp-tools button")?.focus());
  };

  // ↑ ↓ move between rows, as in any list here; Enter or a click opens one.
  const onKey = (e: ReactKeyboardEvent) => {
    const end = inTextField(e.nativeEvent) ? 0 : toEnd(e);
    if (!end && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const box = e.currentTarget as HTMLElement;
    const rows = [...box.querySelectorAll<HTMLButtonElement>(COLLECTED_ROW)];
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0 && document.activeElement?.tagName === "INPUT") return;
    const next = end ? rows.at(end < 0 ? 0 : -1) : rows[Math.max(0, Math.min(rows.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  const head = (g: string, label: string, Glyph: typeof KeepIcon, extra?: ReactNode) => (
    <h3 className={`cp-head ${g}`}>
      <button className="cp-toggle" aria-expanded={!isShut(g)} onClick={() => setOpen(g, shut.has(g))}>
        <CaretRight className="cp-caret" size={10} weight="bold" aria-hidden="true" />
        <Glyph size={13} weight="fill" aria-hidden="true" />
        {label}
      </button>
      {extra}
    </h3>
  );
  const row = (i: "keep" | "card" | "apply") => (a: Annotation) => {
    const words = i === "apply" ? triedText(a) : markText(a, "keep").trim();
    const text = a.point ? words : "";
    // A highlight, whatever its marks, is its passage, with what he wrote on it under it (D64).
    const note = text ? "" : words;
    const t = timeOf?.(a);
    const Glyph = ICON[i];
    return (
      <WithMenu key={`${i}-${a.id}`} hold actions={actions ? () => actions(a) : []}>
        <div className="cp-line">
          <button className={`cp-row${a.point ? " point" : ""}${note ? " noted" : ""}`} data-ann={a.id} onClick={() => onJump(a.id)}>
            {!PHONE && <Glyph size={20} className={`cp-symbol ${i}`} aria-label={LABEL[i]} />}
            <span className="cp-text">{text || (isCode(a) ? <code>{a.exact}</code> : <Formulas text={passage(a)} />)}</span>
            {t && <span className="cp-time">{t}</span>}
            {note && <span className="cp-note">{note}</span>}
          </button>
          {actions && !PHONE && <MoreButton label="Highlight actions" actions={() => actions(a)} />}
        </div>
      </WithMenu>
    );
  };

  if (!PHONE) {
    const visible = (i: Intent) => !kind || kind === i;
    // The question list owns its answer boxes, drafts, menus and writes. Place those
    // very rows among the highlights, using the same offsets as the Reader's links.
    const bySection = (qs: Map<string, ReactNode>) => {
      const sections = new Map<number, { title?: string; rows: ReactNode[] }>();
      for (const a of sorted) {
        const rows: ReactNode[] = [];
        for (const i of INTENTS) {
          if (!visible(i) || !hasMark(a, i)) continue;
          if (i === "question") {
            if (qs.has(a.id)) rows.push(qs.get(a.id));
          } else if (matches(a, i)) rows.push(row(i)(a));
        }
        if (!rows.length) continue;
        const head = headingAt(headings, a.anchor?.start ?? a.start, body);
        const key = head?.start ?? -1;
        const section = sections.get(key) ?? { title: head?.title, rows: [] };
        section.rows.push(...rows);
        sections.set(key, section);
      }
      return [...sections].map(([key, { title, rows }]) => (
        <section className="cp-section" key={key}>
          {title && <h3><Formulas text={title} /></h3>}
          {rows}
        </section>
      ));
    };
    const filterBy = (next: Intent | null) => {
      focusFirst.current = true;
      onKind(next);
    };
    // A source may have only answered questions. Those marks still count, but
    // the next visit lists open questions only and needs the empty state.
    const onlyQuestions = kind === "question" || !anns.some((a) => hasMark(a, "card") || hasMark(a, "apply") || hasMark(a, "keep"));
    const Glyph = kind && ICON[kind];
    return (
      <div className={`cp in-context${find ? " filtering" : ""}`} ref={box} onKeyDown={onKey}>
        <div className="cp-tools">
          {kind && Glyph ? (
            <>
              <span className="cp-kind"><Glyph className={`cp-symbol ${kind}`} size={18} aria-hidden="true" />{PLURAL[kind]}</span>
              <button onClick={() => filterBy(null)}>Clear</button>
            </>
          ) : (
            <>
              <Hint text="A key point of your own, from this spot" keys="card" side="left">
                <button aria-label="Add a key point" onClick={() => onAdding(true)}><Plus size={12} weight="bold" aria-hidden="true" />Key point</button>
              </Hint>
              <Hint text="Ask a question" side="left">
                <button aria-label="Ask a question" onClick={(e) => {
                  // WebKit gives the click to the scroller. The field needs its real opener for Enter and Escape.
                  focusQuietly(e.currentTarget);
                  onAsk();
                }}><Plus size={12} weight="bold" aria-hidden="true" />Question</button>
              </Hint>
              {fit !== "all" && anns.length > 0 && (
                <MoreButton className="cp-filter" label="Filter by type" hint="Filter by type" icon="Filter"
                  actions={() => INTENTS.filter((i) => anns.some((a) => hasMark(a, i))).map((i) => {
                    const Mark = ICON[i];
                    return { id: i, label: PLURAL[i], icon: <Mark className={`cp-symbol ${i}`} />, run: () => filterBy(i) };
                  })} />
              )}
            </>
          )}
        </div>
        {adding !== null && visible("card") && <AddLine value={adding} ask={addAsk} focusAdd={focusAdd} onChange={onEdit} onDone={addDone} />}
        {find && <p className="quiet cp-none">Nothing collected here matches “{find}”.</p>}
        {kind && !find && kind !== "question" && !anns.some((a) => hasMark(a, kind)) && <p className="quiet">{kind === "apply" ? "Nothing to try from this source." : `No ${PLURAL[kind].toLowerCase()} in this source.`}</p>}
        <QuestionsPanel {...questionProps} context={{ show: visible("question"), empty: onlyQuestions, rows: bySection }} />
      </div>
    );
  }

  const cards = of("card");
  const keeps = of("keep");
  const tries = of("apply");
  const keyPointRow = row("card");
  return (
    <div className={`cp${find ? " filtering" : ""}`} ref={box} onKeyDown={onKey}>
      {find && <p className="quiet cp-none">Nothing collected here matches “{find}”.</p>}
      <section className={find && !cards.length && adding === null ? "none" : undefined}>
        {head(
          "card",
          "Key points",
          KeyPointIcon,
          <Hint text="A key point of your own, from this spot" keys="card" side="left">
            <button className="icon-btn" aria-label="Add a key point" onClick={() => onAdding(true)}>
              <Plus size={12} weight="bold" aria-hidden="true" />
            </button>
          </Hint>,
        )}
        {!isShut("card") && (
          <>
            {adding !== null && <AddLine value={adding} ask={addAsk} focusAdd={focusAdd} onChange={onEdit} onDone={addDone} />}
            {cards.map(keyPointRow)}
            {!cards.length && adding === null && !find && (
              <button className="cp-empty" onClick={() => onAdding(true)}>
                Add a key point…
              </button>
            )}
          </>
        )}
      </section>
      <section className="cp-questions">
        {head(
          "question",
          "Questions",
          AskIcon,
          <Hint text="Ask a question" side="left">
            <button className="icon-btn" aria-label="Ask a question" onClick={() => (shut.has("question") && setOpen("question", true), onAsk())}>
              <Plus size={12} weight="bold" aria-hidden="true" />
            </button>
          </Hint>,
        )}
        {!isShut("question") && <QuestionsPanel {...questionProps} />}
      </section>
      {tries.length > 0 && (
        <section>
          {head("apply", "To try", TryIcon)}
          {!isShut("apply") && tries.map(row("apply"))}
        </section>
      )}
      {keeps.length > 0 && (
        <section>
          {head("keep", "Highlights", KeepIcon, isShut("keep") ? <span className="cp-count">{keeps.length}</span> : null)}
          {!isShut("keep") && keeps.map(row("keep"))}
        </section>
      )}
    </div>
  );
}

/** Linear's inline create: the field is focused, Enter commits, Esc drops it; a blur keeps the field and what he typed. */
function AddLine({ value: v, ask, focusAdd, onChange, onDone }: { value: string; ask: number; focusAdd: RefObject<boolean>; onChange: (line: string) => void; onDone: (line: string) => void }) {
  const done = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focusAdd.current) return;
    focusAdd.current = false;
    input.current?.focus();
  }, [ask]);
  const finish = (line: string) => {
    if (done.current) return;
    done.current = true;
    onDone(line.trim());
    // The field can stay (a key point with no place to go keeps it open): the next Enter or Esc counts.
    setTimeout(() => (done.current = false), 0);
  };
  return (
    <div className="cp-row cp-add">
      <input
        ref={input}
        className="cp-input"
        value={v}
        placeholder="What to remember…"
        aria-label="Key point"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          keepKeysIn(e); // ⌘Z still reaches the app history
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            finish(v);
          } else if (e.key === "Escape") {
            e.preventDefault();
            finish("");
          }
        }}
      />
    </div>
  );
}
