// `ore` on iPhone (phase 0 feel test): there is no CLI process to run, so the same command code
// runs inside the app. The screens call `ore(...args)` exactly as on the Mac (D30); only this
// module differs. node:fs, node:path, node:os, node:util and bun:sqlite are swapped for the phone
// versions in vite.config.ts.
import type { Answer } from "../../../../packages/core/src/sync/client";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { parseArgs } from "@pkgjs/parseargs";
import * as YAML from "yaml";
import { parseHeader } from "./headers";
import * as Mdast from "mdast-util-from-markdown";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { deliverPendingShares, libraryDir, setLibraryRoot } from "./tauri-core";
import { syncProblem } from "../sync-said";
import { forgetPush, registerPush, syncNow } from "./sync";
import { existsSync, folderKey, fresh, landed, load, mkdirSync, mount, mountDisk, mountingDisk, openingFeed, openingSkills, openingSource, readdirSync, readFileSync, rescan, rmSync, saved, writeFileSync, wrote } from "./fs";
import { paths } from "../../../../packages/core/src/library";
import { openStore, stored } from "./device-store";
import { ready, restoreIndex, snapshotIndex } from "./sqlite";
import { iterableStreams } from "./streams";
import { sendList } from "./share-skills";
import { setFilling } from "../Filling";
import { callsAi } from "../ai-commands";

// Before any import runs: iOS 26 can't iterate a stream with `for await`, and pdf.js reads a PDF's text that way.
iterableStreams();

export const ROOT = "/lib";

let stdin = "";
const g = globalThis as unknown as Record<string, unknown>;
// What the core and CLI read from Bun and Node besides the modules above.
g.process = {
  env: { ...(g.process as { env?: object } | undefined)?.env, ORE_LIBRARY: ROOT, ORE_NO_ENRICH: "1", ORE_NO_TOOLS: "1", ORE_DEVICE: "iphone", ORE_SEARCH_LATER: "1" },
  platform: "ios",
  pid: 1,
  cwd: () => ROOT,
  kill: () => {
    throw new Error("no processes on iPhone");
  },
};
g.require = (m: string) => {
  if (m === "yaml") return YAML;
  if (m === "mdast-util-from-markdown") return Mdast;
  throw new Error(`require(${m}) on iPhone`);
};
g.Bun = {
  YAML: { parse: parseHeader },
  sleep: (ms: number) => new Promise((r) => setTimeout(r, ms)),
  hash: (s: string) => {
    let h = 5381n;
    for (let i = 0; i < s.length; i++) h = (h * 33n + BigInt(s.charCodeAt(i))) & 0xffffffffffffn;
    return h;
  },
  CryptoHasher: class {
    private parts: string[] = [];
    update(s: string) {
      this.parts.push(s);
      return this;
    }
    digest() {
      return bytesToHex(sha256(new TextEncoder().encode(this.parts.join(""))));
    }
  },
  // AI runs through Claude Code or Codex on the Mac (D7): neither exists on the phone.
  which: () => null,
  stdin: { stream: () => new Response(stdin).body },
  spawn: () => {
    throw new Error("AI runs on your Mac for now");
  },
  spawnSync: () => ({ exitCode: 1, stdout: new Uint8Array(), stderr: new Uint8Array() }),
};

/** Other sites go through the shell's native fetch (apps/phone/src-tauri/src/lib.rs `http_fetch`): a web view
 *  can't read them (CORS, and the CSP's connect-src). Same-origin and data/blob URLs stay with the web view. */
