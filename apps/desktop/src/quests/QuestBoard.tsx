// One quest laid out as what it is made of: pieces that lock together, his answer on a sheet, and a ticket to try it
// with. The same board on Home and on a skill's page, Mac and iPhone. The one main button stands under the question and
// says what is next.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { change } from "../change";
import { bare, keepField, planOf, Stone, usesOf, type Tries } from "../Forge";
import { Gem } from "../Gem";
import { Grow } from "../Grow";
import { Hint } from "../Hint";
import { is, keepKeysIn, label, useKeymap } from "../keys";
import { MoreButton, WithMenu, type MenuAction } from "../Menu";
import { opt, ore, PHONE, type Question, type Skill, type Try } from "../ore";
import { announce, Piece, questionText, useAnswer, type useQuestionEdits, type useQuestions } from "../Questions";
import { Found, questionActions, useResearch } from "../skill/QuestionsView";
import { placeIn, howFar, useSources } from "../skill/sources";
import { count, soFar } from "../skill/Strip";
import { focusQuietly, kept, type Notify } from "../util";
import { isUsed, leadsOf, parts, stepOf } from "./quest";
import { Question as QuestionIcon } from "../icons";
import "./quests.css";

const plans = kept<string>("ore.quest-plan-drafts", 30 * 24 * 3600_000);

type BoardProps = {
  q: Question;
  skill: Skill;
  qs: Pick<ReturnType<typeof useQuestions>, "reload" | "writing">;
  edits: ReturnType<typeof useQuestionEdits>;
  tries: Tries;
  notify: Notify;
  onSource: (id: string, at?: string) => void;
  onTry: (id: string) => void;
  onAdded: () => void;
  /** On to another quest; left out when this is the only one. */
  onNext?: () => void;
  /** What comes before the quest today, in the main button's place (Home's warm-up). */
  first?: ReactNode;
  /** Over the question: whose it is, or the way back. */
  head?: ReactNode;
};

