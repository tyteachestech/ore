// The reader's Aa on the iPhone (D311): the five things every good reader lets you change
// (Books, Kindle, Readwise Reader, Instapaper), in one bottom sheet as Books lays out its Themes & Settings. Each
// tap applies at once and keeps the passage in view (reading.ts), the text left showing above the sheet.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Contrast } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FONTS, PAGES, pageShown, setFont, setPage, setSpacing, setWidth, SIZES, SPACINGS, WIDTHS, bigger, smaller, useReading } from "../reading";
import { lightBars } from "./appearance";
import { Trap } from "../Trap";
import { letDown, SHEET_LOOK, sheetLayer, useSwipeDown } from "./sheet";

/** Three short lines: how far apart (spacing) or how wide (margins) each step sets the text. */
const Lines = ({ gap, width }: { gap: number; width: number }) => (
  <span className="looks-lines" style={{ gap }} aria-hidden="true">
    <i style={{ width }} />
    <i style={{ width }} />
    <i style={{ width }} />
  </span>
);

/** shadcn's Tabs list as a segmented control: a muted track, the checked one raised on the background. */
const SEG = "[&.looks-seg]:rounded-lg [&.looks-seg]:bg-muted [&.looks-seg]:p-1";
const SEG_ITEM = "[.looks-seg>&]:rounded-md [.looks-seg>&]:aria-checked:bg-background [.looks-seg>&]:aria-checked:shadow-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none";

/** A row of choices, one checked: radio buttons, as iOS reads a segmented control. */
function Choice<T extends string>({ label, value, options, onPick, className, render }: { label: string; value: T; options: readonly { id: T; label: string }[]; onPick: (v: T) => void; className: string; render: (id: T, i: number) => ReactNode }) {
  return (
    <div className={cn(className, SEG)} role="radiogroup" aria-label={label}>
      {options.map((o, i) => (
        <button key={o.id} role="radio" aria-checked={o.id === value} aria-label={o.label} data-page={o.id} className={SEG_ITEM} onClick={() => onPick(o.id)}>
          {render(o.id, i)}
        </button>
      ))}
    </div>
  );
}

export function ReadingLooks() {
  const looks = useReading();
  const { size, spacing, width, font, page } = looks;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  // A light page under the status bar takes a dark clock, until he swipes over to the note (dark) or leaves.
  useEffect(() => {
    const reader = btn.current?.closest(".reader");
    const sync = () => lightBars(pageShown() === "light" && !reader?.classList.contains("noting"));
    sync();
    const watch = new MutationObserver(sync);
    if (reader) watch.observe(reader, { attributes: true, attributeFilter: ["class"] });
    return () => {
      watch.disconnect();
      lightBars(false);
    };
  }, [looks]);
  const close = () => setOpen(false);
  useSwipeDown(box, close, open);
  return (
    <>
      <button ref={btn} className={cn("looks-btn", buttonVariants({ variant: "secondary", size: "icon" }), "size-11 rounded-full font-serif text-[1.0625rem] font-semibold")} aria-label="Text and page" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        Aa
      </button>
      {open && sheetLayer(
        <div className="overlay looks-overlay" onMouseDown={(e) => e.target === e.currentTarget && letDown(box.current, close)}>
          <Trap>
            <div ref={box} className={cn("panel sheet looks-sheet", SHEET_LOOK)} role="dialog" aria-modal="true" aria-label="Text and page" tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
              <div className="looks-size rounded-lg bg-muted p-1" role="group" aria-label={`Text size, ${size}`}>
                <button className={cn(buttonVariants({ variant: "ghost" }), "h-full rounded-md font-serif text-[0.9375rem]")} aria-label="Smaller text" disabled={size === SIZES[0]} onClick={smaller}>A</button>
                <button className={cn(buttonVariants({ variant: "ghost" }), "h-full rounded-md font-serif text-2xl")} aria-label="Larger text" disabled={size === SIZES[SIZES.length - 1]} onClick={bigger}>A</button>
              </div>
              <div className="looks-pair">
                <Choice className="looks-seg" label="Line spacing" value={spacing} options={SPACINGS} onPick={setSpacing} render={(_, i) => <Lines gap={[3, 5, 8][i]!} width={22} />} />
                {/* Margins: Narrow width is wide margins. */}
                <Choice className="looks-seg" label="Margins" value={width} options={[...WIDTHS].reverse().map((w, i) => ({ id: w.id, label: ["Narrow margins", "Medium margins", "Wide margins"][i]! }))} onPick={setWidth} render={(_, i) => <Lines gap={4} width={[22, 17, 12][i]!} />} />
              </div>
              <Choice className="looks-pair" label="Font" value={font} options={FONTS} onPick={setFont} render={(id) => <span className="looks-tile" data-font={id}><b style={{ fontFamily: id === "charter" ? "var(--font-serif)" : '"Geist", var(--font)' }}>Aa</b>{FONTS.find((f) => f.id === id)!.label}</span>} />
              <Choice className="looks-pair looks-pages" label="Page" value={page} options={PAGES} onPick={setPage} render={(id) => <span className="looks-tile" data-page={id}>{id === "auto" && <Contrast className="size-4" aria-hidden="true" />}<b>{PAGES.find((p) => p.id === id)!.label}</b></span>} />
            </div>
          </Trap>
        </div>,
      )}
    </>
  );
}
