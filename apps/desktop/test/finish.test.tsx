import { expect, jest, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import type { Reveal } from "../src/Finish";
import type { Doc, Skill } from "../src/ore";

/** Finish on screen over a source with these questions; `ore` answers its commands. */
async function finish(doc: Doc, ore: (args: string[]) => unknown, use: (t: { at: HTMLElement; reveals: Reveal[]; button: (text: string) => HTMLButtonElement; click: (text: string) => Promise<void> }) => Promise<void>, reached?: number, notes?: string, skills?: Skill[]) {
  const w = new Window();
  w.document.write("<!doctype html><html><body></body></html>");
  const globals = [
    "window", "document", "HTMLElement", "Element", "Node", "navigator", "localStorage", "ResizeObserver",
    "getComputedStyle", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame",
    "IS_REACT_ACT_ENVIRONMENT",
  ] as const;
  const g = globalThis as Record<string, unknown>;
  const previous = globals.map((key) => Object.getOwnPropertyDescriptor(g, key));
  for (const key of globals) {
    const value = (w as unknown as Record<string, unknown>)[key];
    Object.defineProperty(g, key, {
      configurable: true, writable: true,
      value: key === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof value === "function" && /^[a-z]/.test(key) ? value.bind(w) : value,
    });
  }
  const [{ createRoot }, { Finish }, { HintProvider }] = await Promise.all([
    import("react-dom/client"), import("../src/Finish"), import("../src/Hint"),
  ]);
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (cmd: string, { args, job }: { args?: string[]; job?: string }) => ore(args ?? [cmd, job!]) } });
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  const reveals: Reveal[] = [];
  const button = (text: string) => [...at.querySelectorAll("button")].find((el) => el.textContent?.startsWith(text))!;
  const click = (text: string) => act(async () => { button(text).click(); });
  try {
    await act(async () => root.render(<HintProvider><Finish
      doc={doc} reached={reached} notes={notes} skills={skills} blocked={false} setReveal={(r) => reveals.push(r)}
      onCancel={() => {}} onDone={() => {}} flushNotes={async () => true} onNotes={() => {}}
      notify={(message) => { throw new Error(message); }}
    /></HintProvider>));
    await use({ at, reveals, button, click });
  } finally {
    await act(async () => root.unmount());
    for (const [i, key] of globals.entries()) {
      const descriptor = previous[i];
      if (descriptor) Object.defineProperty(g, key, descriptor);
      else delete g[key];
    }
    await w.happyDOM.abort();
  }
}

test("Finish links both key points to one shared passage (F905)", async () => {
  const shared = "Cuando era joven trabajó como enfermera en un hospital.";
  const other = "Ahora vive en Barcelona.";
  const body = `${shared}\n\n${other}`;
  const quote = (exact: string) => {
    const start = body.indexOf(exact);
    return { exact, prefix: "", suffix: "", start, end: start + exact.length };
  };
  const question = {
    q: "What did your grandmother do when she was young, and where does she live now?",
    after: body,
    points: [
      { text: "When she was young", evidence: [quote(shared)] },
      { text: "Worked as a nurse", evidence: [quote(shared)] },
      { text: "Lives in Barcelona", evidence: [quote(other)] },
    ],
  };
  const doc = { id: "finish-shared-passage", title: "Mi familia", body, skills: [], prequestions: [question] } as unknown as Doc;
  const ore = (args: string[]) => {
    if (args[0] === "prequestion") return question;
    if (args[0] === "check") return { ...question, check: { covered: [true, true, true] } };
    throw new Error(`Unexpected ore command: ${args[0]}`);
  };
  await finish(doc, ore, async ({ at, reveals, button, click }) => {
    const current = () => {
      const reveal = reveals.at(-1);
      return reveal?.quotes[reveal.at]?.exact;
    };
    await click("Skip to questions");
    await click("Check");
    expect(at.textContent).toContain("You got it");
    expect(reveals.at(-1)?.quotes.map((e) => e.exact)).toEqual([shared, other]);
    for (const text of ["When she was young", "Worked as a nurse"]) {
      expect(button(text).textContent).toBe(text);
      expect(button(text).disabled).toBe(false);
      await click("Lives in Barcelona");
      expect(current()).toBe(other);
      await click(text);
      expect(current()).toBe(shared);
    }
  });
});

