import { expect, jest, test } from "bun:test";
import { readFileSync } from "node:fs";
import { sourceLists } from "../src/source-rows";
import { sourceActions } from "../src/list-actions";
import { createStore } from "../src/store";
import type { Item } from "../src/ore";

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));
// Run each screen's actual loader and the shared actions without mounting a browser.
function screen(phone: boolean) {
  const source = readFileSync(new URL(phone ? "../src/phone/PhoneApp.tsx" : "../src/App.tsx", import.meta.url), "utf8");
  const start = source.indexOf("  const [{ refresh, listChange: changeList");
  const end = source.indexOf(phone ? "  // A place saved for a source" : "  // Which reads of the skills", start);
  const code = new Bun.Transpiler({ loader: "tsx" }).transformSync(source.slice(start, end));
  const a = { id: "a", title: "A", skills: [], status: "reading" } as unknown as Item;
  const b = { ...a, id: "b", title: "B" };
  let items = [a, b], archived: Item[] = [];
  const disk = [a, b].map((i) => ({ ...i }));
  const calls: string[][] = [], held: (() => void)[] = [];
  let ready = false, skillsKnown = false, error: string | null = null;
  let skillError: string | null = null, inboxError: string | null = null;
  const control = { unavailable: [] as string[], hold: false, fail: false, listFailure: false, inbox: "ready", waitForCache: false, cache: null as Item[] | null };
  let undo!: () => Promise<unknown>;
  const deps = {
    sourceLists, useState: <T>(init: () => T) => [init()],
    useRef: <T>(current: T) => ({ current }), useCallback: <T>(fn: T) => fn,
    notify: (_: string, _kind: unknown, inverse?: () => Promise<unknown>) => { if (inverse) undo = inverse; return () => {}; },
    ore: async (...args: string[]) => {
      calls.push(args);
      if (args[0] === "pin") {
        const row = disk.find((i) => i.id === args[1])!;
        row.pinned_at = args.includes("--undo") ? undefined : args[3] ?? new Date().toISOString();
        return structuredClone(row);
      }
      if (args[0] === "archive") {
        if (control.fail) throw new Error("Write failed");
        disk.find((i) => i.id === args[1])!.archived_at = args.includes("--undo") ? undefined : "2026-11-27";
        return;
      }
      if (args[0] === "edit") { disk.find((i) => i.id === args[1])!.skills = args[3]!.split(","); return; }
      if (args[0] === "inbox") {
        if (control.inbox === "fail") throw new Error("Inbox unavailable");
        if (control.inbox === "hold") return new Promise((resolve) => held.push(() => resolve([])));
      }
      if (args[0] !== "ls") return [];
      if (control.listFailure) throw new Error("Cannot read sources");
      const rows = structuredClone(disk.filter((i) => args.includes("--all") || (args.includes("--ids") ? args[2]!.split(",").includes(i.id) : !!i.archived_at === args.includes("--archived"))));
      const cached = args.includes("--cached");
      const result = cached ? control.cache && { items: control.cache, unavailable: [] } : args.includes("--all") ? { items: rows, unavailable: control.unavailable } : rows;
      return (cached ? control.waitForCache : control.hold) ? new Promise((resolve) => held.push(() => resolve(result))) : result;
    },
    setItems: (v: Item[] | ((all: Item[]) => Item[])) => { items = typeof v === "function" ? v(items) : v; },
    setArchived: (v: Item[] | ((all: Item[]) => Item[])) => { archived = typeof v === "function" ? v(archived) : v; },
    setListError: (s: string | null) => { error = s; }, setSourcesReady: (v: boolean) => { ready = v; }, errorText: String,
    setConfirmed: (v: boolean) => { ready = v; }, setSkillsKnown: (v: boolean) => { skillsKnown = v; },
    start: { tab: "sources" }, tabNow: { current: "archive" }, removing: { current: new Set() }, setWaiting() {}, setSkills() {}, shareSkills() {}, setStartKnown() {},
    setSourceError: (reason: string | null) => { error = reason; },
    setSkillError: (reason: string | null) => { skillError = reason; },
    setInboxError: (reason: string | null) => { inboxError = reason; },
  };
  const { listChange, refresh } = new Function(...Object.keys(deps), code + "\nreturn { listChange, refresh };")(...Object.values(deps));
  const actions = sourceActions({ ...deps, ore: deps.ore as never, change: listChange, skillChange: listChange, items: deps.setItems, archived: deps.setArchived, skills: [], reloadSkills() {} });
  return { a, disk, actions, refresh, control, calls, held, state: () => ({ items, archived, ready, skillsKnown, error: error ?? skillError ?? inboxError, sourceError: error, inboxError }), undo: () => undo() };
}