if (isTauri()) {
  const own = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!/^https?:/i.test(url) || new URL(url).origin === location.origin) return own(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    // The shell's fetch only reads: nothing the importers do sends a body.
    if (init?.body != null || (method !== "GET" && method !== "HEAD")) throw new TypeError(`fetch failed: the iPhone app only reads other sites (${method} ${url})`);
    const headers = [...new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).entries()];
    // Raw bytes, never base64 text (an hour's podcast as text cost eleven times its size): four bytes of
    // length, that much JSON, then the body.
    const got = new Uint8Array(
      await invoke<ArrayBuffer>("http_fetch", { url, method, headers }).catch((e) => {
        throw new TypeError(`fetch failed: ${e}`);
      }),
    );
    const head = 4 + new DataView(got.buffer, got.byteOffset).getUint32(0);
    const r = JSON.parse(new TextDecoder().decode(got.subarray(4, head))) as { status: number; url: string; headers: [string, string][] };
    const bytes = got.subarray(head);
    // A status the web's Response can't hold (LinkedIn's 999) is a refusal: 520, so the importer says so itself.
    const status = r.status >= 200 && r.status <= 599 ? r.status : 520;
    const res = new Response([204, 205, 304].includes(status) ? null : bytes, { status, headers: r.headers });
    Object.defineProperty(res, "url", { value: r.url });
    Object.defineProperty(res, "redirected", { value: r.url !== url });
    return res;
  }) as typeof fetch;
}

/** The share card files a link under a skill with one tap: it shows these, in the sidebar's order. */
export const shareSkills = (skills: { id: string; name: string; icon?: string; color?: string }[]) =>
  void (isTauri() && sendList(skills, (list) => invoke("share_skills", { json: JSON.stringify(list) })).catch(() => false));

/** The inbox item the share card's Open asked to see (lib.rs `share_open`), once. */
export const shareOpen = () => (isTauri() ? invoke<string | null>("share_open").catch(() => null) : Promise.resolve(null));

/** Speech to a timed transcript in the shell (lib.rs `transcribe`): the audio goes over as raw bytes, its
 *  WebVTT comes back, or why not in the phone's own words. It works only while Ore is on screen. */
const hear = (data: Uint8Array, ext: string, progress?: (done: number, label?: string) => void, language?: string) => {
  progress?.(0);
  const min = (s: number) => Math.max(1, Math.round(s / 60));
  heard = (done, of) => progress?.(Math.min(1, done / of), `Transcribing ${min(done)} of ${min(of)} min`);
  return invoke<string>("transcribe", data, { headers: { "x-ext": ext, ...(language ? { "x-language": language } : {}) } })
    .catch((e) => {
      throw new Error(String(e));
    })
    .finally(() => (heard = null));
};
/** The shell says how far a long wait is (lib.rs `progress`): seconds of audio heard, bytes of a download. */
let heard: ((done: number, of: number) => void) | null = null;
let downloaded: ((url: string, got: number, of: number) => void) | null = null;

let booted: Promise<typeof import("ore-commands")> | null = null;
/** Ore Sync is on: the library is the app's own folder, filled from Ore Cloud. */
let syncing = false;
/** The first sync into an empty folder: commands wait for it, rather than finding no library. */
let arriving: Promise<unknown> | null = null;
// Offer the last index while the native folder is loading. A blocked store, lost copy or
// quota failure never holds up a command. Only the files decide the queue and its counts.
let rememberIndex: (() => void) | undefined;
function offerIndex(owner: string, sql: Promise<void>) {
  const path = paths.index({ root: ROOT });
  const store = openStore("ore-phone-index");
  const image = store.then((db) => stored(db, "last"));
  // sql.js exports synchronously. Do that once after Today has painted, between commands.
  rememberIndex = () => setTimeout(() => {
    void store.then(async (db) => {
      const copy = await snapshotIndex(path, owner);
      if (copy) db.transaction("files", "readwrite").objectStore("files").put(copy, "last");
    }).catch(() => {});
  }, 1000);
  return Promise.all([sql, image]).then(([, copy]) => restoreIndex(path, owner, copy)).catch(() => false);
}

// The app reloads to change folders. The file mount and React can start in
// parallel with SQLite. Only the optional preview waits for the saved copy.
function openIndex(owner: string) {
  const sql = ready(wasmUrl);
  const restored = offerIndex(owner, sql);
  const commands = Promise.all([import("ore-commands"), sql]).then(([table]) => table);
  return { owner, commands, restored };
}