const question = (q: string) => ({ q, after: "Water moves up", points: [{ text: "Capillary action", evidence: [] }] });

test("a key point the check left out goes from the screen with its mark", async () => {
  const asked = { text: "Keep quiet", evidence: [] };
  const q = { q: "What should you do while they look?", after: "say nothing", points: [asked, { text: "Choose a stranger", evidence: [] }] };
  const doc = { id: "finish-unasked-point", title: "Feedback", body: "Keep quiet.", skills: [], prequestions: [q] } as unknown as Doc;
  const ore = (args: string[]) => (args[0] === "check" ? { ...q, points: [asked], check: { covered: [true] } } : q);
  await finish(doc, ore, async ({ at, click }) => {
    await click("Skip to questions");
    await click("Check");
    expect(at.textContent).toContain("You got it");
    expect(at.textContent).not.toContain("Choose a stranger");
  });
  // Checked while Finish was closed: the answer saved again brings the points that check left, with its marks.
  await finish({ ...doc, id: "finish-unasked-reopened" } as Doc, () => ({ ...q, points: [asked], check: { covered: [true] } }), async ({ at, click }) => {
    await click("Skip to questions");
    await click("Check");
    expect(at.textContent).toContain("You got it");
  });
});

test("No idea after Sure is never told he was sure (F2431)", async () => {
  const doc = { id: "finish-no-idea-sure", title: "Plants", body: "Water moves up.", skills: [], prequestions: [question("How does water climb?")] } as unknown as Doc;
  const ore = (args: string[]) => ({ ...question("How does water climb?"), after: "no idea", ...(args[0] === "check" && { check: { covered: [false] } }) });
  await finish(doc, ore, async ({ at, click }) => {
    await click("Skip to questions");
    await click("Sure");
    await click("No idea");
    expect(at.textContent).toContain("Not yet");
    expect(at.textContent).not.toContain("You were sure");
  });
});

test("No idea in Finish shows the key points as missed at once and asks no AI (F2315)", async () => {
  const doc = { id: "finish-no-idea", title: "Plants", body: "Water moves up.", skills: [], prequestions: [question("How does water climb?")] } as unknown as Doc;
  const asked: string[] = [];
  const ore = (args: string[]) => (asked.push(args[0]!), { ...question("How does water climb?"), after: "no idea" });
  await finish(doc, ore, async ({ at, click }) => {
    await click("Skip to questions");
    await click("No idea");
    expect(at.textContent).toContain("Not yet. Here’s where it is");
    expect(at.querySelectorAll(".quiz-points .missed")).toHaveLength(1);
    expect(asked).not.toContain("check");
  });
});

test("a check that fails after he has gone on is not the next question's failure (F2432)", async () => {
  const qs = [question("How does water climb?"), question("What pulls it?")];
  const doc = { id: "finish-check-earlier", title: "Plants", body: "Water moves up.", skills: [], prequestions: qs } as unknown as Doc;
  const fail: ((e: Error) => void)[] = [];
  const ore = (args: string[]) => (args[0] === "check" ? new Promise((_, no) => fail.push(no)) : qs[Number(args[2]) - 1]);
  await finish(doc, ore, async ({ at, click }) => {
    await click("Skip to questions");
    await click("Check");
    await click("Next");
    await click("Check");
    expect(fail).toHaveLength(2);
    await act(async () => fail[0]!(new Error("Claude is signed out.")));
    expect(at.textContent).toContain("Checking your answer");
    await act(async () => fail[1]!(new Error("Claude is signed out.")));
    expect(at.textContent).toContain("Couldn’t check this one");
  });
});

