import { useLayoutEffect, useRef } from "react";
import { Archive, ArrowCounterClockwise, Check, GraduationCap, X } from "./icons";
import { Hint } from "./Hint";
import { MoreButton, type MenuAction } from "./Menu";
import { focusQuietly } from "./util";

/** The bar that stands while several sources are picked (D283; Linear's and Dice UI's action bar): how
 *  many, the actions that make sense for them all, and × to let go of the pick. The same actions as the pick's ⋯
 *  menu, out where he can see a pick can be acted on. */
export function PickBar({ n, actions, onClear }: { n: number; actions: MenuAction[]; onClear: () => void }) {
  const by = (id: string) => actions.find((a) => a.id === id);
  const move = by("done") ?? by("toread") ?? by("restore");
  const skills = by("skills");
  const archive = by("archive");
  // What the bar has no room to name: on the iPhone it is the only way to them (the Mac has the right-click and ⌥⌘P).
  const pin = by("pin");
  const more: MenuAction[] = [...(pin ? [pin] : []), ...(by("importance")?.sub ?? []).map((a, i) => ({ ...a, label: a.id === "level:" ? "Importance: same as their skills" : `Importance: ${a.label}`, divider: i === 0 }))];
  // Filing the last picked source out of the list takes the button he pressed with it: × is what is left (PARITY-01).
  const clear = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!n && clear.current && document.activeElement === document.body) focusQuietly(clear.current);
  }, [n]);
  return (
    <div className="pick-bar" role="toolbar" aria-label={`Actions for ${n} picked sources`} data-none={n ? undefined : true}>
      {/* The iPhone's Select starts with none picked (Mail): the bar says what a tap does. */}
      <span className="pick-n" aria-live="polite">{n ? `${n} picked` : "Tap sources to pick them"}</span>
      {/* One group, so with no room beside the count (the iPhone's Larger Text) the actions go under it together. */}
      <span className="pick-acts">
      {move && (
        <Hint text={move.label}>
          <button onClick={move.run}>
            {move.id === "done" ? <Check size={16} aria-hidden="true" /> : <ArrowCounterClockwise size={16} aria-hidden="true" />}
            {move.id === "done" ? "Mark done" : move.id === "toread" ? "To read" : "Restore"}
          </button>
        </Hint>
      )}
      {skills?.sub && (
        <MoreButton label="Skills" hint="File them under skills" className="pick-skills" actions={skills.sub} align="start"
          icon={<><GraduationCap size={16} aria-hidden="true" />Skills</>} />
      )}
      {archive && (
        <Hint text={archive.label} keys="archive">
          <button onClick={archive.run}>
            <Archive size={16} aria-hidden="true" />
            Archive
          </button>
        </Hint>
      )}
      {more.length > 0 && <MoreButton label="More actions" className="pick-x pick-more" actions={more} align="start" />}
      <i className="pick-sep" aria-hidden="true" />
      <Hint text={<>Clear the pick <kbd>Esc</kbd></>}>
        <button ref={clear} className="pick-x" aria-label="Clear the pick" onClick={onClear}>
          <X size={16} aria-hidden="true" />
        </button>
      </Hint>
      </span>
    </div>
  );
}
