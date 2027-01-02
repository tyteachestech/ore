import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";

const w = new Window();
const g = globalThis as Record<string, unknown>;
const previous = new Map<string, unknown>([["IS_REACT_ACT_ENVIRONMENT", g.IS_REACT_ACT_ENVIRONMENT]]);
afterAll(() => {
  for (const [k, v] of previous) g[k] = v;
});
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle", "navigator", "HTMLTextAreaElement"] as const) {
  previous.set(k, g[k]);
  const v = (w as unknown as Record<string, unknown>)[k];
  g[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
g.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import("react-dom/client");
const { TooltipProvider } = await import("@radix-ui/react-tooltip");
const { Rehearsal } = await import("../src/Rehearsal");

test("rehearsing a try is closed book first, survives leaving, and never counts as doing it", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const t = { id: "rehearse", exact: "Offer a choice of scope", when: "In the renewal meeting", note: "Offer two scopes", obstacle: "The budget is fixed" };
  const saves: unknown[] = [];
  let closes = 0;
  const show = (id = t.id, when = t.when) => act(async () => root.render(
    <TooltipProvider><Rehearsal key={id} skill={{ name: "Negotiation", goal: "Protect our margin" } as never} t={{ ...t, id, when } as never}
      onPlan={async (p) => { saves.push(p); return saves.length > 1; }} onClose={() => closes++} /></TooltipProvider>
  ));
  const click = async (text: string) => {
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === text);
    if (!button) throw new Error(text + " missing in " + host.textContent);
    await act(async () => button.click());
  };
  const field = () => host.querySelector("textarea")!;
  const type = async (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  try {
    await show();
    expect(host.textContent).toContain(t.when);
    expect(host.textContent).not.toContain(t.note);
    expect(host.textContent).not.toContain(t.exact);
    await type("  ");
    await click("Next");
    expect(host.textContent).toContain("Recall");
    await type("Trade scope for price");
    await click("Next");
    expect(host.textContent).toContain(t.exact);
    expect(host.textContent).toContain("Trade scope for price");
    await type("Price pressure goes down");
    await show("other");
    expect(field().value).toBe("");
    await show();
    expect(field().value).toBe("Price pressure goes down");
    await click("Next");
    // The first move is this try's, at its own moment, not the whole skill's goal (month rehearsal, mind M14).
    expect(host.querySelector(".rehearsal-cue")?.textContent).toBe(t.when);
    await type("Offer basic or full support");
    await click("Next");
    expect(host.textContent).toContain(t.obstacle);
    await type("Remove support");
    await click("Previous");
    expect(field().value).toBe("Offer basic or full support");
    await click("Next");
    await click("Next");
    expect(saves).toHaveLength(0);
    expect(host.textContent).toContain("Remove support");
    await type("During the renewal call");
    await show(t.id, "After lunch");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("changed");
    await click("Save plan");
    expect(saves).toHaveLength(0);
    await show();
    await click("Save plan");
    expect(closes).toBe(0);
    expect(field().value).toBe("During the renewal call");
    await click("Save plan");
    expect(saves).toEqual([{ when: "During the renewal call" }, { when: "During the renewal call" }]);
    expect(closes).toBe(1);
    await show("other");
    await show();
    expect(field().value).toBe("");
    // With no When, recall starts from what the skill is for: its name alone says nothing (month 5, astronomer M15).
    await show("no-when", "");
    expect(host.querySelector(".rehearsal-cue")?.textContent).toBe("Protect our margin");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

test("a line saved while he rehearses is the plan, not a change made elsewhere; only a line he typed in both places is (month rehearsal)", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const saves: unknown[] = [];
  // He pressed Rehearse straight from the If line: its save lands after the rehearsal opened.
  const show = (over = {}) => act(async () => root.render(
    <TooltipProvider><Rehearsal skill={{ name: "Explaining" } as never} t={{ id: "late-if", exact: "One ask", when: "Tuesday", note: "End with one ask", ...over } as never}
      onPlan={async (p) => { saves.push(p); return true; }} onClose={() => {}} /></TooltipProvider>
  ));
  const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text)!;
  const boxes = () => [...host.querySelectorAll("textarea")];
  const type = async (text: string, nth = 0) => act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(boxes()[nth], text);
    boxes()[nth]!.dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  try {
    await show();
    for (const answer of ["The three parts", "It fits", "The number first", "Only the ask"]) {
      await type(answer);
      await act(async () => button("Next").click());
    }
    await show({ obstacle: "They run late" });
    expect(boxes().map((b) => b.value)).toEqual(["Tuesday", "End with one ask", "They run late"]);
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(button("Keep plan").disabled).toBe(false);
    // A line changed on the iPhone comes in beside the one he is typing here; the same line in both is asked about.
    await type("Tuesday at ten");
    await show({ obstacle: "No slides" });
    expect(boxes()[2]!.value).toBe("No slides");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await show({ obstacle: "No slides", when: "Thursday" });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Thursday");
    await act(async () => button("Keep my edits").click());
    // A line typed back to what it was is not his edit: keeping his When leaves the I'll written elsewhere alone.
    await type("End with one ask, please", 1);
    await type("End with one ask ", 1);
    expect(boxes()[1]!.value).toBe("End with one ask ");
    await show({ obstacle: "No slides", when: "Friday", note: "End with the number" });
    expect(boxes()[1]!.value).toBe("End with the number");
    await act(async () => button("Keep my edits").click());
    await act(async () => button("Save plan").click());
    expect(saves).toEqual([{ when: "Tuesday at ten" }]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

test("the try page hides the passage during rehearsal and a paused attempt offers Resume", async () => {
  const { TriesView } = await import("../src/skill/TriesView");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = () => act(async () => root.render(<TooltipProvider>
    <TriesView notify={(() => {}) as never} one skill={{ name: "Speaking" } as never}
      tries={{ ts: [{ id: "real", status: "open", note: "Use a pause", exact: "Pause before answering" }] } as never}
      sub="try:real" onSub={() => {}} onNotYet={() => {}} onReview={() => {}} onPassage={() => {}} />
  </TooltipProvider>));
  const button = (s: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === s);
  try {
    await render();
    expect(button("Rehearse")).toBeDefined();
    await act(async () => button("Rehearse")!.click());
    expect(host.textContent).not.toContain("Pause before answering");
    expect(host.textContent).not.toContain("Use a pause");
    expect(button("I did it")).toBeUndefined();
    const f = host.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(f, "Count to three");
      f.dispatchEvent(new w.Event("input", { bubbles: true }) as never);
    });
    await act(async () => button("Pause")!.click());
    expect(button("I did it")).toBeDefined();
    await act(async () => button("Resume rehearsal")!.click());
    expect(host.querySelector("textarea")!.value).toBe("Count to three");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

test("a rehearsal of a try with no When can end as it is: the cue is offered, never demanded (F1299)", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const saves: unknown[] = [];
  let closes = 0;
  await act(async () => root.render(
    <TooltipProvider><Rehearsal skill={{ name: "Negotiation" } as never} t={{ id: "no-when", exact: "Offer a choice of scope", when: "", note: "Offer two scopes", obstacle: "" } as never}
      onPlan={async (p) => { saves.push(p); return true; }} onClose={() => closes++} /></TooltipProvider>
  ));
  const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text)!;
  const type = async (text: string) => act(async () => {
    const field = host.querySelector("textarea")!;
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  try {
    for (const answer of ["Trade scope", "It protects margin", "Name two scopes", "Drop the smaller one"]) {
      await type(answer);
      await act(async () => button("Next").click());
    }
    const keep = [...host.querySelectorAll("button")].at(-1)!;
    expect(keep.disabled).toBe(false);
    await act(async () => keep.click());
    expect(closes).toBe(1);
    // Nothing was edited, so nothing is written.
    expect(saves).toEqual([]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

test("a backup typed on a try with no When can be saved: When is only needed once he has given or cleared one", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const saves: { when: string; obstacle: string }[] = [];
  await act(async () => root.render(
    <TooltipProvider><Rehearsal skill={{ name: "Negotiation" } as never} t={{ id: "no-when-2", exact: "Offer a choice of scope", when: "", note: "Offer two scopes", obstacle: "" } as never}
      onPlan={async (p) => { saves.push(p as never); return true; }} onClose={() => {}} /></TooltipProvider>
  ));
  const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text)!;
  const type = async (text: string, nth = 0) => act(async () => {
    const field = host.querySelectorAll("textarea")[nth]!;
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  try {
    for (const answer of ["Trade scope", "It protects margin", "Name two scopes", "Drop the smaller one"]) {
      await type(answer);
      await act(async () => button("Next").click());
    }
    await type("They only want the small scope", 2);
    const save = [...host.querySelectorAll("button")].at(-1)!;
    expect(save.disabled).toBe(false);
    await act(async () => save.click());
    // Only what he changed is written: the When he never had stays out of it.
    expect(saves).toEqual([{ obstacle: "They only want the small scope" }] as never);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
