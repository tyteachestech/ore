// Sources on a page that isn't their list (Home, a skill's overview) drag onto a sidebar skill, which files them there (F10).
import { DndContext, useDraggable, useSensor, useSensors } from "@dnd-kit/core";
import { useEffect, useState, type ReactNode, type Ref } from "react";
import { pointer, RowSensor, skillUnder } from "./drag";
import type { Item } from "./ore";

export type SkillDrop = {
  /** The sidebar skill under the pointer, to light it. */
  onDragSkill?: (skill: string | null) => void;
  onDropOnSkill?: (item: Item, skill: string) => void;
};

export function SkillDrops({ items, onDragSkill, onDropOnSkill, children }: SkillDrop & { items: Item[]; children: ReactNode }) {
  const sensors = useSensors(useSensor(RowSensor, { activationConstraint: { distance: 6 } }));
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const dragged = drag && items.find((i) => i.id === drag.id);
  // A skill lit by a drag goes dark if the page leaves mid-drag (dnd-kit then fires neither end nor cancel).
  useEffect(() => () => onDragSkill?.(null), [onDragSkill]);
  return (
    <DndContext
      sensors={sensors}
      accessibility={{ container: document.body }}
      onDragStart={(e) => { const p = e.activatorEvent as PointerEvent; setDrag({ id: String(e.active.id), x: p.clientX, y: p.clientY }); }}
      onDragMove={() => (setDrag((d) => d && { ...d, ...pointer! }), onDragSkill?.(skillUnder()))}
      onDragEnd={() => {
        const skill = skillUnder();
        if (dragged && skill) onDropOnSkill?.(dragged, skill);
        setDrag(null);
        onDragSkill?.(null);
      }}
      onDragCancel={() => (setDrag(null), onDragSkill?.(null))}
    >
      {children}
      {/* Follows the pointer, beside it, so the skill under it stays visible (as the lists' ghost does). */}
      {drag && dragged && <div className="row-ghost" style={{ left: drag.x + 14, top: drag.y + 10 }}>{dragged.title}</div>}
    </DndContext>
  );
}

/** What a source there needs to be dragged: its node, and the press that may begin it. A click still opens it, as the
 *  drag starts only after the pointer moves 6px. The menu's trigger passes its ref too; both need the node. */
export function useSkillDrag<E extends HTMLElement>(id: string, drags: boolean, ref?: Ref<E>) {
  const { setNodeRef, listeners } = useDraggable({ id, disabled: !drags });
  return {
    setRef: (el: E | null) => {
      setNodeRef(el);
      if (typeof ref === "function") ref(el);
      else if (ref) ref.current = el;
    },
    press: (e: React.PointerEvent<E>) => void listeners?.onPointerDown?.(e),
  };
}