export function QuestBoard({ q, skill, qs, edits, tries, notify, onSource, onTry, onAdded, onNext, first, head }: BoardProps) {
  const keys = useKeymap();
  const sources = useSources(useMemo(() => [q.item, ...q.matches.map((m) => m.item)], [q]));
  const leads = leadsOf(q, sources, placeIn);
  const t = tries.ts?.find((x) => x.id === q.id);
  const step = stepOf(q, t, leads), lead = leads[0];
  const a = useAnswer({
    q, notify, onRewrite: qs.reload, onWriting: qs.writing,
    onSaved: (saved, how) => (announce(q, saved, how, notify, qs.reload), qs.reload()),
  });
  const { said, pieces } = parts(q, a.answers);
  const words = a.text.trim(), open = q.status !== "done";
  const mainButton = useRef<HTMLButtonElement>(null), field = useRef<HTMLTextAreaElement>(null), whenField = useRef<HTMLTextAreaElement>(null);
  const research = useResearch(q, { skill, notify, reload: qs.reload, onAdded });
  // What was here as the board opened stands still; only what he adds now moves into place.
  const [was] = useState(() => ({ pieces: new Set(q.answers.map((x) => x.ts)), said: !open, used: tries.ts ? isUsed(t) : undefined }));
  if (was.used === undefined && tries.ts) was.used = isUsed(t);

  const send = (finish: boolean) => words && !a.busy && void a.send(!finish ? "contribution" : a.card ? "done" : "card");

  const [plan, setPlanState] = useState(() => { try { return JSON.parse(plans.get(q.id) ?? "") as { when: string; what: string }; } catch { return { when: "", what: "" }; } });
  const setPlan = (p: Partial<typeof plan>) => { const n = { ...plan, ...p }; setPlanState(n); if (n.when || n.what) plans.set(q.id, JSON.stringify(n)); else plans.delete(q.id); };
  const [saving, setSaving] = useState(false);
  const keepPlan = async () => {
    // He may write the whole sentence, though the labels hold its first words.
    const cue = bare(plan.when.trim(), "When"), when = cue && `When ${cue}`, what = bare(plan.what.trim(), "I[’']ll");
    if (!what || saving) return;
    setSaving(true);
    // The plan is a mark on his question, so the two stay one thing in the library, and one Undo takes it off.
    const ok = await change(notify, {
      message: "Planned", key: q.id, out: qs.writing, settled: () => void tries.retry(),
      write: async (on) => {
        await ore("annotate", q.id, "--mark=apply", `--enabled=${on}`);
        if (on) await ore("try", q.id, opt("plan", what), opt("when", when), "--pick");
      },
    });
    setSaving(false);
    if (ok) setPlan({ when: "", what: "" });
  };
  const use = () => t && void tries.did(t, "", false);

  const typing = (enter: () => void, finish: () => void) => (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    keepKeysIn(e); // ⌘Z still reaches the app history
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (is(e.nativeEvent, "finish")) (e.preventDefault(), finish());
    else if (e.key === "Enter" && !e.shiftKey && !e.metaKey) (e.preventDefault(), enter());
    else if (e.key === "Escape") (e.preventDefault(), e.currentTarget.blur());
  };
  // One button through every step, so the keys stay on it; busy, it only waits (a disabled one would lose them).
  const go = (name: ReactNode, run: () => void, hint?: string) => (
    <Hint key="go" text={hint} off={!hint}><button ref={mainButton} className="pill-btn quest-go" onMouseDown={PHONE ? keepField : undefined} aria-disabled={a.busy || saving || undefined} onClick={() => !a.busy && !saving && run()}>{name}</button></Hint>
  );
  const quiet = (name: ReactNode, run: () => void) => <button className="settings-btn quest-quiet" onMouseDown={PHONE ? keepField : undefined} onClick={run}>{name}</button>;
  const next = onNext && quiet("Next question", onNext);
  const answerIt = () => field.current?.focus();
  const sends = <>{go(<>That’s my answer {!PHONE && <kbd>{label(keys.finish)}</kbd>}</>, () => send(true), "An exercise is written from it, so it comes back in review")}{quiet(<>Add as a piece {!PHONE && <kbd>↵</kbd>}</>, () => send(false))}</>;
  const keeps = go("Keep the plan", () => void keepPlan());
  // On the iPhone the way to send stands under the field, over the keyboard, where his thumb is.
  const main = first ?? (step === "done" ? <>{onNext && go("Next question", onNext)}{quiet("Say how it went", () => onTry(q.id))}</>
    : step === "use" ? <>{go("I used it", use)}{next}</>
    : step === "plan" ? <>{plan.what.trim() && !PHONE ? keeps : go("Plan a try", () => whenField.current?.focus())}{next}</>
    : words && !PHONE ? sends
    : step === "read" ? <>{go(placeIn(lead!.item) >= 0.02 ? "Keep reading" : "Read the next piece", () => onSource(lead!.item, lead!.at), sources.get(lead!.item) && `${lead!.title} · ${howFar(sources.get(lead!.item)!)}`)}{quiet(pieces.length ? "Answer it now" : "Guess first", answerIt)}</>
    : go("Answer it", answerIt));
  // The field he sent goes with the step: the keys move on to what is next.
  const stood = useRef(step);
  useEffect(() => {
    if (stood.current === step) return;
    stood.current = step;
    if (!PHONE && (!document.activeElement || document.activeElement === document.body)) mainButton.current && focusQuietly(mainButton.current);
  }, [step]);
  const actions: MenuAction[] = questionActions(q, { edits, onSource: (id, at) => onSource(id, at) }, open ? [{ id: "research", label: "Find more to read", run: () => void research.seek() }] : []);

  return (
    <article className="quest" data-kind="question" data-step={step}>
      {head}
      <WithMenu actions={actions}>
        <header className="quest-head">
          <h1>{questionText(q)}</h1>
          <MoreButton label="Question actions" actions={actions} className="icon-btn" />
        </header>
      </WithMenu>
      <div className="quest-acts">{main}</div>
      <div className="quest-board" data-two={(!open && !pieces.length) || undefined}>
        {(open || pieces.length > 0) && (
          <section>
            <h2>{open ? "Pieces so far" : "Put together from"}</h2>
            <ul className="pcs">
              {pieces.map((p) => (
                <li key={p.ts} className="pc" data-fresh={!was.pieces.has(p.ts) || undefined}>
                  <ul><Piece {...a.piece(p)} /></ul>
                  {p.item && <button className="pc-from" onClick={() => onSource(p.item!)}>{p.item_title}</button>}
                </li>
              ))}
              {open && (lead ? (
                <li className="pc gap"><button onClick={() => onSource(lead.item, lead.at)}><b>{lead.title}</b><span>{q.matches.some((m) => m.item === lead.item) ? "may have the next piece" : "is where you asked it"}</span></button></li>
              ) : (
                <li className="pc gap find"><Found {...research} /></li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2>Your answer</h2>
          <div className="quest-sheet" data-fresh={(!!said && !was.said) || undefined}>
            {said ? <ul><Piece {...a.piece(said)} /></ul> : (
              <Grow
                ref={field} className="field" aria-label={`Your answer to ${questionText(q)}`} value={a.text} readOnly={a.busy}
                placeholder={pieces.length ? "Put it together in one breath" : "What do you think so far?"}
                onChange={(e) => a.setText(e.target.value)} onKeyDown={typing(() => send(false), () => send(true))}
              />
            )}
            {PHONE && words && !said && <div className="quest-acts">{sends}</div>}
          </div>
        </section>
        <section data-color={skill.color}>
          <h2>Try it</h2>
          {t && planOf(t) ? <Ticket t={t} onOpen={() => onTry(t.id)} fresh={was.used === false && isUsed(t)} /> : (
            <div className="tk" data-empty={open || undefined}>
              <div className="a">
                {open ? <><span>When…</span><span>I’ll…</span></> : <>
                  <label><span>When</span><Grow ref={whenField} className="field" value={plan.when} placeholder="someone gives a short answer" onChange={(e) => setPlan({ when: e.target.value })} onKeyDown={typing(() => void keepPlan(), () => void keepPlan())} /></label>
                  <label><span>I’ll</span><Grow className="field" value={plan.what} placeholder="count to three first" onChange={(e) => setPlan({ what: e.target.value })} onKeyDown={typing(() => void keepPlan(), () => void keepPlan())} /></label>
                  {PHONE && plan.what.trim() && keeps}
                </>}
              </div>
              <div className="b" aria-hidden="true"><Stone size={26} waiting /></div>
            </div>
          )}
        </section>
      </div>
    </article>
  );
}

/** A try as a ticket: when, what he'll do, and a stub that tears off the first time he uses it for real. */
export function Ticket({ t, onOpen, fresh }: { t: Try; onOpen: () => void; fresh?: boolean }) {
  const torn = isUsed(t);
  return (
    <button className="tk" data-torn={torn || undefined} data-fresh={fresh || undefined} onClick={onOpen}>
      <span className="a">
        {t.when && <span className="when">{t.when}</span>}
        <span className="what">{planOf(t)}</span>
      </span>
      <span className="b">{torn ? <Gem size={30} /> : <Stone size={26} uses={usesOf(t)} waiting />}<span className="sr-only">{torn ? `Used ${count(usesOf(t), "time", "times")}` : "Not used yet"}</span></span>
    </button>
  );
}

/** A question when it isn't the one open, and the pieces of it he has. */
export function Mini({ q, actions, onOpen }: { q: Question; actions?: MenuAction[]; onOpen: () => void }) {
  const said = soFar(q);
  const it = (
    <button className="quest-mini" onClick={onOpen}>
      <QuestionIcon size={20} aria-hidden="true" />
      <span className="t">{questionText(q)}</span>
      {q.answers.length > 0 && <span className="pips" aria-hidden="true">{q.answers.slice(0, 4).map((a) => <i key={a.ts} />)}</span>}{said && <span className="sr-only">. {said}</span>}
    </button>
  );
  return actions ? <WithMenu actions={actions} hold>{it}</WithMenu> : it;
}

/** A new question, under a skill he picks. */
export function AskQuest({ skills, skill, notify, onAsked, onClose, main }: { skills: Skill[]; skill?: Skill; notify: Notify; onAsked: (id: string, skill: Skill) => void; onClose?: () => void; /** The screen's one main button. */ main?: boolean }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false);
  const [under, setUnder] = useState<Skill | undefined>(skill ?? skills[0]);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (!PHONE || onClose) field.current?.focus({ preventScroll: true }); }, []);
  const ask = async () => {
    const words = text.trim();
    if (!words) return field.current?.focus();
    if (busy || !under) return;
    setBusy(true);
    let id = "";
    const ok = await change(notify, {
      message: "Question added", kind: "quiet",
      write: async (on) => {
        if (id) return ore("annotate", id, "--status", on ? "open" : "deleted");
        id = (await ore<{ annotation: { id: string } }>("snippet", opt("text", words), "--intent=question", opt("skill", under.id))).annotation.id;
      },
    });
    setBusy(false);
    if (ok) (setText(""), onAsked(id, under));
  };
  return (
    <form className="quest-ask" onSubmit={(e) => (e.preventDefault(), void ask())}>
      <Grow
        ref={field} className="field" aria-label="New question" placeholder="What do you want to be able to answer?" value={text} readOnly={busy}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          keepKeysIn(e);
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), void ask());
          else if (e.key === "Escape") (e.preventDefault(), onClose ? onClose() : e.currentTarget.blur());
        }}
      />
      <div className="quest-acts">
        <button className={main ? "pill-btn quest-go" : "settings-btn quest-quiet"} disabled={busy}>Ask</button>
        {!skill && skills.length > 1 && <MoreButton className="settings-btn quest-quiet" align="start" hint="The skill it belongs to" label={`Skill: ${under?.name}`} icon={<>{under?.name}</>} actions={skills.map((s) => ({ id: s.id, label: s.name, checked: s.id === under?.id, run: () => setUnder(s) }))} />}
        {onClose && <button type="button" className="settings-btn quest-quiet" onClick={onClose}>Cancel{!PHONE && <> <kbd>Esc</kbd></>}</button>}
      </div>
    </form>
  );
}
