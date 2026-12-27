// Where he stopped in a source, shared by his Mac and iPhone (D-new-one-place).
import { afterEach, expect, spyOn, test } from "bun:test";
import * as fs from "node:fs";
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readPlaces, savePlace } from "../src/places.ts";
import { appendOnly, merge } from "../src/sync/merge.ts";
import { tempLibrary } from "./helpers.ts";

const was = process.env.ORE_DEVICE;
afterEach(() => void (was === undefined ? delete process.env.ORE_DEVICE : (process.env.ORE_DEVICE = was)));
const on = (device: string) => void (process.env.ORE_DEVICE = device);
const at = (minute: number) => `2027-11-01T09:${String(minute).padStart(2, "0")}:00.000Z`;

test("each device writes only its own file, and the latest move of a source wins, however late it arrives", async () => {
  const lib = await tempLibrary();
  const file = (device: string) => readFileSync(join(lib.root, "reading", `places.${device}.jsonl`), "utf8");
  on("mac");
  await savePlace(lib, { id: "book", at: at(1), pos: 0.2, place: "s4.2:0.5 first words" });
  await savePlace(lib, { id: "paper", at: at(9), pos: 0.9, place: "7:0" });
  const mac = file("mac");
  on("iphone");
  await savePlace(lib, { id: "book", at: at(5), pos: 0.4, place: "s6.1:0 later words" });
  await savePlace(lib, { id: "paper", at: at(2), pos: 0 });
  expect(file("mac")).toBe(mac);
  expect(readdirSync(join(lib.root, "reading")).sort()).toEqual(["places.iphone.jsonl", "places.mac.jsonl"]);
  expect(readPlaces(lib)).toEqual([
    { id: "paper", at: at(9), pos: 0.9, place: "7:0" },
    { id: "book", at: at(5), pos: 0.4, place: "s6.1:0 later words" },
  ]);
});

test("a device keeps one line a source, its last hundred, and a damaged line costs only itself", async () => {
  const lib = await tempLibrary();
  on("mac");
  const file = join(lib.root, "reading", "places.mac.jsonl");
  await savePlace(lib, { id: "s0", at: at(0), pos: 0.1 });
  writeFileSync(file, Array.from({ length: 100 }, (_, i) => JSON.stringify({ id: `s${i}`, at: new Date(Date.UTC(2027, 10, 2, 0, i)).toISOString(), pos: 0.5 }) + "\n").join(""));
  appendFileSync(file, '{"id":"torn\n{"id":"odd","at":5}\n{"id":"new","at":"yesterday","pos":0.1}\n');
  await savePlace(lib, { id: "s7", at: "2027-11-03T00:00:00.000Z", pos: 0.6 });
  await savePlace(lib, { id: "new", at: "2027-11-04T00:00:00.000Z", pos: 0.7 });
  const kept = readPlaces(lib);
  expect(kept.length).toBe(100);
  expect(kept.slice(0, 2).map((p) => [p.id, p.pos])).toEqual([["new", 0.7], ["s7", 0.6]]);
  expect(kept.some((p) => p.id === "s0")).toBe(false);
  expect(readFileSync(file, "utf8").trim().split("\n").length).toBe(100);
});

test("a device's file that can't be read costs only its places", async () => {
  const lib = await tempLibrary();
  on("mac");
  await savePlace(lib, { id: "book", at: at(1), pos: 0.2 });
  const read = spyOn(fs, "readFileSync").mockImplementationOnce(() => { throw Object.assign(new Error("This file could not be read"), { code: "EBUSY" }); });
  expect(readPlaces(lib)).toEqual([]);
  // Nor is it written over with the one new place.
  read.mockImplementationOnce(() => { throw Object.assign(new Error("This file could not be read"), { code: "EBUSY" }); });
  await expect(savePlace(lib, { id: "paper", at: at(2), pos: 0.1 })).rejects.toThrow();
  read.mockRestore();
  expect(readPlaces(lib).map((p) => p.id)).toEqual(["book"]);
  fs.rmSync(join(lib.root, "reading"), { recursive: true });
  fs.writeFileSync(join(lib.root, "reading"), "a file of his own");
  expect(readPlaces(lib)).toEqual([]);
});

test("only the places' own files are joined line by line", () => {
  expect(["reading/places.mac.jsonl", "reading/places-to-visit.jsonl", "reading/places.mac.backup.jsonl"].map(appendOnly)).toEqual([true, false, false]);
});

test("two devices that share a name keep both their places when sync puts the file together", () => {
  const line = (id: string, minute: number) => JSON.stringify({ id, at: at(minute), pos: 0.5 }) + "\n";
  const bytes = (s: string) => new TextEncoder().encode(s);
  const r = merge("reading/places.mac.jsonl", bytes(line("a", 1)), bytes(line("a", 3) + line("b", 2)), bytes(line("a", 4) + line("c", 2)));
  expect(r.conflict).toBe(false);
  const text = new TextDecoder().decode(r.bytes!);
  for (const l of [line("a", 3), line("a", 4), line("b", 2), line("c", 2)]) expect(text).toContain(l);
});
