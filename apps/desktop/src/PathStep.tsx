import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from "react";
import { Check } from "./icons";

/** One step of a path: what to do next, in order (Home's today; home.css). The step he is on is large and holds the one
 *  button, a done one closes to a line with a tick, and `way` fills how much of the way to the next he has come. */
export type StepState = { kind: string; on?: boolean; done?: boolean; last?: boolean; way?: number };

export const stepProps = ({ kind, on, done, last, way = 0 }: StepState) => ({
  "data-step": kind, "data-on": on || undefined, "data-done": done || undefined, "data-last": last || undefined, style: { "--way": way } as CSSProperties,
});

/** What a step holds: its mark (`ticked` puts the tick there), its words, and how long it takes. */
export function StepBody({ mark, ticked, time, children }: { mark: ReactNode; ticked?: boolean; time?: ReactNode; children: ReactNode }) {
  return (
    <>
      <span className="home-node" aria-hidden="true">{ticked ? <Check size={16} weight="bold" /> : mark}</span>
      <div className="home-text">{children}</div>
      {time}
    </>
  );
}

export function PathStep({ step, mark, ticked = step.done, time, className = "", children, ref, ...props }: { ref?: Ref<HTMLDivElement>; step: StepState; mark: ReactNode; ticked?: boolean; time?: ReactNode; "data-id"?: string; "data-color"?: string } & HTMLAttributes<HTMLDivElement>) {
  return <div ref={ref} className={`home-step ${className}`.trim()} {...stepProps(step)} {...props}><StepBody mark={mark} ticked={ticked} time={time}>{children}</StepBody></div>;
}

/** The quiet line under a step's title. On the iPhone its time stands here too, where the Mac gives it a place of its own. */
export const StepSub = ({ what, time }: { what?: ReactNode; time?: ReactNode }) => (what || time ? <div className="home-sub">{what && <span>{what}</span>}{time}</div> : null);
