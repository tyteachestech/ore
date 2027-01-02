import { expect, test } from "bun:test";
import { forget } from "./fixtures/stub";
import { Window } from "happy-dom";

// useNotes headless: the `ore` CLI answered through Tauri's invoke bridge, rendered with React.
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle", "navigator"] as const) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
// The page's storage, so a failed save's draft is read back as a relaunch reads it (F1013).
(globalThis as Record<string, unknown>).localStorage = w.localStorage;

const disk: Record<string, string> = { a: "note A", b: "note B" };
const calls: string[][] = [];
/** How long the mocked CLI takes to answer (ms): a real `ore notes` call outlives a React commit. */
let slow = 0;
/** Saves (`--set`) fail while true: a full disk, a synced folder that went away. */
let failSets = false;
/** The next this many reads (`ore notes <id>`) fail: the CLI missing, the library folder unreachable. */
let failReads = 0;
/** Set: the file gained this outside the app (an agent, the phone) and a save merges it in, as `ore notes --base` does. */
let outside: string | null = null;
(w as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
  invoke: async (_cmd: string, { args, stdin }: { args: string[]; stdin: string | null }) => {
    // A save sends its text on stdin (`--stdin`, F929); read here as the `--set=` and `--base=` it stands for.
    if (args.includes("--stdin")) {
      const { set, base } = JSON.parse(stdin!) as { set: string; base: string };
      args = [...args.filter((a) => a !== "--stdin"), `--set=${set}`, `--base=${base}`];
    }
    calls.push(args);
    if (slow) await new Promise((r) => setTimeout(r, slow));
    const [, id, set] = args;
    if (failSets && set?.startsWith("--set=")) throw "disk full";
    if (set === undefined && failReads > 0 && failReads--) throw "library folder unreachable";
    if (set?.startsWith("--set=") && outside !== null) {
      disk[id!] = set.slice(6) + outside;
      outside = null;
      return { text: disk[id!], dir: `/lib/${id}`, merged: true };
    }
    if (set?.startsWith("--set=")) disk[id!] = set.slice(6);
    if (set?.startsWith("--append=") && outside !== null) {
      disk[id!] += outside;
      outside = null;
    }
    const was = disk[id!];
    if (set?.startsWith("--append=") && !disk[id!]!.includes(set.slice("--append=".length))) disk[id!] += `\n\n## ${args[3]!.slice("--heading=".length)}\n\n${set.slice("--append=".length)}`;
    return { text: disk[id!], dir: `/lib/${id}`, merged: false, ...(set?.startsWith("--append=") && { added: disk[id!] !== was }) };
  },
};

const React = await import("react");
const { act } = React;
const { createRoot } = await import("react-dom/client");
const { useSourceNote, NoteBody } = await import("../src/Notes");
type Notes = ReturnType<typeof useSourceNote>;

test("switching notes drops the last one's draft and loads the new one", async () => {
  let notes!: Notes;
  const Probe = ({ id }: { id: string }) => {
    notes = useSourceNote(id, () => forget());
    return null;
  };
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe, { id: "a" })));
  expect(notes.text).toBe("note A");
  await act(async () => notes.edit("note A, edited"));
  await act(async () => root.render(React.createElement(Probe, { id: "b" })));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(disk.a).toBe("note A, edited"); // leaving A saved its draft to A
  expect(notes.text).toBe("note B");
  await act(async () => notes.flush());
  expect(disk.b).toBe("note B"); // A's draft never lands in B
  expect(calls.some((c) => c[1] === "b" && c[2]?.startsWith("--set="))).toBe(false);
  await act(async () => root.unmount());
});

test("a save queued behind another is based on what the first one wrote", async () => {
  let notes!: Notes;
  const Probe = ({ id }: { id: string }) => {
    notes = useSourceNote(id, () => forget());
    return null;
  };
  disk.c = "hello";
  calls.length = 0;
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe, { id: "c" })));
  await act(async () => {
    notes.edit("helo");
    const first = notes.flush(); // in flight while he keeps typing
    notes.edit("hello there");
    await Promise.all([first, notes.flush()]);
  });
  const sets = calls.filter((c) => c[1] === "c" && c[2]?.startsWith("--set="));
  expect(sets.map((c) => c[3])).toEqual(["--base=hello", "--base=helo"]);
  expect(notes.text).toBe("hello there");
  await act(async () => root.unmount());
});

