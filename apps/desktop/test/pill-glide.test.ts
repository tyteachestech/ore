import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { installGlide } from "../src/pill-glide";

test("a goal choice glides along its own row, but lands immediately across rows", () => {
  const w = new Window();
  const d = w.document;
  const globals = globalThis as Record<string, unknown>;
  const standIns = {
    document: d, HTMLElement: w.HTMLElement,
    getComputedStyle: w.getComputedStyle.bind(w), matchMedia: w.matchMedia.bind(w),
    requestAnimationFrame: (draw: () => void) => draw(),
  };
  const before = Object.keys(standIns).map((key) => [key, Object.getOwnPropertyDescriptor(globals, key)] as const);
  const animate = Object.getOwnPropertyDescriptor(w.HTMLElement.prototype, "animate");
  try {
    Object.assign(globals, standIns);
    installGlide();
    let glides = 0;
    Object.assign(w.HTMLElement.prototype, { animate: () => { glides++; return {}; } });
    for (const top of [0, 44]) {
      d.body.innerHTML = '<div class="seg"><button class="seg-item" data-state="on">5</button><button class="seg-item" data-state="off">30</button></div>';
      const [old, next] = d.querySelectorAll("button");
      next!.getBoundingClientRect = () => new w.DOMRect(44, top, 44, 44);
      next!.dispatchEvent(new w.PointerEvent("pointerdown", { bubbles: true }));
      old!.dataset.state = "off";
      next!.dataset.state = "on";
      next!.dispatchEvent(new w.MouseEvent("click", { bubbles: true, detail: 1 }));
      expect(glides).toBe(1);
    }
  } finally {
    if (animate) Object.defineProperty(w.HTMLElement.prototype, "animate", animate);
    else Reflect.deleteProperty(w.HTMLElement.prototype, "animate");
    for (const [key, desc] of before) desc ? Object.defineProperty(globals, key, desc) : delete globals[key];
    w.close();
  }
});
