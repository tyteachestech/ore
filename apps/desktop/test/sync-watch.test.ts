import { expect, test } from "bun:test";

// The Mac's sync loop with the folder watch (src/sync.ts): with Ore Sync on, the watch starts once; a change the watch
// hears while a sync runs gets one more sync after it, never a second at once; turned off, the watch is stopped.
// Run in its own process, so the mocks never reach another test.
test("a change heard mid-sync syncs again after; switching libraries restarts the watch and off stops it", async () => {
  const script = `
    import { mock } from "bun:test";
    const calls = [];
    let on = true;
    let release;
    let heard;
    mock.module("@tauri-apps/api/event", () => ({ listen: async (name, f) => { if (name === "ore-sync-watch") heard = f; return () => {}; } }));
    mock.module("./src/ore.ts", () => ({
      ore: async (...a) => {
        if (a[1] === "status") return { on, signedIn: true };
        calls.push("sync");
        await new Promise((r) => (release = r));
        return { changed: 0, conflicts: [] };
      },
      oreJob: (job, _in, ...a) => (calls.push(job + ":" + a.join(" ")), new Promise(() => {})),
      cancelOre: async (job) => calls.push("cancel:" + job),
    }));
    const { keepInSync } = await import("./src/sync.ts");
    const tick = () => new Promise((r) => setTimeout(r, 5));
    const stop = keepInSync(() => {}, () => {});
    dispatchEvent(new Event("focus"));
    await tick();
    heard(); heard();
    await tick();
    const during = [...calls];
    release(); await tick();
    const after = [...calls];
    release(); await tick();
    dispatchEvent(new Event("ore:sync-folder"));
    await tick();
    const switched = [...calls];
    release(); await tick();
    on = false;
    dispatchEvent(new Event("focus"));
    await tick();
    stop();
    console.log(JSON.stringify({ during, after, switched, end: calls }));
    process.exit(0);
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect(err).toBe("");
  expect(code).toBe(0);
  const r = JSON.parse(out);
  expect(r.during).toEqual(["sync-watch-1:sync watch", "sync"]);
  expect(r.after).toEqual(["sync-watch-1:sync watch", "sync", "sync"]);
  expect(r.switched).toEqual([...r.after, "cancel:sync-watch-1", "sync-watch-2:sync watch", "sync"]);
  expect(r.end).toEqual([...r.switched, "cancel:sync-watch-2"]);
});

test("a watch that fails at once isn't started again at every sync", async () => {
  const script = `
    import { mock } from "bun:test";
    const calls = [];
    mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
    mock.module("./src/ore.ts", () => ({
      ore: async (...a) => (a[1] === "status" ? { on: true, signedIn: true } : (calls.push("sync"), { changed: 0, conflicts: [] })),
      oreJob: async (job) => { calls.push(job); throw new Error("unknown subcommand"); },
      cancelOre: async (job) => calls.push("cancel:" + job),
    }));
    const { keepInSync } = await import("./src/sync.ts");
    const tick = () => new Promise((r) => setTimeout(r, 5));
    const stop = keepInSync(() => {}, () => {});
    for (let i = 0; i < 3; i++) { dispatchEvent(new Event("focus")); await tick(); }
    stop();
    console.log(JSON.stringify(calls));
    process.exit(0);
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect(err).toBe("");
  expect(code).toBe(0);
  expect(JSON.parse(out)).toEqual(["sync-watch-1", "sync", "sync", "sync"]);
});

