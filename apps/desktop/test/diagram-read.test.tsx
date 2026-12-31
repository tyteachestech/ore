import { expect, test } from "bun:test";
import { act } from "react";
import { withRoot } from "./fixtures/root";
import { quiet } from "./fixtures/stub";

for (const early of [false, true]) {
  test(early ? "a press while the new drawing loads waits for its own read" : "a closed note's late read cannot replace the drawing its preview opens", () =>
    withRoot(async (w, host, root) => {
      const { NoteEditor, DIAGRAM_OPEN } = await import("../src/editor/NoteEditor");
      await import("../src/Diagram"); // Only the file read should still be pending.
      host.className = "skill-page desk";
      const reads: ((label: string) => void)[] = [];
      Object.assign(window, { __TAURI_INTERNALS__: {
        invoke: () => new Promise((resolve) => reads.push((text) => resolve({
          rev: text, scene: { elements: [{ id: "label", type: "text", text, width: 77, height: 25, fontSize: 20 }] },
        }))),
      } });
      const show = async (key: string) => {
        await act(async () => root.render(<NoteEditor key={key} text="![Map](diagrams/map.excalidraw)"
          dir="/skills/learning" noteArgs={["--skill", "learning"]} label="Note" placeholder="" targets={[]}
          onChange={() => {}} onOpen={() => {}} onAttach={async () => null} notify={quiet} />));
        await Bun.sleep(0);
        expect(reads).toHaveLength(1);
        return reads.shift()!;
      };
      const opened: string[] = [];
      const record = (e: Event) => opened.push((e as CustomEvent).detail.scene.elements[0].text);
      window.addEventListener(DIAGRAM_OPEN, record);
      // Milkdown dispatches its setup events on the same window that listens for them.
      const dispatch = globalThis.dispatchEvent;
      Object.assign(globalThis, { dispatchEvent: w.dispatchEvent.bind(w) });
      try {
        const old = await show("old");
        const fresh = await show("fresh");
        const drawing = host.querySelector<HTMLElement>(".note-diagram")!;
        if (!early) fresh("Current");
        await Bun.sleep(0);
        old("Earlier");
        await Bun.sleep(0);
        if (early) drawing.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter" }) as unknown as Event);
        else drawing.click();
        if (early) {
          expect(opened).toEqual([]);
          fresh("Current");
          await Bun.sleep(0);
        }
        expect(drawing.textContent).toContain("Current");
        expect(opened).toEqual(["Current"]);
        window.dispatchEvent(new CustomEvent("ore:diagram-saved", { detail: "/skills/learning/map" }));
        reads.shift()!("Saved");
        await Bun.sleep(0);
        drawing.dispatchEvent(new w.KeyboardEvent("keydown", { key: " " }) as unknown as Event);
        expect(opened).toEqual(["Current", "Saved"]);
      } finally {
        globalThis.dispatchEvent = dispatch;
      }
    }));
}
