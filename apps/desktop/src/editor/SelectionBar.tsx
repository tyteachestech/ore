import type { MarkType } from "@milkdown/kit/prose/model";
import type { EditorView } from "@milkdown/kit/prose/view";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Hint } from "../Hint";
import { CaretDown, LinkSimple } from "../icons";
import type { LinkTarget } from "./NoteEditor";
import { MoreButton } from "../Menu";
import { blockAt, kindOf, KINDS, turnInto } from "./blockops";
import { kindIcon } from "./kind-icons";
import { COLORS, paint, type Color } from "./colors";
import { clampX } from "../popup-place";
import { PHONE } from "../ore";

// On the iPhone the bar sits on the keyboard: its menus open above it, never under the keys (F-new-phone-format-menus).
const SIDE = PHONE ? "top" : "bottom";

/** Where the selection is, relative to the note: the bar sits above its first line. */
export type Sel = { from: number; to: number; x: number; y: number };

/** Where the bar goes, in the window: above the selection's first line, by its real width (it is wider
 *  when Turn into names a long kind). It stays inside the note where it fits; in a panel narrower than
 *  the bar it reaches out over the page beside it, as Notion's does, instead of being cut by the note's
 *  scroller (F295), which is why it is placed in the window and not in the note. Placed
 *  again when the window or the note's panel resizes and as the note scrolls; out of sight once its line
 *  has scrolled out of the note. */
