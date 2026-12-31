import { TryMark } from "./skill/Marks";
import { clearTryMoment } from "./TryMoment";
import { canBecomeHabit, habitAsked, markHabit } from "./try-progress";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "./icons";
import { escTaken, Hint } from "./Hint";
import { change } from "./change";
import { amendUse, askMole, Did, lastTime, planOf, TryLine, whenSaid, writeUse } from "./Forge";
import { ore, type Skill, type Try } from "./ore";
import { askable, asksPlans, checkedIn, checkIn, firstAsked, markAsked, plansFor } from "./try-asked";
import { Trap } from "./Trap";
import { Formulas } from "./ExerciseText";
import { passageText } from "./text";
import { useFocusWhileMounted, type Notify } from "./util";
import { useLate, Working } from "./Working";

const dayOf = (ts: string | number) => new Date(ts).toLocaleDateString("sv");

/** Before a full Review (D324), ask about the plan on today's path, else the
 *  active one he has left alone longest, once a day, leaving out one asked today or just written up (try-asked.ts). A slow or failed check must not trap him here. Start
 *  the actual session only after he passes this point, with a fresh queue. */
export function ReviewCheckIn({ pick, skills, onClose, notify, giveBack, under, children }: {
  pick: string[] | null;
  skills: Skill[];
  onClose: () => void;
  notify: Notify;
  giveBack?: () => HTMLElement | null | undefined;
  under?: boolean;
  children: ReactNode;
}) {
  const [plan, setPlan] = useState<Try | null | undefined>(() => checkedIn() ? null : undefined);
  const waiting = plan === undefined;
  const later = useLate(waiting, 600);
  const root = useRef<HTMLDivElement>(null);
  // The question's field takes focus inside the same dialog. Keep the
  // original opener until this dialog closes or gives way to the exercise.
  useFocusWhileMounted(root, giveBack, plan !== null);
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    // An immediately discarded mount (Strict Mode) starts no library read.
    queueMicrotask(async () => {
      if (!live) return;
      const plans = await asksPlans(() => live) && live ? await plansFor(pick) : [];
      if (!live) return;
      const today = dayOf(Date.now());
      setPlan(firstAsked(plans.filter(x => dayOf(x.ts) < today && askable(x))) ?? null);
    });
    return () => { live = false; };
  }, [waiting, pick]);
  useEffect(() => {
    // Count only a question that made it to the screen. A cancelled read
    // can still answer after he has moved on.
    if (!plan) return;
    markAsked(plan.id);
    checkIn();
  }, [plan]);

  /** He said yes: leaving the questions after it is no "Not yet". */
  const used = useRef(false);
  /** The questions after it are open: Esc saves what he wrote there. */
  const out = useRef<(() => void) | null>(null);
  if (plan === null) return children;
  // The first exercise starts on a clear screen. A plan just made his keeps its moment: that press is what starts it.
  const pass = () => { if (plan) clearTryMoment(plan.id, "first"); setPlan(null); };
  const notYet = () => { if (plan && !used.current) markHabit(plan.id, { notYet: new Date().toISOString() }); pass(); };
  return (
    <Trap off={under}>
      <div className="review" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={waiting ? "Review" : "Did it come up?"} data-gives-back=""
        onKeyDown={e => {
          if (under || e.key !== "Escape" || escTaken(e.nativeEvent)) return;
          e.preventDefault();
          e.stopPropagation();
          if (waiting) onClose();
          else (out.current ?? notYet)();
        }}>
        <div className="review-head" data-tauri-drag-region>
          <span className="review-head-gap" />
          <Hint text={waiting ? <>Leave review <kbd>Esc</kbd></> : "Leave review"}>
            <button className="quiz-close" aria-label="Leave review" onClick={() => onClose()}>
              <X size={16} weight="bold" aria-hidden="true" />
            </button>
          </Hint>
        </div>
        <div className="review-body">
          {waiting ? (
            <div className="loading checkin-wait">
              <Working label="Checking your plans…" />
              {later && <button className="settings-btn" onClick={pass}>Skip check-in</button>}
            </div>
          ) : (
            <Question t={plan} color={skills.find((s) => s.id === (plan.activeSkill ?? pick?.[0]))?.color} notify={notify} pass={pass} notYet={notYet} onUsed={(yes) => void (used.current = yes)} out={out} />
          )}
        </div>
      </div>
    </Trap>
  );
}

