import { mock, setSystemTime } from "bun:test";
import { strict as assert } from "node:assert";
import { Window } from "happy-dom";
import { act, type ComponentProps } from "react";
import type { SkillPage } from "../../src/SkillPage";
import type { AddLink } from "../../src/phone/AddLink";
import type { AddedSource } from "../../src/ore";

const w = new Window({ width: 390, height: 844 });
w.document.write("<!doctype html><html><body></body></html>");
for (const k of ["window", "document", "HTMLElement", "HTMLInputElement", "Node", "Element", "NodeFilter", "MutationObserver", "ResizeObserver", "getComputedStyle", "navigator", "CustomEvent", "Event", "CSS", "localStorage", "requestAnimationFrame", "cancelAnimationFrame", "dispatchEvent", "addEventListener", "removeEventListener"]) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v;
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, innerWidth: 390, innerHeight: 844, matchMedia: () => w.matchMedia("all") });
const item = { id: "a", title: "Botany guide", type: "article", skills: ["botany"], status: "reading", captured_at: "2026-01-01" };
const skills = [
  { id: "botany", name: "Botany", priority: "P1" },
  { id: "trees", name: "Trees", priority: "P2" },
  { id: "fruit", name: "Fruit", priority: "P2", archived: true },
];
let listing: Promise<void> | undefined;
const firstSkills = Promise.withResolvers<void>();
const retrySkills = Promise.withResolvers<void>();
let reads = 0;
mock.module("../../src/phone/core", () => ({
  shareOpen: async () => null, shareSkills() {}, fill: async () => {}, rereadLocal: async () => {},
  run: async ([cmd]: string[]) => {
    if (cmd === "due") return { first: new Date().getDate() === 15 ? { id: "q", question: "Why?" } : null };
    if (cmd === "ls") {
      await listing;
      return { items: [item], unavailable: [] };
    }
    if (cmd === "skills") {
      if (process.argv[2] === "20") await (++reads === 1 ? firstSkills : retrySkills).promise;
      return skills;
    }
    return [];
  },
}));
let page!: ComponentProps<typeof SkillPage>;
mock.module("../../src/SkillPage", () => ({ SkillPage: (props: typeof page) => {
  page = props;
  return <button onClick={() => props.onOpenSource(item.id)}>Read</button>;
} }));
mock.module("../../src/Reader", () => ({ Reader: () => <div className="reader" /> }));
mock.module("../../src/phone/AddLink", () => ({
  WaitingLinks: () => null, macOnly() {}, retryMessage() {},
  AddLink: ({ onAdded, onClose }: ComponentProps<typeof AddLink>) =>
    <button className="submit" onClick={() => { onAdded({ id: "new", title: "New text" } as AddedSource, true); onClose(); }}>Add</button>,
}));
const { createRoot } = await import("react-dom/client");
const { HintProvider } = await import("../../src/Hint");
const { PhoneApp, PLACE } = await import("../../src/phone/PhoneApp");
const root = createRoot(document.body.appendChild(document.createElement("div")));
const click = (selector: string) => act(async () => document.querySelector<HTMLButtonElement>(selector)!.click());