test("leaving a note with two saves in flight bases the second on the first", async () => {
  let notes!: Notes;
  const Probe = ({ id }: { id: string }) => {
    notes = useSourceNote(id, () => forget());
    return null;
  };
  disk.d = "hello";
  calls.length = 0;
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe, { id: "d" })));
  slow = 10;
  await act(async () => {
    notes.edit("helo");
    void notes.flush(); // in flight
    notes.edit("hello there");
  });
  // Switching notes saves the second behind the first; the switch must not lose what the first wrote.
  await act(async () => root.render(React.createElement(Probe, { id: "b" })));
  await act(async () => new Promise((r) => setTimeout(r, 60)));
  slow = 0;
  const sets = calls.filter((c) => c[1] === "d" && c[2]?.startsWith("--set="));
  expect(sets.map((c) => c[3])).toEqual(["--base=hello", "--base=helo"]);
  expect(disk.d).toBe("hello there");
  await act(async () => root.unmount());
});

test("coming back to a note while its saves are in flight shows what they wrote", async () => {
  let notes!: Notes;
  const Probe = ({ id }: { id: string }) => {
    notes = useSourceNote(id, () => forget());
    return null;
  };
  disk.e = "hello";
  calls.length = 0;
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe, { id: "e" })));
  slow = 10;
  await act(async () => {
    notes.edit("helo");
    void notes.flush(); // in flight
    notes.edit("hello there");
  });
  // Away and straight back: the load must not read the file before his saves land.
  await act(async () => root.render(React.createElement(Probe, { id: "b" })));
  await act(async () => root.render(React.createElement(Probe, { id: "e" })));
  await act(async () => new Promise((r) => setTimeout(r, 80)));
  slow = 0;
  expect(disk.e).toBe("hello there");
  expect(notes.text).toBe("hello there");
  await act(async () => notes.edit("hello there!"));
  await act(async () => notes.flush());
  const sets = calls.filter((c) => c[1] === "e" && c[2]?.startsWith("--set="));
  expect(sets.map((c) => c[3])).toEqual(["--base=hello", "--base=helo", "--base=hello there"]);
  await act(async () => root.unmount());
});

test("an append after a failed save keeps his unsaved text", async () => {
  let notes!: Notes;
  const Probe = ({ id }: { id: string }) => {
    notes = useSourceNote(id, () => forget());
    return null;
  };
  disk.f = "start";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe, { id: "f" })));
  failSets = true;
  await act(async () => notes.edit("start, then my words"));
  let ok = true;
  await act(async () => {
    ok = await notes.append("recall", "Recall");
  });
  failSets = false;
  expect(ok).toBe(false); // nothing appended over a draft that isn't on disk
  expect(notes.text).toBe("start, then my words");
  await act(async () => notes.flush());
  expect(disk.f).toBe("start, then my words");
  await act(async () => root.unmount());
});

test("words typed while an append is on its way stay, and their save merges it in", async () => {
  // A Dig closed over the note puts his answers in it without waiting: its reply replaced what he had typed since.
  let notes!: Notes;
  const quiet = () => forget();
  const Probe = () => {
    notes = useSourceNote("dig", quiet);
    return null;
  };
  disk.dig = "Start.";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe)));
  slow = 10;
  let adding!: Promise<boolean>;
  await act(async () => void (adding = notes.append("My answer.", "Dig")));
  await act(async () => notes.edit("Start. Typed since."));
  await act(async () => void (await adding));
  slow = 0;
  expect(notes.text).toBe("Start. Typed since.");
  await act(async () => void (await notes.flush()));
  const last = calls.findLast((c) => c[1] === "dig" && c[2]?.startsWith("--set="))!;
  expect(last.slice(2)).toEqual(["--set=Start. Typed since.", "--base=Start."]);
  // With nothing typed since, it shows.
  await act(async () => void (await notes.append("Another.", "Dig")));
  expect(notes.text).toBe("Start. Typed since.\n\n## Dig\n\nAnother.");
  await act(async () => root.unmount());
});

test("leaving a note whose save failed keeps the draft for when he comes back", async () => {
  let notes!: Notes;
  const Probe = ({ id }: { id: string }) => {
    notes = useSourceNote(id, () => forget());
    return null;
  };
  disk.g = "start";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe, { id: "g" })));
  failSets = true;
  await act(async () => notes.edit("start, unsaved"));
  await act(async () => root.render(React.createElement(Probe, { id: "b" })));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  failSets = false;
  await act(async () => root.render(React.createElement(Probe, { id: "g" })));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(notes.text).toBe("start, unsaved");
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(disk.g).toBe("start, unsaved"); // saved again once it can be
  await act(async () => root.unmount());
});