let prepared: ReturnType<typeof openIndex> | undefined;
export function prepareIndex(folder: NonNullable<Awaited<ReturnType<typeof libraryDir>>>) {
  if (!folder.root) throw new Error("The library folder is unavailable.");
  const owner = folderKey(folder.root, folder);
  const entry = prepared ??= openIndex(owner);
  if (entry.owner !== owner) throw new Error("Reopen Ore to use the new folder.");
  void entry.commands.catch(() => {
    if (entry === prepared) prepared = undefined;
  });
  return entry;
}

/** Loads this phone's chosen folder (a snapshot in a browser) and SQLite, then the command table. */
function boot() {
  booted ??= (async () => {
    if (isTauri()) {
      const folder = await libraryDir();
      if (!folder) throw new Error("Ore couldn’t open its folder on this iPhone. Unlock it and restart Ore.");
      const { root } = folder;
      syncing = folder.syncing;
      if (!root) throw new Error("Ore couldn’t open its folder on this iPhone. Unlock it and restart Ore.");
      // Images in an article opened during launch already need the real folder.
      setLibraryRoot(ROOT, root);
      const [commands] = await Promise.all([prepareIndex(folder).commands, mountDisk(ROOT, root, invoke, folder, folder.firstScan())]);
      if (syncing && !existsSync(`${ROOT}/skills.yaml`)) arriving = syncNow(ROOT, exclusive).finally(() => (arriving = null));
      if (syncing) keepSyncing();
      else void forgetPush();
      // Podcasts and audio are heard here when this iPhone can (D227): the shell runs Apple's on-device speech.
      if (await invoke<boolean>("can_transcribe").catch(() => false)) await commands.setTranscriber(hear);
      const { listen } = await import("@tauri-apps/api/event");
      void listen<[number, number]>("hear-progress", (e) => heard?.(...e.payload));
      void listen<[string, number, number]>("download-progress", (e) => downloaded?.(...e.payload));
      return commands;
    } else {
      const text = await (await fetch(new URL("library.json", document.baseURI))).text();
      const snap = JSON.parse(text) as Record<string, string | null>;
      await mount(Object.fromEntries(Object.entries(snap).map(([p, t]) => [`${ROOT}/${p}`, t])), bytesToHex(sha256(new TextEncoder().encode(text))));
      await ready(wasmUrl);
    }
    return await import("ore-commands");
  })();
  // A failed start (a locked iPhone) tries again on the next command.
  booted.catch(() => (booted = null));
  return booted;
}

/** The regular skills command also marks old folders. During launch read only
 *  the selected folder's skill file and leave that work to the regular command. */
export async function previewSkills() {
  if (!isTauri()) return;
  void boot();
  const [, { loadSkills }] = await Promise.all([libraryDir(), import("../../../../packages/core/src/skills")]);
  if (await openingSkills()) return loadSkills({ root: ROOT }).skills;
}

/** The folder's changes read in before a write (fs.ts `fresh`); when something came, the screens are told
 *  (PhoneApp reads again), as after the 30 s scan. */
export const FOLDER_CHANGED = "ore:folder-changed";
const freshen = () => fresh().then((came) => void (came && dispatchEvent(new Event(FOLDER_CHANGED))), () => {});

let turn: Promise<unknown> = Promise.resolve();
/** One at a time: a command never runs while another, or a read of the Mac's changes, is halfway through. */
function exclusive<T>(f: () => Promise<T>): Promise<T> {
  const r = turn.then(f, f);
  turn = r.catch(() => {});
  return r;
}

/** What came in with a part owed (an episode in at once, D227) is downloaded and heard here, outside any
 *  command so the app stays his meanwhile; only its writing takes a turn. One pass at a time; `landed`
 *  after each source filled. The screens read how far it is from Filling.tsx. */
