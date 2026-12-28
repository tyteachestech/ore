// What he has done with the skill for real, beside what he remembers of it and never added to it (docs/design/
// what-ore-optimizes-for.md): his tries as stones, greener with each use, and the ones that are his as tools.
import * as Popover from "@radix-ui/react-popover";
import { useTapCloses } from "../Menu";
import { useState } from "react";
import { Pick, Stone, TryLine, usesOf } from "../Forge";
import { escTaken } from "../Hint";
import type { Try } from "../ore";
import { day } from "./drawn";
import { count } from "./Strip";

/** A try as its stone, or as the tool it became. */
export const TryMark = ({ t, size = 13 }: { t: Try; size?: number }) => (
  <span className="desk-mark" aria-hidden="true">{t.status === "done" ? <Pick /> : <Stone size={size} uses={usesOf(t)} waiting={!usesOf(t) && !t.active} />}</span>
);

const lastUse = (t: Try) => (t.status === "done" ? t.done_at ?? t.uses?.at(-1)?.ts : t.uses?.at(-1)?.ts) ?? "";

export function UseLine({ tries, onTry }: { tries: Try[] | null; onTry: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  useTapCloses(open, () => setOpen(false));
  const used = (tries ?? []).filter((t) => usesOf(t) > 0).sort((a, b) => lastUse(b).localeCompare(lastUse(a)));
  if (!used.length) return null;
  const mine = used.filter((t) => t.status === "done").length;
  const times = used.reduce((n, t) => n + usesOf(t), 0);
  const words = `Used ${count(times, "time", "times")}`;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button className="skill-strength-line desk-used" aria-label={`${words} for real${mine ? `, ${mine} now yours` : ""}`}>
          <TryMark t={used.find((t) => t.status === "done") ?? used[0]!} />
          <span className="lv">{words}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover desk-recall-pop desk-used-pop" align="end" sideOffset={6} collisionPadding={12} aria-label="What you have used for real" onKeyDown={(e) => { if (e.key === "Escape" && !escTaken(e.nativeEvent)) (e.preventDefault(), setOpen(false)); }}>
          {used.map((t) => (
            <button key={t.id} onClick={() => (setOpen(false), onTry(t.id))}>
              <TryMark t={t} /><span><TryLine t={t} /></span><small>{t.status === "done" ? "Yours" : count(usesOf(t), "use", "uses")} · {day(lastUse(t))}</small>
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
