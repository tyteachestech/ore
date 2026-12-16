import { expect, setSystemTime, test } from "bun:test";
import { phoneOpening } from "../src/phone/opening";

const local = { root: "/private/local", local: true, syncing: false };

test("the phone checks the chosen folder while the screen loads and lists it once after Share finishes", async () => {
  const calls: string[] = [];
  const share = Promise.withResolvers<number>();
  const listed = Promise.withResolvers<void>();
  const listing = Promise.withResolvers<{ files: never[]; waiting: never[] }>();
  const phone = phoneOpening(async <T>(cmd: string, args: unknown) => {
    calls.push(cmd);
    if (cmd === "library_dir") return local as T;
    if (cmd === "share_inbox") return await share.promise as T;
    expect(args).toEqual({ root: local.root, local: true });
    listed.resolve();
    return await listing.promise as T;
  });
  await phone.prepare();
  expect(calls).toEqual(["library_dir", "share_inbox"]);
  share.resolve(1);
  await listed.promise;
  expect(calls).toEqual(["library_dir", "share_inbox", "library_scan"]);
  const folder = await phone.directory();
  expect(await phone.directory()).toBe(folder);
  listing.resolve({ files: [], waiting: [] });
  expect(await folder!.firstScan()).toEqual({ files: [], waiting: [], startedAt: expect.any(Number) });
  expect(calls).toEqual(["library_dir", "share_inbox", "library_scan"]);
});

test("an uncertain library leaves shares untouched and a failed choice can be corrected", async () => {
  const calls: string[] = [];
  const phone = phoneOpening(async <T>(cmd: string, args: Record<string, unknown>) => {
    calls.push(cmd);
    if (cmd === "library_dir") {
      if (args.choice === false) throw new Error("No iCloud copy");
      return (args.choice === true ? local : null) as T;
    }
    return (cmd === "library_scan" ? { files: [], waiting: [] } : 0) as T;
  });
  await phone.prepare();
  expect(await phone.directory()).toBeNull();
  await expect(phone.directory(false)).rejects.toThrow("No iCloud copy");
  expect(calls).toEqual(["library_dir", "library_dir"]);
  const folder = await phone.directory(true);
  expect(folder?.root).toBe(local.root);
  await folder!.firstScan();
  expect(calls.slice(2)).toEqual(["library_dir", "share_inbox", "library_scan"]);
});

test("an early listing failure reaches the first command and a later mount reads the folder again", async () => {
  let lists = 0;
  const phone = phoneOpening(async <T>(cmd: string) => {
    if (cmd === "library_dir") return local as T;
    if (cmd === "share_inbox") return 0 as T;
    if (++lists === 1) throw new Error("Folder locked");
    return { files: [], waiting: [] } as T;
  });
  await phone.prepare();
  const folder = await phone.directory();
  await expect(folder!.firstScan()).rejects.toThrow("Folder locked");
  expect(lists).toBe(1);
  expect(await (await phone.directory())!.firstScan()).toEqual({ files: [], waiting: [], startedAt: expect.any(Number) });
  expect(lists).toBe(2);
});

// F-new-phone-old-first-scan
test("after suspension during launch the first phone command sees files added since the early scan", async () => {
  const early = Promise.withResolvers<void>();
  let files = ["one.md"];
  const phone = phoneOpening(async <T>(cmd: string) => {
    if (cmd === "library_dir") return local as T;
    if (cmd === "share_inbox") return 0 as T;
    early.resolve();
    return { waiting: [], files: files.map((f) => [f, 100, f]) } as T;
  });
  try {
    setSystemTime(new Date("2026-11-01T15:20:00Z"));
    await phone.prepare();
    await early.promise;
    files = [...files, "after.md"];
    setSystemTime(new Date("2026-11-01T15:21:00Z"));
    const scan = await (await phone.directory())!.firstScan();
    expect(scan.files.map(([f]) => f)).toEqual(files);
  } finally {
    setSystemTime();
  }
});
