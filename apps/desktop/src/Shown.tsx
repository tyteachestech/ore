import * as Popover from "@radix-ui/react-popover";
import { PHONE } from "./ore";
import type { Shown } from "../../../packages/cli/src/answers";
import { Hint } from "./Hint";
import { ProgressRing } from "./Ring";
import type { ComponentProps } from "react";

/** A steady fill, never a quota: ten proofs fill half, and new exercises cannot lower it. */
export const shownShare = (s?: Pick<Shown, "explained" | "applied">) => {
  const n = (s?.explained ?? 0) + (s?.applied ?? 0);
  return n / (n + 10);
};

/** Only what he has: a 0 would read as something missing, and real use is his to tell Ore or not. */
const rowsOf = (s: Shown) => ([
  ["Explained", s.explained, "Ideas you explained from memory, a day or more after you first saw them"],
  ["Applied", s.applied, "Ideas you used to solve a case you had never seen"],
  ["Used", s.used, "Ideas you used in real work or life"],
  ["Part of how I work", s.habit, "Plans you now follow without a reminder"],
] as [string, number, string][]).filter(([, n]) => n > 0);

export function ShownCounts({ value: s }: { value: Shown }) {
  const rows = rowsOf(s);
  if (!rows.length) return null;
  return <span className="shown-counts">{rows.map(([label, n, hint]) => PHONE
    ? <Popover.Root key={label}><Popover.Trigger asChild><button type="button" className="shown-count">{label} {n}</button></Popover.Trigger><Popover.Portal><Popover.Content className="popover shown-info" sideOffset={6} collisionPadding={12} aria-label={label}>{hint}</Popover.Content></Popover.Portal></Popover.Root>
    : <Hint key={label} text={hint}><span tabIndex={0}>{label} {n}</span></Hint>)}</span>;
}

/** Home's row: the skill's icon inside its ring, as on its page, and what fills the ring in words on hover. The icon alone before he has shown something. */
export function ShownRing({ value: s, children, ...on }: { value?: Shown } & ComponentProps<"span">) {
  const words = s ? rowsOf(s).map(([label, n]) => `${label} ${n}`).join(" · ") : "";
  if (!words) return <span className="home-mark">{children}</span>;
  return <Hint text={words}><span className="home-mark home-shown" role="img" aria-label={words} tabIndex={0} {...on}><ProgressRing size={34} share={shownShare(s)} />{children}</span></Hint>;
}

/** Cumulative proof, with the same ink, fill and review dots as MemoryLine. */
export function ShownLine({ history }: { history: Shown["history"] }) {
  if (history.length < 2) return null;
  const start = Date.parse(history[0]!.date), span = Date.parse(history.at(-1)!.date) - start || 1;
  const max = history.at(-1)!.total;
  const points = history.map((p) => ({ x: 4 + 172 * (Date.parse(p.date) - start) / span, y: 32 - 28 * p.total / max }));
  const path = points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join("");
  return <svg className="memory-line shown-line" width={180} height={36} viewBox="0 0 180 36" role="img" aria-label={`Explained and applied: ${history[0]!.total} to ${max}`}>
    <path className="memory-fill" d={`${path}V36H4Z`} />
    <path className="memory-path" d={path} />
    {points.map((p, i) => <circle className="memory-dot" key={history[i]!.date} cx={p.x} cy={p.y} r={2.5}><title>{`${history[i]!.date}: ${history[i]!.total}`}</title></circle>)}
  </svg>;
}