// Month rehearsal (book M56): Continue stood greyed at "Finding the key points…" for the whole 14 minutes of the timeout.
test.each([
  // Where he stopped is kept, with no AI, or the drafting takes the half he never read (D100).
  { from: { id: "finish-stuck", body: `Read this far.\n\n${"And there is much more of it to read. ".repeat(30)}` }, reached: 14, wait: "Finding the key points…", ran: [["key-points", "finish-stuck"], ["ore_cancel", "scope-finish-stuck"], ["scope", "finish-stuck", "--reached=14", "--no-ai"]] },
  // The run that says which questions to leave out is stopped, so it can't leave out one he answers.
  { from: { id: "finish-scope-stop", body: "Water moves up.", leave_out: { text: "roots" }, prequestions: [question("How does water climb?"), question("How often?")] }, wait: "Leaving that out…", ran: [["scope", "finish-scope-stop", "--leave-out=roots"], ["ore_cancel", "scope-finish-scope-stop"], ["scope", "finish-scope-stop", "--leave-out=roots", "--no-ai"]] },
])("Finish with an AI that doesn't answer says it is slow and lets him go on with every question", async ({ from, reached, wait, ran }) => {
  const { OVER_MS } = await import("../src/Working");
  const doc = { title: "Plants", skills: [], prequestions: [{ q: "How does water climb?" }, { q: "How often?" }], ...from } as unknown as Doc;
  const calls: string[][] = [];
  const ore = (args: string[]) => (calls.push(args), args[0] === "ore_cancel" ? null : args.includes("--no-ai") ? { prequestions: doc.prequestions } : new Promise(() => {}));
  await finish(doc, ore, async ({ at, button, click }) => {
    jest.useFakeTimers();
    try {
      await click("Skip to questions");
      expect(at.textContent).toContain(wait);
      expect(button("Go on")).toBeUndefined();
      await act(async () => void jest.advanceTimersByTime(OVER_MS));
      expect(at.textContent).toContain("This is taking longer than usual. You can go on with every question.");
      await click("Go on");
      expect(at.textContent).toContain("Question 1 of 2");
      expect(at.textContent).toContain("How does water climb?");
      expect<unknown>(calls).toEqual(ran);
    } finally {
      jest.useRealTimers();
    }
  }, reached);
});

// Month rehearsal: his answer was marked against text he had not read.
test("a partway finish marks his answer on the key points he had read, and one found nowhere", async () => {
  const [read, unread] = ["Spacing beats cramming.", "Sleep fixes what he learned."];
  const body = `${read}\n\n${"More of the same to read. ".repeat(30)}\n\n${unread}`;
  const at = (exact: string) => [{ exact, prefix: "", suffix: "", start: body.indexOf(exact), end: body.indexOf(exact) + exact.length }];
  const q = { q: "How do you keep what you learn?", after: "Space it out", points: [{ text: "Space it", evidence: at(read) }, { text: "Sleep on it", evidence: at(unread) }, { text: "Keep at it", evidence: [] }] };
  const doc = { id: "finish-unread-point", title: "Learning", body, skills: [], prequestions: [q] } as unknown as Doc;
  const ore = (args: string[]) => (args[0] === "scope" ? { prequestions: [q] } : { ...q, ...(args[0] === "check" && { check: { covered: [true, false, true] } }) });
  await finish(doc, ore, async ({ at, reveals, click }) => {
    await click("Skip to questions");
    await click("Check");
    expect(at.textContent).toContain("You got it");
    expect([...at.querySelectorAll(".quiz-points li")].map((li) => li.textContent)).toEqual(["Space it", "Keep at itNo passage found"]);
    expect(reveals.at(-1)?.quotes.map((e) => e.exact)).toEqual([read]);
  }, read.length);
});

// Month rehearsal, 2026-12-26, coder M6: a transcript's one heading, over its first page, was named as the place he read to.
test("a heading over the source's first words is never the place he read to", async () => {
  const more = "More of the same to read. ".repeat(30);
  const body = `<!-- page 1 -->\n\n### MITOCW | watch\n\n${more}\n\n## Greedy algorithms\n\n${more}`;
  const said = async (id: string, reached: number, text = body) => {
    let line: string | null | undefined;
    await finish({ id, title: "Lecture 1", body: text, skills: [], prequestions: [] } as unknown as Doc, () => ({}), async ({ at }) => void (line = at.querySelector(".quiz-sub")?.textContent), reached);
    return line;
  };
  expect(await said("finish-first-heading", body.indexOf("## Greedy") - 40)).toBe("Everything, in your own words.");
  // The source's own title over it is no text he read.
  const titled = `# Lecture 1\n\n## Abstract\n\n${more}\n\n## Greedy algorithms\n\n${more}`;
  expect(await said("finish-titled", titled.indexOf("## Greedy") - 40, titled)).toBe("Everything, in your own words.");
  expect(await said("finish-second-heading", body.indexOf("## Greedy") + 40)).toBe("Everything up to where you stopped in “Greedy algorithms”, in your own words.");
  // A chapter of the page's video isn't over the text below it.
  const video = `${more}\n\n## Dams\n\n${more}\n\n<!-- end of video transcript -->\n\n`;
  expect(await said("finish-under-video", video.length + 200, `${video}${more}\n\n## Beavers\n\n${more}`)).toBe("Everything, in your own words.");
});