test("Sync now pressed during a sync gets a fresh pass and says it is done once; a loop started again names a new watch", async () => {
  const script = `
    import { mock } from "bun:test";
    globalThis.window = globalThis;
    const calls = [];
    let release;
    let checked = 0;
    addEventListener("ore:sync-checked", () => checked++);
    mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
    mock.module("./src/ore.ts", () => ({
      ore: async (...a) => {
        if (a[1] === "status") return { on: true, signedIn: true };
        calls.push(a.join(" "));
        await new Promise((r) => (release = r));
        return { changed: 0, conflicts: [] };
      },
      oreJob: (job) => (calls.push(job), new Promise(() => {})),
      cancelOre: async (job) => calls.push("cancel:" + job),
    }));
    const { keepInSync } = await import("./src/sync.ts");
    const tick = () => new Promise((r) => setTimeout(r, 5));
    const stop = keepInSync(() => {}, () => {});
    dispatchEvent(new Event("focus"));
    await tick();
    dispatchEvent(new CustomEvent("ore:sync-request", { detail: { folders: ["cards", "items"] } }));
    dispatchEvent(new Event("ore:sync-request"));
    await tick();
    const during = { calls: [...calls], checked };
    release(); await tick();
    const fresh = { calls: [...calls], checked };
    release(); await tick();
    const done = { calls: [...calls], checked };
    stop();
    const stop2 = keepInSync(() => {}, () => {});
    dispatchEvent(new Event("focus"));
    await tick();
    stop2();
    console.log(JSON.stringify({ during, fresh, done, end: calls }));
    process.exit(0);
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect(err).toBe("");
  expect(code).toBe(0);
  const r = JSON.parse(out);
  // The folders he said he emptied go with that one, and with no sync after it.
  // The sync already running may have missed his change: the press waits for one that began after it.
  expect(r.during).toEqual({ calls: ["sync-watch-1", "sync"], checked: 0 });
  expect(r.fresh).toEqual({ calls: ["sync-watch-1", "sync", "sync --emptied cards,items"], checked: 0 });
  expect(r.done).toEqual({ calls: ["sync-watch-1", "sync", "sync --emptied cards,items"], checked: 1 });
  // The old loop's watch is stopped by its own name, which the new loop's never shares (F1300).
  expect(r.end.slice(3)).toEqual(["cancel:sync-watch-1", "sync-watch-2", "sync", "cancel:sync-watch-2"]);
});

test("a late sign-in failure from the last account cannot undo a new sign-in (F1304)", async () => {
  const script = `
    import { mock } from "bun:test";
    let reject;
    const delayed = new Promise((_, fail) => { reject = fail; });
    mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
    mock.module("./src/ore.ts", () => ({
      ore: async (...args) => args[1] === "status" ? {on:true, signedIn:true} : delayed,
      oreJob: () => new Promise(() => {}), cancelOre: async () => {},
    }));
    const { keepInSync } = await import("./src/sync.ts");
    const { signedInToSync, syncProblem } = await import("./src/sync-said.ts");
    const said = [];
    const stop = keepInSync(() => {}, text => said.push(text));
    dispatchEvent(new Event("focus"));
    await Bun.sleep(5);
    signedInToSync();
    reject(new Error("Sign in to Ore Cloud first."));
    await Bun.sleep(5);
    stop();
    console.log(JSON.stringify({said, problem:syncProblem()}));
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect({err, code}).toEqual({err: "", code: 0});
  expect(JSON.parse(out)).toEqual({said: [], problem: ""});
});

test("a sync that is refused before it starts is said once, never taken for Ore Sync being off (F2479)", async () => {
  const script = `
    import { mock } from "bun:test";
    const said = [];
    let refusal = "ore CLI not found";
    mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
    mock.module("./src/ore.ts", () => ({
      ore: async (...a) => { if (a[1] === "status") throw new Error(refusal); return { changed: 0, conflicts: [] }; },
      oreJob: () => new Promise(() => {}),
      cancelOre: async () => {},
    }));
    const { keepInSync } = await import("./src/sync.ts");
    const { syncProblem } = await import("./src/sync-said.ts");
    const stop = keepInSync(() => {}, (text, kind) => said.push([kind, text]));
    const again = async () => { for (let i = 0; i < 3; i++) { dispatchEvent(new Event("focus")); await new Promise((r) => setTimeout(r, 5)); } };
    // Any other failure says nothing of whether sync is on, so it is no failed sync.
    await again();
    const quiet = said.length === 0;
    refusal = "Ore can’t find the verified local library.";
    await again();
    stop();
    console.log(JSON.stringify({ quiet, said, problem: syncProblem() }));
    process.exit(0);
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect(err).toBe("");
  expect(code).toBe(0);
  expect(JSON.parse(out)).toEqual({
    quiet: true,
    said: [["error", "Ore Sync couldn’t sync: Ore can’t find the verified local library."]],
    problem: "Ore can’t find the verified local library.",
  });
});
