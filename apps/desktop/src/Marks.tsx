import { MagnifyingGlass } from "./icons";
import { memo, useLayoutEffect, useRef, useState } from "react";
import { ICON, LABEL } from "./Collected";
import { Hint } from "./Hint";
import type { Intent } from "./ore";

// A small type icon in the left margin where each highlight starts, so its colour explains itself
// (Kindle and Apple Books put note markers beside the line). Outside <article className="doc">, like
// the section lines: highlights are painted over that DOM and its text index must stay untouched.

export type Mark = { key: string; kinds?: Intent[]; kind: Intent | "evidence"; range: Range; open: () => void };

/** The box of its own a passage scrolls in: a lesson's transcript, or a table (D305). None in any other text, or for one that runs on past its table. */
export const ownBox = (at: Range) => {
  const el = at.startContainer.parentElement?.closest(".vc-transcript, .doc table");
  return el?.contains(at.endContainer) ? el : null;
};
/** Whether a line, by its middle, is in sight in its own box, clear of a table's header row; in any other text, always. */
export const inBox = (line: { top: number; height: number }, at: Range) => {
  const el = ownBox(at);
  if (!el) return true;
  const box = el.getBoundingClientRect(), mid = line.top + line.height / 2;
  const head = at.startContainer.parentElement!.closest("thead") ? 0 : (el.querySelector("thead")?.offsetHeight ?? 0);
  return mid >= box.top + head && mid <= box.bottom;
};

const STEP = 20; // icons that start on the same line sit side by side, leftwards, one 20px button apart (F21)

// Memo: the reader re-renders on every cursor step, and a source can carry hundreds of marks.
export const Marks = memo(function Marks({ marks }: { marks: Mark[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [spots, setSpots] = useState<{ m: Mark; top: number; left: number; count: number }[]>([]);

  useLayoutEffect(() => {
    const box = ref.current;
    const article = box?.parentElement?.querySelector<HTMLElement>("article.doc");
    if (!box || !article) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const b = box.getBoundingClientRect();
      const left = article.getBoundingClientRect().left - b.left;
      const rows: number[] = [];
      const out = [];
      for (const m of marks) {
        const r = m.range.getClientRects()[0];
        if (!r || !r.height) continue;
        // In a box that scrolls by itself a mark shows only while its line does.
        if (!inBox(r, m.range)) continue;
        const top = r.top - b.top + r.height / 2;
        const row = rows.filter((t) => Math.abs(t - top) < 4).length;
        // Show the other marks where the margin has room. A single button still
        // names them all and opens the whole passage on a narrow page.
        const count = Math.min(m.kinds?.length || 1, Math.max(1, Math.floor(left / STEP) - row - 1));
        for (let i = 0; i < count; i++) rows.push(top);
        out.push({ m, top, left: left - row * STEP, count });
      }
      setSpots(out);
    };
    measure();
    const ro = new ResizeObserver(() => (frame ||= requestAnimationFrame(measure)));
    ro.observe(box);
    ro.observe(article);
    // A slice of a long text laid out or parked (slabs.ts) moves no box, but its marks now have a place, or none.
    const again = () => (frame ||= requestAnimationFrame(measure));
    article.addEventListener("slabs", again);
    // The scroll of a box inside the text (a transcript, a table), which doesn't bubble.
    article.addEventListener("scroll", again, { passive: true, capture: true });
    return () => {
      article.removeEventListener("slabs", again);
      article.removeEventListener("scroll", again, true);
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [marks]);

  return (
    <div className="marks" ref={ref} onMouseUp={(e) => e.stopPropagation()}>
      {spots.map(({ m, top, left, count }) => {
        const Glyph = m.kind === "evidence" ? MagnifyingGlass : ICON[m.kind];
        const text = m.kind === "evidence" ? "In the source: backs up a key point" : m.kinds?.map((i) => LABEL[i]).join(", ") ?? LABEL[m.kind];
        return (
          <Hint key={m.key} text={text} side="left">
            <button tabIndex={-1} className={`mark-icon ${m.kind}`} data-key={m.key} aria-label={text} style={{ top, left }} onClick={m.open}>
              {m.kinds?.slice(1, count).map((i, j) => {
                const Extra = ICON[i];
                return <Extra key={i} size={13} weight="bold" aria-hidden="true" style={{ position: "absolute", right: (j + 1) * STEP + 3, color: `var(--${i}-solid)` }} />;
              })}
              <Glyph size={13} weight="bold" aria-hidden="true" />
            </button>
          </Hint>
        );
      })}
    </div>
  );
});
