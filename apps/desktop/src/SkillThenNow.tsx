import { useState } from "react";
import type { SkillStats } from "./ore";
import { ExerciseText } from "./ExerciseText";

/** His own explanations remain available between the end screen's rare comparisons. */
export function SkillThenNow({ pair }: { pair: SkillStats["then_now"] }) {
  const [expanded, setExpanded] = useState(false);
  if (!pair) return null;
  return <section className="then-now" aria-label="Then and now" data-expanded={expanded || undefined}>
    <button className="quiz-ghost" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>Then and now</button>
    {expanded && <>
      <p className="then-now-q"><ExerciseText text={pair.question} inline /></p>
      <dl><dt>Then</dt><dd data-then>{pair.then}</dd><dt>Now</dt><dd>{pair.now}</dd></dl>
    </>}
  </section>;
}
