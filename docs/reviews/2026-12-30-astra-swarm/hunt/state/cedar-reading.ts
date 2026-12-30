// bun codex-out/state/cedar-reading.ts
// All rows belong to one skill, all already started. No new arrivals, pins or course rules.
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { savePlace, readPlaces } from "../../packages/core/src/places";
import { takePlaces } from "../../apps/desktop/src/places";
import { inListOrder, type Item } from "../../apps/desktop/src/ore";
import { continueReading } from "../../apps/desktop/src/Home";
import { readOn } from "../../apps/desktop/src/skill/Strip";

const root = mkdtempSync(join(import.meta.dir, "cedar-reading-"));
process.env.ORE_LIBRARY = root;
process.env.ORE_NO_ENRICH = "1";
const saved = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
  getItem: (k: string) => saved.get(k) ?? null,
  setItem: (k: string, v: string) => saved.set(k, v),
} });
const iso = (minute: number) => new Date(Date.UTC(2026, 11, 30, 9, minute)).toISOString();
const rows = ["A", "B", "C"].map((id, i) => ({ id, title: id, captured_at: iso(-10), opened_at: iso(i), skills: ["learning"], status: "reading", type: "article" }) as Item);
let seed = 87;
const roll = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;
try {
  let mismatch = 0, homeMismatch = 0;
  for (let i = 0; i < 30; i++) {
    const id = rows[i === 0 ? 0 : roll(rows.length)]!.id;
    process.env.ORE_DEVICE = roll(2) ? "testphone" : "testmac";
    await savePlace({ root }, { id, pos: 0.3, at: new Date(Date.parse(iso(5 + i * 4 - roll(7))) + i + 1).toISOString(), place: "paragraph:0.3" });
    const fresh = readPlaces({ root });
    takePlaces(fresh);
    const expected = fresh[0]!.id;
    const mac = continueReading(rows, Date.parse(iso(200)), "recent")[0]?.id;
    const phone = continueReading(rows, Date.parse(iso(200)), "unfinished-first")[0]?.id;
    const skill = readOn(inListOrder(rows))?.id;
    if (mac !== expected || phone !== expected) homeMismatch++;
    if (skill !== expected) {
      if (!mismatch) console.log({ fresh, mac, phone, skill });
      mismatch++;
    }
  }
  console.log({ trials: 30, homeMismatch, mismatch });
  if (homeMismatch || mismatch) throw new Error("Read on disagrees with the latest saved reading place");
} finally {
  rmSync(root, { recursive: true, force: true });
}
