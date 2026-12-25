import { afterAll, expect, test } from "bun:test";
import { act } from "react";
import { Window } from "happy-dom";
import type { AnswerDrawing } from "../../../packages/core/src/answer-drawing";

const w = new Window();
const globals = globalThis as Record<string, unknown>;
const names = ["document", "window", "navigator", "Node", "Element", "HTMLElement", "HTMLInputElement", "KeyboardEvent", "IS_REACT_ACT_ENVIRONMENT"];
const before = Object.fromEntries(names.map((k) => [k, globals[k]]));
for (const name of names) globals[name] = (w as unknown as Record<string, unknown>)[name];
globals.IS_REACT_ACT_ENVIRONMENT = true;
afterAll(() => names.forEach((k) => { globals[k] = before[k]; }));
const { createRoot } = await import("react-dom/client");
const { Lite } = await import("../src/Lite");
const { DrawingPad, DrawingPicture } = await import("../src/AnswerDrawing");

test("Review drawing owns its keys and local history, including after hiding, clearing and changing the answer", () => {
  const div = document.body.appendChild(document.createElement("div"));
  const root = createRoot(div);
  const saved: (AnswerDrawing | undefined)[] = [];
  const leaked: string[] = [];
  const listen = (e: KeyboardEvent) => leaked.push(e.key);
  window.addEventListener("keydown", listen);
  const render = (value?: AnswerDrawing, disabled = false, hidden = false) => root.render(
    <Lite.Provider value={true}>
      <div hidden={hidden}><DrawingPad value={value} disabled={disabled} onChange={(v) => { saved.push(v); render(v); }} /></div>
      {value && <DrawingPicture value={value} />}
    </Lite.Provider>,
  );
  const key = (key: string, opts: KeyboardEventInit = {}) => act(() => {
    div.querySelector('[role="application"]')!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts }));
  });
  const tool = (name: string) => div.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const undo = () => key("z", { code: "KeyZ", metaKey: true });
  const redo = () => key("z", { code: "KeyZ", metaKey: true, shiftKey: true });
  try {
    act(() => render());
    expect(tool("Pen").getAttribute("aria-pressed")).toBe("true");
    act(() => tool("Arrow").click());
    key("Enter"); key("ArrowRight"); key("Escape"); key("1"); undo();
    expect(saved).toHaveLength(0);
    key(" "); key("ArrowRight"); key("ArrowDown", { shiftKey: true }); key(" ");
    const arrow: AnswerDrawing = { v: 1, marks: [{ kind: "arrow", a: [280, 136], b: [292, 138] }] };
    expect(saved).toEqual([arrow]);
    expect(div.querySelector('[role="img"][aria-label^="Your drawing"] path')).toBeTruthy();
    act(() => render(saved.at(-1), false, true));
    act(() => render(structuredClone(saved.at(-1))));
    undo();
    expect(saved.at(-1)).toBeUndefined();
    redo();
    expect(saved.at(-1)).toEqual(arrow);
    undo();
    act(() => tool("Pen").click());
    key("Enter"); key("Enter");
    expect(tool("Redo drawing").disabled).toBe(true);
    const changed = saved.length;
    act(() => render({ v: 1, marks: [{ kind: "box", a: [1, 2], b: [3, 4] }] }));
    undo();
    expect(saved).toHaveLength(changed);
    act(() => render(saved.at(-1), true));
    expect(tool("Label").disabled).toBe(true);
    key("Enter"); key("ArrowLeft"); key("Enter"); undo();
    expect(saved).toHaveLength(changed);
    expect(leaked).toEqual([]);
  } finally {
    act(() => root.unmount());
    div.remove();
    window.removeEventListener("keydown", listen);
  }
});

test("a keyboard stroke survives leaving for Compare. Only an idle pad passes Check or Escape to Review", () => {
  const dialog = document.body.appendChild(document.createElement("div"));
  dialog.className = "review";
  dialog.setAttribute("role", "dialog");
  dialog.tabIndex = -1;
  const check = dialog.appendChild(document.createElement("button"));
  check.id = "review-check";
  let checked = 0;
  check.onclick = () => checked++;
  const root = createRoot(dialog.appendChild(document.createElement("div")));
  const saved: (AnswerDrawing | undefined)[] = [];
  const render = (value?: AnswerDrawing) => root.render(
    <Lite.Provider value={true}><DrawingPad value={value} onChange={(v) => { saved.push(v); render(v); }} /></Lite.Provider>,
  );
  try {
    act(() => render());
    const board = dialog.querySelector('[role="application"]')!;
    const key = (key: string, metaKey = false) => act(() => {
      board.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, metaKey, bubbles: true, cancelable: true }));
    });
    key("Enter"); key("ArrowLeft"); key("Enter", true);
    expect(checked).toBe(0);
    act(() => { board.dispatchEvent(new w.FocusEvent("focusout", { bubbles: true }) as unknown as Event); });
    expect(saved[0]?.marks).toEqual([{ kind: "pen", points: [[280, 136], [268, 136]] }]);
    key("Enter", true);
    expect(checked).toBe(1);
    check.disabled = true;
    key("Enter", true);
    expect(checked).toBe(1);
    key("Enter"); key("ArrowRight"); key("Escape");
    expect(saved).toHaveLength(1);
    expect(document.activeElement).not.toBe(dialog);
    key("Escape");
    expect(document.activeElement).toBe(dialog);
  } finally {
    act(() => root.unmount());
    dialog.remove();
  }
});

test("switching from the keyboard to a pointer keeps the stroke. Escape cancels an invalid label even after focus moves", () => {
  const div = document.body.appendChild(document.createElement("div"));
  const root = createRoot(div);
  const saved: AnswerDrawing[] = [];
  const render = (value?: AnswerDrawing) => root.render(
    <Lite.Provider value={true}>
      <DrawingPad value={value} onChange={(v) => { if (v) saved.push(v); render(v); }} />
    </Lite.Provider>,
  );
  try {
    act(() => render());
    const board = div.querySelector<SVGSVGElement>('[role="application"]')!;
    const key = (target: Element, key: string) => act(() => {
      target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
    key(board, "Enter"); key(board, "ArrowRight");
    board.setPointerCapture = () => {};
    board.getBoundingClientRect = () => new w.DOMRect(0, 0, 560, 272) as DOMRect;
    act(() => {
      for (const type of ["pointerdown", "pointerup"]) {
        board.dispatchEvent(new w.PointerEvent(type, {
          bubbles: true, cancelable: true, isPrimary: true, pointerId: 2, clientX: 20, clientY: 10,
        }) as unknown as Event);
      }
    });
    expect(saved[0]?.marks).toEqual([{ kind: "pen", points: [[280, 136], [292, 136]] }]);
    const click = (name: string) => act(() => div.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!.click());
    click("Label"); key(board, "Enter");
    const input = div.querySelector("input")!;
    input.value = "https://example.test";
    key(input, "Enter");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    click("Undo drawing");
    expect(input.value).toBe("https://example.test");
    expect(document.activeElement === input).toBe(true);
    act(() => board.focus());
    key(board, "Escape");
    expect(!!div.querySelector("input")).toBe(false);
    expect(!!div.querySelector('[role="alert"]')).toBe(false);
    expect(saved).toHaveLength(1);
  } finally {
    act(() => root.unmount());
    div.remove();
  }
});
