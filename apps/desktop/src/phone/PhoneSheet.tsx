import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { X } from "../icons";
import { letDown, sheetLayer } from "./sheet";
import { Trap } from "../Trap";

/** iOS 26's sheet (D439): at its medium height it floats inset from the screen's edges
 *  on glass, over the page it opened from; pulled up, or scrolled, it takes the full height, full width and
 *  opaque. A grabber and a close at its top; Escape, the close, a tap above it or a pull down close it.
 *  While it is open the page behind is out of reach (inert) and focus is in the sheet; it goes back to
 *  what opened it. `head` replaces the title when the content brings its own (tabs, search, +). */
export function PhoneSheet({ label, title, head, large, onLarge, onClose, className, color, children }: {
  label: string;
  /** The screen's own rules that reach into its sheets, and the skill colour it carries. */
  className?: string;
  color?: string;
  title?: string;
  head?: ReactNode;
  large: boolean;
  onLarge: (large: boolean) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  /** It goes down the way it came, the dimming clearing with it (D331), then closes. */
  const shut = () => {
    if (scrim.current) scrim.current.style.opacity = "0";
    letDown(box.current, onClose);
  };
  const done = useRef({ shut, onLarge, large });
  done.current = { shut, onLarge, large };
  // By the layout effect a child's autoFocus may already have taken the keys.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  useLayoutEffect(() => {
    const root = document.getElementById("root");
    if (root) root.inert = true;
    if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
    return () => { if (root) root.inert = false; };
  }, []);
  useEffect(() => {
    const panel = box.current;
    return () => {
      // Only once the panel is gone (StrictMode replays effects), unless a screen it led to took focus.
      if (panel?.isConnected || (document.activeElement && document.activeElement !== document.body)) return;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      // WebKit can still count the page as inert in the same moment, and the focus stays on the sheet as it goes:
      // once more a frame later, unless a screen it led to took it (F2291).
      if (opener && document.activeElement !== opener) requestAnimationFrame(() => {
        if (opener.isConnected && (!document.activeElement || document.activeElement === document.body)) opener.focus({ preventScroll: true });
      });
    };
  }, [opener]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && (e.preventDefault(), done.current.shut());
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  // A pull on the grabber or the head: up takes the full height; down goes back to medium, or closes from there.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let y0: number | null = null;
    const start = (e: TouchEvent) => void (y0 = (e.target as Element).closest(".sheet-top") ? e.touches[0]!.clientY : null);
    const end = (e: TouchEvent) => {
      if (y0 === null) return;
      const dy = e.changedTouches[0]!.clientY - y0;
      y0 = null;
      if (dy < -40) done.current.onLarge(true);
      else if (dy > 40) done.current.large ? done.current.onLarge(false) : done.current.shut();
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchend", end);
    return () => (el.removeEventListener("touchstart", start), el.removeEventListener("touchend", end));
  }, []);
  return sheetLayer(
    <div className={`phone-sheet-layer${className ? ` ${className}` : ""}`} data-color={color} data-large={large || undefined}>
      <div className="phone-sheet-scrim" ref={scrim} onClick={shut} />
      <Trap>
      <section className="phone-sheet" ref={box} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <div className="sheet-top">
          <button className="sheet-grab" aria-label={large ? "Shrink sheet" : "Expand sheet"} onClick={() => onLarge(!large)}><i /></button>
          <div className="sheet-head">
            {head ?? <h2>{title ?? label}</h2>}
            <button className="sheet-close" aria-label="Close" onClick={shut}><X size={16} aria-hidden="true" /></button>
          </div>
        </div>
        {/* Scrolled at its medium height, it grows to full height, as iOS's sheets do. */}
        <div className="sheet-body" onScroll={(e) => !large && e.currentTarget.scrollTop > 24 && onLarge(true)}>
          {children}
        </div>
      </section>
      </Trap>
    </div>,
  );
}
