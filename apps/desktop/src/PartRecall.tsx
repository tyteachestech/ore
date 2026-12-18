import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "./icons";
import { Grow } from "./Grow";
import { escTaken, Hint } from "./Hint";
import { is, label, useKeymap } from "./keys";
import { ore, opt, type PartRecall as Recalled, type Skill } from "./ore";
import { errorText, kept, useFocusWhileMounted } from "./util";
import { Working } from "./Working";

/** What he has written of a part and not compared yet, by skill and part: Esc or Note keeps it (as the warm-up does). */
const drafts = kept<string>("ore.part-recall-drafts", 30 * 24 * 3600_000);

/** One part of the skill note written from memory, then compared with the note (D440). It takes the
 *  page: the note and the list stay out of sight until he compares, since a glance at them is the answer. The AI marks
 *  which lines came and at most two central ones he left out; never a grade (D21), never an exercise. */
export function PartRecall({ skill, part, at, next, blocked, add, onNext, onClose }: {
  skill: Skill;
  part: string;
  /** Its place among the note's parts, from 0: two parts may share a name. */
  at: number;
  /** A dialog over the page has the keys. */
  blocked: boolean;
  /** The next part with lines under it, for "Next: recall …"; none at the note's last. */
  next?: string;
  /** Puts his wording at the end of the part in the note; false when it failed (already said). */
  add: (text: string, part: string, at: number) => Promise<boolean>;
  onNext: () => void;
  onClose: () => void;
}) {
  const keys = useKeymap();
  const key = `${skill.id} ${at} ${part}`;
  const [text, setTextState] = useState(() => drafts.get(key) ?? "");
  const setText = (t: string) => {
    setTextState(t);
    if (t) drafts.set(key, t);
    else drafts.delete(key);
  };
  const [state, setState] = useState<{ at: "write" } | { at: "comparing" } | { at: "failed"; why: string } | { at: "compared"; r: Recalled }>({ at: "write" });
  const [added, setAdded] = useState<"no" | "adding" | "yes">("no");
  const field = useRef<HTMLTextAreaElement>(null);
  const after = useRef<HTMLButtonElement>(null);
  useFocusWhileMounted(field);
  const live = useRef(true);
  useEffect(() => ((live.current = true), () => void (live.current = false)), []);

  const compare = async () => {
    const t = text.trim();
    if (!t || state.at === "comparing") return;
    setState({ at: "comparing" });
    try {
      const r = await ore<Recalled | null>("recall-part", skill.id, opt("part", part), opt("at", String(at + 1)), opt("text", t));
      if (!live.current) return;
      if (!r) throw new Error("The AI didn’t answer. Try again in a moment.");
      drafts.delete(key);
      setState({ at: "compared", r });
      requestAnimationFrame(() => after.current?.focus());
    } catch (e) {
      if (live.current) setState({ at: "failed", why: errorText(e) });
    }
  };
  const addMine = async () => {
    if (added !== "no" || state.at !== "compared") return;
    setAdded("adding");
    const ok = await add(state.r.text, part, at);
    if (!live.current) return;
    setAdded(ok ? "yes" : "no");
    // The pressed button goes disabled and would drop his focus to the page.
    if (ok) requestAnimationFrame(() => after.current?.focus());
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || escTaken(e)) return;
      if (is(e, "finish") && state.at !== "compared") {
        e.preventDefault();
        void compare();
      } else if (e.key === "Escape" && !e.metaKey && !e.ctrlKey && !e.altKey && state.at !== "comparing") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const back = (
    <div className="skill-bar">
      <Hint text={<>Back to the note <kbd>Esc</kbd></>}>
        <button className="skill-back" onClick={onClose}>
          <ArrowLeft size={14} aria-hidden="true" />
          Note
        </button>
      </Hint>
    </div>
  );
  if (state.at === "compared") {
    const { r } = state;
    const out = new Set(r.left_out);
    return (
      <section className="part-recall compared" aria-labelledby="part-recall-title">
        {back}
        <h2 id="part-recall-title">{part}: what came, and what you left out</h2>
        <div className="part-compare">
          <div className="pane mine">
            <h3>You wrote</h3>
            <p>{r.text}</p>
          </div>
          <div className="pane theirs">
            <h3>Your note</h3>
            <ul>
              {r.lines.map((l, i) => (
                <li key={i} className={out.has(i + 1) ? "left-out" : undefined}>
                  {l}
                  {out.has(i + 1) && <span className="sr-only"> (you left this out)</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="quiet part-verdict">{r.left_out.length ? `The AI marked ${r.left_out.length === 1 ? "this line" : "these lines"} as left out.` : "Nothing central left out."}</p>
        <div className="part-acts">
          <button className="btn" onClick={() => void addMine()} disabled={added !== "no"}>
            {added === "yes" ? "Added to the note" : added === "adding" ? "Adding…" : "Add my wording to the note"}
          </button>
          <button ref={after} className="pill-btn" onClick={next ? onNext : onClose}>
            {next ? `Next: recall ${next}` : "Back to the note"}
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className="part-recall" aria-labelledby="part-recall-title">
      {back}
      <p className="eyebrow">Recall</p>
      <h2 id="part-recall-title">{part}</h2>
      <p className="quiet">In your own words. Your note and the list stay hidden until you compare.</p>
      <Grow ref={field} className="field" aria-labelledby="part-recall-title" placeholder="Start anywhere. A half-remembered line counts." value={text} onChange={(e) => setText(e.target.value)} readOnly={state.at === "comparing"} spellCheck />
      <div className="part-acts">
        {state.at === "comparing" ? (
          <Working label="Comparing with your note" slow="The AI is reading the part beside what you wrote." />
        ) : (
          <button className="pill-btn" onClick={() => void compare()} disabled={!text.trim()}>
            Compare with my note <kbd>{label(keys.finish)}</kbd>
          </button>
        )}
        {state.at === "failed" && (
          <span className="part-error" role="alert">
            {state.why}
          </span>
        )}
      </div>
    </section>
  );
}
