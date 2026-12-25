import * as Popover from "@radix-ui/react-popover";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { DrawingPicture } from "./AnswerDrawing";
import { escTaken, Hint } from "./Hint";
import { CaretLeft, CaretRight, CornersOut, Minus, Plus, X } from "./icons";
import { ore, PHONE, type CardFull, type CardHistory, type ReviewAttempt } from "./ore";
import { PhoneSheet } from "./phone/PhoneSheet";
import { Working } from "./Working";
import "./PastAnswers.css";

type Point = CardHistory["reviews"][number];
export type AttemptRef = Point & { index: number; line: string };

/** A marker refers to one live review line, not a date. Two devices may have
 *  answered at exactly the same time. The timeline itself carries no answer. */
export function attempts(reviews: Point[]): AttemptRef[] {
  return reviews.flatMap((r, index) => {
    const line = r.drawing ?? r.text;
    return line ? [{ ...r, index, line }] : [];
  });
}

/** Even on the same day, make neighbouring visits distinguishable. For a
 *  genuine tie the controls still follow the order of the review log. */
export function visitLabel(ts: string, reviews: Point[], now = new Date()) {
  const d = new Date(ts);
  const sameDay = reviews.some(r => r.ts !== ts && new Date(r.ts).toDateString() === d.toDateString());
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric",
    ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }) }) +
    (sameDay ? " · " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "");
}

type Panel = {
  card: Pick<CardFull, "id" | "question">; items: AttemptRef[]; at: number; label: string; rating: string;
  anchor: HTMLButtonElement; opener: HTMLButtonElement; select: (i: number) => void; close: () => void;
};

/** One popover for the whole line. The arrow keys work even when two dots
 *  occupy one pixel. A phone gets the usual pull-down sheet. */
