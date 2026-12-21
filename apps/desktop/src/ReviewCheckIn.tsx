import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FLAT, GHOST } from "./review-ui";

import { escTaken, Hint } from "./Hint";
import { change } from "./change";
import { askMole, Did, Stone, tryLabel, writeUse, usesOf } from "./Forge";
import { ore, type Try } from "./ore";
import { pickArgs } from "./review-session";
import { Trap } from "./Trap";
import { useFocusWhileMounted, type Notify } from "./util";
import { useLate, Working } from "./Working";

const CHECKED_IN = "ore.try-checkin";
const dayOf = (ts: string | number) => new Date(ts).toLocaleDateString("sv");
function asked() {
  try {
    return localStorage.getItem(CHECKED_IN) === dayOf(Date.now());
  } catch {
    return false;
  }
}

/** Before a full Review (D324), ask about the active plan he has left alone
 *  longest, once a day. A slow or failed check must not trap him here. Start
 *  the actual session only after he passes this point, with a fresh queue. */
export function ReviewCheckIn({ pick, onClose, notify, giveBack, under, children }: {
  pick: string[] | null;
  onClose: () => void;
  notify: Notify;
  giveBack?: () => HTMLElement | null | undefined;
  under?: boolean;
  children: ReactNode;
}) {
  const [plan, setPlan] = useState<Try | null | undefined>(() => asked() ? null : undefined);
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
      const plans = await ore<Try[]>("tries", "--now", ...pickArgs(pick)).catch(() => []);
      if (!live) return;
      const today = dayOf(Date.now());
      setPlan(plans.filter(x => dayOf(x.ts) < today).sort((a, b) => a.ts.localeCompare(b.ts))[0] ?? null);
    });
    return () => { live = false; };
  }, [waiting, pick]);
  useEffect(() => {
    // Count only a question that made it to the screen. A cancelled read
    // can still answer after he has moved on.
    if (!plan) return;
    try {
      localStorage.setItem(CHECKED_IN, dayOf(Date.now()));
    } catch {
      // Asked again next session: no harm.
    }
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
            <Button variant="ghost" size="icon-sm" className={cn("quiz-close", GHOST)} aria-label="Leave review" onClick={() => onClose()}>
              <X aria-hidden="true" />
            </Button>
          </Hint>
        </div>
        <div className="review-body">
          {waiting ? (
            <div className="loading checkin-wait">
              <Working stage="read" label="Checking your plans…" />
              {later && <Button variant="outline" size="sm" className={cn("settings-btn", FLAT)} onClick={pass}>Skip check-in</Button>}
            </div>
          ) : (
            <Question t={plan} notify={notify} pass={pass} />
          )}
        </div>
      </div>
    </Trap>
  );
}

function Question({ t, notify, pass }: { t: Try; notify: Notify; pass: () => void }) {
  const save = async (text: string, mine: boolean) => {
    const use = writeUse(t, text, mine);
    if (!(await change(notify, { message: use.msg, kind: "quiet", write: (on) => (on ? use.run() : use.undo()) }))) return false;
    if (text) askMole(t.id);
    return true;
  };
  return (
    <div className="checkin" data-try={t.id}>
      <p className="checkin-ask">Did you try it?</p>
      <h1 className="checkin-plan">
        <Stone uses={usesOf(t)} size={18} />
        <span>{tryLabel(t)}</span>
      </h1>
      {t.when && <p className="checkin-when">when {t.when}</p>}
      <Did t={t} skip="Not yet" onSave={save} onClose={pass} />
    </div>
  );
}
