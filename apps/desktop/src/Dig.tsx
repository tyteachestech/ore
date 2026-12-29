import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { localDay } from "../../../packages/core/src/ids";
import { Stone } from "./Forge";
import { Grow } from "./Grow";
import { Hint } from "./Hint";
import { X } from "./icons";
import { is, label, useKeymap } from "./keys";
import { Mole } from "./Mole";
import { ore, opt, PHONE, type Skill } from "./ore";
import { SkillChip } from "./Skills";
import { passageText } from "./text";
import { Formulas } from "./ExerciseText";
import { spokenPassage } from "./math-md";
import { Trap } from "./Trap";
import { errorText, kept, useFocusWhileMounted, type Notify } from "./util";

type Idea = { id: string; item: string; source: string; text: string; state?: "own" | "nudge" | "missed" };
export type Dig = { id: string; at: string; goal: string; text: string; ideas: Idea[]; asks?: { idea: string; q: string; answer?: string }[]; done_at?: string };

/** A skill a finished session asked to dig (D325): its page opens the Dig when it shows. */
let asked: string | null = null;
const waiting = new Set<() => void>();
export function askDig(skill: string | null) {
  asked = skill;
  for (const f of waiting) f();
  // Not taken up at once (the skill's page did not show): forgotten, so it never opens on a later visit.
  if (skill) setTimeout(() => asked === skill && askDig(null), 5000);
}
export const useDigAsked = () =>
  useSyncExternalStore(
    (f) => (waiting.add(f), () => void waiting.delete(f)),
    () => asked,
  );

/** What he was writing, by skill: kept through a closed panel and an app opened again, as every draft is
 *  (a Dig left on day one was empty on day two, real-use round 7). */
const drafts = kept<string>("ore.dig-drafts", 30 * 24 * 3600_000);
/** The mole's questions he was partway through, by skill: the answers he sent and the one in the field. They go to
 *  the mole only after the last one, so an app that quit meanwhile lost them all (real-use round 15). */
const asking = kept<{ dig: string; answers: string[]; answer: string }>("ore.dig-asks", 30 * 24 * 3600_000);
/** Digs he closed here: one is still being ended in the library for a moment (the mole reads his answers), and
 *  opening the Dig again meanwhile must not bring it back at its questions. */
const closed = new Set<string>();
/** A result he left to read a missed idea's passage: Back shows it again, for the next one. In memory only, and only
 *  while he stays with that skill: opened again later, its page is not covered by an old Dig. */
let result: { skill: string; dig: Dig } | null = null;
export const digResult = (skill: string) => (result?.skill === skill ? result.dig : null);
export const useDigResult = (skill: string | null) => useEffect(() => void (result?.skill !== skill && (result = null)), [skill]);
/** Whether a Dig of this skill waits half done on this device: words in its explanation, or answers to the mole. */
export const digLeft = (skill: string): boolean => {
  const a = asking.get(skill);
  return !!drafts.get(skill)?.trim() || !!a?.answer.trim() || !!a?.answers.some((x) => x.trim());
};
const STATE = { own: "Came on its own", nudge: "Came with a nudge", missed: "Didn’t come" } as const;

/** The Dig (D325): the skill's goal done from memory over the blurred page; then the mole asks one
 *  or two questions at ideas left out, and the skill's key points show as stones: solid for an idea that
 *  came on its own, loose for one a question pulled out, loose and grey for one that didn't come,
 *  which opens its passage. No grade. What he wrote is kept, dated, in the skill note as well. */