test("a note that failed to load says so where the editor goes, and Try again loads it", async () => {
  let notes!: Notes;
  const toasts: string[] = [];
  const notify = (m: string) => (toasts.push(m), forget());
  // Rendered only until it loads: the editor itself needs a real layout.
  const Probe = ({ id }: { id: string }) => {
    notes = useSourceNote(id, notify);
    return notes.text === null ? React.createElement(NoteBody, { notes, editorRef: { current: null }, targets: [], onOpen: () => {}, placeholder: "", label: "" }) : null;
  };
  disk.h = "my note on h";
  failReads = 1;
  const el = document.createElement("div");
  const root = createRoot(el as unknown as Element);
  await act(async () => root.render(React.createElement(Probe, { id: "h" })));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(notes.text).toBe(null);
  const alert = el.querySelector('[role="alert"]');
  expect(alert?.textContent).toContain("library folder unreachable");
  const retry = [...el.querySelectorAll("button")].find((b) => b.textContent === "Try again");
  expect(retry).toBeTruthy();
  await act(async () => new Promise((r) => setTimeout(r, 20)));
  expect(el.querySelector('[role="alert"]')).toBeTruthy(); // stays: not a toast that fades
  await act(async () => void (retry as unknown as HTMLElement).click());
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(notes.text).toBe("my note on h");
  expect(notes.error).toBe(null);
  expect(disk.h).toBe("my note on h"); // a failed load never saves over the file
  expect(toasts).toEqual([]); // said where the note goes, not in a toast that fades
  await act(async () => root.unmount());
});

test("quitting the app saves the words typed in a note's last moment", async () => {
  // F803: ⌘Q tells the page "quitting" (util.ts runs flushKept), never `beforeunload`, which was all the note listened for.
  const { flushKept } = await import("../src/util");
  let notes!: Notes;
  const quiet = () => forget(); // one function across renders, as the app's is: a new one each render closes the note, which saves it
  const Probe = ({ id }: { id: string }) => {
    notes = useSourceNote(id, quiet);
    return null;
  };
  disk.q = "";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe, { id: "q" })));
  await act(async () => notes.edit("typed just before quitting"));
  flushKept();
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(disk.q).toBe("typed just before quitting");
  await act(async () => root.unmount());
});

test("a note's text goes to `ore` on stdin, never in its arguments, which have a size limit (F929)", async () => {
  // A 150 KB note (and its base, twice that) as two arguments: Linux refuses one over 128 KB, macOS all of them over
  // 1 MB, so a long note's save failed with E2BIG (stress library).
  const sent: { args: string[]; stdin: string | null }[] = [];
  const internals = (w as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: { args: string[]; stdin: string | null }) => unknown } }).__TAURI_INTERNALS__;
  const real = internals.invoke;
  internals.invoke = (c, a) => (sent.push(a), real(c, a));
  let notes!: Notes;
  const Probe = () => {
    notes = useSourceNote("big", () => forget());
    return null;
  };
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe)));
  const long = "Spacing beats cramming. ".repeat(8000);
  await act(async () => notes.edit(long));
  await act(async () => root.render(React.createElement("div")));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  internals.invoke = real;
  expect(disk.big).toBe(long);
  expect(Math.max(...sent.flatMap((a) => a.args.map((x) => x.length)))).toBeLessThan(1000);
});

// These four were journeys in e2e/journeys/notes.ts (retired 2026-12-07): the logic is the hook's, and each test
// fails on the bug planted in Notes.tsx that its journey caught (the PR lists them).

test("a switch right after typing saves what the editor shows, before it has reported it", async () => {
  // The editor reports edits 200 ms after typing stops; a switch inside that window read only the older draft.
  let notes!: Notes;
  const Probe = ({ id }: { id: string }) => {
    notes = useSourceNote(id, () => forget());
    return null;
  };
  disk.s = "Start.";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe, { id: "s" })));
  notes.pull.current = () => "Start. Typed a moment ago.";
  await act(async () => root.render(React.createElement(Probe, { id: "b" })));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(disk.s).toBe("Start. Typed a moment ago.");
  notes.pull.current = null; // as A's editor does as it closes
  await act(async () => root.render(React.createElement(Probe, { id: "s" })));
  await act(async () => new Promise((r) => setTimeout(r, 10)));
  expect(notes.text).toBe("Start. Typed a moment ago.");
  await act(async () => root.unmount());
});