export function PastAnswers({ card, items, at, label, rating, anchor, opener, select, close }: Panel) {
  const current = items[at]!;
  const [large, setLarge] = useState(false);
  const x = useRef<HTMLButtonElement>(null);
  const previous = at > 0, next = at + 1 < items.length;
  const stamp = `${label} · ${rating}`;
  const title = `Past answers. ${stamp}`;
  function navigate(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
    // When a hint is the top Radix layer, it gets Esc instead of the popover.
    if (!PHONE && e.key === "Escape" && !escTaken(e.nativeEvent)) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      const i = at + (e.key === "ArrowLeft" ? -1 : 1);
      if (items[i]) select(i);
    }
  }

  const head = <>
    <span className="past-stamp" aria-live="polite">
      <time dateTime={current.ts}>{label}</time>
      <span className={`rate-${current.rating}`}><i />{rating}</span>
    </span>
    <Hint off={PHONE} side="top" text={<>Older answer <kbd>←</kbd></>}>
      <button aria-label="Older answer" disabled={!previous} onClick={() => select(at - 1)}><CaretLeft size={16} /></button>
    </Hint>
    <Hint off={PHONE} side="top" text={<>Newer answer <kbd>→</kbd></>}>
      <button aria-label="Newer answer" disabled={!next} onClick={() => select(at + 1)}><CaretRight size={16} /></button>
    </Hint>
  </>;
  // Remount the body for a different line. A late read can never replace it.
  const body = <PastBody key={current.line} card={card} point={current} stamp={stamp} />;
  if (PHONE) return (
    <PhoneSheet className="past-sheet" label={title} large={large} onLarge={setLarge} onClose={close}
      onKeyDown={navigate} head={<div className="past-head">{head}</div>}>
      {body}
    </PhoneSheet>
  );
  return (
    <Popover.Root modal open onOpenChange={open => { if (!open) close(); }}>
      <Popover.Anchor virtualRef={{ current: anchor }} />
      <Popover.Portal>
        <Popover.Content className="popover past-popover" data-own-keys aria-label={title} side="top" sideOffset={8} collisionPadding={12}
          onKeyDown={navigate}
          onOpenAutoFocus={e => { e.preventDefault(); x.current?.focus({ preventScroll: true }); }}
          onCloseAutoFocus={e => { e.preventDefault(); if (opener.isConnected) opener.focus({ preventScroll: true }); }}
          onEscapeKeyDown={e => {
            const zoom = document.querySelector<HTMLDialogElement>(".past-zoom[open]");
            if (zoom) { e.preventDefault(); zoom.close(); }
            e.stopPropagation();
          }}>
          <div className="past-head">
            {head}
            <Hint side="top" text={<>Close history <kbd>Esc</kbd></>}>
              <button ref={x} aria-label="Close history" onClick={close}><X size={16} /></button>
            </Hint>
          </div>
          {body}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PastBody({ card: { id: card, question }, point, stamp }: { card: Panel["card"]; point: AttemptRef; stamp: string }) {
  const { line, ts, rating } = point;
  const [read, setRead] = useState<ReviewAttempt | null>();
  const [retry, tryAgain] = useState(0);
  const [inspect, setInspect] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    void ore<ReviewAttempt>("review", card, "--show-answer", ts, "--line", line).then(r => {
      if (live) setRead(r?.card === card && r.line === line && r.ts === ts && r.rating === rating ? r : null);
    }, () => { if (live) setRead(null); });
    return () => { live = false; };
  }, [card, line, ts, rating, retry]);
  useLayoutEffect(() => {
    // The phone sheet scrolls its body, which stays mounted between visits.
    const box = scroll.current?.closest(".sheet-body");
    if (box) box.scrollTop = 0;
  }, []);
  if (read === null) return (
    <div className="past-status" role="status">Couldn’t open this answer.
      <button className="link" onClick={() => { setRead(undefined); tryAgain(n => n + 1); }}>Try again</button>
    </div>
  );
  if (!read) return <div className="past-status" ref={scroll}><Working label="Opening answer" /></div>;
  const words = read.answer && <p dir="auto">{read.answer}</p>;
  return (
    <div className="past-content">
      {read.question !== question && (read.question
        ? <p className="past-question" dir="auto">{read.question}</p>
        : <span className="past-missing">Original question unavailable</span>)}
      {words}
      {read.drawing && (
        <Hint off={PHONE} text="Open drawing">
          <button className="past-art" aria-label="Open drawing" onClick={() => setInspect(true)}>
            <DrawingPicture value={read.drawing} />
            <CornersOut size={16} />
          </button>
        </Hint>
      )}
      {read.drawing && inspect && (
        <Inspection title={stamp} close={() => setInspect(false)} words={words}><DrawingPicture value={read.drawing} /></Inspection>
      )}
    </div>
  );
}

/** Keep the drawing's original geometry. Native modal focus and the top layer
 *  keep a second Escape from reaching Review when the enlarged view closes. */
function Inspection({ title, close, children, words }: { title: string; close: () => void; children: ReactNode; words: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const toggle = () => setZoom(v => !v);
  const name = zoom ? "Zoom out" : "Zoom in";
  return (
    <dialog ref={ref} className="past-zoom" aria-label="Drawing" onClose={e => { if (!e.currentTarget.open) close(); }}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.key === "Escape") { e.preventDefault(); close(); }
      }}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="past-head">
        <strong>{title}</strong>
        <Hint inline off={PHONE} text={name}>
          <button aria-label={name} onClick={toggle}>{zoom ? <Minus size={18} /> : <Plus size={18} />}</button>
        </Hint>
        <Hint inline off={PHONE} align="end" text={<>Close drawing <kbd>Esc</kbd></>}>
          <button aria-label="Close drawing" onClick={close}><X size={18} /></button>
        </Hint>
      </div>
      <div className="past-canvas">
        <button aria-label="Magnify drawing" aria-pressed={zoom} onClick={toggle}>{children}</button>
      </div>
      {words}
    </dialog>
  );
}
