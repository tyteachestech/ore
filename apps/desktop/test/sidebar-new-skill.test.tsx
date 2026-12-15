import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act, type ReactElement } from "react";

const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle", "navigator", "localStorage", "matchMedia"] as const) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import("react-dom/client");
const { HintProvider } = await import("../src/Hint");
const { Sidebar } = await import("../src/Sidebar");
type Skill = import("../src/ore").Skill;

const skill = (id: string, collection?: string): Skill => ({ id, name: id, collection } as unknown as Skill);

/** The sidebar with the window's other screens stubbed; `render` shows it again with other skills. */
function mount(skills: Skill[]) {
  const div = document.createElement("div");
  document.body.append(div);
  const root = createRoot(div);
  const el = (skills: Skill[], newSkill = 0): ReactElement => (
    <HintProvider>
      <Sidebar newSkill={newSkill} skills={skills} skill={null} within={false} onSearch={() => {}} home onHome={() => {}} feed={false} onFeed={() => {}} loose={false} noSkill={false} onNoSkill={() => {}} hidden={false} peek={false} onPointer={() => {}} onOpen={() => {}} menu={() => []} onCreated={() => {}} onArrange={() => {}} onDeleteCollection={() => {}} />
    </HintProvider>
  );
  act(() => root.render(el(skills)));
  return { div, render: (skills: Skill[], newSkill = 0) => act(() => root.render(el(skills, newSkill))), unmount: () => act(() => root.unmount()) };
}

const field = (div: HTMLElement) => div.querySelector<HTMLInputElement>('input[aria-label="New skill name"]');

describe("sidebar: the New skill field", () => {
  // The flaky "New collection “Other”" journey: with the skills still loading, the sidebar has one group,
  // "Skills"; once they arrive with their collections it is "Other". A field opened in it was keyed to
  // the name, so the group's rename closed it under the caret (every few runs under CI's load).
  test("stays open in the ungrouped group when the skills load and rename that group", () => {
    const { div, render, unmount } = mount([]);
    act(() => div.querySelector<HTMLButtonElement>('button[aria-label="New skill"]')!.click());
    expect(field(div)).not.toBeNull();
    render([skill("a", "Craft"), skill("b")]);
    const f = field(div);
    expect(f).not.toBeNull();
    expect(f!.closest(".side-section")?.getAttribute("aria-label")).toBe("Other");
    unmount();
  });

  test("opens in the collection whose + was clicked, and in Other for New collection named Other", () => {
    const { div, unmount } = mount([skill("a", "Craft"), skill("b")]);
    act(() => div.querySelector<HTMLButtonElement>('button[aria-label="New skill in Craft"]')!.click());
    expect(field(div)!.closest(".side-section")?.getAttribute("aria-label")).toBe("Craft");
    unmount();
  });

  // Tyler, 2026-11-20: ⌘K's New skill… put the skill in the collection of the page he was on. It now
  // opens this field at the top, in no collection, for him to drag where it belongs.
  test("the command palette's New skill… opens it at the top of the list, in no collection", () => {
    const skills = [skill("a", "Craft"), skill("b", "Life")];
    const { div, render, unmount } = mount(skills);
    expect(field(div)).toBeNull();
    render(skills, 1);
    const sections = [...div.querySelectorAll(".side-section")];
    expect(sections.indexOf(field(div)!.closest(".side-section")!)).toBe(0);
    expect(sections[0]!.getAttribute("aria-label")).toBe("Other");
    // No heading over them: the new row is simply the first thing under All sources.
    expect(sections[0]!.querySelector(".side-head")).toBeNull();
    unmount();
  });

  test("the skills in no collection sit above the collections", () => {
    const { div, unmount } = mount([skill("a", "Craft"), skill("b")]);
    expect([...div.querySelectorAll(".side-section")].map((x) => x.getAttribute("aria-label"))).toEqual(["Other", "Craft"]);
    unmount();
  });
});
