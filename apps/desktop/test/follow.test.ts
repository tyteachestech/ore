import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { awayOf, onHisScroll, pull, third } from "../src/follow";

// How the page follows a voice (follow.ts): where the spoken line is kept, when the pane moves for it, which way
// the pill points once he has scrolled off, and which of his own moves stop the following (D49, D55, D85).
const band = { top: 100, bottom: 700 };
const line = (top: number, height = 24) => ({ top, bottom: top + height, height });

test("the spoken line is kept a third of the way down the text he can see", () => {
  expect(third(band)).toBe(300);
  expect(third({ top: 0, bottom: 90 })).toBe(30);
});

test("the pill points to the spoken text only once he has scrolled off it: up when it is above, down when below", () => {
  expect(awayOf(line(40), false, () => band)).toBe("up");
  expect(awayOf(line(720), false, () => band)).toBe("down");
  // Still in view, even cut by an edge: no pill.
  expect(awayOf(line(90), false, () => band)).toBeNull();
  expect(awayOf(line(690), false, () => band)).toBeNull();
  // While the page follows, or nothing is spoken, there is no pill, and the pane is never measured.
  const unmeasured = () => { throw new Error("measured"); };
  expect(awayOf(line(40), true, unmeasured)).toBeNull();
  expect(awayOf(null, false, unmeasured)).toBeNull();
});

test("a word moves the pane only once it is half a line off the third, so a line's words don't each nudge it", () => {
  expect(pull(line(300), band, "word")).toBeNull();
  expect(pull(line(310), band, "word")).toBeNull();
  expect(pull(line(324), band, "word")).toBe(24); // the next line
  expect(pull(line(276), band, "word")).toBe(-24); // a rewind
  // Follow again: there at once, however near.
  expect(pull(line(310), band, "word", true)).toBe(10);
});

test("a sentence read aloud moves the pane once it leaves the band, 40 px short of its foot, back to the third", () => {
  expect(pull(line(500), band, "sentence")).toBeNull();
  expect(pull(line(636), band, "sentence")).toBeNull(); // its foot at 660
  expect(pull(line(640), band, "sentence")).toBe(340);
  expect(pull(line(90), band, "sentence")).toBe(-210);
  expect(pull(line(500), band, "sentence", true)).toBe(200);
});

test("his own scroll stops the following: the wheel, a scroll key outside a field, the scrollbar, a finger; nothing else does", () => {
  const w = new Window();
  const doc = w.document;
  const el = doc.createElement("div") as unknown as HTMLElement;
  const field = doc.createElement("input") as unknown as HTMLElement;
  el.appendChild(field);
  (doc.body as unknown as HTMLElement).appendChild(el);
  Object.defineProperty(el, "clientWidth", { value: 600 });
  let stops = 0;
  const stop = onHisScroll(el, () => void stops++);
  const fire = (target: HTMLElement, type: string, init: Record<string, unknown> = {}) => {
    const e = new w.Event(type, { bubbles: true });
    Object.assign(e, init);
    (target as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent(e);
  };
  const stopped = () => { const n = stops; stops = 0; return n; };

  fire(el, "wheel", { deltaY: 0 }); // a sideways swipe
  expect(stopped()).toBe(0);
  fire(el, "wheel", { deltaY: 3 });
  expect(stopped()).toBe(1);

  for (const key of ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"]) fire(el, "keydown", { key });
  expect(stopped()).toBe(6);
  fire(el, "keydown", { key: " " }); // Space plays and pauses
  fire(field, "keydown", { key: "ArrowDown" }); // the caret's, in a note or the find bar
  expect(stopped()).toBe(0);

  fire(el, "mousedown", { offsetX: 300 }); // a click on the text
  fire(field, "mousedown", { offsetX: 610 });
  expect(stopped()).toBe(0);
  fire(el, "mousedown", { offsetX: 605 }); // on the scrollbar, past the text's width
  expect(stopped()).toBe(1);

  // A tap's jitter scrolls nothing; a finger that moved the pane did.
  el.scrollTop = 50;
  fire(el, "touchstart");
  el.scrollTop = 52;
  fire(el, "touchmove");
  expect(stopped()).toBe(0);
  el.scrollTop = 80;
  fire(el, "touchmove");
  expect(stopped()).toBe(1);

  stop();
  fire(el, "wheel", { deltaY: 3 });
  fire(el, "keydown", { key: "End" });
  fire(el, "touchmove");
  expect(stopped()).toBe(0);
});
