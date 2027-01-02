import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { createPortal } from "react-dom";
import { spoken } from "./math-md";
import { ore, opt, PHONE, type CardFull } from "./ore";
import { still } from "./still";
import { errorText, type Notify } from "./util";

/** A figure open to fill the window (D143): its image in the text, and where it sat. */
/** `max`: the most it grows by (a cover is saved small, so it opens at its own size, not blown up soft). */
export type Zoomed = { img: HTMLImageElement; from: DOMRect; max?: number };

/** A link that only holds a picture and leads to that picture's own file (a forum's or a blog's larger copy): it says
 *  "see this bigger", which the large view does, so the picture opens there and not in the browser (D423).
 *  A picture that leads anywhere else (a page, a video) is a link he follows. */
function leadsToItself(a: Element): boolean {
  if (a.querySelectorAll("img").length !== 1 || a.textContent?.trim()) return false;
  const path = (u: string) => u.replace(/[?#].*$/, "");
  const href = a.getAttribute("href") ?? "";
  if (path(href) === path(a.querySelector("img")!.getAttribute("src") ?? "")) return true;
  // A wiki's page about a file ("/wiki/File:Map.png") ends like a picture but is a page: the link wins.
  return /\.(?:png|jpe?g|gif|webp|avif|svg|bmp|tiff?)$/i.test(path(href)) && !/:[^/]*$/.test(path(href).replace(/^[a-z][\w+.-]*:\/\/[^/]*/i, ""));
}

/** The figure a click opens (D143): a loaded picture in the text, not one that is a link to somewhere else (the link
 *  wins), and not already about as big as the window. */
export function zoomable(t: EventTarget | null, doc: HTMLElement | null): Zoomed | null {
  // Enter on the link of a picture that leads to itself clicks the link, not the picture.
  const at = t as Element | null;
  const img = at?.closest?.("img") ?? (at?.matches?.("a[href]") && leadsToItself(at) ? at.querySelector("img") : null);
  const link = img?.closest("a[href]");
  if (!(img instanceof HTMLImageElement) || !doc?.contains(img) || (link && !leadsToItself(link)) || !img.naturalWidth) return null;
  const from = img.getBoundingClientRect();
  // On the phone any picture opens, to pinch in on (Books): the screen is as wide as the column.
  if (PHONE) return { img, from };
  return Math.min((innerWidth - 48) / from.width, (innerHeight - 48) / from.height) > 1.1 ? { img, from } : null;
}

/** The cover at the top of a book or PDF, which a click opens larger, as Quick Look does: at the size it was saved. */
export function coverOf(t: EventTarget | null): Zoomed | null {
  const img = t instanceof HTMLImageElement && t.matches("img.doc-thumb") && t.naturalWidth ? t : null;
  if (!img) return null;
  const from = img.getBoundingClientRect();
  const max = img.naturalHeight / from.height;
  // Opened even when it was saved no bigger than shown, as Quick Look opens a small picture: a click on it always does something.
  return { img, from, max: Math.max(1, max) };
}

type Box = [number, number, number, number];
type FigureCard = { id: string; answer: string; box: Box };
const plainSrc = (s: string) => {
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
};

/** A figure, slide or chart drawn at the column's width opens to fill the window, so labels too small to
 *  read there can be read (Medium, Readwise Reader). It grows from where it sits; a click or a scroll puts it
 *  back the same way, Esc at once (keys don't animate). While it is open no key reaches the page behind.
 *  D166: a drag over part of it draws a box, and the box with what's under it becomes a Fact card that hides
 *  that part in review (image occlusion, after Mischief's redaction, MIT); the figure's cards show as boxes. */
export function FigureZoom({ fig, item, notify, onClose }: { fig: Zoomed; item: string; notify: Notify; onClose: () => void }) {
  const reduced = still();
  const [open, setOpen] = useState(reduced);
  const leaving = useRef(false);
  const close = useRef(onClose);
  close.current = onClose;
  const src = fig.img.dataset.src ?? "";
  const [cards, setCards] = useState<FigureCard[]>([]);
  const [draft, setDraft] = useState<Box | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; drew: boolean } | null>(null);
  const drew = useRef(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const back = () => {
    if (leaving.current) return;
    leaving.current = true;
    setDraft(null);
    if (reduced || !open) close.current(); // not grown yet: nothing to animate back
    else setOpen(false);
  };
  const backRef = useRef(back);
  backRef.current = back;
  // Put back before it had moved (a scroll in the frame it starts to grow): no transition runs, so none ends.
  const pic = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (open || !leaving.current) return;
    const id = requestAnimationFrame(() => !pic.current?.getAnimations().length && close.current());
    return () => cancelAnimationFrame(id);
  }, [open]);
  useEffect(() => {
    if (!src || !item) return;
    let live = true;
    ore<CardFull[]>("cards", opt("item", item))
      .then((all) => live && setCards(all.filter((c) => c.figure && c.state !== "retired" && plainSrc(c.figure.src) === plainSrc(src)).map((c) => ({ id: c.id, answer: c.answer, box: c.figure!.box }))))
      .catch(() => {});
    return () => void (live = false);
  }, [src, item]);
  const save = async () => {
    const box = draftRef.current;
    if (!box || !label.trim() || busy) return;
    setBusy(true);
    try {
      const c = await ore<CardFull>("card", "figure", item, opt("src", src), opt("box", box.map((n) => n.toFixed(4)).join(",")), opt("answer", label.trim()));
      const made = { id: c.id, answer: c.answer, box: c.figure!.box };
      setCards((cs) => [...cs, made]);
      setDraft(null);
      setLabel("");
      notify(
        "Exercise made",
        "info",
        () => ore("card", "retire", c.id).then(() => setCards((cs) => cs.filter((x) => x.id !== c.id))),
        () => ore("card", "restore", c.id, "--state=draft").then(() => setCards((cs) => [...cs.filter((x) => x.id !== c.id), made])),
      );
    } catch (e) {
      notify(`Couldn’t make the exercise: ${errorText(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };
  const saveRef = useRef(save);
  saveRef.current = save;
  useLayoutEffect(() => {
    fig.img.style.visibility = "hidden";
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
    return () => {
      cancelAnimationFrame(id);
      fig.img.style.visibility = "";
    };
  }, [fig]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      // Typing what's under a box: the field takes the keys; Enter makes the card, Esc drops the box.
      if (draftRef.current && e.target instanceof HTMLInputElement && e.target.closest(".figure-zoom")) {
        if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) e.preventDefault(), void saveRef.current();
        else if (e.key === "Escape") e.preventDefault(), setDraft(null), setLabel("");
        return;
      }
      e.preventDefault();
      if (e.key === "Escape") draftRef.current ? (setDraft(null), setLabel("")) : close.current();
    };
    const onWheel = (e: WheelEvent) => (e.preventDefault(), backRef.current());
    const onResize = () => close.current();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
    };
  }, []);
  // Drawn at its open size, so a picture larger than the column comes in sharp, and shrunk back onto its place.
  const { from } = fig;
  const scale = Math.min((innerWidth - 48) / from.width, (innerHeight - 48) / from.height, fig.max ?? Infinity);
  const w = from.width * scale;
  const h = from.height * scale;
  const left = (innerWidth - w) / 2;
  const top = (innerHeight - h) / 2;
  const stop = (e: ReactMouseEvent) => e.stopPropagation();
  const at = (e: { clientX: number; clientY: number }) => ({ x: Math.min(1, Math.max(0, (e.clientX - left) / w)), y: Math.min(1, Math.max(0, (e.clientY - top) / h)) });
  const place = (b: Box) => ({ left: left + b[0] * w, top: top + b[1] * h, width: b[2] * w, height: b[3] * h });
  const shown = open && !leaving.current && !!src && !!item;
  const below = draft && top + (draft[1] + draft[3]) * h + 44 < innerHeight;
  return createPortal(
    <div
      className={`figure-zoom${open ? " open" : ""}`}
      onClick={(e) => {
        stop(e);
        if (drew.current) return void (drew.current = false);
        if (draftRef.current) return setDraft(null), setLabel("");
        back();
      }}
      onMouseDown={stop}
      onMouseUp={stop}
      onMouseMove={stop}
    >
      <img
        ref={pic}
        src={fig.img.currentSrc || fig.img.src}
        alt={fig.img.alt}
        draggable={false}
        className={shown ? "drawable" : undefined}
        style={{ left, top, width: w, height: h, transform: open ? "none" : `translate(${from.left - left}px, ${from.top - top}px) scale(${1 / scale})` }}
        onTransitionEnd={(e) => e.propertyName === "transform" && leaving.current && close.current()}
        onPointerDown={(e) => {
          if (!shown || e.button !== 0 || draftRef.current) return;
          const p = at(e);
          drag.current = { ...p, drew: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const p = at(e);
          if (!d.drew && Math.hypot((p.x - d.x) * w, (p.y - d.y) * h) < 5) return;
          if (!d.drew) setDragging(true);
          d.drew = true;
          setDraft([Math.min(d.x, p.x), Math.min(d.y, p.y), Math.abs(p.x - d.x), Math.abs(p.y - d.y)]);
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          if (!d?.drew) return;
          drew.current = true;
          setDragging(false);
          const b = draftRef.current;
          if (b && (b[2] * w < 6 || b[3] * h < 6)) setDraft(null); // a slip, not a box
        }}
      />
      {shown && cards.map((c) => <div key={c.id} className="figure-box saved" style={place(c.box)} aria-label={`Exercise: ${spoken(c.answer)}`} role="img" />)}
      {shown && draft && <div className="figure-box draft" style={place(draft)} />}
      {shown && draft && !dragging && (
        <div className="popover figure-label" style={{ left: left + (draft[0] + draft[2] / 2) * w, top: below ? top + (draft[1] + draft[3]) * h + 8 : top + draft[1] * h - 8, translate: below ? "-50% 0" : "-50% -100%" }} onClick={stop}>
          <input className="field" autoFocus aria-label="What’s under the box" placeholder="What’s under it?" value={label} disabled={busy} onChange={(e) => setLabel(e.target.value)} />
        </div>
      )}
      {shown && !draft && <div className="figure-tip">Drag over a part to make an exercise of it</div>}
    </div>,
    document.body,
  );
}
