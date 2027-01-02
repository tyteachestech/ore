// A picture in the text, opened over the whole screen as Books and Photos open one on the iPhone: it grows
// from where it sat, pinch or a double tap zooms it, a drag pans it once zoomed, and a tap or a swipe down
// puts it back where it was. A swipe sideways goes to the next picture in the text. The Mac's figure view (Reader.tsx FigureZoom) also draws boxes for exercises;
// on the phone a drag on the picture is the finger's, so that stays on the Mac.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { still } from "../still";
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";

export function FigureView({ img, from, stepped, onStep, onClose }: { img: HTMLImageElement; from: DOMRect; /** Swiped to from another picture: there at once. */ stepped?: boolean; /** A swipe sideways: the picture before or after it in the text (Photos). */ onStep?: (by: 1 | -1) => void; onClose: () => void }) {
  const reduced = still();
  const [open, setOpen] = useState(reduced || !!stepped);
  const [drag, setDrag] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const leaving = useRef(false);
  const tap = useRef<number | null>(null);
  const zoom = useRef<ReactZoomPanPinchRef>(null);
  /** The last tap's time and place: a second one close by soon after is a double tap (Photos: zoom in there, or out). */
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  /** Where and when the finger went down, and whether it has since moved past a tap's jitter (10 pt, as UIKit allows). */
  const down = useRef<{ t: number; x: number; y: number } | null>(null);
  const moved = useRef(false);
  /** A touch that is no tap of its own: the rest of the double tap that opened it, or a finger stopping a glide. */
  const idle = useRef(false);
  const born = useRef(performance.now());
  const slid = useRef({ t: -Infinity, x: 0, y: 0, scale: 1 });
  const now = useRef<{ zoomed: boolean; back: () => void }>({ zoomed, back: () => {} });
  const swipe = useRef<{ y: number; t: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const back = () => {
    if (leaving.current) return;
    leaving.current = true;
    setDrag(0);
    if (reduced || zoomed) close.current(); // zoomed in, it would shrink from the wrong place: it goes at once
    else setOpen(false);
  };
  now.current = { zoomed, back };
  useLayoutEffect(() => {
    img.style.visibility = "hidden";
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
    return () => {
      cancelAnimationFrame(id);
      img.style.visibility = "";
    };
  }, [img]);
  useEffect(() => () => void (tap.current && clearTimeout(tap.current)), []);
  // Fitted to the screen, edge to edge as Photos shows it; drawn at that size so it comes in sharp.
  const scale = Math.min(innerWidth / from.width, innerHeight / from.height);
  const w = from.width * scale;
  const h = from.height * scale;
  const left = (innerWidth - w) / 2;
  const top = (innerHeight - h) / 2;
  const shade = open ? Math.max(0, 1 - drag / 400) : 0;
  return createPortal(
    <div
      className={`figure-view${open ? " open" : ""}`}
      role="dialog"
      aria-label={img.alt || "Picture"}
      style={{ background: `color-mix(in srgb, var(--bg) ${Math.round(shade * 100)}%, transparent)`, transition: swipe.current ? "none" : undefined }}
      onTouchStart={(e) => {
        if (leaving.current) return; // on its way back: a finger down now would stop it there, never to go
        // A tap's close waits for what this finger does (F896).
        if (tap.current) (clearTimeout(tap.current), (tap.current = null));
        const t = performance.now();
        idle.current = t - born.current < 350 || (zoomed && t - slid.current.t < 100);
        moved.current = e.touches.length > 1;
        down.current = e.touches.length === 1 ? { t: e.timeStamp, x: e.touches[0]!.clientX, y: e.touches[0]!.clientY } : null;
        swipe.current = !zoomed && e.touches.length === 1 ? { y: e.touches[0]!.clientY, t: e.timeStamp } : null;
      }}
      // On the way down: zoomed in, the picture's own drag keeps the moves from coming back up.
      onTouchMoveCapture={(e) => {
        const t = e.touches[0];
        if (e.touches.length > 1 || !down.current || !t || Math.hypot(t.clientX - down.current.x, t.clientY - down.current.y) > 10) moved.current = true;
      }}
      onTouchMove={(e) => {
        if (!swipe.current || e.touches.length !== 1) return void (swipe.current = null, setDrag(0));
        const across = down.current ? e.touches[0]!.clientX - down.current.x : 0;
        const by = e.touches[0]!.clientY - swipe.current.y;
        setDrag(Math.abs(across) > Math.abs(by) ? 0 : Math.max(0, by));
      }}
      onTouchEnd={(e) => {
        const s = swipe.current;
        swipe.current = null;
        // Taps are counted here, not from click: iOS sends no second click once the zoom has taken the touch.
        const p = e.changedTouches[0];
        if (!moved.current && p && e.touches.length === 0) {
          e.preventDefault(); // no click follows: this handler is the tap
          if (idle.current) return setDrag(0);
          const last = lastTap.current;
          if (last && (down.current?.t ?? e.timeStamp) - last.t < 300 && Math.hypot(p.clientX - last.x, p.clientY - last.y) < 40) {
            lastTap.current = null;
            const z = zoom.current;
            if (zoomed) z?.resetTransform(200);
            else z?.setTransform(p.clientX * (1 - 2.5), p.clientY * (1 - 2.5), 2.5, 200);
          } else {
            lastTap.current = { t: e.timeStamp, x: p.clientX, y: p.clientY };
            const was = zoomed;
            tap.current = window.setTimeout(() => {
              tap.current = null;
              lastTap.current = null;
              // As things are now: a pinch begun since leaves it open.
              if (now.current.zoomed === was && !moved.current) now.current.back();
            }, 300);
          }
          return setDrag(0);
        }
        lastTap.current = null; // a drag or pinch: the tap before it was no first half of a double one
        const across = p && down.current && s ? p.clientX - down.current.x : 0;
        if (s && p && Math.abs(across) > 50 && Math.abs(across) > 1.5 * Math.abs(p.clientY - s.y)) return setDrag(0), onStep?.(across < 0 ? 1 : -1);
        if (!s || drag < 6) return setDrag(0);
        if (drag > 100 || drag / Math.max(1, e.timeStamp - s.t) > 0.5) back();
        else setDrag(0);
      }}
      onClick={(e) => {
        e.stopPropagation();
        // A finger's taps are counted in onTouchEnd; a click with no touch before it (a mouse) puts it back.
        if (lastTap.current || tap.current || zoomed) return;
        back();
      }}
    >
      <TransformWrapper
        minScale={1}
        maxScale={6}
        ref={zoom}
        doubleClick={{ disabled: true }}
        panning={{ disabled: !zoomed, velocityDisabled: false }}
        onTransformed={(_, s) => {
          const { positionX: x, positionY: y, scale } = s;
          const was = slid.current;
          if (x !== was.x || y !== was.y || scale !== was.scale) slid.current = { t: performance.now(), x, y, scale }; // called on a touch that moves nothing, too
          setZoomed(s.scale > 1.01);
        }}
      >
        <TransformComponent wrapperStyle={{ width: "100%", height: "100%" }} contentStyle={{ width: "100%", height: "100%" }}>
          <img
            src={img.currentSrc || img.src}
            alt={img.alt}
            draggable={false}
            style={{
              left,
              top,
              width: w,
              height: h,
              transform: open ? `translateY(${drag}px)` : `translate(${from.left - left}px, ${from.top - top}px) scale(${1 / scale})`,
              transition: swipe.current ? "none" : undefined,
            }}
            onTransitionEnd={(e) => e.propertyName === "transform" && leaving.current && close.current()}
          />
        </TransformComponent>
      </TransformWrapper>
    </div>,
    document.body,
  );
}
