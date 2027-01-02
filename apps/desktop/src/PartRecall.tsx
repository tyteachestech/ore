import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft } from "./icons";
import { Grow } from "./Grow";
import { escTaken, Hint } from "./Hint";
import { is, label, useKeymap } from "./keys";
import { ore, opt, PHONE, type Item, type PartRecall as Recalled, type Passage, type ReviewEntry, type Skill, type Try } from "./ore";
import { tryLabel, whenSaid } from "./Forge";
import { SkillSaid } from "./Skills";
import { letGo } from "./drag"; // Review comes in above Back, never under a press on it
import { store } from "./store";
import { errorText, kept, useFocusWhileMounted, useLibraryChanges } from "./util";
import { passageText } from "./text";
import { ExerciseText, Formulas } from "./ExerciseText";
import { Working } from "./Working";

/** What one run of recalls did, part after part, for the recap at its end. */
export type RecallRun = {
  recalled: string[]; missed: string[]; read: { line: string; title: string }[];
  added: { attempt: string; part: string }[];
  /** Each run and each use has its own identity, even with identical reflections. */
  id: symbol;
  use: symbol;
  /** How his try went in Ten minutes. Empty for a use with no reflection, absent for no use. */
  tried?: string;
};
export const newRun = (): RecallRun => ({ recalled: [], missed: [], read: [], added: [], id: Symbol(), use: Symbol() });

/** A recall in progress outlives its page: a passage opened in the Reader and Back return to it as he left it. In
 *  memory only, by skill; the page drops it when he leaves the recall himself. */
const open = new Map<string, unknown>();
// Undo may still hold the setter from before a trip to the Reader. Redraw the current page.
const mounted = new Map<string, (next: unknown) => void>();
export function useHeld<T>(key: string, init: T | (() => T), settle: (held: T) => T = (v) => v): [T, (v: T | ((was: T) => T)) => void] {
  // A wait he left (a compare, a search, an add) can't be picked up again: it comes back as the step before it.
  const [v, setV] = useState<T>(() => (open.has(key) ? settle(open.get(key) as T) : typeof init === "function" ? (init as () => T)() : init));
  useLayoutEffect(() => {
    mounted.set(key, (next) => setV(next as T));
    return () => void mounted.delete(key);
  }, [key]);
  return [
    v,
    (n) => {
      // A step that lands late is added to what is held now, not to what was there when it began.
      const next = typeof n === "function" ? (n as (was: T) => T)(open.has(key) ? (open.get(key) as T) : v) : n;
      open.set(key, next);
      mounted.get(key)?.(next);
    },
  ];
}
/** Sets one before what shows it opens. */
export const hold = (key: string, v: unknown) => void open.set(key, v);
export const dropHeld = (prefix: string) => [...open.keys()].forEach((k) => k.startsWith(prefix) && open.delete(k));

/** What he has written of a part and not compared yet, by skill and part: Esc or Note keeps it (as the warm-up does). */
const drafts = kept<string>("ore.part-recall-drafts", 30 * 24 * 3600_000);

const backSaid = (overview?: boolean) => (overview ? "Back to the overview" : "Back to the note");

/** One part of the skill note written from memory, then compared with the note (D440). It takes the
 *  page: the note and the list stay out of sight until he compares, since a glance at them is the answer. The AI marks
 *  which lines came and at most two central ones he left out; never a grade (D21), never an exercise. */
