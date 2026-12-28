// A drawing of the note opened on the iPhone: the same stage as the Mac's, to look at and walk through.
import { lazy, Suspense, useEffect, useState, type ReactNode, type RefObject } from "react";
import type { NotePart } from "../../../../packages/core/src/note-parts";
import { DIAGRAM_OPEN, type DiagramOpened } from "../editor/NoteEditor";
import type { Skill } from "../ore";
import type { Notify } from "../util";
import { headingsOf, plain, wordsOf } from "./Margin";

const DiagramFocus = lazy(() => import("./DiagramFocus"));

export function useDrawingFocus(host: RefObject<HTMLElement | null>, skill: Skill, parts: NotePart[], text: string, notify: Notify): ReactNode {
  const [opened, setOpened] = useState<{ d: DiagramOpened; part: number } | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<DiagramOpened>).detail;
      if (!host.current?.contains(d.dom)) return;
      const y = d.dom.getBoundingClientRect().top;
      setOpened({ d, part: headingsOf(host.current, parts).reduce((at, h, i) => (h && h.getBoundingClientRect().top <= y + 4 ? i : at), -1) });
    };
    window.addEventListener(DIAGRAM_OPEN, on);
    return () => window.removeEventListener(DIAGRAM_OPEN, on);
  }, [host, parts]);
  return opened && (
    <Suspense fallback={null}>
      <DiagramFocus skill={skill.id} opened={opened.d} title={opened.part >= 0 ? plain(parts[opened.part]!.heading) : skill.name} lines={opened.part >= 0 ? wordsOf(text, parts, opened.part) : []} notify={notify} onClose={() => setOpened(null)} />
    </Suspense>
  );
}
