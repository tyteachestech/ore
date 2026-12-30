import * as Popover from "@radix-ui/react-popover";
import { useState } from "react";
import { PHONE } from "./ore";
import type { Shown } from "../../../packages/cli/src/answers";
import { Hint } from "./Hint";
import { useTapCloses } from "./Menu";

/** Only what he has: a 0 would read as something missing, and real use is his to tell Ore or not. */
const rowsOf = (s: Shown) => ([
  ["Explained", s.explained, "Ideas you explained from memory, a day or more after you first saw them"],
  ["Applied", s.applied, "Ideas you used to solve a case you had never seen"],
  ["Used", s.used, "Ideas you used in real work or life"],
  ["Part of how I work", s.habit, "Plans you now follow without a reminder"],
] as [string, number, string][]).filter(([, n]) => n > 0);

export function ShownCounts({ value: s }: { value: Shown }) {
  const rows = rowsOf(s);
  const [open, setOpen] = useState<string | null>(null);
  useTapCloses(rows.some(([label]) => label === open), () => setOpen(null));
  if (!rows.length) return null;
  return <span className="shown-counts">{rows.map(([label, n, hint]) => PHONE
    ? <Popover.Root key={label} open={open === label} onOpenChange={(on) => setOpen(on ? label : null)}>
        <Popover.Trigger asChild><button type="button" className="shown-count">{label} {n}</button></Popover.Trigger>
        <Popover.Portal><Popover.Content className="popover shown-info" sideOffset={6} collisionPadding={12} aria-label={label}>{hint}</Popover.Content></Popover.Portal>
      </Popover.Root>
    : <Hint key={label} text={hint}><span tabIndex={0}>{label} {n}</span></Hint>)}</span>;
}

/** Cumulative proof, with the same ink, fill and review dots as MemoryLine. */
export function ShownLine({ history }: { history: Shown["history"] }) {
  if (history.length < 2) return null;
  const start = Date.parse(history[0]!.date), span = Date.parse(history.at(-1)!.date) - start || 1;
  const max = history.at(-1)!.total;
  const points = history.map((p) => ({ x: 3 + 174 * (Date.parse(p.date) - start) / span, y: 32 - 28 * p.total / max }));
  // Dots nearer than their own width read as a smudge: the first and last stand, and the ones with room between them.
  const dots: { x: number; y: number; i: number }[] = [];
  const end = points.length - 1;
  points.forEach((p, i) => (!i || i === end || (p.x - dots.at(-1)!.x >= 12 && points[end]!.x - p.x >= 12)) && dots.push({ ...p, i }));
  const path = points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join("");
  return <svg className="memory-line shown-line" width={180} height={36} viewBox="0 0 180 36" role="img" aria-label={`Explained and applied: ${history[0]!.total} to ${max}`}>
    <path className="memory-fill" d={`${path}V36H3Z`} />
    <path className="memory-path" d={path} />
    {dots.map(({ i, x, y }) => <circle className="memory-dot" key={history[i]!.date} cx={x} cy={y} r={2.5}><title>{`${history[i]!.date}: ${history[i]!.total}`}</title></circle>)}
  </svg>;
}