let filling = false;
let fillAgain = false;
export async function fill(landed: () => void): Promise<void> {
  if (filling) return void (fillAgain = true);
  filling = true;
  let on: string | null = null;
  try {
    const lib = await boot();
    // The journeys' stand-in for the iPhone's speech: `window.__ORE_HEAR = { vtt, hold }`, heard once `hold` is off.
    const stand = import.meta.env.DEV && (globalThis as { __ORE_HEAR?: { vtt: string; hold?: boolean } }).__ORE_HEAR;
    if (stand)
      await lib.setTranscriber(async (_data, _ext, progress) => {
        progress?.(0);
        while (stand.hold) await new Promise((r) => setTimeout(r, 50));
        return stand.vtt;
      });
    await lib.fillOwedHere({
      onProgress: (id, done, label) => {
        if (on && on !== id) landed();
        on = id;
        setFilling({ id, done, label });
        // The shell's download arrives whole: while one is named, its own count says how far it is.
        const mb = (n: number) => Math.max(1, Math.round(n / 1e6));
        // One download is followed, the first to report (the audio: a megabyte or more); a compressed body can
        // pass its stated size, so the count stops at it.
        let from: string | null = null;
        downloaded =
          label === "Downloading"
            ? (url, got, of) => url === (from ??= url) && setFilling({ id, done: Math.min(1, got / of), label: `Downloading ${mb(Math.min(got, of))} of ${mb(of)} MB` })
            : null;
      },
      // Its writes land minutes after its reads (a download, then hearing it): the Mac's changes first, as for a command.
      turn: (f) => exclusive(async () => (await freshen(), f())),
    });
  } catch {
    // One that failed keeps its reason on the source itself (core `fillOwed`).
  } finally {
    setFilling(null);
    downloaded = null;
    filling = false;
    if (on) landed();
    if (fillAgain) (fillAgain = false), void fill(landed);
  }
}

/** Try again. Check the local files even when a sync request is still out. */
export const rereadLocal = async () => {
  // During launch the Reader asks again for just the selected files. A
  // second scan would queue its retry behind unrelated downloads.
  if (!booted || !isTauri() || mountingDisk()) return;
  await booted;
  await exclusive(() => rescan({ retryFailed: true }));
};

/** Reads in what changed on the Mac (through Ore Sync) since; true if anything did. */
export const pull = () =>
  booted
    ? booted
        .then(async () => {
          const came = isTauri() ? await deliverPendingShares() : 0;
          // The app can import this file while offline. Waiting for a pull first can hold the
          // share behind a suspended request for minutes. The import below asks for its own sync.
          if (came > 0) {
            await exclusive(rescan);
            return true;
          }
          const synced = syncing ? await syncNow(ROOT, exclusive) : null;
          return (await exclusive(rescan)) || !!synced?.changed;
        })
        .catch(() => false)
    : Promise.resolve(false);

/** With Ore Sync on: once at launch (the screens read again when something came), and as the app leaves, so what he
 *  did here reaches the Mac. While it shows, PhoneApp's look every 30 s (`pull`) syncs too. */
const sync = (manual = false, emptied?: Answer) => syncNow(ROOT, exclusive, manual, emptied).then((r) => (r?.changed && dispatchEvent(new Event(FOLDER_CHANGED)), r));
function keepSyncing() {
  const run = () => void sync();
  addEventListener("ore:sync-request", (e) => void sync(true, (e as CustomEvent<Answer | null>).detail ?? undefined)
    .catch((e) => dispatchEvent(new CustomEvent("ore:sync-said", { detail: { text: e instanceof Error ? e.message : String(e), kind: "error" } })))
    .finally(() => dispatchEvent(new Event("ore:sync-checked"))));
  addEventListener("visibilitychange", () => document.hidden && run());
  // Woken by Ore Sync's silent push while closed (Push.swift): pulls, and answers whether anything came.
  (window as { __oreWoken?: () => Promise<boolean> }).__oreWoken = () => sync().then((r) => !!r?.changed);
  // The first sync waits a moment for this phone's push id, so what it sends never wakes this same phone.
  void Promise.race([registerPush(), new Promise((r) => setTimeout(r, 3000))]).then(run);
}

/** A file the share sheet saved to the inbox is listed, not loaded (fs.ts): this phone's own come in as bytes
 *  before an import reads them. Another device's is left for that device, or the Mac. */
