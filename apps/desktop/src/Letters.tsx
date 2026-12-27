import { useRef } from "react";

/** Words that change letter by letter where they stand: a letter that stays is still, a new one rises into its place.
 *  Nothing moves the first time. */
export function Letters({ text }: { text: string }) {
  const was = useRef({ text, n: [] as number[], turn: 0 });
  const w = was.current;
  if (w.text !== text) {
    w.turn++;
    w.n = [...text].map((c, i) => (c === w.text[i] ? (w.n[i] ?? 0) : w.turn));
    w.text = text;
  }
  return (
    <span className="letters">
      {[...text].map((c, i) => <span key={`${i}.${w.n[i] ?? 0}`} data-new={w.n[i] || undefined} style={w.n[i] ? { animationDelay: `${Math.min(i, 8) * 12}ms` } : undefined}>{c}</span>)}
    </span>
  );
}