test("a finish partway, before its questions are made, saves where he stopped for them", async () => {
  const body = `# Tides\n\n${"The keeper wrote the hour of every tide. ".repeat(60)}\n\n## Boats\n\n${"The boats went out at dusk. ".repeat(80)}`;
  const calls: string[][] = [];
  await finish({ id: "finish-no-questions", title: "Tides", body, skills: [], prequestions: [] } as unknown as Doc, (args) => (calls.push(args), { prequestions: [], annotations: [] }), async ({ click }) => {
    await click("Skip");
  }, 1200);
  expect(calls.find((a) => a[0] === "scope")).toEqual(["scope", "finish-no-questions", "--reached=1200", "--no-ai"]);
  // Read on to the end since: the finish covers all of it, so where he stopped goes.
  calls.length = 0;
  await finish({ id: "finish-read-on", title: "Tides", body, reached: 1200, skills: [], prequestions: [] } as unknown as Doc, (args) => (calls.push(args), { prequestions: [], annotations: [] }), async ({ click }) => {
    await click("Skip");
  });
  expect(calls.find((a) => a[0] === "scope")).toEqual(["scope", "finish-read-on", "--no-ai"]);
});

test("a finish begun on the iPhone covers what he read there, though the Mac's own place is half way", async () => {
  const { finishedTo } = await import("../src/Finish");
  const body = "x".repeat(1000);
  const doc = (over: object) => ({ body, prequestions: [{ q: "Q" }], ...over }) as unknown as Doc;
  // He read it all there and saved his recall; its questions wait for the Mac.
  expect(finishedTo(doc({ recall: { text: "All of it" } }), 400, [])).toBeUndefined();
  // Partway there, further than here.
  expect(finishedTo(doc({ recall: { text: "Most" }, reached: 700 }), 400, [])).toBe(700);
  expect(finishedTo(doc({ recall: { text: "Most" }, reached: 700 }), 900, [])).toBe(900);
  expect(finishedTo(doc({}), 400, [])).toBe(400);
  // With no questions an older finish never said where he stopped, so a recall alone proves nothing.
  expect(finishedTo(doc({ recall: { text: "Some" }, prequestions: [] }), 400, [])).toBe(400);
});

// Its key points came once the questions were up (Go on), so it wasn't left out: the source's end is not his miss.
test("a question answered only past where he stopped is not marked against him", async () => {
  const body = `Spacing beats cramming.\n\n${"More of the same to read. ".repeat(30)}\n\nSleep fixes it.`;
  const start = body.indexOf("Sleep");
  const q = { q: "What fixes what you learn?", after: "Rest", points: [{ text: "Sleep", evidence: [{ exact: "Sleep fixes it.", prefix: "", suffix: "", start, end: body.length }] }] };
  const doc = { id: "finish-all-unread", title: "Learning", body, skills: [], prequestions: [q] } as unknown as Doc;
  const asked: string[] = [];
  const ore = (args: string[]) => (asked.push(args[0]!), args[0] === "scope" ? { prequestions: [q] } : { ...q, ...(args[0] === "check" && { check: { covered: [false] } }) });
  await finish(doc, ore, async ({ at, reveals, click }) => {
    await click("Skip to questions");
    await click("Check");
    expect(at.querySelector(".quiz-verdict")!.textContent).toBe("Not in what you read yetIts answer is past where you stopped.");
    expect(at.querySelectorAll(".quiz-points li")).toHaveLength(0);
    expect(reveals.at(-1)?.quotes).toEqual([]);
    expect(asked).not.toContain("check");
  }, 20);
});

test("the line he wrote on where he'd use a source, as in a finish on the iPhone, shows over the field on the next finish", async () => {
  const doc = { id: "finish-used", title: "t-SNE", body: "Try several perplexities.", skills: [], prequestions: [] } as unknown as Doc;
  const notes = "Mine.\n\n## Use and connections\n\nCustomer segments at work.\n\n## Dig, 2027-11-01\n\nMore.";
  await finish(doc, () => ({ annotations: [] }), async ({ at, click }) => {
    await click("Skip");
    expect(at.textContent).toContain("You wrote: Customer segments at work.");
    expect(at.textContent).not.toContain("More.");
  }, undefined, notes);
});