async function loadShared() {
  const dir = `${ROOT}/inbox`;
  if (!existsSync(dir)) return;
  for (const n of readdirSync(dir)) {
    if (!n.endsWith(".file.json")) continue;
    try {
      const q = JSON.parse(readFileSync(`${dir}/${n}`, "utf8")) as { file?: unknown; device?: unknown };
      if (q.device === "iphone" && typeof q.file === "string" && !q.file.split("/").some((part) => !part || part === "." || part === "..")) await load(`${dir}/${q.file}`);
    } catch {}
  }
}

/** `ore <args> --json` in-process: the command's JSON output, or its one-line error. */
export async function run<T>(args: string[], input: string | null): Promise<T> {
  // window.__ORE_PENDING, as the Mac's mock counts it (scripts/mock/tauri.js): the commands not yet answered and
  // saved, so a journey can wait for a write before it reloads the page (F477).
  const w = globalThis as { __ORE_PENDING?: number };
  w.__ORE_PENDING = (w.__ORE_PENDING ?? 0) + 1;
  const mark = wrote();
  try {
    // Only the preview can run before any files arrive. Never open an
    // empty database here, which would prevent a late saved index from landing.
    if (args.length === 3 && args[0] === "ls" && args.includes("--cached") && args.includes("--all")) {
      const folder = isTauri() && await libraryDir();
      if (!folder || !folder.root) return null as T;
      const preview = prepareIndex(folder);
      if (!await preview.restored) return null as T;
      const { commands } = await preview.commands;
      const out = await commands.ls!.run([], { all: true, cached: true, json: true });
      return answer<T>(out.data);
    }
    const opened = boot();
    // A Feed preview needs the verified catalog, the downloaded posts and the
    // marks. A refresh or change to a post still waits for the whole library.
    if (args.length === 2 && args[0] === "feed" && args[1] === "--cached"
      && prepared && await prepared.restored && await openingFeed()) {
      await saved();
      const { previewFeed } = await import("./feed-preview");
      return answer<T>(await previewFeed({ root: ROOT }));
    }
    // Even stamping a source as opened waits for the whole library.
    const table = prepared?.commands;
    if (table && args.length === 3 && args[0] === "show" && args[2] === "--annotations" && await openingSource(args[1]!)) {
      const lib = await table;
      return await exclusive(() => command<T>(lib, args, input));
    }
    const lib = await opened;
    if (arriving) await arriving;
    if (args[0] === "feed") await saved();
    const importing = args[0] === "inbox" && args.includes("--import");
    if (importing) await loadShared();
    // The Mac's changes first: a command writes whole files, and one run on an older copy saved over them.
    // A site still answering Add's preview must not hold up opening a saved source.
    const out = addPreview(args) || (importing && args.includes("--owe")) || feedCheck(args)
      ? await command<T>(lib, args, input)
      : await exclusive(async () => {
          // Excerpts read the same in-memory files as the list. Wait for any write in progress,
          // but leave the next scan due for a full search or write instead of scanning per preview.
          if (args[0] !== "excerpt" && !(args[0] === "feed" && args[1] === "--cached")) await freshen();
          return command<T>(lib, args, input);
        });
    // A pull might already have listed files. Follow it with the newly imported source (or
    // its still-waiting inbox item) while the app is open, without holding up the reader.
    if (importing && syncing) void sync(true).catch(() => {});
    if (args[0] === "today" && rememberIndex) {
      rememberIndex();
      rememberIndex = undefined;
    }
    return out;
  } finally {
    // Delay the answer, even a refusal, outside the exclusive write (a user can leave before it lands).
    // By some ms, or until a promise a test holds is kept.
    const slow = import.meta.env.DEV && (globalThis as { __ORE_SLOW?: Record<string, number | Promise<void>> }).__ORE_SLOW?.[args[0]!];
    if (slow) await (typeof slow === "number" ? new Promise((ok) => setTimeout(ok, slow)) : slow);
    // What this command wrote is in the folder before it answers, a refusal too (fs.ts `landed`).
    await landed(mark);
    void saved().finally(() => w.__ORE_PENDING!--);
  }
}