export function PartRecall({ skill, part: heading, lines: current, at, next, blocked, add, added, onRun, onOpenAt, onNext, onRecap, onClose, ten, overview }: {
  skill: Skill;
  part: string;
  /** The part's lines as the note has them now: on the iPhone, where no AI runs, he marks what he left out among them. */
  lines: string[];
  /** Its place among the note's parts, from 0: two parts may share a name. */
  at: number;
  /** A dialog over the page has the keys. */
  blocked: boolean;
  /** The next part with lines under it, for "Next: recall …"; none at the note's last. */
  next?: string;
  /** Puts his wording at the end of the part in the note; false when it failed (already said). */
  add: (r: Recalled) => Promise<boolean>;
  added?: RecallRun["added"];
  /** How a step is added to this run. */
  onRun: (step: (r: RecallRun) => RecallRun) => void;
  /** Opens a source in the Reader at a passage (`q:start:end` and its words). */
  onOpenAt: (item: string, at: string) => void;
  onNext: () => void;
  /** Ends the run with what it did and what might come next. */
  onRecap: () => void;
  onClose: () => void;
  /** Started on the skill's overview, where Back goes. */
  overview?: boolean;
  /** Inside Ten minutes (D442): each view says its step, and the way on is the session's next step. */
  ten?: { step: (s: "recall" | "read") => string; onward: string; go: () => void; onPhase: (read: boolean) => void };
}) {
  const keys = useKeymap();
  // A sync can put a different heading at this position. Keep the prompt he answered, which the save checks again.
  const [prompt] = useState({ part: heading, lines: current });
  const part = prompt.part, lines = heading === part ? current : prompt.lines;
  const key = `${skill.id} ${at} ${part}`;
  const [text, setTextState] = useState(() => drafts.get(key) ?? "");
  const setText = (t: string) => {
    setTextState(t);
    if (t) drafts.set(key, t);
    else drafts.delete(key);
  };
  const [state, setState] = useHeld<{ at: "write" } | { at: "comparing" } | { at: "failed"; why: string } | { at: "mark"; lines: string[]; out: number[]; why?: string; saving?: boolean } | { at: "compared"; r: Recalled } | { at: "read"; r: Recalled; found: { line: string; p?: Passage }[] | null; why?: string }>(`${key} state`, { at: "write" }, (h) => (h.at === "comparing" ? { at: "write" } : h.at === "mark" ? { ...h, saving: false } : h.at === "read" && !h.found ? { at: "compared", r: h.r } : h));
  const [adding, setAdding] = useState(false);
  const inNote = (state.at === "compared" || state.at === "read") && added?.some(a => a.attempt === state.r.id);
  const field = useRef<HTMLTextAreaElement>(null);
  const after = useRef<HTMLButtonElement>(null);
  useFocusWhileMounted(field);
  const live = useRef(true);
  useEffect(() => ((live.current = true), () => void (live.current = false)), []);
  useEffect(() => ten?.onPhase(state.at === "read"), [state.at === "read"]);
  // Each result hands the keys to its way on once it is drawn: a frame after the answer, it sometimes wasn't yet.
  const shown = state.at === "compared" ? "compared" : state.at === "read" && state.found ? "read" : state.at === "mark" ? "mark" : null;
  // Without scrolling to it: on a long part the button is far down, and the page should open on what came and what didn't.
  useEffect(() => {
    if (!shown) return;
    after.current?.focus({ preventScroll: true });
    after.current?.closest(".part-recall")?.querySelector("h2")?.scrollIntoView({ block: "nearest" });
  }, [shown]);

  const compared = (r: Recalled, submitted: number | undefined) => {
    // The save can outlive the sheet. A later draft, even of the same words, is another attempt.
    if (drafts.at(key) === submitted && drafts.get(key) === text) drafts.delete(key);
    if (!live.current) return;
    onRun((run) => ({ ...run, recalled: [...run.recalled, part], missed: [...run.missed, ...r.left_out.map((n) => r.lines[n - 1]!).filter(Boolean)] }));
    setState({ at: "compared", r });
  };
  const compare = async () => {
    const t = text.trim();
    if (!t || state.at === "comparing") return;
    // The iPhone runs no AI (D78.3): he marks what he left out himself, as Review has him mark what he got.
    if (PHONE) return setState({ at: "mark", lines, out: [] });
    setState({ at: "comparing" });
    const submitted = drafts.at(key);
    try {
      const r = await ore<Recalled | null>("recall-part", skill.id, opt("part", part), opt("at", String(at + 1)), opt("text", t));
      if (!r) throw new Error("The AI didn’t answer. Try again in a moment.");
      compared(r, submitted);
    } catch (e) {
      if (live.current) setState({ at: "failed", why: errorText(e) });
    }
  };
  /** His own marks kept as the AI's would be: the lines he left out, the rest came. */
  /** Set at once, so a second press before the screen redraws can't save the recall twice. */
  const saving = useRef(false);
  const keepMarks = async () => {
    if (state.at !== "mark" || saving.current) return;
    saving.current = true;
    const { out } = state;
    setState({ ...state, saving: true });
    const submitted = drafts.at(key);
    try {
      const marks = { lines: state.lines, left_out: out.map((i) => i + 1) };
      const r = await ore<Recalled>("recall-part", skill.id, opt("part", part), opt("at", String(at + 1)), opt("text", text.trim()), opt("left-out", JSON.stringify(marks)));
      compared(r, submitted);
    } catch (e) {
      if (live.current) {
        const same = lines.length === state.lines.length && lines.every((l, i) => l === state.lines[i]);
        setState({ at: "mark", lines, out: same ? out : [], why: errorText(e) });
      }
    } finally {
      saving.current = false;
    }
  };
  const addMine = async () => {
    if (adding || inNote || (state.at !== "compared" && state.at !== "read")) return;
    setAdding(true);
    const ok = await add(state.r);
    if (!live.current) return;
    setAdding(false);
    // The pressed button goes disabled and would drop his focus to the page.
    if (ok) requestAnimationFrame(() => after.current?.focus());
  };

  /** Where the skill's sources say what he left out: a search, at once, no AI. */
  const readMissed = async () => {
    if (state.at !== "compared") return;
    const { r } = state;
    const lines = [...new Set(r.left_out.map((n) => r.lines[n - 1]!).filter(Boolean))];
    setState({ at: "read", r, found: null });
    try {
      const found = await Promise.all(lines.map(async (line) => ({ line, p: (await ore<Passage[]>("recall-part", skill.id, opt("missed", line)))[0] })));
      if (!live.current) return;
      setState({ at: "read", r, found });
      onRun((run) => ({ ...run, read: [...run.read, ...found.flatMap((f) => (f.p ? [{ line: f.line, title: f.p.title }] : []))] }));
    } catch (e) {
      if (live.current) setState({ at: "read", r, found: [], why: errorText(e) });
    }
  };

  // As it comes onto the page, not once it is drawn: Esc pressed in between was lost.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || escTaken(e)) return;
      if (is(e, "finish") && (state.at === "write" || state.at === "failed")) {
        e.preventDefault();
        void compare();
      } else if (is(e, "finish") && state.at === "mark") {
        e.preventDefault();
        void keepMarks();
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
      <Hint text={<>{backSaid(overview)} <kbd>Esc</kbd></>}>
        <button className="skill-back" onClick={onClose}>
          <ArrowLeft size={14} aria-hidden="true" />
          {overview ? "Overview" : "Note"}
        </button>
      </Hint>
    </div>
  );
  const addButton = (state.at === "compared" || state.at === "read") && (
    <button className="btn" onClick={() => void addMine()} disabled={adding || inNote}>
      {inNote ? "Added to the note" : adding ? "Adding…" : "Add my wording to the note"}
    </button>
  );
  // Each step's way on: the next part, or the recap once there is none.
  const onward = ten ? (
    <button ref={after} className="pill-btn" onClick={ten.go}>
      {ten.onward}
    </button>
  ) : (
    <button ref={after} className="pill-btn" onClick={next ? onNext : onRecap}>
      {next ? `Next: recall ${next}` : "End with a recap"}
    </button>
  );
  const recapButton = !ten && (
    <button className="btn ghost" onClick={onRecap}>
      End with a recap
    </button>
  );
  if (state.at === "mark") {
    const { out, why } = state;
    const toggle = (i: number) => setState({ at: "mark", lines: state.lines, out: out.includes(i) ? out.filter((x) => x !== i) : [...out, i] });
    return (
      <section className="part-recall compared marking" aria-labelledby="part-recall-title">
        {back}
        {ten && <p className="eyebrow">{ten.step("recall")}Compare</p>}
        <h2 id="part-recall-title">{part}: tap what you left out</h2>
        <div className="part-compare">
          <div className="pane mine">
            <h3>You wrote</h3>
            <p>{text.trim()}</p>
          </div>
          <div className="pane theirs">
            <h3>Your note</h3>
            <ul>
              {state.lines.map((l, i) => (
                <li key={i} className={out.includes(i) ? "left-out" : undefined}>
                  <button className="part-line" aria-pressed={out.includes(i)} disabled={state.saving} onClick={() => toggle(i)}><ExerciseText text={l} inline /></button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="quiet part-verdict">AI runs on your Mac for now. Mark the lines you left out, then go on.</p>
        <div className="part-acts">
          <button ref={after} className="pill-btn" onClick={() => void keepMarks()} disabled={state.saving}>
            {out.length ? `Left out ${out.length === 1 ? "one line" : `${out.length} lines`}` : "I had them all"}
          </button>
          {why && <span className="part-error" role="alert">{why}</span>}
        </div>
      </section>
    );
  }
  if (state.at === "compared") {
    const { r } = state;
    const out = new Set(r.left_out);
    return (
      <section className="part-recall compared" aria-labelledby="part-recall-title">
        {back}
        {ten && <p className="eyebrow">{ten.step("recall")}Compare</p>}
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
                  <ExerciseText text={l} inline />
                  {out.has(i + 1) && <span className="sr-only"> (you left this out)</span>}
                </li>
              ))}
            </ul>
            {/* Under the lines it means, in the note's pane, not under what he wrote (F2302). */}
            <p className="quiet part-verdict">{r.left_out.length ? `${r.ai ? "The AI" : "You"} marked ${r.left_out.length === 1 ? "this line" : "these lines"} as left out.` : r.ai ? "Nothing central left out." : "Nothing left out."}</p>
          </div>
        </div>
        <div className="part-acts">
          {addButton}
          {r.left_out.length ? (
            <button ref={after} className="pill-btn" onClick={() => void readMissed()}>
              Read about what you missed
            </button>
          ) : (
            onward
          )}
          <span className="fold-fill" />
          {ten && r.left_out.length > 0 && (
            <button className="btn ghost" onClick={ten.go}>
              Skip: {ten.onward.replace(/^Next: /, "")}
            </button>
          )}
          {(next || r.left_out.length > 0) && recapButton}
        </div>
      </section>
    );
  }
  if (state.at === "read") {
    const { found, why } = state;
    return (
      <section className="part-recall read" aria-labelledby="part-recall-title">
        {back}
        <p className="eyebrow">{ten?.step("read")}Read about what you missed</p>
        <h2 id="part-recall-title" className="sr-only">{part}: what your sources say about what you left out</h2>
        {!found ? (
          <Working label={`Looking in ${skill.name}’s sources`} />
        ) : why ? (
          <p className="part-error" role="alert">{why}</p>
        ) : (
          found.map(({ line, p }) => (
            <div className="part-missed" key={line}>
              <blockquote><ExerciseText text={line} inline /></blockquote>
              {p ? (
                <>
                  <Hint text="Open it in the Reader at this passage">
                    <button className="part-missed-source" onClick={() => onOpenAt(p.item, `q:${p.start}:${p.end}\n${p.text}`)}>
                      {p.title}
                      {p.heading && <span className="quiet"> · {p.heading}</span>}
                    </button>
                  </Hint>
                  <p className="part-passage"><Formulas text={passageText(p.text, true)} /></p>
                </>
              ) : (
                <p className="quiet">None of <SkillSaid skill={skill} />’s sources says this in so many words. Your note is where it lives.</p>
              )}
            </div>
          ))
        )}
        <div className="part-acts">
          {addButton}
          {onward}
          <span className="fold-fill" />
          {next && recapButton}
        </div>
      </section>
    );
  }
  return (
    <section className="part-recall" aria-labelledby="part-recall-title">
      {back}
      <p className="eyebrow">{ten?.step("recall")}Recall</p>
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

/** The end of a run of recalls: what it did, in his words, and what might come next, each one press away. */
export function RecallRecap({ skill, run, rehearse, readNext, onDig, onReview, onOpenSource, onClose, ten, overview }: {
  skill: Skill;
  /** The end of Ten minutes, not of a run of recalls he started himself. */
  ten?: boolean;
  run: RecallRun;
  /** His planned try, and the way into rehearsing it: using it comes before more study. */
  rehearse?: { t: Try; go: () => void };
  /** The first source to read, when there is one. */
  readNext?: Item;
  onDig?: () => void;
  onReview?: () => void;
  onOpenSource: (id: string) => void;
  onClose: () => void;
  /** Started on the skill's overview, where Back goes. */
  overview?: boolean;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useFocusWhileMounted(first);
  // Review is offered once something is known to be due: with nothing due it opened "All caught up" (F2300). Counted as
  // a review of this skill alone counts it, with no daily limit on new exercises.
  const [due, setDue] = useState(0);
  const reads = useRef(store.reader()).current;
  const changes = useLibraryChanges(); // a review done from here
  useEffect(() => {
    const read = reads.begin(["today"]);
    ore<ReviewEntry[]>("due", "--review", opt("skill", skill.id)).finally(letGo).then((q) => read.lands() && setDue(q.length), () => {});
    return () => void reads.begin([]);
  }, [skill.id, changes]);
  // Review comes or goes above Back: the first choice takes the keys that Back had as the only one, or Review as it went.
  useLayoutEffect(() => {
    const at = document.activeElement, top = first.current;
    if (at === document.body || (due && at && at === top?.nextElementSibling && !at.nextElementSibling)) top?.focus();
  }, [due > 0]);
  const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
  const did = [
    ...(run.recalled.length ? [`Recalled ${list([...new Set(run.recalled)])} from memory, then compared with your note`] : ten ? [] : ["Nothing recalled this time. Your note is as you left it."]),
    ...[...new Set(run.missed)].slice(0, 3).map((l) => `Left out: “${l}”`),
    ...[...new Set(run.read.map((r) => r.title))].map((t) => `Read about it in “${t}”`),
    ...(run.added.length ? [`Added your wording to ${list([...new Set(run.added.map(a => a.part))])}`] : []),
    ...(run.tried !== undefined ? [run.tried ? `Your try: “${run.tried}”` : "Logged a use of your try"] : []),
  ];
  if (!did.length) did.push("Nothing done this time. Your note is as you left it.");
  const choices = [
    rehearse && { label: `Rehearse your try: ${tryLabel(rehearse.t)}`, why: whenSaid(rehearse.t.when) ?? "", go: rehearse.go },
    onDig && skill.goal && { label: "Dig: write the whole skill from memory", why: "Against your goal. The AI marks which ideas came and asks about the rest. Never a grade.", go: onDig },
    readNext && { label: `Read next: ${readNext.title}`, why: [readNext.status === "reading" ? "Reading" : "Not started", readNext.author].filter(Boolean).join(" · "), go: () => onOpenSource(readNext.id) },
    onReview && due > 0 && { label: `Review only ${skill.name}’s exercises`, why: `${run.missed.length ? "What you left out comes back best tested, not reread. · " : ""}${due} due now`, go: onReview },
    !rehearse && { label: backSaid(overview), why: "", go: onClose },
  ].filter((c): c is { label: string; why: string; go: () => void } => !!c);
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !escTaken(e) && !e.metaKey && !e.ctrlKey && !e.altKey) (e.preventDefault(), onClose());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <section className="part-recall recap" aria-labelledby="part-recall-title">
      <div className="skill-bar">
        <Hint text={<>{backSaid(overview)} <kbd>Esc</kbd></>}>
          <button className="skill-back" onClick={onClose}>
            <ArrowLeft size={14} aria-hidden="true" />
            {overview ? "Overview" : "Note"}
          </button>
        </Hint>
      </div>
      <p className="eyebrow">{ten ? "Ten minutes done" : "Recall done"}</p>
      <h2 id="part-recall-title">What next for <SkillSaid skill={skill} />?</h2>
      <ul className="recap-did">
        {did.map((d) => (
          <li key={d}>{d.startsWith("Left out: ") ? <ExerciseText text={d} inline /> : d}</li>
        ))}
      </ul>
      <div className="recap-next" role="group" aria-label="What next">
        {choices.map((c, i) => (
          <button key={c.label} ref={i === 0 ? first : undefined} className="recap-choice" onClick={c.go}>
            <span className="t">{c.label}</span>
            {c.why && <span className="p">{c.why}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