function Question({ t: asked, color, notify, pass, notYet, onUsed, out }: { out: { current: (() => void) | null }; t: Try; color?: string; notify: Notify; pass: () => void; notYet: () => void; onUsed: (yes: boolean) => void }) {
  const [t, setT] = useState(asked);
  // A save can outlive this question. Its first-use moment ends when the question leaves, even then.
  const question = useRef<HTMLDivElement>(null);
  /** As it stands in the library: the use just saved, and a plan changed elsewhere meanwhile. */
  const reads = useRef(0);
  const again = () => {
    const read = ++reads.current; // an older answer never replaces a newer one
    return ore<Try[]>("tries").then((ts) => { if (read === reads.current) setT((was) => ts.find((x) => x.id === was.id) ?? was); }, () => {});
  };
  const [habit] = useState(() => canBecomeHabit(t, habitAsked(t.id)));
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => { if (habit) markHabit(t.id, { offered: true }); }, [habit, t.id]);
  /** He used it and it is saved: what happened and what next are his to add, or to leave (D477). */
  const [used, setUsed] = useState(false);
  /** Whether that use stands: ⌘Z can take it back while the try is still being read again. */
  const stands = useRef(false);
  const write = (use: ReturnType<typeof writeUse>, stands?: (on: boolean) => void) => change(notify, { message: use.msg, kind: "quiet",
    write: async on => { await (on ? use.run() : use.undo()); stands?.(on); } });
  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    onUsed(true); // from the press: leaving while it saves is no "Not yet"
    // ⌘Z takes the use back: the questions about it go too, and he is asked again.
    const ok = await (habit ? write(amendUse(t, "", true, undefined, color)) : write(writeUse(t, "", false, undefined, color, () => !!question.current), on => {
      stands.current = on;
      onUsed(on);
      if (!on) setUsed(false);
      const read = again();
      if (!saving.current) void read.then(() => setUsed(stands.current));
    }));
    if (!ok || !habit) await again();
    saving.current = false;
    setBusy(false);
    if (!ok) onUsed(false);
    else if (habit) pass();
    else setUsed(stands.current);
  };
  // His words go on the use just saved.
  const addWords = async (text: string, mine: boolean, next?: string) => {
    if (!text && !mine && !next) return true;
    const ok = await write(amendUse(t, text, mine, next, color));
    if (!ok) await again();
    else if (text) askMole(t.id);
    return ok;
  };
  const disable = async () => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    const ok = await change(notify, { message: "Turned off “Ask about your plans” in Settings", kind: "made",
      write: on => ore("goal", `--ask-plans=${!on}`) });
    saving.current = false;
    setBusy(false);
    if (ok) pass();
  };
  return (
    <div ref={question} className="checkin" data-try={t.id} data-color={color}>
      <p className="checkin-ask"><TryMark t={t} size={20} />{used ? "How did it go?" : habit ? "Is this just how you work now?" : "Did it come up?"}</p>
      <h1 className="checkin-plan"><TryLine t={t} /></h1>
      {t.when && <p className="checkin-when">{whenSaid(t.when)}</p>}
      {!t.point && planOf(t) && <p className="checkin-when said">“<Formulas text={passageText(t.exact, true)} />”</p>}
      {!used && !habit && lastTime(t)}
      {busy && <Working label="Saving…" />}
      {used ? <Did t={t} keeps out={out} skip="Start review" onward="Start review" onSave={addWords} onClose={pass} /> : <div className="try-did-actions">
        <button className="pill-btn" disabled={busy} onClick={() => void save()}>{habit ? "Yes" : "Yes, I used it"}</button>
        <Hint text={<>{habit ? "Still practising" : "Not yet"} <kbd>Esc</kbd></>}><button className="settings-btn" onClick={habit ? pass : notYet}>{habit ? "Still practising" : "Not yet"}</button></Hint>
        <button className="quiz-ghost" disabled={busy} onClick={() => void disable()}>Don’t ask me these</button>
      </div>}
    </div>
  );
}
