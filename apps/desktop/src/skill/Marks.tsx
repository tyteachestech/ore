// The marks a try and a question wear on the skill page. Each fills with what he has done toward it, so its look says
// how far it has come before a word is read (Tyler, 2026-12-28).
import { useEffect, useRef, type CSSProperties } from "react";
import { Pick, Stone, usesOf } from "../Forge";
import { Gem } from "../Gem";
import { Plus } from "../icons";
import { SOLID } from "../line-icons";
import type { Question, Try } from "../ore";

/** A try as its stone, or as the tool it became. `size`: the box it stands in. `fresh`: it became his just now. */
export const TryMark = ({ t, size = 16, fresh }: { t: Try; size?: number; fresh?: boolean }) => (
  <span className="desk-mark try-mark" style={{ "--mark": `${size}px` } as CSSProperties} aria-hidden="true">
    {t.status === "done" ? <Pick fresh={fresh} /> : usesOf(t) > 0 ? <Gem size={size} /> : <Stone size={size * 0.76} uses={usesOf(t)} waiting={!usesOf(t) && !t.active} />}
  </span>
);

/** How full a question's mark stands with `n` pieces of an answer. No number of pieces makes one, so each adds less
 *  than the last, and only his answer fills it. */
export const askShare = (n: number): number => 1 - 1 / (n + 1);

/** The question mark by itself, cut out of the solid icon's disc. */
const GLYPH = SOLID.Ask!.replace(/^M12 2.*?m0/, "M12 2m0");
const Art = ({ d }: { d: string }) => <svg viewBox="2 2 20 20" fill="currentColor"><path d={d} fillRule="evenodd" /></svg>;

type Asked = { status: Question["status"]; answers: readonly unknown[] };
/** A question's mark: a pale disc that fills from the foot with each piece of an answer, and whole, with a check,
 *  once he has answered it. */
export function QuestionMark({ q, size }: { q: Asked; size: number }) {
  const done = q.status === "done";
  const was = useRef(done);
  const landed = done && !was.current;
  useEffect(() => void (done || (was.current = false)), [done]);
  return (
    <span
      className="desk-mark question-mark" data-landed={landed || undefined} role={done ? "img" : undefined} aria-label={done ? "Answered" : undefined} aria-hidden={done ? undefined : true}
      style={{ "--mark": `${size}px`, "--left": `${((1 - (done ? 1 : askShare(q.answers.length))) * 100).toFixed(1)}%` } as CSSProperties}
    >
      {!done && <span className="rest"><Art d={GLYPH} /></span>}
      <span className="fill"><Art d={done ? SOLID.Answered! : SOLID.Ask!} /></span>
    </span>
  );
}

/** The way to a new one, first in the Mac's list; the tab above already names the list. */
export const NewRow = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button className="desk-new" onClick={onClick}><Plus size={14} weight="bold" aria-hidden="true" />{label}</button>
);