for (const phone of [false, true]) {
  const device = phone ? "iPhone" : "Mac";
  // F1706, F1759
  test(`${device}: refreshing one source keeps the other source’s read error until a full read succeeds`, async () => {
    const s = screen(phone);
    s.control.unavailable = ["B needs downloading"];
    await s.refresh();
    expect(s.state().error).toBe("B needs downloading");
    if (phone) expect(s.state().sourceError).toBe("B needs downloading");
    s.control.unavailable = [];
    await s.refresh(["a"]);
    expect(s.state().error).toBe("B needs downloading");
    await s.refresh();
    expect(s.state().error).toBeNull();
    if (phone) {
      expect(s.state().ready).toBe(true);
      expect(s.state().skillsKnown).toBe(true);
    }
  });

  test(`F294 ${device}: one archive reads one changed row; Undo and filing do the same`, async () => {
    const s = screen(phone);
    await s.actions.archive(s.a); await settle();
    expect(s.calls.filter((c) => c[0] === "ls")).toEqual([["ls", "--ids", "a"]]);
    expect(s.state().items.map((i) => i.id)).toEqual(["b"]);
    expect(s.state().archived.map((i) => i.id)).toEqual(["a"]);
    s.calls.length = 0;
    await s.undo(); await settle();
    expect(s.calls.filter((c) => c[0] === "ls")).toEqual([["ls", "--ids", "a"]]);
    expect(s.state().items.map((i) => i.id).sort()).toEqual(["a", "b"]);
    expect(s.state().archived).toEqual([]);
    s.calls.length = 0;
    await s.actions.refile(s.a, ["learning"], [], { id: "learning", name: "Learning" } as never); await settle();
    expect(s.calls.filter((c) => c[0] === "ls")).toEqual([["ls", "--ids", "a"]]);
    expect(s.state().items.find((i) => i.id === "a")!.skills).toEqual(["learning"]);
  });

  test(`F294 ${device}: an overlapping full read still refreshes unrelated rows and cannot land late`, async () => {
    const s = screen(phone);
    s.control.hold = true;
    const old = s.refresh();
    s.disk[1]!.title = "Outside rename";
    s.control.hold = false;
    await s.actions.archive(s.a); await settle();
    expect(s.calls.filter((c) => c[0] === "ls" && !c.includes("--cached"))).toEqual([["ls", "--all"], ["ls", "--all"]]);
    for (const land of s.held) land();
    await old; await settle();
    expect(s.state().items.map((i) => i.title)).toEqual(["Outside rename"]);
    expect(s.state().archived.map((i) => i.id)).toEqual(["a"]);
    // Once the full read has landed, a late old read must not force the next change to read both lists.
    s.calls.length = 0;
    await s.undo(); await settle();
    expect(s.calls.filter((c) => c[0] === "ls")).toEqual([["ls", "--ids", "a"]]);
  });

  test(`F294 ${device}: a failed first write rolls back without a needless read`, async () => {
    const s = screen(phone); s.control.fail = true;
    expect(await s.actions.archive(s.a)).toBe(false); await settle();
    expect(s.state().items.map((i) => i.id).sort()).toEqual(["a", "b"]);
    expect(s.state().archived).toEqual([]);
    expect(s.calls.filter((c) => c[0] === "ls")).toEqual([]);
  });
}

