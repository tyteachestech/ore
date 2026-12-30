// Recall, from one button: a part of the note, one of its drawings, or the whole skill. Each says what came the last
// time, which is all this page keeps of it.
import * as Popover from "@radix-ui/react-popover";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { escTaken } from "../Hint";
import { digLeft } from "../Dig";
import { useTapCloses } from "../Menu";
import { ore, type PartRecall as Recalled, type Skill } from "../ore";
import { store } from "../store";
import { useLibraryChanges } from "../util";
import { DIG, type NotePart } from "../../../../packages/core/src/note-parts";
import { day, lastDrawn } from "./drawn";
import { plain } from "./Margin";

/** The latest recall of each part, by its name; null until read. */
export function useRecalls(skill: string): Map<string, Recalled> | null {
  const [m, setM] = useState<Map<string, Recalled> | null>(null);
  const changes = useLibraryChanges();
  // A part he has just recalled counts at once: the page under it shows how fresh each is.
  const [again, setAgain] = useState(0);
  useEffect(() => store.follow("recalls", () => setAgain((n) => n + 1)), []);
  useEffect(() => {
    let live = true;
    ore<Recalled[]>("recall-part", skill, "--list").then((r) => live && setM(new Map([...r].sort((a, b) => a.at.localeCompare(b.at)).map((x) => [x.part, x]))), () => live && setM((had) => had ?? new Map()));
    return () => void (live = false);
  }, [skill, changes, again]);
  return m;
}
/** What came last time, as evidence: how many of its lines, and when. */
export const cameWords = (r: Recalled | undefined): string => (r ? `${r.came.length ? `${r.came.length} ${r.came.length === 1 ? "line" : "lines"} came` : "Tried"} · ${day(r.at)}` : "");

/** Something for the menu to offer: until then the page asks him to write what he knows. `known`: he has read or written
 *  something here, so a Dig at the goal has something to bring back. */
export const canRecall = (skill: Skill, parts: NotePart[], drawings: unknown[], ten: unknown, known: boolean): boolean =>
  !!ten || (!!skill.goal && known) || drawings.length > 0 || parts.some((p) => p.lines.length > 0);
/** When he last dug at the goal, from the note's "Dig, <date>" headings ("Goal try" before D325). */
const lastDig = (parts: NotePart[]) => parts.flatMap((p) => DIG.exec(p.heading)?.[1] ?? []).sort().at(-1);

export function RecallMenu({ skill, parts, drawings, recalls, onPart, onDrawing, onWhole, onTen, trigger }: {
  skill: Skill;
  parts: NotePart[];
  drawings: { name: string; title: string }[];
  recalls: Map<string, Recalled> | null;
  onPart: (i: number) => void;
  onDrawing?: (name: string) => void;
  /** The iPhone's own button for it, on its toolbar. */
  trigger?: ReactNode;
  onWhole?: () => void;
  onTen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  useTapCloses(open, () => setOpen(false));
  // It starts once the menu has gone and its button has the focus back, so what opens gives the focus back there too.
  const picked = useRef<(() => void) | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pick = (f: () => void) => () => ((picked.current = f), setOpen(false));
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild ref={button}>{trigger ?? <button className="pill-btn small desk-recall">Recall</button>}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="popover desk-recall-pop" align="end" sideOffset={6} collisionPadding={12} aria-label="Recall from memory"
          onCloseAutoFocus={(e) => {
            const f = picked.current;
            picked.current = null;
            if (f) (e.preventDefault(), button.current?.focus(), f());
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !escTaken(e.nativeEvent)) return void (e.preventDefault(), setOpen(false));
            const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button")];
            const to = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
            if (to) (e.preventDefault(), all[(all.indexOf(document.activeElement as HTMLElement) + to + all.length) % all.length]?.focus());
          }}
        >
          {parts.map((p, i) => p.lines.length > 0 && (
            <button key={i} onClick={pick(() => onPart(i))}><span>{plain(p.heading)}</span><small>{cameWords(recalls?.get(p.heading))}</small></button>
          ))}
          {drawings.length > 0 && parts.some((p) => p.lines.length > 0) && <hr />}
          {drawings.map((d) => {
            const last = lastDrawn(skill.id, d.name);
            return <button key={d.name} onClick={pick(() => onDrawing?.(d.name))}><span>Draw “{d.title}”</span><small>{last ? `${last.came.length} ${last.came.length === 1 ? "piece" : "pieces"} came · ${day(last.at)}` : ""}</small></button>;
          })}
          {(onWhole || onTen) && (drawings.length > 0 || parts.some((p) => p.lines.length > 0)) && <hr />}
          {onWhole && (
            // One he left half done says so: nothing else told him his words were waiting (real-use round 16).
            <button onClick={pick(onWhole)}><span>{digLeft(skill.id) ? "Continue Dig" : "Dig"}</span><small>{digLeft(skill.id) ? "" : lastDig(parts) ? `last dig ${day(`${lastDig(parts)}T12:00:00`)}` : "your goal, from memory"}</small></button>
          )}
          {onTen && <button onClick={pick(onTen)}><span>Ten minutes, guided</span></button>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
