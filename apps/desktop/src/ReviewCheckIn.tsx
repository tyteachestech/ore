import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "./icons";
import { escTaken, Hint } from "./Hint";
import { change } from "./change";
import { askMole, Did, planOf, Stone, TryLine, writeUse, usesOf } from "./Forge";
import { ore, type Try } from "./ore";
import { askable, checkedIn, checkIn, markAsked, plansFor } from "./try-asked";
import { Trap } from "./Trap";
import { Formulas } from "./ExerciseText";
import { passageText } from "./text";
import { useFocusWhileMounted, type Notify } from "./util";
import { useLate, Working } from "./Working";

const dayOf = (ts: string | number) => new Date(ts).toLocaleDateString("sv");

/** Before a full Review (D324), ask about the active plan he has left alone
 *  longest, once a day, leaving out one asked today or just written up (try-asked.ts). A slow or failed check must not trap him here. Start
 *  the actual session only after he passes this point, with a fresh queue. */
export function ReviewCheckIn({ pick, onClose, notify, giveBack, under, children }: {
  pick: string[] | null;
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
      const plans = await plansFor(pick);
      if (!live) return;
      const today = dayOf(Date.now());
      setPlan(plans.filter(x => dayOf(x.ts) < today && askable(x)).sort((a, b) => a.ts.localeCompare(b.ts))[0] ?? null);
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

  if (plan === null) return children;
  const pass = () => setPlan(null);
  return (
    <Trap off={under}>
      <div className="review" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={waiting ? "Review" : "Did you try it?"} data-gives-back=""
        onKeyDown={e => {
          if (under || e.key !== "Escape" || escTaken(e.nativeEvent)) return;
          e.preventDefault();
          e.stopPropagation();
          if (waiting) onClose();
          else pass();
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
            <Question t={plan} notify={notify} pass={pass} />
          )}
        </div>
      </div>
    </Trap>
  );
}

function Question({ t: asked, notify, pass }: { t: Try; notify: Notify; pass: () => void }) {
  const [t, setT] = useState(asked);
  const save = async (text: string, mine: boolean, next?: string) => {
    const use = writeUse(t, text, mine, next);
    if (!(await change(notify, { message: use.msg, kind: "quiet", write: (on) => (on ? use.run() : use.undo()) }))) {
      // Its plan may have been changed elsewhere: he sees the one that stands, and Save can go through.
      void ore<Try[]>("tries").then((ts) => setT((was) => ts.find((x) => x.id === was.id) ?? was), () => {});
      return false;
    }
    if (text) askMole(t.id);
    return true;
  };
  return (
    <div className="checkin" data-try={t.id}>
      <p className="checkin-ask">Did you try it?</p>
      <h1 className="checkin-plan">
        <Stone uses={usesOf(t)} size={18} />
        <span><TryLine t={t} /></span>
      </h1>
      {t.when && <p className="checkin-when">{t.when}</p>}
      {!t.point && planOf(t) && <p className="checkin-when">“<Formulas text={passageText(t.exact, true)} />”</p>}
      <Did t={t} skip="Not yet" onward="Start review" onSave={save} onClose={pass} />
    </div>
  );
}