const feedCheck = (args: string[]) => args[0] === "feed" && args.includes("--refresh") && args.slice(1).every((a) => a === "--refresh" || a === "--json");
const addPreview = (args: string[]) => args[0] === "peek" || (args[0] === "feed" && args[1] === "find");

async function command<T>({ commands, errorLine, importOnPhone, refreshOnPhone }: typeof import("ore-commands"), args: string[], input: string | null): Promise<T> {
  const [name, ...rest] = args;
  // The journeys' failure path, as on the Mac's mock (scripts/mock/tauri.js): `window.__ORE_FAIL = { notes: "why" }`.
  const fail = import.meta.env.DEV && (globalThis as { __ORE_FAIL?: Record<string, string> }).__ORE_FAIL?.[name ?? ""];
  if (fail) throw new Error(fail);
  // Before the library has come down, say so, never "run ore init" (the Mac's library is the one).
  if (isTauri() && !existsSync(`${ROOT}/skills.yaml`))
    throw new Error(syncing ? syncProblem() || "Your library hasn’t come from Ore Cloud yet. It comes the next time this iPhone is online, once your Mac has synced." : "The library on this iPhone is incomplete. Turn on Ore Sync in Settings to finish bringing it in.");
  const cmd = commands[name ?? ""];
  if (!cmd) throw new Error(`unknown command "${name}"`);
  // Said plainly up front instead of failing on a missing prompt file. Storing a recall or his own key-point marks needs no AI.
  if (callsAi(args)) throw new Error("AI runs on your Mac for now.");
  const { values, positionals } = parseArgs({ args: rest.filter((a) => a !== "--json"), options: { json: { type: "boolean" }, ...cmd.options }, allowPositionals: true, strict: true });
  // Downloads outside the queue can't replace a concurrent command's input.
  const download = name === "inbox" && values.import && values.owe ? importOnPhone : feedCheck(args) ? refreshOnPhone : null;
  if (!download && !addPreview(args)) stdin = input ?? "";
  try {
    const out = download
      ? { data: await download((f) => exclusive(async () => (await freshen(), f()))) }
      : await cmd.run(positionals, { ...values, json: true }); // Like the Mac bridge, this never uses terminal text.
    return answer<T>(out.data);
  } catch (e) {
    throw new Error(errorLine(e));
  }
}

// JSON round trip, as the CLI's stdout would be. A picture ships as a data URL
// in the file itself. Hand the screens that picture when it is available.
function answer<T>(data: unknown): T {
  return JSON.parse(JSON.stringify(data ?? null, (k, v) => ((k === "thumbnail" || k === "course_cover") && typeof v === "string" ? picture(v) : v))) as T;
}

function picture(path: string): string | undefined {
  try {
    const got = readFileSync(path) as unknown as Uint8Array;
    // A picture read from the folder is held as its data URL's text.
    const head = new TextDecoder().decode(got.subarray(0, 11));
    if (head === "data:image/") return new TextDecoder().decode(got);
    // One this phone just saved (an import's thumbnail) is still its bytes: the same data URL the folder's read gives.
    const kind = ({ jpg: "jpeg", jpeg: "jpeg", png: "png", webp: "webp", gif: "gif" } as Record<string, string>)[path.split(".").pop()!.toLowerCase()];
    let bin = "";
    for (let i = 0; i < got.length; i += 0x8000) bin += String.fromCharCode(...got.subarray(i, i + 0x8000));
    return kind ? `data:image/${kind};base64,${btoa(bin)}` : undefined;
  } catch {
    return undefined;
  }
}


/** A file picked on the phone (a PDF, a book, a photo) is saved to the inbox, as a link is (D235): its bytes
 *  pass through a scratch path the folder never sees. */
let picks = 0;
export async function queuePicked(name: string, bytes: Uint8Array, skill?: string): Promise<void> {
  await boot();
  const dir = `${ROOT}/.ore/pick-${++picks}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}`, bytes);
  try {
    await run(["inbox", "--add-file", `${dir}/${name}`, "--name", name, ...(skill ? ["--skill", skill] : []), "--json"], null);
  } finally {
    rmSync(dir, { recursive: true });
  }
}