try {
  const sources = ["18", "19", "20"].includes(process.argv[2]!);
  localStorage.setItem(PLACE, JSON.stringify(sources ? { tab: "sources" } : { tab: "skills", skill: "botany" }));
  await act(async () => root.render(<HintProvider><PhoneApp /></HintProvider>));
  if (process.argv[2] === "07") {
    const screen = document.querySelector(".phone-skill")!.closest(".phone-full")!;
    await click(".phone-skill button");
    assert.ok(document.querySelector(".phone-source"));
    assert.equal(page.blocked, true, "the skill must ignore window shortcuts behind the Reader");
    assert.ok(screen.hasAttribute("inert"));
    assert.equal(screen.getAttribute("aria-hidden"), "true");
    await click(".phone-source .phone-back");
    assert.equal(page.blocked, false);
    assert.ok(!screen.hasAttribute("inert") && !screen.hasAttribute("aria-hidden"));
  }
  if (process.argv[2] === "17") {
    const link = (id: string) => act(async () => page.onOpen({ kind: "skill", id }));
    const note = () => act(async () => page.onSub("note"));
    const back = () => click(".phone-full .phone-back");
    const place = () => JSON.parse(localStorage.getItem(PLACE)!);
    await note();
    await link("trees");
    assert.equal(page.skill.id, "trees");
    await note();
    await link("fruit");
    assert.equal(page.skill.id, "fruit");
    await back();
    assert.deepEqual([place().skill, place().skillSub], ["trees", "note"]);
    await back(); // Trees overview
    await back();
    assert.deepEqual([place().skill, place().skillSub], ["botany", "note"]);
    await link("deleted");
    assert.deepEqual([place().skill, place().skillSub], ["botany", "note"]);
    assert.match(document.body.textContent!, /skill is no longer in your library/i);
  }
  if (process.argv[2] === "13") {
    const { useSkillOpening } = await import("../../src/skill/SkillHome");
    function Lead() {
      const first = useSkillOpening(page.skill, false);
      return <output>{first === undefined ? "Loading" : first?.question ?? "Read"}</output>;
    }
    setSystemTime(new Date(2027, 0, 14, 23));
    await act(async () => root.render(<Lead />));
    assert.equal(document.querySelector("output")!.textContent, "Read");
    setSystemTime(new Date(2027, 0, 15, 8));
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    assert.equal(document.querySelector("output")!.textContent, "Why?");
  }
  if (process.argv[2] === "18") {
    const held = Promise.withResolvers<void>();
    listing = held.promise;
    await click(".phone-add");
    await click(".submit");
    await click(".phone-which button:last-child");
    await click(".phone-which button:first-child");
    await act(async () => held.resolve());
    assert.match(document.body.textContent!, /Added “New text”/);
    assert.ok(!document.querySelector(".phone-source"), "the late import opened over Sources");
    await click(".phone-add");
    await click(".submit");
    assert.ok(document.querySelector(".phone-source"), "staying in place still opens the added text");
  }
  if (process.argv[2] === "19") {
    const selected = () => document.querySelector(".phone-which [aria-pressed=true]")!.textContent;
    const scroll = (y: number) => {
      const list = document.querySelector("main")!;
      list.scrollTop = y;
      list.dispatchEvent(new Event("scroll"));
      window.dispatchEvent(new Event("pagehide"));
    };
    assert.equal(selected(), "To read");
    scroll(230);
    await click(".phone-which button:last-child");
    scroll(1080);
    await act(async () => root.render(null));
    await act(async () => root.render(<HintProvider><PhoneApp /></HintProvider>));
    assert.equal(selected(), "Done");
    assert.equal(document.querySelector("main")!.scrollTop, 1080);
    await click(".phone-which button:first-child");
    assert.equal(document.querySelector("main")!.scrollTop, 230);
    await act(async () => root.render(null));
    localStorage.setItem(PLACE, JSON.stringify({ tab: "sources", part: "other", done: true }));
    await act(async () => root.render(<HintProvider><PhoneApp /></HintProvider>));
    assert.equal(selected(), "To read");
  }
  if (process.argv[2] === "20") {
    await click('.phone-tabs [aria-label="Search"]');
    const search = document.querySelector('[role="dialog"]')!;
    const input = search.querySelector<HTMLInputElement>("[cmdk-input]")!;
    assert.doesNotMatch(search.textContent!, /Loading skills/); // Recent
    await act(async () => {
      Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, "value")!.set!.call(input, "Botany");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    assert.match(search.textContent!, /Botany guide/);
    assert.match(search.textContent!, /Loading skills/);
    await act(async () => firstSkills.reject(new Error("Skills unavailable")));
    assert.match(search.querySelector('[role="alert"]')!.textContent!, /Skills unavailable/);
    assert.match(search.textContent!, /Botany guide/);
    await click(".overlay .phone-error button");
    assert.equal(reads, 2);
    assert.ok(search.querySelector(".phone-error button:disabled"));
    await act(async () => retrySkills.resolve());
    assert.equal(search.querySelector("[cmdk-item]")!.getAttribute("data-value"), "Go to skill: Botany");
    assert.equal(search.querySelector(".phone-error"), null);
    assert.equal(document.activeElement, input);
    assert.equal(input.value, "Botany");
  }
  if (process.argv[2] === "24") {
    await click(".phone-skill button");
    const reader = document.querySelector<HTMLElement>(".reader")!;
    const swipe = async (target: Element, x: number, dx: number) => {
      await act(async () => {
        for (const [type, at] of [["touchstart", x], ["touchmove", x + dx], ["touchend", null]] as const) {
          target.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
            touches: at === null ? [] : [{ clientX: at, clientY: 130, target }],
          }));
        }
      });
    };
    const handle = reader.appendChild(document.createElement("div"));
    handle.className = "grab-edge start";
    await swipe(handle, 24, 185);
    assert.ok(reader.isConnected, "moving the start handle went Back");
    handle.className = "grab-edge end";
    await swipe(handle, 370, -185);
    assert.ok(!reader.classList.contains("noting"));
    await swipe(reader, 370, -185);
    assert.ok(reader.classList.contains("noting"));
    await swipe(reader, 24, 185);
    assert.ok(reader.isConnected && !reader.classList.contains("noting"));
    await swipe(reader, 24, 185);
    assert.ok(!reader.isConnected);
  }
} finally {
  await act(async () => root.unmount());
  await w.happyDOM.abort();
}
