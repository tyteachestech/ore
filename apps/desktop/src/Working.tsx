import { useEffect, useState, type ReactNode } from "react";

/** What the AI is doing while he waits, each with its own pattern on the matrix (D146). */
export type Stage = "work" | "read" | "search" | "write" | "check";

/** A wait the app is doing for him (Claude's and ChatGPT's status line, RareUI's inline AI status): a
 *  5×5 dot matrix before the label whose pattern says what kind of work it is (D146), so it never
 *  looks frozen and he knows where the answer is coming from. `slow` is said once the wait passes
 *  5 s, so a long one says how long it takes instead of leaving him to guess. Reduced motion keeps
 *  the matrix still. */
/** What a wait says under its label: nothing at first, how long it usually takes once it has run 5 s, and once it
 *  has run well past that (45 s), that it is taking longer than usual and what he can do meanwhile (`long`). The
 *  estimate alone stayed up through waits of one to three minutes (real-use rounds 8 to 13). */
export const slowLine = (late: boolean, over: boolean, slow?: string, long?: string): string | undefined =>
  !slow ? undefined : over ? `This is taking longer than usual.${long ? ` ${long}` : ""}` : late ? slow : undefined;

export function Working({ label, children, slow, long, stage = "work" }: { label: string; children?: ReactNode; slow?: string; /** What he can do while a wait runs long. */ long?: string; stage?: Stage }) {
  const late = useLate(!!slow);
  const over = useLate(!!slow, OVER_MS);
  const line = slowLine(late, over, slow, long);
  return (
    <>
      <span className="working" role="status">
        <Matrix stage={stage} />
        {label}
      </span>
      {children && <> {children}</>}
      {line && <span className="working-slow"> {line}</span>}
    </>
  );
}
export const OVER_MS = 45_000;

/** True once a wait passes 5 s, for a wait drawn its own way that still says how long it takes. With `ms`, once it
 *  has taken a moment: a wait said only then, so a quick one never flashes it. A timer, not a delayed
 *  CSS reveal, which needed a second rule for Reduce Motion. */
export function useLate(on = true, ms = 5000) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!on) return;
    const t = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return late;
}

/** The mark beside a wait's words: a short arc going round. Still under reduced motion. */
export function Matrix({ stage = "work", className }: { stage?: Stage; className?: string }) {
  return (
    <svg className={`waiting${className ? ` ${className}` : ""}`} data-stage={stage} width={14} height={14} viewBox="0 0 14 14" aria-hidden="true">
      <circle cx={7} cy={7} r={5.5} />
      <path d="M7 1.5a5.5 5.5 0 0 1 5.5 5.5" />
    </svg>
  );
}
