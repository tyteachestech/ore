// `bun run phone:pull`: copies Ore's library off Tyler's iPhone (the dev build, over Wi-Fi with `devicectl`) and
// compares it with the Mac's, so a thread can see what the phone holds without asking him for screenshots.
// Read only: it copies from the phone and reads the Mac's library, and writes only its own folder in the cache.
// Works on a phone that has joined Ore Sync, with the library in the app's own container (lib.rs `library_dir`);
// with iCloud Drive the library is in iCloud, not the container, and this says so.
import { Database } from "bun:sqlite";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";
import { synced } from "../../../packages/core/src/sync/client";
import { pickIphone } from "./install";

const BUNDLE = "com.tylerpoelking.ore.phone";
const LIBRARY = `Library/Application Support/${BUNDLE}/library`;
/** The page's own storage, where the phone keeps its sync state (`apps/desktop/src/phone/sync.ts`). */
const WEBSITE_DATA = "Library/WebKit/WebsiteData/Default";
const OUT = join(homedir(), "Library/Caches/ore/phone-library");

/** Every synced file under `root`, by path from it. */
export function filesOf(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      const rel = relative(root, full).split(sep).join("/");
      if (!synced(rel) || e.isSymbolicLink()) continue;
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) out.push(rel);
    }
  };
  walk(root);
  return out.sort();
}

export interface Comparison {
  same: number;
  differ: string[];
  onlyPhone: string[];
  onlyMac: string[];
}

export function compare(phone: string[], mac: string[], equal: (path: string) => boolean): Comparison {
  const m = new Set(mac);
  const p = new Set(phone);
  const both = phone.filter((f) => m.has(f));
  const differ = both.filter((f) => !equal(f));
  return { same: both.length - differ.length, differ, onlyPhone: phone.filter((f) => !m.has(f)), onlyMac: mac.filter((f) => !p.has(f)) };
}

/** WebKit keeps a localStorage value as UTF-16LE. */
export const storageText = (value: Uint8Array) => new TextDecoder("utf-16le").decode(value);

/** Files grouped by their top folder, for a short summary: `items 390, topics 49`. */
export const byFolder = (paths: string[]) =>
  Object.entries(paths.reduce<Record<string, number>>((n, p) => ((n[p.split("/")[0]!] = (n[p.split("/")[0]!] ?? 0) + 1), n), {}))
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");

function copyFrom(udid: string, source: string, destination: string): boolean {
  const r = spawnSync("xcrun", ["devicectl", "device", "copy", "from", "--device", udid, "--domain-type", "appDataContainer", "--domain-identifier", BUNDLE, "--source", source, "--destination", destination], { encoding: "utf8" });
  return r.status === 0 && existsSync(destination);
}

function findFile(dir: string, name: string): string | undefined {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isFile() && e.name === name) return full;
    if (e.isDirectory()) {
      const f = findFile(full, name);
      if (f) return f;
    }
  }
}

/** The phone's sync state: the last log entry it took and how many files it holds as synced. */
function phoneState(websiteData: string): { seq: number; files: number; log?: string } | undefined {
  const db = findFile(websiteData, "localstorage.sqlite3");
  if (!db) return;
  const row = new Database(db).query("select value from ItemTable where key = 'ore.sync-state'").get() as { value: Uint8Array } | null;
  if (!row) return;
  const s = JSON.parse(storageText(row.value)) as { seq: number; files: Record<string, unknown>; log?: string };
  return { seq: s.seq, files: Object.keys(s.files).length, log: s.log };
}

function macState(): { seq: number; log?: string } | undefined {
  const p = join(process.env.ORE_SYNC_HOME ?? join(homedir(), "Library/Application Support/com.tylerpoelking.ore"), "sync-state.json");
  if (!existsSync(p)) return;
  const s = JSON.parse(readFileSync(p, "utf8")) as { state: { seq: number; log?: string } };
  return s.state;
}

function list(label: string, paths: string[]) {
  if (!paths.length) return;
  console.log(`${label} (${paths.length}: ${byFolder(paths)}):`);
  for (const p of paths.slice(0, 20)) console.log(`  ${p}`);
  if (paths.length > 20) console.log(`  … and ${paths.length - 20} more`);
}

async function main() {
  mkdirSync(join(OUT, ".."), { recursive: true });
  const tmp = mkdtempSync(`${OUT}-`);
  const listed = spawnSync("xcrun", ["devicectl", "list", "devices", "--json-output", join(tmp, "devices.json")], { encoding: "utf8" });
  const iphone = listed.status === 0 ? pickIphone(JSON.parse(readFileSync(join(tmp, "devices.json"), "utf8"))) : undefined;
  if (!iphone) {
    rmSync(tmp, { recursive: true, force: true });
    throw new Error("No paired iPhone answered. It must be unlocked once since its restart, on the same Wi-Fi as this Mac, and paired in Xcode.");
  }
  try {
    if (!copyFrom(iphone.udid, LIBRARY, join(tmp, "library")))
      throw new Error(`Couldn't copy Ore's library off ${iphone.name}. With Ore Sync off, the phone's library is in iCloud Drive, not in the app.`);
    // The sync state is a nice-to-have: the library alone still compares.
    copyFrom(iphone.udid, WEBSITE_DATA, join(tmp, "website-data"));
    rmSync(OUT, { recursive: true, force: true });
    renameSync(tmp, OUT);
  } catch (e) {
    rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
  const phoneLib = join(OUT, "library");
  console.log(`Copied ${iphone.name}'s library to ${phoneLib}`);

  const macLib = process.env.ORE_LIBRARY ?? join(homedir(), "Ore");
  const c = compare(filesOf(phoneLib), filesOf(macLib), (f) => readFileSync(join(phoneLib, f)).equals(readFileSync(join(macLib, f))));
  console.log(`Against ${macLib}: ${c.same} files the same, ${c.differ.length} differ, ${c.onlyPhone.length} only on the phone, ${c.onlyMac.length} only on the Mac.`);
  list("Differ", c.differ);
  list("Only on the phone", c.onlyPhone);
  list("Only on the Mac", c.onlyMac);

  const ps = existsSync(join(OUT, "website-data")) ? phoneState(join(OUT, "website-data")) : undefined;
  const ms = macState();
  if (ps || ms) {
    const sameLog = ps && ms ? (ps.log === ms.log ? "the same log" : "different logs") : "";
    console.log(`Ore Sync: the phone has taken up to entry ${ps?.seq ?? "?"} (${ps?.files ?? "?"} files), the Mac up to ${ms?.seq ?? "?"}${sameLog ? `, on ${sameLog}` : ""}.`);
  }
}

if (import.meta.main) await main().catch((e) => (console.error(e.message), process.exit(1)));
