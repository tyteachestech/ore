import { expect, test } from "bun:test";

// The harness exits after a run. Only the child sees fake browsers and shortened timers.
// E2E_URL keeps the seed, servers and real app out of this check (F-new-mac-browser-stall).
function runWith(fault: string) {
  const result = Bun.spawnSync([process.execPath, "-e", `
    import { mock } from "bun:test";
    const fault = process.env.FAULT;
    const stuck = () => new Promise(() => {});
    const fake = name => ({ launch: async () => ({
      browserType: () => ({ name: () => name }),
      isConnected: () => fault !== "closed" && !(fault === "disconnect" && name === "chromium"),
      async newPage() {
        console.log("attempt", name);
        if (fault === "closed") throw new Error("newPage: Target page, context or browser has been closed");
        if (fault === "newPage") return stuck();
        let scripts = 0;
        return {
          async addInitScript() { if (fault === "setup" && ++scripts === 2) return stuck(); },
          setDefaultTimeout() {}, on() {},
          async goto() { throw new Error("ordinary navigation failure"); },
        };
      },
      async close() { console.log("closing", name); if (fault === "newPage") return stuck(); },
    }) });
    mock.module("playwright", () => ({ chromium: fake("chromium"), webkit: fake("webkit"), devices: {} }));
    const { run, from, journey } = await import("./e2e/harness");
    const later = setTimeout;
    later(() => process.exit(92), 1000);
    globalThis.setTimeout = (fn, ms, ...args) => later(fn, Math.min(ms, 20), ...args);
    from("notes");
    for (const name of ["first", "second"]) journey(name, async () => {}, "webkit");
    await run();
  `], {
    cwd: `${import.meta.dir}/..`,
    env: { E2E_URL: "http://127.0.0.1:9/", ORE_E2E_FILE: "notes", FAULT: fault },
    stdout: "pipe", stderr: "pipe", timeout: 4000,
  });
  const log = result.stdout.toString() + result.stderr.toString();
  expect(result.exitCode, log).toBe(1);
  return log;
}

for (const fault of ["newPage", "setup", "closed"]) test(`a browser failure during ${fault} stops at the first affected journey`, () => {
  const log = runWith(fault);
  expect(log).toContain("FAIL  first");
  expect(log).toContain(fault === "closed" ? "has been closed" : fault);
  expect(log).toContain("notes: webkit");
  if (fault !== "closed") expect(log).toContain("no response within 30 s");
  if (fault === "newPage") expect(log).toContain("Browser cleanup: Error: no response within 5 s");
  expect(log).toContain("closing webkit");
  expect(log).toContain("closing chromium");
  expect(log.match(/attempt webkit/g)).toHaveLength(1);
  expect(log).not.toContain("FAIL  second");
});

test("a lost process is identified even when the other browser reported the error", () => {
  const log = runWith("disconnect");
  expect(log).toContain("chromium disconnected");
  expect(log).toContain("ordinary navigation failure");
  expect(log).not.toContain("FAIL  second");
});

test("an ordinary navigation failure still runs and reports the next journey", () => {
  const log = runWith("navigation");
  expect(log.match(/ordinary navigation failure/g)).toHaveLength(2);
  expect(log).toContain("FAIL  second");
});
