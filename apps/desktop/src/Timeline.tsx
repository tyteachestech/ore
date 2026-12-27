import { useState } from "react";
import { RATINGS } from "./DayLine";
import { Hint } from "./Hint";
import { PHONE, type CardHistory } from "./ore";
import { count } from "./util";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
/** The last reviews that fit beside the gem; an old exercise's first ones are the least of its story. */
const SHOWN = 12;

/** How an exercise has gone (D149): a dot per review in its rating's colour, oldest first. Hovering one names it. The
 *  days ahead are the rating line's (DayLine.tsx). Nothing animates: he sees this on every exercise. */
export function Timeline({ history }: { history: CardHistory }) {
  const dots = history.reviews.slice(-SHOWN);
  // A touch has no hover: on the phone a tap on the row lists each review's rating and date under it (Codex UX sweep 9).
  const [listed, setListed] = useState(false);
  const said = dots.map((d) => `${RATINGS[d.rating - 1]} · ${day(d.ts)}`);
  const line = (
    <span className="timeline" role="img" aria-label={count(history.reviews.length, "review")}>
      {dots.map((d, i) => (
        <Hint key={i} text={said[i]!} side="top">
          <i className={`rate-${d.rating}`} />
        </Hint>
      ))}
    </span>
  );
  if (!PHONE) return line;
  return (
    <>
      <button className="timeline-tap" aria-expanded={listed} aria-label={`${count(history.reviews.length, "review")}. ${listed ? "Hide" : "Show"} each one's rating and date`} onClick={() => setListed((v) => !v)}>
        {line}
      </button>
      {listed && <p className="timeline-list">{said.join(", ")}</p>}
    </>
  );
}
