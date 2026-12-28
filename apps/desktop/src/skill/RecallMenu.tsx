// Recall, from one button: a part of the note, one of its drawings, or the whole skill. Each says what came the last
// time, which is all this page keeps of it.
import * as Popover from "@radix-ui/react-popover";
import { useEffect, useState, type ReactNode } from "react";
import { escTaken } from "../Hint";
import { digLeft } from "../Dig";
import { ore, type PartRecall as Recalled, type Skill } from "../ore";
import { useLibraryChanges } from "../util";
import type { NotePart } from "../../../../packages/core/src/note-parts";
import { day, lastDrawn } from "./drawn";
import { plain } from "./Margin";

/** The latest recall of each part, by its name. */
export function useRecalls(skill: string): Map<string, Recalled> {
  const [m, setM] = useState<Map<string, Recalled>>(new Map());
  const changes = useLibraryChanges();
  useEffect(() => {
    let live = true;
    ore<Recalled[]>("recall-part", skill, "--list").then((r) => live && setM(new Map([...r].sort((a, b) => a.at.localeCompare(b.at)).map((x) => [x.part, x]))), () => {});
    return () => void (live = false);
  }, [skill, changes]);
  return m;
}
/** What came last time, as evidence: how many of its lines, and when. */
export const cameWords = (r: Recalled | undefined): string => (r ? `${r.came.length ? `${r.came.length} ${r.came.length === 1 ? "line" : "lines"} came` : "Tried"} · ${day(r.at)}` : "");

export function RecallMenu({ skill, parts, drawings, recalls, onPart, onDrawing, onWhole, onTen, trigger }: {
  skill: Skill;
  parts: NotePart[];
  drawings: { name: string; title: string }[];
  recalls: Map<string, Recalled>;
  onPart: (i: number) => void;
  onDrawing?: (name: string) => void;
  /** The iPhone's own button for it, on its toolbar. */
  trigger?: ReactNode;
  onWhole?: () => void;
  onTen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const pick = (f: () => void) => () => (setOpen(false), f());
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{trigger ?? <button className="pill-btn small desk-recall">Recall</button>}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="popover desk-recall-pop" align="end" sideOffset={6} collisionPadding={12} aria-label="Recall from memory"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !escTaken(e.nativeEvent)) return void (e.preventDefault(), setOpen(false));
            const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button")];
            const to = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
            if (to) (e.preventDefault(), all[(all.indexOf(document.activeElement as HTMLElement) + to + all.length) % all.length]?.focus());
          }}
        >
          {parts.map((p, i) => p.lines.length > 0 && (
            <button key={i} onClick={pick(() => onPart(i))}><span>{plain(p.heading)}</span><small>{cameWords(recalls.get(p.heading))}</small></button>
          ))}
          {drawings.length > 0 && <hr />}
          {drawings.map((d) => {
            const last = lastDrawn(skill.id, d.name);
            return <button key={d.name} onClick={pick(() => onDrawing?.(d.name))}><span>Draw “{d.title}”</span><small>{last ? `${last.came.length} ${last.came.length === 1 ? "piece" : "pieces"} came · ${day(last.at)}` : ""}</small></button>;
          })}
          {(onWhole || onTen) && <hr />}
          {onWhole && <button onClick={pick(onWhole)}><span>{digLeft(skill.id) ? "Go on with your Dig" : "The whole skill"}</span></button>}
          {onTen && <button onClick={pick(onTen)}><span>Ten minutes, guided</span></button>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
