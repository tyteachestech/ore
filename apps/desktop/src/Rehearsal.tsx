import { useLayoutEffect, useRef, useState } from "react";
import { Hint } from "./Hint";
import { planOf } from "./Forge";
import { Grow } from "./Grow";
import { keepKeysIn } from "./keys";
import { PHONE, type Skill, type Try } from "./ore";
import { Formulas } from "./ExerciseText";
import { passageText } from "./text";
import { kept, useFocusWhileMounted } from "./util";

const steps = ["Recall", "Explain", "Apply", "Adapt", "Your next attempt"] as const;
const lines = {
  when: { label: "When", hint: "The moment to act" },
  plan: { label: "I’ll", hint: "Your first move" },
  obstacle: { label: "If", hint: "A backup plan (optional)" },
};
type Plan = Record<keyof typeof lines, string>;
const fields = Object.keys(lines) as (keyof Plan)[];
/** `edit`: the lines he typed in here; `original`: what each of those was before. The rest stay the plan's own. */
type Draft = { step: number; answers: string[]; original: Partial<Plan>; edit: Partial<Plan> };
const practice = kept<Draft>("ore.try-rehearsals", 30 * 24 * 3600_000);
export const hasRehearsal = (id: string) => !!practice.get(id);
const linesOf = (t: Try): Plan => ({ when: t.when ?? "", plan: t.note ?? "", obstacle: t.obstacle ?? "" });