export function DigPopup({ skill, blocked, append, notify, onPassage, onClose }: { skill: Skill; blocked: boolean; append: (t: string, heading: string) => Promise<boolean>; notify: Notify; onPassage: (at: { item: string; id: string }) => void; onClose: () => void }) {
  const keys = useKeymap();
  const [text, setTextState] = useState(() => drafts.get(skill.id) ?? "");
  const setText = (t: string) => (setTextState(t), drafts.set(skill.id, t));
  const [dig, setDig] = useState<Dig | null>(() => digResult(skill.id));
  const [busy, setBusy] = useState<"save" | "read" | null>(null);
  /** The step that failed, to run again. */
  const [failed, setFailed] = useState<(() => void) | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [answer, setAnswer] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLElement>(null);
  // Closing gives the keys back to what opened it; opened from a finished session, to the goal's Dig button.
  useFocusWhileMounted(panel, () => document.querySelector<HTMLElement>(".skill-goal-row .pill-btn"), true, false);
  const step = !dig ? "write" : dig.done_at ? "map" : dig.asks ? "ask" : "read";

  // Closed while a step was still on its way: nothing more is asked of the mole or of him.
  const gone = useRef(false);
  useEffect(() => ((gone.current = false), () => void (gone.current = true)), []);
  // A dig the app quit in the middle of (begun in the last day, never ended) opens where he was, not blank.
  const [looked, setLooked] = useState(PHONE);
  useEffect(() => field.current?.focus(), [step, answers.length, looked]);
  useEffect(() => {
    if (PHONE) return;
    void ore<{ last: Dig | null }>("dig", skill.id).then(({ last }) => {
      const was = asking.get(skill.id);
      // Answers kept for a Dig that has since ended, or is no longer the last: nothing waits for them.
      if (was && (!last || last.done_at || was.dig !== last.id)) asking.delete(skill.id);
      if (gone.current || !last || last.done_at || closed.has(last.id)) return;
      const mine = was?.dig === last.id ? was : undefined;
      // An old one comes back only while answers of his are kept for it: after a day away they were out of reach,
      // and the next Dig wrote over them (real-use round 16).
      if (!(mine?.answers.some((a) => a.trim()) || mine?.answer.trim()) && Date.now() - new Date(last.at).getTime() > 86_400_000) return;
      kept.current = last;
      setDig(last);
      if (!last.asks) return mole(() => ore<Dig | null>("dig", skill.id, "--ask"));
      const all = (mine?.answers ?? []).slice(0, last.asks.length);
      setAnswers(all);
      setAnswer(mine?.answer ?? "");
      // Every answer was given and the app quit as they left: they go again.
      if (last.asks.length && all.length === last.asks.length) send(all, last);
    }, () => {}).finally(() => gone.current || setLooked(true));
  }, []);
  useEffect(() => {
    if (dig && !dig.done_at && dig.asks) asking.set(skill.id, { dig: dig.id, answers, answer });
    else if (dig?.done_at) asking.delete(skill.id);
  }, [dig, answers, answer]);
  /** One call to the mole; a null answer (he is not there) is a failure like any other. */
  const mole = (run: () => Promise<Dig | null>) => {
    const go = async () => {
      if (gone.current) return;
      setFailed(null);
      setBusy("read");
      try {
        const d = await run();
        if (!d) throw new Error("no answer");
        setDig(d);
      } catch {
        setFailed(() => go);
      }
      setBusy(null);
    };
    void go();
  };

  const save = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy("save");
    if (!(await append(t, `Dig, ${localDay(new Date())}`))) return setBusy(null);
    drafts.delete(skill.id);
    // The phone keeps the words; the Mac's mole reads a dig.
    if (PHONE) return notify("Saved in your note, under today’s date"), onClose();
    try {
      const d = await ore<Dig>("dig", skill.id, opt("text", t));
      kept.current = d;
      if (gone.current) return left();
      setDig(d);
      setBusy(null);
      if (!d.done_at) mole(() => ore<Dig | null>("dig", skill.id, "--ask"));
    } catch (e) {
      notify(errorText(e), "error");
      onClose();
    }
  };

  /** His answers so far and the one in the field, for a Dig left partway; `sent` once they have all gone to the mole. */
  const said = useRef<string[]>([]);
  said.current = [...answers, ...(answer.trim() ? [answer] : [])];
  const sent = useRef(false);
  const reply = (a: string) => {
    const all = [...answers, a.trim()];
    setAnswers(all);
    setAnswer("");
    if (all.length >= dig!.asks!.length) send(all);
  };
  /** His answers go in the note under what he explained, each below the mole's question; one already there is not written twice. */
  const keepAnswers = (d: Dig, all: string[]) => {
    const said = all.flatMap((a, i) => (a ? [`> ${d.asks![i]!.q}\n\n${a}`] : []));
    if (said.length) void append(said.join("\n\n"), `Dig, ${localDay(new Date(d.at))}`);
  };
  const send = (all: string[], d = dig!) => {
    sent.current = true;
    keepAnswers(d, all);
    mole(() => (all.some(Boolean) ? ore<Dig | null>("dig", skill.id, ...all.map((x) => opt("answer", x))) : ore<Dig>("dig", skill.id, "--done")));
  };

  /** The dig he wrote, once it is kept: closing says so, with Undo (not before, so no step runs on a dig taken back). */
  const kept = useRef<Dig | null>(null);
  const done = useRef(false);
  done.current = !!dig?.done_at;
  /** Left partway through the mole's questions: what was not answered didn't come. */
  const left = () => {
    const d = kept.current;
    if (!d) return;
    kept.current = null;
    closed.add(d.id);
    asking.delete(skill.id);
    // What he answered goes with it, the one he was still typing too: Esc during the questions lost an answer already
    // sent, and the mole reads them after he has gone (real-use round 14). All sent already: that read is on its way.
    const all = said.current.map((x) => x.trim());
    const ended = () => ore("dig", skill.id, "--done").catch(() => {});
    const tell = () => notify("Dig kept. What you explained is in your note under today’s date", "quiet", () => ((result = null), ore("dig", skill.id, opt("drop", d.id))));
    if (d.done_at || done.current) return tell();
    // The mole's read of his answers can take a quarter of a minute: the word that it is kept does not wait for it.
    if (all.some(Boolean) && !sent.current) return keepAnswers(dig!, all), void ore("dig", skill.id, ...all.map((x) => opt("answer", x))).catch(ended), tell();
    void ended().then(tell);
  };
  const close = () => ((result = null), left(), onClose());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked) return;
      if (is(e, "finish")) {
        e.preventDefault();
        if (step === "write") void save();
        else if (step === "ask" && !busy && !failed && answer.trim()) reply(answer);
      } else if (e.key === "Escape" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const ask = step === "ask" && !busy && !failed ? dig!.asks![answers.length] : undefined;
  // An idea with no state was never checked (a skill with one key point has nothing to check a dig against): it gets no stone, never "Didn't come".
  const checked = (dig?.ideas ?? []).filter((i) => i.state);
  const veins = [...new Set(checked.map((i) => i.source))].map((source) => ({ source, ideas: checked.filter((i) => i.source === source) }));
  return (
    <Trap>
      <div className="overlay recall" data-color={skill.color} onMouseDown={(e) => e.target === e.currentTarget && step === "write" && !text.trim() && onClose()}>
        <section ref={panel} className="panel skill-recall dig" data-gives-back="" role="dialog" aria-modal="true" aria-labelledby="dig-title" data-step={step}>
          <header className="skill-recall-head">
            <SkillChip skill={skill} />
            <span className="quiet">Dig, from memory</span>
            <Hint text={<>Close <kbd>Esc</kbd></>}>
              <button className="skill-recall-close" aria-label="Close" onClick={close}>
                <X size={14} weight="bold" aria-hidden="true" />
              </button>
            </Hint>
          </header>
          <h2 id="dig-title">{skill.goal}</h2>
          {step === "write" && looked && (
            <>
              <Grow ref={field} className="field" aria-label="What you remember" value={text} onChange={(e) => setText(e.target.value)} readOnly={!!busy} spellCheck />
              <div className="skill-recall-foot">
                <button onClick={onClose}>
                  Cancel <kbd>Esc</kbd>
                </button>
                <button className="pill-btn" onClick={() => void save()} disabled={!text.trim() || !!busy}>
                  {busy ? "Saving…" : "Done"} <kbd>{label(keys.finish)}</kbd>
                </button>
              </div>
            </>
          )}
          {busy === "read" && (
            <p className="dig-mole" role="status">
              <Mole bare size={32} mood="thinking" />
              {/* A minute or more with a real mole: what he is waiting for, in words (real-use round 16). */}
              <span>{answers.length ? "The mole is reading your answers…" : "The mole is reading what you wrote…"}</span>
            </p>
          )}
          {failed && (
            <div className="dig-mole" role="alert">
              <Mole bare size={32} mood="sad" />
              <span>The mole couldn’t read it. Your words are in your note.</span>
              <button className="settings-btn" onClick={failed}>Try again</button>
            </div>
          )}
          {ask && (
            <>
              <p className="dig-mole dig-q">
                <Mole bare size={32} mood="curious" />
                <span>{ask.q}</span>
              </p>
              <Grow ref={field} className="field dig-a" aria-label="Your answer" value={answer} onChange={(e) => setAnswer(e.target.value)} spellCheck />
              <div className="skill-recall-foot">
                <button onClick={() => reply("")}>Skip</button>
                <button className="pill-btn" onClick={() => reply(answer)} disabled={!answer.trim()}>
                  Answer <kbd>{label(keys.finish)}</kbd>
                </button>
              </div>
            </>
          )}
          {step === "map" && (
            <>
              {veins.length > 0 && (
                <div className="dig-map" role="group" aria-label="The ideas of this skill">
                  {veins.map((v) => (
                    <div className="dig-vein" key={v.source}>
                      <small>{v.source}</small>
                      <span>
                        {v.ideas.map((i) => (
                          <Hint key={i.id} text={<>{STATE[i.state!]}: “<Formulas text={passageText(i.text, true)} />”</>}>
                            <button className="dig-idea" data-state={i.state} aria-label={`${STATE[i.state!]}: ${spokenPassage(i.text)}`} onClick={() => (close(), (result = { skill: skill.id, dig: dig! }), onPassage({ item: i.item, id: i.id }))}>
                              <Stone size={16} uses={i.state === "own" ? 2 : i.state === "nudge" ? 1 : 0} waiting={i.state === "missed"} />
                            </button>
                          </Hint>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {/* Nothing was checked: say it is saved and why, or it ends with no word (real-use rounds 16 and 18). */}
              {!veins.length && <p className="quiet">Saved in your note. A Dig is checked against this skill’s Key points, and it has fewer than two so far.</p>}
              <div className="skill-recall-foot">
                <button className="pill-btn" autoFocus onClick={close}>
                  Done <kbd>Esc</kbd>
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </Trap>
  );
}