test("back from time away, the note shows what the file gained outside, unless he has typed since (F173)", async () => {
  const { LIBRARY_BACK } = await import("../src/util");
  let notes!: Notes;
  const quiet = () => forget();
  const Probe = () => {
    notes = useSourceNote("o", quiet);
    return null;
  };
  disk.o = "Mine.";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe)));
  disk.o = "Mine.\n\nWritten by the phone.";
  await act(async () => void window.dispatchEvent(new w.Event(LIBRARY_BACK) as unknown as Event));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(notes.text).toBe("Mine.\n\nWritten by the phone.");
  // Typed in the last moment, which the editor hasn't reported yet: those words stay too.
  disk.o = "Changed outside.";
  notes.pull.current = () => "Mine.\n\nWritten by the phone. And";
  await act(async () => void window.dispatchEvent(new w.Event(LIBRARY_BACK) as unknown as Event));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(notes.text).toBe("Mine.\n\nWritten by the phone.");
  notes.pull.current = null;
  // Typed and not yet saved: his draft stays (the save merges the file in).
  await act(async () => notes.edit("Mine.\n\nWritten by the phone. And me."));
  disk.o = "Changed again outside.";
  await act(async () => void window.dispatchEvent(new w.Event(LIBRARY_BACK) as unknown as Event));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(notes.text).toBe("Mine.\n\nWritten by the phone. And me.");
  await act(async () => root.unmount());
});

// Second review of #964: the save counted the words as read, and what the file had just been given went with it.
test("a save that begins while the note is read again keeps what the file gained: the reading from before it is let go", async () => {
  let notes!: Notes;
  const quiet = () => forget();
  const Probe = () => ((notes = useSourceNote("p", quiet)), null);
  disk.p = "Mine.";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe)));
  disk.p = "Mine.\n\nRecall.";
  // The read is out for longer than his edit and its save take, on a busy machine too; then it lands.
  slow = 400;
  await act(async () => (window.dispatchEvent(new w.CustomEvent("ore:note-written", { detail: "p" as never }) as unknown as Event), await new Promise((r) => setTimeout(r, 5))));
  slow = 0;
  await act(async () => (notes.edit("Mine. And more."), await notes.flush()));
  await act(async () => void (await new Promise((r) => setTimeout(r, 450))));
  expect(notes.text).toBe("Mine. And more.");
  expect(calls.findLast((c) => c[1] === "p" && c[2]?.startsWith("--set="))).toContain("--base=Mine.");
  await act(async () => root.unmount());
});

test("words typed while a save that merges an outside edit is in flight are kept, and saved next", async () => {
  let notes!: Notes;
  const quiet = () => forget();
  const Probe = () => {
    notes = useSourceNote("m", quiet);
    return null;
  };
  disk.m = "Original.";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe)));
  let shown = "Original. First edit.";
  notes.pull.current = () => shown;
  await act(async () => notes.edit(shown));
  outside = "\n\nOutside line.";
  slow = 30;
  let saving!: Promise<boolean>;
  await act(async () => void (saving = notes.flush()));
  shown = "Original. First edit. LATE WORDS."; // typed inside the editor's report delay, as the save comes back
  await act(async () => void (await saving));
  slow = 0;
  expect(notes.text).toBe("Original. First edit.");
  expect(disk.m).toBe("Original. First edit.\n\nOutside line.");
  await act(async () => void (await notes.flush()));
  // Saved against what his first save wrote, so `ore notes --base` merges the outside line in again.
  const last = calls.findLast((c) => c[1] === "m" && c[2]?.startsWith("--set="))!;
  expect(last[2]).toBe("--set=Original. First edit. LATE WORDS.");
  expect(last[3]).toBe("--base=Original. First edit.");
  await act(async () => root.unmount());
});

test("an editor about to be replaced by the file's new text no longer reports: its late word took the other writer's out of the file", async () => {
  let notes!: Notes;
  const quiet = () => forget();
  const Probe = () => {
    notes = useSourceNote("late", quiet);
    return null;
  };
  disk.late = "His line.";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe)));
  const { edit, version } = notes; // as the editor on screen holds them
  await act(async () => edit("His line. Typed.", version));
  outside = "\n\nHis recall.";
  await act(async () => {
    await notes.flush(); // the recall is merged in, and the editor has yet to be drawn again
    edit("His line. Typed.", version); // what it showed, 200 ms after his last key
  });
  expect(notes.text).toBe("His line. Typed.\n\nHis recall.");
  await act(async () => void (await notes.flush()));
  expect(disk.late).toBe("His line. Typed.\n\nHis recall.");
  await act(async () => notes.edit("His line. Typed.\n\nHis recall. More.", notes.version)); // the new editor's words count
  await act(async () => void (await notes.flush()));
  expect(disk.late).toBe("His line. Typed.\n\nHis recall. More.");
  await act(async () => root.unmount());
});