// A rehearsal is a private draft. Only an explicit plan edit reaches the library.
// No review rating, use, or reflection can come from this screen.
export function Rehearsal({ t, skill, onPlan, onClose, onRecall }: {
  t: Try;
  skill: Skill;
  onPlan: (changes: Partial<Plan>) => Promise<boolean>;
  onClose: () => void;
  /** Whether he is recalling the technique now: nothing beside him names it until he has. */
  onRecall?: (on: boolean) => void;
}) {
  const [draft, set] = useState<Draft>(() => practice.get(t.id) ?? {
    step: 0, answers: ["", "", "", ""], original: {}, edit: {},
  });
  const { step, answers, original } = draft;
  const panel = useRef<HTMLElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [failed, setFailed] = useState(false);
  useFocusWhileMounted(panel, () => document.querySelector<HTMLElement>(".try-rehearse") ?? document.querySelector<HTMLElement>(".desk-one header button"), true, false);
  useLayoutEffect(() => { field.current?.focus(); }, [step]);
  useLayoutEffect(() => (onRecall?.(step === 0), () => onRecall?.(false)), [step === 0]);

  function update(changes: Partial<Draft>) {
    const next = { ...draft, ...changes };
    practice.set(t.id, next);
    set(next);
    setFailed(false);
  }

  const current = linesOf(t);
  // A line typed back to what it was is the plan's own again; a space at its end is his typing, until the plan's own words change.
  const edit = Object.fromEntries(fields.flatMap((key) => {
    const v = draft.edit[key], was = original[key];
    return v === undefined || v === was || (v.trim() === was?.trim() && current[key] !== was) ? [] : [[key, v]];
  })) as Partial<Plan>;
  const plan = { ...current, ...edit };
  const changed = fields.filter((key) => key in edit && plan[key].trim() !== original[key]?.trim());
  // Only a line he typed in here can clash: any other is shown as the plan has it now.
  const clash = changed.filter((key) => current[key] !== original[key] && current[key] !== plan[key].trim());
  const final = step === steps.length - 1;
  // A try made from a highlight has no When yet, and its rehearsal still ends: kept as it is, or saved with what
  // he added (it could only be paused before). I'll is always needed; When only once he has given or cleared one.
  const ready = final ? !clash.length && (!changed.length || (!!plan.plan.trim() && (!!plan.when.trim() || !changed.includes("when")))) : !!answers[step]?.trim();

  async function advance() {
    if (!ready || saving.current) return;
    if (!final) return update({ step: step + 1 });
    saving.current = true;
    setBusy(true);
    const patch = Object.fromEntries(changed.map((key) => [key, plan[key].trim()]));
    const ok = !changed.length || await onPlan(patch).catch(() => false);
    saving.current = false;
    setBusy(false);
    if (!ok) return setFailed(true);
    practice.delete(t.id);
    onClose();
  }

  const idea = [planOf(t), t.point ? "" : passageText(t.exact, true)].filter(Boolean).join("\n\n");
  const prompts = [
    "What technique would you use? Recall it from memory.",
    "Check your answer against the idea. Why would it work here?",
    "What exactly would you say or do first?",
    t.obstacle ? "How would you adjust your approach?" : "You have half the time you expected. What would you change, and what would you keep?",
  ];
  const context = [t.when || skill.goal || skill.name, idea, t.when || skill.goal || t.note || skill.name, t.obstacle];
  const cue = context[step];
  return (
    <section ref={panel} className="rehearsal" aria-label="Rehearsal" onKeyDown={(e) => {
      if (e.nativeEvent.isComposing) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (!busy) onClose();
      } else if (e.target instanceof HTMLTextAreaElement) {
        keepKeysIn(e);
        if (!final && !PHONE && e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          void advance();
        }
      }
    }}>
      <div className="rehearsal-head">
        <h1 className="try-title" aria-live="polite">{steps[step]}</h1>
        <Hint text={<>Pause and keep your answers on this device <kbd>Esc</kbd></>}>
          <button className="settings-btn" disabled={busy} onClick={onClose}>Pause</button>
        </Hint>
      </div>
      {final ? (
        <>
          <p>Choose a real opportunity to try this. {t.active ? "Come back to “I did it” to record what happened." : "Choose “Try this now” on the plan when you’re ready."}</p>
          <dl>{[2, 3].map((i) => <div key={i}><dt>{i === 2 ? "First move" : "Adjustment"}</dt><dd>{answers[i]}</dd></div>)}</dl>
          <div className="plan">
            {fields.map((key, i) => (
              <label className="plan-line" key={key}>
                <span>{lines[key].label}</span>
                <Grow ref={i === 0 ? field : undefined} className="field" value={plan[key]} readOnly={busy}
                  placeholder={lines[key].hint}
                  onChange={(e) => update({ original: { ...original, ...(key in edit ? {} : { [key]: current[key] }) }, edit: { ...edit, [key]: e.target.value } })} />
              </label>
            ))}
          </div>
          {clash.length > 0 && <div role="alert">
            <p>Your plan changed elsewhere. Compare the latest version below with your edits above.</p>
            <dl>{clash.map((key) => (
              <div key={key}><dt>{lines[key].label}</dt><dd>{current[key] || "Cleared"}</dd></div>
            ))}</dl>
            <div className="rehearsal-choices">
              <button className="settings-btn" onClick={() => update({ original: current, edit })}>Keep my edits</button>
              <button className="settings-btn" onClick={() => update({ original: {}, edit: {} })}>Use latest plan</button>
            </div>
          </div>}
          {failed && <p role="alert">Couldn’t save the plan. Your draft is here. Try again.</p>}
        </>
      ) : (
        <>
          {cue && <p className="rehearsal-cue"><Formulas text={cue} /></p>}
          {(step === 1 || step === 3) && <dl><dt>{step === 1 ? "Your answer" : "Your first move"}</dt><dd>{answers[step - 1]}</dd></dl>}
          <label key={step}>{prompts[step]}
            <Grow ref={field} className="field" value={answers[step]} placeholder="In your own words"
              onChange={(e) => update({ answers: answers.map((a, i) => i === step ? e.target.value : a) })} />
          </label>
        </>
      )}
      <div className="rehearsal-actions">
        {step > 0 && <button className="settings-btn" disabled={busy} onClick={() => update({ step: step - 1 })}>Previous</button>}
        <Hint text={final ? "Finish rehearsal and return to the plan" : PHONE ? "Next step" : <>Next step <kbd>↵</kbd></>}>
          <button className="pill-btn small" disabled={busy || !ready} onClick={() => void advance()}>
            {busy ? "Saving…" : !final ? "Next" : changed.length ? "Save plan" : "Keep plan"}
          </button>
        </Hint>
      </div>
    </section>
  );
}
