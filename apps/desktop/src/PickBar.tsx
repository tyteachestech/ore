import { Archive, ArrowCounterClockwise, Check, GraduationCap, X } from "./icons";
import { Hint } from "./Hint";
import { MoreButton, type MenuAction } from "./Menu";
import { PHONE } from "./ore";
import { Archive as LArchive, Check as LCheck, GraduationCap as LGraduationCap, Undo2, X as LX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

/** The Mac's bar in the shadcn trial: a floating popover-coloured toolbar of ghost buttons. */
const BAR = "pick-bar rounded-lg border border-solid border-border bg-popover p-1 pl-3 font-sans text-sm text-popover-foreground shadow-lg";
const BTN = cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-8 font-sans text-sm [&_svg]:text-muted-foreground");

/** The bar that stands while several sources are picked (D283; Linear's and Dice UI's action bar): how
 *  many, the actions that make sense for them all, and × to let go of the pick. The same actions as the pick's ⋯
 *  menu, out where he can see a pick can be acted on. */
export function PickBar({ n, actions, onClear }: { n: number; actions: MenuAction[]; onClear: () => void }) {
  if (!PHONE) return <MacPickBar n={n} actions={actions} onClear={onClear} />;
  const by = (id: string) => actions.find((a) => a.id === id);
  const move = by("done") ?? by("toread") ?? by("restore");
  const skills = by("skills");
  const archive = by("archive");
  // What the bar has no room to name: on the iPhone it is the only way to them (the Mac has the right-click and ⌥⌘P).
  const pin = by("pin");
  const more: MenuAction[] = [...(pin ? [pin] : []), ...(by("importance")?.sub ?? []).map((a, i) => ({ ...a, label: a.id === "level:" ? "Importance: same as their skills" : `Importance: ${a.label}`, divider: i === 0 }))];
  return (
    <div className="pick-bar" role="toolbar" aria-label={`Actions for ${n} picked sources`} data-none={n ? undefined : true}>
      {/* The iPhone's Select starts with none picked (Mail): the bar says what a tap does. */}
      <span className="pick-n" aria-live="polite">{n ? `${n} picked` : "Tap sources to pick them"}</span>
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
        <button className="pick-x" aria-label="Clear the pick" onClick={onClear}>
          <X size={16} aria-hidden="true" />
        </button>
      </Hint>
    </div>
  );
}

function MacPickBar({ n, actions, onClear }: { n: number; actions: MenuAction[]; onClear: () => void }) {
  const by = (id: string) => actions.find((a) => a.id === id);
  const move = by("done") ?? by("toread") ?? by("restore");
  const skills = by("skills");
  const archive = by("archive");
  const pin = by("pin");
  const more: MenuAction[] = [...(pin ? [pin] : []), ...(by("importance")?.sub ?? []).map((a, i) => ({ ...a, label: a.id === "level:" ? "Importance: same as their skills" : `Importance: ${a.label}`, divider: i === 0 }))];
  return (
    <div className={BAR} role="toolbar" aria-label={`Actions for ${n} picked sources`} data-none={n ? undefined : true}>
      <span className="pick-n mr-2 text-muted-foreground tabular-nums" aria-live="polite">{n ? `${n} picked` : "Tap sources to pick them"}</span>
      {move && (
        <Hint text={move.label}>
          <button className={BTN} onClick={move.run}>
            {move.id === "done" ? <LCheck aria-hidden="true" /> : <Undo2 aria-hidden="true" />}
            {move.id === "done" ? "Mark done" : move.id === "toread" ? "To read" : "Restore"}
          </button>
        </Hint>
      )}
      {skills?.sub && (
        <MoreButton label="Skills" hint="File them under skills" className={cn("pick-skills", BTN)} actions={skills.sub} align="start"
          icon={<><LGraduationCap aria-hidden="true" />Skills</>} />
      )}
      {archive && (
        <Hint text={archive.label} keys="archive">
          <button className={BTN} onClick={archive.run}>
            <LArchive aria-hidden="true" />
            Archive
          </button>
        </Hint>
      )}
      {more.length > 0 && <MoreButton label="More actions" className={cn("pick-x pick-more", BTN, "w-8 px-0")} actions={more} align="start" />}
      <Separator orientation="vertical" className="pick-sep mx-1 h-4 data-[orientation=vertical]:h-4" />
      <Hint text={<>Clear the pick <Kbd>Esc</Kbd></>}>
        <button className={cn("pick-x", BTN, "w-8 px-0")} aria-label="Clear the pick" onClick={onClear}>
          <LX aria-hidden="true" />
        </button>
      </Hint>
    </div>
  );
}
