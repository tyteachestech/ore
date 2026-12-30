// Run from workspace root with Bun. No sockets. Use the actual Mac restore command's
// implementation with a fake /sync/versions and /sync/blobs transport.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileId, keysFrom, newLibraryKey, recoveryCode, seal } from "../../packages/core/src/sync/crypto.ts";
import { restoreNow, syncStatus } from "../../packages/core/src/sync/mac.ts";
import { folderFiles } from "../../packages/core/src/sync/folder.ts";
import { emptyState, type Old } from "../../packages/core/src/sync/client.ts";
import assert from "node:assert/strict";

process.env.ORE_NO_ENRICH = "1";
const temp = mkdtempSync(join(import.meta.dir, "birch-restore-"));
const root = process.env.ORE_LIBRARY = join(temp, "Library");
const home = process.env.ORE_SYNC_HOME = join(temp, "Settings");
process.env.ORE_CLOUD_URL = "https://mock.invalid";
const prev = globalThis.fetch;
let seed = 20261230;
const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
const encode = (s: string) => new TextEncoder().encode(s);
try {
  mkdirSync(home);
  mkdirSync(root);
  writeFileSync(join(root, "skills.yaml"), "skills: []\n");
  const raw = newLibraryKey(), keys = await keysFrom(raw);
  writeFileSync(join(home, "sync-key"), recoveryCode(raw));
  writeFileSync(join(home, "sync-library"), root);
  writeFileSync(join(home, "cloud-session"), "mock");
  assert.ok(syncStatus(root).on);
  const existing = folderFiles({root});
  const paths = Array.from({length: 12}, (_, n) => "items/lesson-" + n + "/notes.md");
  const state = emptyState(), versions: Old[] = [], blobs = new Map<string, Uint8Array>();
  for (const path of paths) {
    const id = await fileId(keys, path), blob = "v" + versions.length;
    const bytes = await seal(keys, id, path, encode("Old words from the server."));
    blobs.set(blob, bytes);
    versions.push({id, version:1, size:bytes.length, blob, replaced:Math.floor(Date.now()/1000)-versions.length});
    state.files[id] = {path, version:2, blob:null, hash:null};
    state.seq += 2;
  }
  writeFileSync(join(home, "sync-state.json"), JSON.stringify({library: root, state}));
  const notes = new Set(paths.slice(1,-1).filter(() => random() < .65));
  assert.ok(notes.size);
  const fresh = "New work that was never uploaded.";
  // Preexisting file is a control. The remaining files reappear after the command has listed the missing ones.
  await existing.write(paths.at(-1)!, encode(fresh), null);
  let lists = 0, downloads = 0;
  globalThis.fetch = (async (url: string) => {
    const path = new URL(url).pathname;
    if (path === "/sync/versions") { lists++; return Response.json({versions}); }
    assert.ok(path.startsWith("/sync/blobs/"));
    if (++downloads === 1) for (const p of notes) await existing.write(p, encode(fresh), null);
    return new Response(blobs.get(path.split("/").at(-1)!)!);
  }) as typeof fetch;
  const {restored} = await restoreNow({root});
  const read = (p: string) => readFileSync(join(root, p), "utf8");
  assert.equal(read(paths.at(-1)!), fresh);
  assert.equal(read(paths[0]!), "Old words from the server.");
  const lost = [...notes].filter(p => read(p) !== fresh);
  console.log({seed:20261230, recreated:notes.size, overwritten:lost.length, restored:restored.length, lists, downloads, firstOverwritten:lost[0]});
  assert.equal(lost.length, 0, "--deleted must never overwrite a file recreated while other downloads run");
} finally {
  globalThis.fetch = prev;
  rmSync(temp, {recursive:true, force:true});
}
