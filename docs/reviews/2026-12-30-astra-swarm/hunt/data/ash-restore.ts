// No sockets. Inject a normal note save during the transfer of another deleted note.
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileId, keysFrom, newLibraryKey, recoveryCode, seal } from "../../packages/core/src/sync/crypto.ts";
import { emptyState, type Old } from "../../packages/core/src/sync/client.ts";
import { paths } from "../../packages/core/src/library.ts";
import { writeAtomic } from "../../packages/core/src/fsutil.ts";
import { withLock } from "../../packages/core/src/lock.ts";

let seed = 1230;
const roll = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n);
let lost = 0;
const parent = mkdtempSync(join(import.meta.dir, "ash-restore-"));
const native = globalThis.fetch;
try {
  process.env.ORE_NO_ENRICH = "1";
  process.env.ORE_CLOUD_URL = "https://ore.invalid";
  for (let run = 0; run < 6; run++) {
    const lib = {root: join(parent, "lib" + run)};
    const home = join(parent, "home" + run);
    process.env.ORE_LIBRARY = lib.root;
    process.env.ORE_SYNC_HOME = home;
    mkdirSync(home);
    mkdirSync(join(lib.root, "skills"), { recursive: true });
    writeFileSync(paths.skills(lib), "skills: []\n");
    const raw = newLibraryKey(), keys = await keysFrom(raw);
    const state = emptyState();
    const versions: Old[] = [], bodies = new Map<string, Uint8Array>();
    const count = 2 + roll(5), saving = 1 + roll(count - 1);
    const path = (i: number) => "skills/topic-" + i + "/notes.md";
    for (let i = 0; i < count; i++) {
      const id = await fileId(keys, path(i)), blob = "old-" + i;
      const bytes = await seal(keys, id, path(i), new TextEncoder().encode("past " + i));
      mkdirSync(dirname(join(lib.root, path(i))));
      state.files[id] = { path: path(i), version: 2, blob: null, hash: null };
      versions.push({ id, version: 1, blob, size: bytes.length, replaced: 1800000000 - i });
      bodies.set("/sync/blobs/" + blob, bytes);
    }
    state.seq = 2 * count;
    for (const [key, value] of Object.entries({
      "sync-library": lib.root, "sync-key": recoveryCode(raw), "cloud-session": "scratch",
      "sync-state.json": JSON.stringify({library: lib.root, state}),
    })) writeFileSync(join(home, key), value);
    const note = join(lib.root, path(saving));
    let lists = 0, saved = false;
    globalThis.fetch = (async (url: string) => {
      const endpoint = new URL(url).pathname;
      if (endpoint === "/sync/versions") {
        lists++;
        return Response.json({versions});
      }
      const body = bodies.get(endpoint);
      if (!body) throw new Error("unexpected request");
      if (!saved) {
        await withLock(paths.lock(lib), () => writeAtomic(note, "new local draft"));
        saved = true;
      }
      return new Response(body);
    }) as typeof fetch;
    const {restoreNow} = await import("../../packages/core/src/sync/mac.ts");
    const {restored} = await restoreNow(lib);
    const after = readFileSync(note, "utf8");
    if (!saved || readFileSync(join(lib.root, path(0)), "utf8") !== "past 0") throw new Error("bad setup");
    console.log({count, saving, after, reported: restored.includes(path(saving)), lists});
    if (after !== "new local draft") lost++;
  }
} finally {
  globalThis.fetch = native;
  rmSync(parent, {recursive:true, force:true});
}
if (lost) throw new Error("restore --deleted overwrote " + lost + "/6 new local drafts");