test("a source in a skill ends with something to try, saved as a planned try; a When alone asks for the rest", async () => {
  const doc = { id: "finish-try", title: "Cold calls", body: "Ask first.", skills: ["sales"], prequestions: [] } as unknown as Doc;
  const wrote: string[][] = [];
  const skills = [{ id: "sales", name: "Sales" }] as Skill[];
  await finish(doc, (args) => (args[0] === "show" ? { annotations: [] } : (wrote.push(args), {})), async ({ at, click }) => {
    const write = (el: HTMLTextAreaElement, words: string) => act(async () => {
      el.blur();
      el.focus();
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, words);
      el.dispatchEvent(new window.Event("input", { bubbles: true }));
      el.dispatchEvent(new window.Event("keyup", { bubbles: true })); // React read no DOM as it loaded, so it hears a change by the keys
    });
    await click("Skip");
    expect(at.textContent).toContain("What will you try?");
    expect(at.textContent).not.toContain("Where would you use this");
    const [when, will] = at.querySelectorAll<HTMLTextAreaElement>(".quiz-try textarea");
    await write(when!, "I call someone new");
    await click("Done");
    expect(wrote.filter((a) => a[0] === "try")).toEqual([]);
    expect(document.activeElement).toBe(will!);
    await write(will!, "Ask one question first");
    await click("Keep reading");
    expect(wrote.filter((a) => ["try", "notes"].includes(a[0]!))).toEqual([["try", "--skill=sales", "--plan=Ask one question first", "--when=I call someone new"]]);
  }, undefined, undefined, skills);
});

test("leaving with only a When written keeps it for the next Finish, and saves no try", async () => {
  const doc = { id: "finish-when", title: "Cold calls", body: "Ask first.", skills: ["sales"], prequestions: [] } as unknown as Doc;
  const wrote: string[][] = [];
  await finish(doc, (args) => (args[0] === "show" ? { annotations: [] } : (wrote.push(args), {})), async ({ at, click }) => {
    await click("Skip");
    const when = at.querySelector<HTMLTextAreaElement>(".quiz-try textarea")!;
    await act(async () => {
      when.focus();
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(when), "value")!.set!.call(when, "I call someone new");
      when.dispatchEvent(new window.Event("input", { bubbles: true }));
      when.dispatchEvent(new window.Event("keyup", { bubbles: true }));
    });
    await click("Keep reading");
    expect(wrote.filter((a) => a[0] === "try")).toEqual([]);
    for (let i = 0; i < 40 && !localStorage.getItem("ore.finish-drafts"); i++) await act(() => Bun.sleep(50)); // drafts are stored a moment later
    expect(localStorage.getItem("ore.finish-drafts") ?? "").toContain("I call someone new");
  }, undefined, undefined, [{ id: "sales", name: "Sales" }] as Skill[]);
});

test("Finish takes ⌘⌫ from its answer and leaves the tutor and other editors alone", async () => {
  const q = question("How does water climb?");
  const doc = { id: "finish-focused-keys", title: "Plants", body: "Water moves up.", skills: [], prequestions: [q] } as unknown as Doc;
  const writes: string[][] = [];
  await finish(doc, (args) => {
    writes.push(args);
    return { ...q, after: "no idea" };
  }, async ({ at, click }) => {
    await click("Skip to questions");
    const answer = at.querySelector("textarea")!;
    const press = (field: HTMLElement, handled = false, isComposing = false) => act(async () => {
      const key = new window.KeyboardEvent("keydown", { code: "Backspace", key: "Backspace", metaKey: true, bubbles: true, cancelable: true, isComposing });
      if (handled) key.preventDefault();
      field.dispatchEvent(key);
    });
    const tutor = document.createElement("aside");
    tutor.innerHTML = "<textarea></textarea><button>Close</button>";
    document.body.append(tutor);
    for (const mode of ["tutor float", "tutor", ""]) {
      tutor.className = mode;
      await press(tutor.querySelector("textarea")!);
      if (mode) await press(tutor.querySelector("button")!);
    }
    await press(answer, true);
    await press(answer, false, true);
    expect(writes).toEqual([]);
    await press(answer);
    expect(writes).toEqual([["prequestion", doc.id, "1", "--after=no idea"]]);
  });
});