test("words whose save failed are kept in the page's storage, for when the app is opened again (F1013)", async () => {
  const { flushKept, kept } = await import("../src/util");
  let notes!: Notes;
  const quiet = () => forget();
  const Probe = () => {
    notes = useSourceNote("full", quiet);
    return null;
  };
  disk.full = "";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe)));
  failSets = true;
  await act(async () => notes.edit("Written while the disk was full."));
  await act(async () => void (await notes.flush()));
  failSets = false;
  flushKept();
  // What a relaunch reads: a new store over the same storage.
  expect(kept<{ text: string }>("ore.notes-unsaved", 30 * 24 * 3600_000).get("full")?.text).toBe("Written while the disk was full.");
  // Opened again with the disk back: the kept words show and reach the file.
  await act(async () => root.unmount());
  const again = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => again.render(React.createElement(Probe)));
  await act(async () => new Promise((r) => setTimeout(r, 10)));
  expect(notes.text).toBe("Written while the disk was full.");
  expect(disk.full).toBe("Written while the disk was full.");
  await act(async () => again.unmount());
});

test("an answer's line says whether it put itself in the note: one he already had is not taken out with the answer", async () => {
  Object.assign(globalThis, { CustomEvent: w.CustomEvent });
  let notes!: Notes;
  const Probe = () => ((notes = useSourceNote("mine", () => forget())), null);
  disk.mine = "- Wait.";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe)));
  await act(async () => new Promise((r) => setTimeout(r, 10)));
  const put: boolean[] = [];
  await act(async () => void put.push(await notes.append("- Wait.", "Part", undefined, true)));
  await act(async () => void put.push(await notes.append("- Ask.", "Part", undefined, true)));
  // One a sync brings as this is on its way is his too.
  outside = "\n- Synced.";
  await act(async () => void put.push(await notes.append("- Synced.", "Part", undefined, true)));
  expect(put).toEqual([false, true, false]);
  await act(async () => root.unmount());
});

test("taking an answer's line back out keeps what he types while it is on its way", async () => {
  Object.assign(globalThis, { CustomEvent: w.CustomEvent }); // the write says which note it changed
  let notes!: Notes;
  const Probe = () => {
    notes = useSourceNote("s", () => forget());
    return null;
  };
  disk.s = "First.\n- The answer.";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe)));
  await act(async () => new Promise((r) => setTimeout(r, 10)));
  slow = 30;
  await act(async () => {
    const out = notes.strike("- The answer.");
    await new Promise((r) => setTimeout(r, 10)); // his Undo is out
    notes.edit("First. Typed meanwhile.\n- The answer.");
    void notes.flush(); // and saved, before the note it takes the line from is read
    await out;
  });
  await act(async () => new Promise((r) => setTimeout(r, 80)));
  slow = 0;
  expect(notes.text).toBe("First. Typed meanwhile.\n- The answer.");
  await act(async () => root.unmount());
});

test("Undo of his typing takes back his words alone when a save merged another writer's in", async () => {
  let notes!: Notes;
  const steps: { undo?: () => Promise<unknown> }[] = [];
  const keep = ((message: string, _kind: string, undo?: () => Promise<unknown>) => (message === "Edited the note" && steps.push({ undo }), forget())) as unknown as Parameters<typeof useSourceNote>[1];
  const Probe = () => ((notes = useSourceNote("merged", keep)), null);
  disk.merged = "one";
  const root = createRoot(document.createElement("div") as unknown as Element);
  await act(async () => root.render(React.createElement(Probe)));
  await act(async () => notes.edit("one, edited"));
  outside = "\n\nfrom the iPhone";
  await act(async () => void (await notes.flush()));
  expect(notes.text).toBe("one, edited\n\nfrom the iPhone");
  await act(async () => notes.edit("one, edited\n\nfrom the iPhone\n\nand more"));
  await act(async () => root.unmount());
  await Bun.sleep(5);
  expect(steps.length).toBe(2);
  // Each inverse is a change from his own words, so the merge on disk leaves the iPhone's line in.
  calls.length = 0;
  for (const s of steps.toReversed()) await s.undo!();
  expect(calls.map((c) => c.slice(2, 4))).toEqual([
    ["--set=one, edited\n\nfrom the iPhone", "--base=one, edited\n\nfrom the iPhone\n\nand more"],
    ["--set=one", "--base=one, edited"],
  ]);
});