function useBarPlace(bar: { current: HTMLDivElement | null }, sel: Sel, docked?: boolean) {
  useLayoutEffect(() => {
    const el = bar.current;
    const host = el?.closest(".note-editor");
    if (!el || !host || docked) return;
    const place = () => {
      const h = host.getBoundingClientRect();
      const w = el.offsetWidth;
      const inNote = Math.min(h.left + sel.x, h.right - w);
      const left = clampX(w <= h.width + 8 ? Math.max(h.left - 8, inNote) : inNote, w, document.documentElement.clientWidth);
      const top = h.top + sel.y;
      let pane: DOMRect | undefined;
      for (let up = host.parentElement; up && !pane; up = up.parentElement) if (/auto|scroll/.test(getComputedStyle(up).overflowY)) pane = up.getBoundingClientRect();
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
      el.style.visibility = pane && (top < pane.top - el.offsetHeight || top > pane.bottom) ? "hidden" : "";
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(host);
    addEventListener("resize", place);
    addEventListener("scroll", place, true);
    return () => {
      watch.disconnect();
      removeEventListener("resize", place);
      removeEventListener("scroll", place, true);
    };
  });
}

const NAMES: Record<Color, string> = { gray: "Gray", red: "Red", orange: "Orange", yellow: "Yellow", green: "Green", teal: "Teal", blue: "Blue", purple: "Purple", pink: "Pink" };

/** Notion's bar over selected text: Turn into, bold, italic, underline, strikethrough, code, a web link, a
 *  link to a source or skill note ([[ ]], D39), and colour. Each is one editor step (⌘Z). */
export function SelectionBar({ view, sel, targets, onDone, docked, askLink = 0, linkNow = false }: { view: () => EditorView | undefined; sel: Sel; targets: LinkTarget[]; onDone: () => void; /** In the iPhone's keyboard bar, not over the text: iOS puts its Copy bar there. */ docked?: boolean; /** Goes up each time ⌘K asks for a web link on the selection (Notion). */ askLink?: number; /** ⌘K came with the selection itself, before the bar was up: the link field opens as the bar does. */ linkNow?: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  useBarPlace(bar, sel, docked);
  const v = view();
  if (!v) return null;
  const { schema, doc } = v.state;
  const has = (t: MarkType | undefined) => !!t && doc.rangeHasMark(sel.from, sel.to, t);
  const toggle = (t: MarkType | undefined, attrs?: Record<string, unknown>) => {
    if (!t) return;
    const tr = v.state.tr;
    if (has(t) && !attrs) tr.removeMark(sel.from, sel.to, t);
    else tr.addMark(sel.from, sel.to, t.create(attrs));
    v.focus();
    v.dispatch(tr);
  };
  const b = blockAt(doc, sel.from);
  const kind = b && kindOf(doc, b);
  const keep = (e: React.MouseEvent) => e.preventDefault(); // the selection stays while a button is pressed

  const mark = (label: string, t: MarkType | undefined, face: ReactNode) => (
    <button className={has(t) ? "on" : ""} aria-label={label} aria-pressed={has(t)} onMouseDown={keep} onClick={() => toggle(t)}>
      {face}
    </button>
  );

  return (
    <div ref={bar} className={`sel-bar${docked ? " docked" : ""}`} onMouseDown={keep} role="toolbar" aria-label="Format">
      <MoreButton
        label="Turn into"
        hint="Turn into"
        className="sel-kind"
        align="start"
        keepFocus
        icon={<>{KINDS.find((k) => k.kind === kind)?.label ?? "Text"}<CaretDown size={12} aria-hidden="true" /></>}
        actions={() =>
          KINDS.map((k) => ({
            id: k.kind,
            label: k.label,
            icon: kindIcon(k.kind),
            run: () => {
              const now = blockAt(v.state.doc, sel.from);
              const tr = now && turnInto(v.state, now, k.kind);
              if (tr) v.dispatch(tr);
              v.focus();
              onDone();
            },
          }))
        }
      />
      <span className="sel-sep" />
      <Hint text="Bold" keys="note-bold">{mark("Bold", schema.marks.strong, <b>B</b>)}</Hint>
      <Hint text="Italic" keys="note-italic">{mark("Italic", schema.marks.emphasis, <i>I</i>)}</Hint>
      <Hint text="Underline" keys="note-underline">{mark("Underline", schema.marks.ore_underline, <u>U</u>)}</Hint>
      <Hint text="Strikethrough" keys="note-strike">{mark("Strikethrough", schema.marks.strike_through, <s>S</s>)}</Hint>
      <Hint text="Code" keys="note-code">{mark("Code", schema.marks.inlineCode, <span className="mono">{"</>"}</span>)}</Hint>
      <span className="sel-sep" />
      <WebLink v={v} sel={sel} ask={askLink} now={linkNow} />
      <PageLink v={v} sel={sel} targets={targets} />
      <span className="sel-sep" />
      <Colors v={v} sel={sel} />
    </div>
  );
}

/** Closing a popover off the bar: Esc puts focus back in the note, on the words he selected (Notion), since the bar's
 *  buttons never took it and Radix's trigger is no place to go; a pick puts it there itself. A press outside leaves
 *  it where it landed, so a click or drag he began elsewhere is his. */
function useToNote(v: EditorView) {
  const esc = useRef(false);
  return {
    onEscapeKeyDown: () => void (esc.current = true),
    onCloseAutoFocus: (e: Event) => {
      e.preventDefault();
      if (esc.current) v.focus();
      esc.current = false;
    },
  };
}

/** A web link on the selection: paste or type the address, Enter applies it, Esc cancels. */
function WebLink({ v, sel, ask, now: atOnce }: { v: EditorView; sel: Sel; ask: number; now: boolean }) {
  const toNote = useToNote(v);
  const t = v.state.schema.marks.link!;
  const now = (() => {
    let href = "";
    v.state.doc.nodesBetween(sel.from, sel.to, (n) => void (href ||= String(n.marks.find((m) => m.type === t)?.attrs.href ?? "")));
    return /^https?:/i.test(href) ? href : "";
  })();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(now);
  const asked = useRef(atOnce ? ask - 1 : ask);
  useEffect(() => {
    if (ask === asked.current) return;
    asked.current = ask;
    setUrl(now);
    setOpen(true);
  }, [ask, now]);
  const ok = /^https?:\/\/\S+\.\S+/i.test(url.trim()) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(url.trim());
  const apply = () => {
    if (!ok) return;
    const href = /^https?:/i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    setOpen(false);
    v.focus();
    v.dispatch(v.state.tr.removeMark(sel.from, sel.to, t).addMark(sel.from, sel.to, t.create({ href })));
  };
  return (
    <Popover.Root open={open} onOpenChange={(o) => (setOpen(o), o && setUrl(now))}>
      <Hint text="Link" keys="palette">
        <Popover.Trigger asChild>
          <button className={now ? "on" : ""} aria-label="Link" onMouseDown={(e) => e.preventDefault()}>
            <LinkSimple size={16} aria-hidden="true" />
          </button>
        </Popover.Trigger>
      </Hint>
      <Popover.Portal>
        <Popover.Content className="popover sel-pop" side={SIDE} align="start" sideOffset={6} collisionPadding={8} {...toNote}>
          <input
            className="menu-input"
            placeholder="Paste a link"
            value={url}
            autoFocus
            spellCheck={false}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.preventDefault(), apply());
            }}
          />
          {now && (
            <button className="menu-item danger" onClick={() => (setOpen(false), v.focus(), v.dispatch(v.state.tr.removeMark(sel.from, sel.to, t)))}>
              Remove link
            </button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Links the selected words to a source or skill note (D39): the link keeps his words as its text. */
function PageLink({ v, sel, targets }: { v: EditorView; sel: Sel; targets: LinkTarget[] }) {
  const toNote = useToNote(v);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const hits = targets.filter((t) => t.title.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8);
  const link = (t: LinkTarget) => {
    const m = v.state.schema.marks.link!;
    setOpen(false);
    v.focus();
    v.dispatch(v.state.tr.removeMark(sel.from, sel.to, m).addMark(sel.from, sel.to, m.create({ href: `ore:${t.kind}/${t.id}` })));
  };
  return (
    <Popover.Root open={open} onOpenChange={(o) => (setOpen(o), setQ(""))}>
      <Hint text="Link to a source or skill note">
        <Popover.Trigger asChild>
          <button aria-label="Link to a source or skill note" onMouseDown={(e) => e.preventDefault()}>
            <span className="mono">[[ ]]</span>
          </button>
        </Popover.Trigger>
      </Hint>
      <Popover.Portal>
        <Popover.Content className="popover menu sel-pop" side={SIDE} align="start" sideOffset={6} collisionPadding={8} {...toNote}>
          <Command label="Link to" loop shouldFilter={false}>
            <Command.Input className="menu-input" placeholder="Find a source or skill…" value={q} onValueChange={setQ} autoFocus />
            <Command.List>
              {hits.map((t) => (
                <Command.Item key={`${t.kind}/${t.id}`} value={`${t.kind}/${t.id}`} onSelect={() => link(t)}>
                  <span className="label">{t.title}</span>
                  {t.kind === "skill" && <span className="sub">Skill</span>}
                </Command.Item>
              ))}
              {!hits.length && <div className="note-menu-empty">No source or skill by that name</div>}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Notion's colour menu: a text colour and a highlight, each with Default to take it off. */
function Colors({ v, sel }: { v: EditorView; sel: Sel }) {
  const toNote = useToNote(v);
  const { ore_text_color: text, ore_highlight: back } = v.state.schema.marks;
  const [open, setOpen] = useState(false);
  const set = (t: MarkType, color: Color | null) => {
    const tr = paint(v.state, sel.from, sel.to, { on: t === back ? "back" : "text", color });
    setOpen(false);
    v.focus();
    v.dispatch(tr);
  };
  const row = (t: MarkType, name: string) => (
    <div className="sel-swatches" role="group" aria-label={name}>
      <Hint text="Default">
        <button className="note-swatch none" aria-label={`${name}: default`} onClick={() => set(t, null)} />
      </Hint>
      {COLORS.map((c) => (
        <Hint key={c} text={NAMES[c]}>
          <button className={`note-swatch ${t === text ? "fg" : "bg"}`} data-color={c} aria-label={`${name}: ${NAMES[c]}`} onClick={() => set(t, c)}>
            {t === text ? "A" : ""}
          </button>
        </Hint>
      ))}
    </div>
  );
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Hint text="Colour">
        <Popover.Trigger asChild>
          <button aria-label="Colour" onMouseDown={(e) => e.preventDefault()}>
            <span className="sel-a">A</span>
            <CaretDown size={12} aria-hidden="true" />
          </button>
        </Popover.Trigger>
      </Hint>
      <Popover.Portal>
        <Popover.Content className="popover sel-pop sel-colors" side={SIDE} align="end" sideOffset={6} collisionPadding={8} {...toNote} onMouseDown={(e) => e.preventDefault()}>
          <div className="sel-label">Text</div>
          {row(text!, "Text colour")}
          <div className="sel-label">Highlight</div>
          {row(back!, "Highlight")}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
