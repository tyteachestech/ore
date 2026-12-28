// A drawing of the skill note, stepped into: the whole window, sharp at any zoom, with its text beside it. He walks it
// a piece at a time, draws it from memory and lays the two side by side. Esc goes back to the line he left.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import Editor from "../draw/Editor";
import { boundsOf, fromScene, isLinear, type Box, type El } from "../draw/model";
import { Defs, Element } from "../draw/render";
import type { DiagramOpened } from "../editor/NoteEditor";
import { Hint } from "../Hint";
import { ArrowLeft, ArrowRight, Check, CornersOut, Minus, Plus, X } from "../icons";
import { PHONE } from "../ore";
import { Trap } from "../Trap";
import type { Notify } from "../util";
import { keepDrawn } from "./drawn";
import { legible } from "./legible";
import { cameBack, namesIn, piecesOf, type Piece } from "./pieces";

type Files = Record<string, { dataURL?: string }>;
type Cam = { x: number; y: number; s: number };
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ZOOM = [0.2, 4] as const;

/** One drawing on a stage of its own: drag or scroll moves it, a pinch or ⌘-scroll zooms at the pointer. Drawn through
 *  its viewBox, so every zoom is redrawn sharp and never a stretched picture. */
function Stage({ els, files, pieces, lit, faint, look, label, onPiece, still: fixed }: {
  els: El[];
  files: Files;
  pieces: Piece[];
  /** The piece in hand; the ones before it stay drawn, the ones after it wait. */
  lit?: number | null;
  /** Elements to hold back (what did not come, beside what did). */
  faint?: Set<string>;
  /** A box to go to; null shows it all. */
  look?: Box | null;
  label: string;
  onPiece?: (i: number) => void;
  /** A small one that only shows: no moving about in it. */
  still?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const page = useMemo(() => boundsOf(els) ?? { x: 0, y: 0, w: 1, h: 1 }, [els]);
  useLayoutEffect(() => {
    const el = host.current!;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const all = useMemo<Cam>(() => {
    if (!size) return { x: 0, y: 0, s: 1 };
    const s = fixed ? Math.min(1, (size.w - 20) / page.w, (size.h - 20) / page.h) : Math.min(1.4, (size.w - 64) / page.w, (size.h - 112) / page.h);
    return { x: page.x + page.w / 2, y: page.y + page.h / 2, s };
  }, [size, page]);
  const [cam, setCam] = useState<Cam | null>(null);
  const now = cam ?? all;
  const at = useRef(now);
  at.current = now;
  const raf = useRef(0);
  const go = useCallback((to: Cam | null, whole: Cam) => {
    cancelAnimationFrame(raf.current);
    const from = at.current, end = to ?? whole;
    if (still()) return setCam(to);
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 300);
      const e = 1 - (1 - k) ** 4;
      setCam(k === 1 ? to : { x: from.x + (end.x - from.x) * e, y: from.y + (end.y - from.y) * e, s: from.s + (end.s - from.s) * e });
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, []);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const first = useRef(true);
  useEffect(() => {
    if (!size) return;
    if (first.current && !look) return void (first.current = false);
    first.current = false;
    if (!look) return go(null, all);
    // Close enough to read at the size the note's own words have, and never past what shows it whole.
    const s = PHONE ? 1 : Math.max(all.s, Math.min(1, (size.w - 120) / look.w, (size.h - 180) / look.h));
    go({ x: look.x + look.w / 2, y: look.y + look.h / 2, s }, all);
  }, [look?.x, look?.y, look?.w, look?.h, !size]);

  const zoom = (k: number, px?: number, py?: number) => {
    if (!size) return;
    const c = at.current;
    const s = Math.min(ZOOM[1], Math.max(Math.min(ZOOM[0], all.s), c.s * k));
    const dx = (px ?? size.w / 2) - size.w / 2, dy = (py ?? size.h / 2) - size.h / 2;
    return { x: c.x + dx / c.s - dx / s, y: c.y + dy / c.s - dy / s, s };
  };
  const zoomed = useRef(zoom);
  zoomed.current = zoom;
  useEffect(() => {
    if (fixed) return;
    const el = host.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(raf.current);
      const r = el.getBoundingClientRect();
      const c = at.current;
      if (e.ctrlKey || e.metaKey) setCam(zoomed.current(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), e.clientX - r.left, e.clientY - r.top) ?? null);
      else setCam({ ...c, x: c.x + e.deltaX / c.s, y: c.y + e.deltaY / c.s });
    };
    // WebKit sends a trackpad's pinch as gesture events.
    let from = 1;
    const g0 = (e: Event) => (e.preventDefault(), (from = 1));
    const g1 = (e: Event) => {
      e.preventDefault();
      const g = e as Event & { scale: number; clientX: number; clientY: number };
      const r = el.getBoundingClientRect();
      setCam(zoomed.current(g.scale / from, g.clientX - r.left, g.clientY - r.top) ?? null);
      from = g.scale;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("gesturestart", g0);
    el.addEventListener("gesturechange", g1);
    return () => (el.removeEventListener("wheel", wheel), el.removeEventListener("gesturestart", g0), el.removeEventListener("gesturechange", g1));
  }, []);
  const [held, setHeld] = useState(false);
  /** The fingers down: two are a pinch, which moves the drawing itself, so neither of them drags it or picks a piece. */
  const down = useRef(new Set<number>());
  const press = (e: ReactPointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    down.current.add(e.pointerId);
    const start = { x: e.clientX, y: e.clientY, c: at.current };
    const el = e.currentTarget as HTMLElement;
    let moved = false, pinched = false;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      if ((pinched ||= down.current.size > 1)) return;
      const dx = m.clientX - start.x, dy = m.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (!moved) (setHeld(true), cancelAnimationFrame(raf.current));
      moved = true;
      setCam({ ...start.c, x: start.c.x - dx / start.c.s, y: start.c.y - dy / start.c.s });
    };
    const up = (u: PointerEvent) => {
      if (u.pointerId !== e.pointerId) return;
      pinched ||= down.current.size > 1;
      down.current.delete(e.pointerId);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      setHeld(false);
      if (moved || pinched || u.type === "pointercancel" || !onPiece) return;
      const r = el.getBoundingClientRect();
      const c = at.current;
      const x = c.x + (u.clientX - r.left - r.width / 2) / c.s, y = c.y + (u.clientY - r.top - r.height / 2) / c.s;
      const i = pieces.findIndex((p) => x >= p.box.x && x <= p.box.x + p.box.w && y >= p.box.y && y <= p.box.y + p.box.h);
      if (i >= 0) onPiece(i);
    };
    el.setPointerCapture(e.pointerId);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const byId = useMemo(() => new Map(els.map((e) => [e.id, e])), [els]);
  const turn = useMemo(() => {
    const m = new Map<string, number>();
    pieces.forEach((p, i) => p.els.forEach((id) => m.has(id) || m.set(id, i)));
    return m;
  }, [pieces]);
  const shade = (id: string) => {
    if (faint) return faint.has(id) ? 0.3 : 1;
    if (lit == null) return 1;
    const i = turn.get(id);
    return i === undefined ? 0.5 : i === lit ? 1 : i < lit ? 0.62 : pieces[lit]?.reach.includes(pieces[i]!.id) ? 0.4 : 0.12;
  };
  const w = size ? size.w / now.s : 1, h = size ? size.h / now.s : 1;
  const ring = lit != null ? pieces[lit]?.box : undefined;
  const keys = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") (e.preventDefault(), go(zoom(1.4) ?? null, all));
    else if (e.key === "-") (e.preventDefault(), go(zoom(1 / 1.4) ?? null, all));
    else if (e.key === "0") (e.preventDefault(), go(null, all));
  };
  return (
    <div ref={host} className={`focus-stage${held ? " held" : ""}`} onPointerDown={fixed ? undefined : press} onKeyDown={fixed ? undefined : keys}>
      {size && (
        <svg className="focus-art" role="img" aria-label={label} width={size.w} height={size.h} viewBox={`${now.x - w / 2} ${now.y - h / 2} ${w} ${h}`} style={{ "--draw-ground": "var(--bg)" } as CSSProperties}>
          <Defs els={els} />
          {els.map((e) => {
            // An arrow and its words fade as one, or the line shows through the words.
            const arrow = e.containerId ? byId.get(e.containerId) : undefined;
            if (arrow && isLinear(arrow)) return null;
            const word = isLinear(e) ? els.find((l) => l.containerId === e.id) : undefined;
            return (
              <g key={e.id} className="focus-el" style={{ opacity: shade(e.id) }}>
                <Element e={e} container={arrow} files={files} />
                {word && <Element e={word} container={e} files={files} />}
              </g>
            );
          })}
          {ring && <rect className="focus-ring" x={ring.x - 7} y={ring.y - 7} width={ring.w + 14} height={ring.h + 14} rx={8} vectorEffect="non-scaling-stroke" />}
        </svg>
      )}
      {!fixed && (
        <div className="focus-zoom">
          <Hint text="Zoom out" side="top"><button className="icon-btn" aria-label="Zoom out" onClick={() => go(zoom(1 / 1.4) ?? null, all)}><Minus size={14} aria-hidden="true" /></button></Hint>
          <Hint text="Zoom in" side="top"><button className="icon-btn" aria-label="Zoom in" onClick={() => go(zoom(1.4) ?? null, all)}><Plus size={14} aria-hidden="true" /></button></Hint>
          <Hint text="Show all of it" side="top"><button className="icon-btn" aria-label="Show all of it" disabled={!cam} onClick={() => go(null, all)}><CornersOut size={14} aria-hidden="true" /></button></Hint>
        </div>
      )}
    </div>
  );
}

/** Half-made drawings from memory, by drawing: Esc out and back in finds it where he left it. */
const drafts = new Map<string, El[]>();

export type Way = "look" | "draw";
/** A paragraph or a point of the part it stands in. */
export type Said = { text: string; point: boolean };

export default function DiagramFocus({ skill, opened, title, lines, start = "look", notify, onClose }: {
  skill: string;
  opened: DiagramOpened;
  /** The part of the note it stands in, and that part's words. */
  title: string;
  lines: Said[];
  start?: Way;
  notify: Notify;
  onClose: () => void;
}) {
  const { scene, name, dom, edit, byKey } = opened;
  const [mode, setMode] = useState<"look" | "draw" | "compare">(start);
  const [step, setStep] = useState<number | null>(null);
  const files = (scene.files ?? {}) as Files;
  const raw = useMemo(() => fromScene(scene), [scene]);
  const pieces = useMemo(() => piecesOf(raw), [raw]);
  const els = useMemo(() => {
    // On the iPhone it opens whole, as the way round it, and is read by zooming or walking through.
    if (PHONE) return raw;
    const b = boundsOf(raw) ?? { x: 0, y: 0, w: 1, h: 1 };
    const room = Math.min((innerWidth - (innerWidth > 1000 ? 340 : 280) - 64) / b.w, (innerHeight - 170) / b.h, 1.4);
    return legible(raw, room, 13).els;
  }, [raw]);
  const key = `${skill} ${name}`;
  const [mine, setMine] = useState<El[]>(() => drafts.get(key) ?? []);
  const latest = useRef(mine);
  const theirs = useMemo(() => namesIn(raw), [raw]);
  const came = useMemo(() => cameBack(theirs, namesIn(mine).map((m) => m.name)), [theirs, mine]);
  /** A piece that did not come, picked to look at again. */
  const [aim, setAim] = useState<string | null>(null);
  /** Which of the two is on the stage; the other is the small one beside it. */
  const [yours, setYours] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);

  const compare = () => {
    const drawn = latest.current;
    if (!drawn.length) return setMode("look");
    setMine(drawn);
    setAim(null);
    setYours(false);
    const got = cameBack(theirs, namesIn(drawn).map((m) => m.name));
    keepDrawn(skill, name, { at: new Date().toISOString(), came: theirs.filter((t) => got.has(t.id)).map((t) => t.name), missed: theirs.filter((t) => !got.has(t.id)).map((t) => t.name) });
    setMode("compare");
  };
  const forget = useRef<(() => void) | null>(null);
  useEffect(() => () => forget.current?.(), []);
  /** Each blank page is a new board. */
  const [page, setPage] = useState(0);
  const draw = (fresh = false) => {
    if (fresh) {
      const was = latest.current;
      const put = async (els: El[]) => (els.length ? drafts.set(key, els) : drafts.delete(key), (latest.current = els), setMine(els), setPage((n) => n + 1));
      void put([]);
      // What he has drawn on the new page comes back with Redo; the step goes when this closes, with the page it is about.
      let since: El[] = [];
      forget.current?.();
      forget.current = notify("Started a blank page", "info", () => ((since = latest.current), put(was)), () => put(since));
    }
    setStep(null);
    setMode("draw");
  };
  const close = () => {
    onClose();
    // Back on the drawing he stepped in from; the note never moved.
    requestAnimationFrame(() => dom.isConnected && dom.focus({ preventScroll: true }));
  };
  const back = () => (mode === "compare" ? setMode("look") : mode === "draw" ? compareOrBack() : step !== null ? setStep(null) : close());
  const compareOrBack = () => (latest.current.length ? compare() : start === "draw" ? close() : setMode("look"));
  const go = (d: number) => setStep((s) => (s === null ? 0 : Math.max(0, Math.min(pieces.length - 1, s + d))));

  // The page behind keeps none of the keys while this is up.
  const live = useRef({ back, go, mode });
  live.current = { back, go, mode };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { back, go, mode } = live.current;
      e.stopPropagation();
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (mode === "draw") return void (e.key === "Escape" && !(e.target as Element).closest?.(".draw") && !e.defaultPrevented && (e.preventDefault(), back()));
      if (e.key === "Escape" && !e.defaultPrevented) (e.preventDefault(), back());
      else if (mode === "look" && (e.key === "ArrowRight" || e.key === "ArrowDown")) (e.preventDefault(), go(1));
      else if (mode === "look" && (e.key === "ArrowLeft" || e.key === "ArrowUp")) (e.preventDefault(), go(-1));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => box.current?.focus({ preventScroll: true }), [mode === "draw"]);
  // It grows out of its place in the note (a pointer's open only), so he knows where Esc goes.
  useLayoutEffect(() => {
    if (byKey || still() || start === "draw") return;
    const from = dom.querySelector("svg")?.getBoundingClientRect();
    const stage = box.current?.querySelector<HTMLElement>(".focus-stage");
    if (!from || !stage || !from.width) return;
    const to = stage.getBoundingClientRect();
    const b = boundsOf(raw)!;
    const s = Math.min(1.4, (to.width - 64) / b.w, (to.height - 112) / b.h);
    const k = from.width / (b.w * s + 32);
    const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
    stage.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})` }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }, []);
  useEffect(() => {
    if (step !== null) list.current?.children[step]?.scrollIntoView({ block: "nearest" });
  }, [step]);

  const missed = theirs.filter((t) => !came.has(t.id));
  const faint = useMemo(() => {
    const gone = new Set(theirs.filter((t) => !came.has(t.id) && t.id !== aim).map((t) => t.name));
    const name = (e: El) => (e.originalText || e.text || "").replace(/\s+/g, " ").trim();
    const out = new Set<string>();
    for (const e of raw) if (e.type === "text" && gone.has(name(e))) (out.add(e.id), e.containerId && out.add(e.containerId));
    return out;
  }, [raw, came, theirs, aim]);
  const aimed = raw.find((e) => e.id === aim);
  const look = useMemo(() => (aimed ? { x: aimed.x, y: aimed.y, w: aimed.width, h: aimed.height } : null), [aimed]);

  // What he drew last time is kept, so recalling it again starts from a blank page only when he says.
  const again = !PHONE && mine.length > 0 && <button className="btn ghost" onClick={() => draw(true)}>Start again</button>;

  return createPortal(
    <Trap>
      <div ref={box} className="focus" role="dialog" aria-modal="true" aria-label={`Diagram: ${title}`} tabIndex={-1} data-mode={mode}>
        <header className="focus-head" data-tauri-drag-region>
          <Hint text="Back to the note"><button className="icon-btn" aria-label="Back to the note" onClick={close}><X size={15} aria-hidden="true" /></button></Hint>
          <h2>{title}</h2>
          <span className="fold-fill" />
          {mode === "look" && (
            <>
              {!PHONE && <button className="btn ghost" onClick={() => (close(), edit())}>Edit</button>}
              <button className="settings-btn" aria-pressed={step !== null} onClick={() => setStep(step === null ? 0 : null)}>Walk through</button>
              {again}
              {!PHONE && <button className="pill-btn small" onClick={() => draw()}>{mine.length ? "Go on drawing" : "Draw from memory"}</button>}
            </>
          )}
          {mode === "draw" && (
            <>
              {again}
              <button className="btn ghost" onClick={() => (start === "draw" ? close() : (setMine(latest.current), setMode("look")))}>Stop</button>
              <button className="pill-btn small" onClick={compareOrBack}>Compare</button>
            </>
          )}
          {mode === "compare" && (
            <>
              <button className="settings-btn" onClick={() => draw()}>Draw more</button>
              <button className="pill-btn small" onClick={() => (drafts.delete(key), close())}>Done</button>
            </>
          )}
        </header>
        {mode === "draw" ? (
          <div className="diagram focus-draw">
            <div className="diagram-canvas">
              <Editor
                key={page}
                initial={latest.current}
                files={{}}
                name={name}
                history={`recall ${key}`}
                notify={notify}
                onLink={() => {}}
                onChange={(e) => (drafts.set(key, e), (latest.current = e))}
                onDone={compareOrBack}
              />
            </div>
          </div>
        ) : mode === "compare" ? (
          <div className="focus-main">
            <div className="focus-room">
              {yours ? <Stage key="mine" els={mine} files={{}} pieces={[]} label="Your drawing" /> : <Stage key="note" els={els} files={files} pieces={pieces} faint={faint} look={look} label={title} />}
            </div>
            <aside className="focus-side">
              <h3>{yours ? "In your note" : "Yours"}</h3>
              <Hint text="Swap the two" side="left">
                <button className="focus-other" aria-label={yours ? "Show the one in your note" : "Show yours"} onClick={() => setYours(!yours)}>
                  <Stage key={yours ? "note" : "mine"} els={yours ? raw : mine} files={yours ? files : {}} pieces={[]} label={yours ? title : "Your drawing"} still />
                </button>
              </Hint>
              {came.size > 0 && <><h3>Came back</h3><ul className="focus-came">{theirs.filter((t) => came.has(t.id)).map((t) => <li key={t.id}><Check size={13} aria-hidden="true" />{t.name}</li>)}</ul></>}
              {missed.length > 0 && <><h3>Look at these again</h3><ul className="focus-missed">{missed.map((t) => <li key={t.id}><button aria-pressed={aim === t.id} onClick={() => (setYours(false), setAim(aim === t.id ? null : t.id))}>{t.name}</button></li>)}</ul></>}
            </aside>
          </div>
        ) : (
          <div className="focus-main">
            <div className="focus-room">
              <Stage els={els} files={files} pieces={pieces} lit={step} look={step === null ? null : (PHONE ? pieces[step]?.box : pieces[step]?.view) ?? null} label={title} onPiece={setStep} />
              {step !== null && (
                <div className="focus-steps" role="group" aria-label="Walk through">
                  <Hint text={<>Back <kbd>←</kbd></>} side="top"><button className="icon-btn" aria-label="Back one piece" disabled={step === 0} onClick={() => go(-1)}><ArrowLeft size={15} aria-hidden="true" /></button></Hint>
                  <span aria-live="polite">{pieces[step]?.name}</span>
                  <Hint text={<>Next <kbd>→</kbd></>} side="top"><button className="icon-btn" aria-label="Next piece" disabled={step === pieces.length - 1} onClick={() => go(1)}><ArrowRight size={15} aria-hidden="true" /></button></Hint>
                </div>
              )}
            </div>
            <aside className="focus-side">
              {lines.length > 0 && <div className="focus-text">{lines.map((l, i) => <p key={i} data-point={l.point || undefined}>{l.text}</p>)}</div>}
              <ol className="focus-list" ref={list} aria-label="What it shows">
                {pieces.map((p, i) => (
                  <li key={p.id}>
                    <button aria-current={i === step ? "step" : undefined} onClick={() => setStep(i === step ? null : i)}>
                      <b>{p.name}</b>
                      {p.holds.length > 0 && <span>{p.holds.join(", ")}</span>}
                      {p.to.map((t, j) => <span key={j} className="to"><ArrowRight size={12} aria-label="leads to" /><span>{t.say ? `${t.say}: ` : ""}{t.name}</span></span>)}
                    </button>
                  </li>
                ))}
              </ol>
            </aside>
          </div>
        )}
      </div>
    </Trap>,
    document.body,
  );
}