for (const phone of [false, true]) test(`an indexed library opens during a slow refresh, then both lists switch to current files (${phone ? "iPhone" : "Mac"})`, async () => {
  const s = screen(phone);
  s.control.hold = true;
  s.control.cache = [{ ...s.a, title: "Last time" }, { ...s.disk[1]!, archived_at: "2026-12-14" }];
  const ready = s.refresh();
  await settle();
  expect(s.state().items.map((i) => i.title)).toEqual(["Last time"]);
  expect(s.state().archived.map((i) => i.id)).toEqual(["b"]);
  for (const land of s.held) land();
  await ready;
  expect(s.state().items.map((i) => i.title)).toEqual(["A", "B"]);
  expect(s.state().archived).toEqual([]);
  s.control.hold = false;
  await s.refresh();
  expect(s.calls.filter((c) => c.includes("--cached"))).toHaveLength(1);
});

for (const phone of [false, true]) {
  const device = phone ? "iPhone" : "Mac";
  // F1889
  test(`${device}: a second launch read keeps the preview until a current list arrives`, async () => {
    const s = screen(phone);
    s.control.hold = true;
    s.control.cache = [{ ...s.a, title: "Saved" }];
    const first = s.refresh();
    const second = s.refresh();
    await settle();
    expect(s.state().items.map((i) => i.title)).toEqual(["Saved"]);
    expect(s.state().ready).toBe(false);
    for (const land of s.held) land();
    await Promise.all([first, second]);
    expect(s.state().items.map((i) => i.title)).toEqual(["A", "B"]);
    expect(s.calls.filter((c) => c.includes("--cached"))).toHaveLength(1);
  });

  test(`${device}: a preview missing the open source cannot confirm it is gone`, async () => {
    const s = screen(phone);
    s.control.hold = true;
    s.control.cache = [s.a];
    const full = s.refresh();
    await settle();
    expect(s.state().items.map((i) => i.id)).toEqual(["a"]);
    expect(s.state().ready).toBe(false);
    for (const land of s.held) land();
    await full;
    expect(s.state().items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(s.state().ready).toBe(true);
  });

  test(`${device}: a late saved list cannot replace current source rows`, async () => {
    const s = screen(phone);
    s.control.waitForCache = true;
    s.control.cache = [{ ...s.a, title: "Last time" }];
    await s.refresh();
    expect(s.held).toHaveLength(1);
    for (const land of s.held) land();
    await settle();
    expect(s.state().items.map((i) => i.title)).toEqual(["A", "B"]);
  });

  // F2133
  test(`${device}: pinning from the saved list and moving up before the pin saves keeps the move and its Undo`, async () => {
    const s = screen(phone);
    const first = "2025-01-01T00:00:00.000Z";
    s.disk[1]!.pinned_at = first;
    s.control.cache = structuredClone(s.disk);
    s.control.hold = true;
    const launch = s.refresh();
    await settle();
    const pin = s.actions.pin(s.state().items[0]!);
    const [a, b] = s.state().items;
    s.actions.movePinned(a!, [b!, a!], 0);
    await settle();
    expect(s.calls.filter((c) => c[0] === "pin")).toHaveLength(0);
    s.control.hold = false;
    s.held[1]!(); // Just the check of A. The launch read is still out.
    expect(await pin).toBe(true);
    await settle();
    s.held[0]!();
    await launch;
    await settle();
    expect(s.disk[0]!.pinned_at! < first).toBe(true);
    expect(s.state().items[0]!.pinned_at).toBe(s.disk[0]!.pinned_at);
    await s.undo();
    await settle();
    expect(s.disk[0]!.pinned_at).toBe(a!.pinned_at);
  });

  test(`${device}: two queued edits of a stale preview both protect an outside filing`, async () => {
    const s = screen(phone);
    s.control.cache = [s.a];
    s.disk[0]!.skills = ["outside"];
    s.control.hold = true;
    const launch = s.refresh();
    await settle();
    s.control.hold = false;
    const pin = s.actions.pin(s.a);
    const filing = s.actions.refile(s.a, ["learning"], [], { id: "learning", name: "Learning" } as never);
    expect(await Promise.all([pin, filing])).toEqual([false, false]);
    for (const land of s.held) land();
    await launch;
    await settle();
    expect(s.calls.filter(([cmd]) => cmd === "pin" || cmd === "edit")).toEqual([]);
    expect(s.state().items[0]!.skills).toEqual(["outside"]);
  });

  // F2134
  test(`${device}: a pin does not authorize a queued filing over a new outside edit`, async () => {
    const s = screen(phone);
    s.control.cache = [s.a];
    s.control.hold = true;
    const launch = s.refresh();
    await settle();
    const pin = s.actions.pin(s.a);
    const filing = s.actions.refile(s.a, ["learning"], [], { id: "learning", name: "Learning" } as never);
    await settle();
    // Another device files A after its pre-pin check. The pin returns that new filing too.
    s.disk[0]!.skills = ["outside"];
    s.control.hold = false;
    for (const land of s.held) land();
    await launch;
    expect(await pin).toBe(true);
    expect(await filing).toBe(false);
    await settle();
    expect(s.calls.some(([cmd]) => cmd === "edit")).toBe(false);
    expect(s.disk[0]!.skills).toEqual(["outside"]);
    expect(s.state().items[0]!.skills).toEqual(["outside"]);
  });

  // F2169
  test(`${device}: a change made from the saved list, once saved, does not refuse his next change to that row`, async () => {
    const s = screen(phone);
    s.control.cache = structuredClone(s.disk);
    s.control.hold = true;
    const launch = s.refresh();
    await settle();
    // Reads stay out (a slow launch): each change's own check of its row is let through by hand.
    const answer = async <T>(done: Promise<T>) => {
      await settle();
      s.held.at(-1)!();
      return done;
    };
    // The row on screen is the saved list's.
    expect(await answer(s.actions.refile(s.state().items[0]!, ["learning"], [], { id: "learning", name: "Learning" } as never))).toBe(true);
    await settle();
    expect(await answer(s.actions.archive(s.state().items.find((i) => i.id === "a")!))).toBe(true);
    expect(s.disk[0]).toMatchObject({ skills: ["learning"], archived_at: "2026-11-27" });
    s.control.hold = false;
    for (const land of s.held) land();
    await launch;
  });

  // F1620
  test(`${device}: filing from a saved list cannot overwrite a change made while Ore was closed`, async () => {
    const s = screen(phone);
    s.control.cache = [s.a];
    s.disk[0]!.skills = ["outside"];
    s.control.hold = true;
    const initial = s.refresh();
    await settle();
    s.control.hold = false;
    expect(await s.actions.refile(s.a, ["learning"], [], { id: "learning", name: "Learning" } as never)).toBe(false);
    await settle();
    for (const land of s.held) land();
    await initial;
    expect(s.calls.some(([cmd]) => cmd === "edit")).toBe(false);
    expect(s.disk[0]!.skills).toEqual(["outside"]);
    expect(s.state().items.find((i) => i.id === "a")?.skills).toEqual(["outside"]);
  });
}

test("a late tab request reads the preview once and cannot replace a newer list", async () => {
  const full = Promise.withResolvers<{ items: Item[]; unavailable: string[] }>();
  const saved = Promise.withResolvers<{ items: Item[]; unavailable: string[] }>();
  let requests = 0;
  const shown: string[] = [];
  const lists = sourceLists({
    ore: ((...args: string[]) => args.includes("--cached") ? (++requests, saved.promise) : full.promise) as typeof import("../src/ore").ore,
    items: rows => { if (Array.isArray(rows)) shown.push(...rows.map(r => r.title)); },
    archived() {}, error() {},
  });
  const reading = lists.refresh();
  expect(requests).toBe(0);
  lists.preview();
  lists.preview();
  full.resolve({ items: [{ title: "Current" } as Item], unavailable: [] });
  await reading;
  saved.resolve({ items: [{ title: "Earlier" } as Item], unavailable: [] });
  await settle();
  lists.preview();
  expect(requests).toBe(1);
  expect(shown).toEqual(["Current"]);
});

// F1692
test("iPhone lists ready sources before a slow inbox answers and after it fails", async () => {
  const s = screen(true);
  s.disk[1]!.title = "Already available";
  s.control.inbox = "hold";
  const slow = s.refresh();
  await settle();
  expect(s.state().items[1]?.title).toBe("Already available");
  s.control.inbox = "fail";
  s.disk[1]!.title = "New after the scan";
  await s.refresh();
  expect(s.state().items[1]?.title).toBe("New after the scan");
  for (const release of s.held) release();
  await slow;
  expect(s.state().items[1]?.title).toBe("New after the scan");
});

// F1828
test("iPhone keeps checking a retried inbox after showing the new sources", async () => {
  const s = screen(true);
  s.control.inbox = "fail";
  await s.refresh();
  await settle();
  expect(s.state().error).toBe("Inbox unavailable");
  expect(s.state().sourceError).toBeNull();

  s.control.inbox = "hold";
  s.disk[1]!.title = "Available during retry";
  let finished = false;
  const retry = s.refresh(undefined, { retry: true }).then(() => { finished = true; });
  await settle();
  expect(s.state().items[1]?.title).toBe("Available during retry");
  expect({ finished, error: s.state().error }).toEqual({ finished: false, error: "Inbox unavailable" });
  for (const release of s.held) release();
  await retry;
  expect(s.state().error).toBeNull();
});

// F1936
test("iPhone Search clears its failed title read as soon as titles recover during an inbox retry", async () => {
  const s = screen(true);
  s.control.listFailure = true;
  await s.refresh();
  expect(s.state().error).toBe("Cannot read sources");
  s.control.listFailure = false;
  s.control.inbox = "hold";
  s.disk[1]!.title = "Available during retry";
  const retry = s.refresh(undefined, { retry: true });
  await settle();
  expect(s.state().items[1]?.title).toBe("Available during retry");
  expect(s.state().error).toBeNull();
  expect(s.state().ready).toBe(true);
  for (const release of s.held) release();
  await retry;
});

// F1834
test("iPhone reports a failed source read while it finishes checking the inbox", async () => {
  const s = screen(true);
  s.control.inbox = "fail";
  await s.refresh();
  await settle();
  s.control.inbox = "hold";
  s.control.listFailure = true;
  let finished = false;
  const retry = s.refresh(undefined, { retry: true }).then(() => { finished = true; });
  await settle();
  expect(s.state().error).toBe("Cannot read sources");
  expect(s.state().sourceError).toBe("Cannot read sources");
  expect(s.state().inboxError).toBe("Inbox unavailable");
  expect(finished).toBe(false);
  for (const release of s.held) release();
  await retry;
  expect(s.state().error).toBe("Cannot read sources");
});

// F1835
test("an iPhone inbox retry follows the latest refresh without holding navigation", async () => {
  const s = screen(true);
  s.control.inbox = "fail";
  await s.refresh();
  await settle();
  s.control.inbox = "hold";
  let finished = false;
  const retry = s.refresh(undefined, { retry: true }).then(() => { finished = true; });
  await settle();
  s.disk[1]!.title = "Newer list";
  await s.refresh();
  expect(s.state().items[1]?.title).toBe("Newer list");
  expect({ finished, error: s.state().error }).toEqual({ finished: false, error: "Inbox unavailable" });
  s.held[1]!();
  await settle();
  expect({ finished, error: s.state().error }).toEqual({ finished: true, error: null });
  s.control.listFailure = true;
  s.control.inbox = "ready";
  await s.refresh();
  s.held[0]!();
  await retry;
  expect(s.state().error).toBe("Cannot read sources");
});

// Month rehearsal: "No skill" stayed in the sidebar, and the row kept no skill, until a relaunch.
test("a source the AI files after the add loses No skill by itself, and its row is then left alone", async () => {
  jest.useFakeTimers();
  try {
    const saved = { id: "a", title: "A", skills: [] as string[], status: "inbox", captured_at: new Date().toISOString(), enriched_at: undefined as string | undefined };
    const old = { ...saved, id: "old", captured_at: "2026-01-01T00:00:00Z" };
    const calls: string[] = [];
    let added = false;
    let items: Item[] = [];
    const lists = sourceLists({
      store: createStore(),
      ore: (async (...args: string[]) => {
        calls.push(args.join(" "));
        return structuredClone(args.includes("--all") ? { items: added ? [saved, old] : [old], unavailable: [] } : [saved]);
      }) as never,
      items: (v) => { items = typeof v === "function" ? v(items) : v; },
      archived: () => {}, error: () => {},
    });
    await lists.refresh();
    added = true;
    await lists.refresh();
    expect(items[0]!.skills).toEqual([]);
    saved.skills = ["math"];
    saved.enriched_at = new Date().toISOString();
    jest.advanceTimersByTime(5000);
    for (let n = 0; n < 10; n++) await Promise.resolve();
    expect(items.map((i) => i.skills)).toEqual([["math"], []]);
    jest.advanceTimersByTime(60_000);
    expect(calls).toEqual(["ls --all", "ls --all", "ls --ids a"]);
  } finally {
    jest.useRealTimers();
  }
});

test("reading a just-added source again fails quietly and is tried again, and one gone from the library is dropped", async () => {
  jest.useFakeTimers();
  try {
    const saved = { id: "a", title: "A", skills: [], status: "inbox", captured_at: new Date().toISOString() };
    const calls: string[] = [];
    const errors: (string | null)[] = [];
    let fail = false;
    let library: (typeof saved)[] = [];
    const lists = sourceLists({
      store: createStore(),
      ore: (async (...args: string[]) => {
        calls.push(args.join(" "));
        if (fail) throw new Error("still in iCloud");
        return structuredClone(args.includes("--all") ? { items: library, unavailable: [] } : library);
      }) as never,
      items: () => {}, archived: () => {}, error: (e) => void errors.push(e),
    });
    const wait = async (ms: number) => {
      jest.advanceTimersByTime(ms);
      for (let n = 0; n < 10; n++) await Promise.resolve();
    };
    await lists.refresh();
    library = [saved];
    await lists.refresh();
    calls.shift();
    // Another source read again meanwhile (a rename, an archive) never puts it off.
    await wait(3000);
    await lists.refresh(["b"]);
    await wait(2000);
    expect(calls).toEqual(["ls --all", "ls --ids b", "ls --ids a"]);
    calls.length = 1;
    fail = true;
    await wait(5000);
    expect({ calls: calls.length, shown: errors.filter(Boolean) }).toEqual({ calls: 2, shown: [] });
    fail = false;
    library = [];
    await wait(5000);
    expect(calls.length).toBe(3);
    await wait(60_000);
    expect(calls.length).toBe(3);
  } finally {
    jest.useRealTimers();
  }
});

test("a just-added source's late answer never replaces rows read after it was asked", async () => {
  jest.useFakeTimers();
  try {
    const row = (title: string, skills: string[], enriched_at?: string) => ({ id: "a", title, skills, status: "inbox", captured_at: new Date().toISOString(), enriched_at });
    let library = row("Old", []);
    let hold: ((v: unknown) => void) | undefined;
    let items: Item[] = [];
    let polled = false;
    let first = true;
    const lists = sourceLists({
      store: createStore(),
      ore: (async (...args: string[]) => {
        if (args.includes("--all")) return { items: first ? [] : [library], unavailable: [] };
        polled = true;
        return new Promise((ok) => { hold = ok; });
      }) as never,
      items: (v) => { items = typeof v === "function" ? v(items) : v; },
      archived: () => {}, error: () => {},
    });
    const land = async () => { for (let n = 0; n < 10; n++) await Promise.resolve(); };
    await lists.refresh();
    first = false;
    await lists.refresh();
    jest.advanceTimersByTime(5000);
    await land();
    expect(polled).toBe(true);
    library = row("Renamed on the iPhone", ["math"], new Date().toISOString());
    await lists.refresh();
    hold!([row("Old", [])]);
    await land();
    expect(items.map((i) => [i.title, i.skills])).toEqual([["Renamed on the iPhone", ["math"]]]);
  } finally {
    jest.useRealTimers();
  }
});
