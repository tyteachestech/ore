import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BINDINGS } from "../src/keys";
import { PHONE_SETTINGS, searchSettings, SETTINGS, settingId } from "../src/settings-search";

const titles = (q: string) => searchSettings(q).map((r) => r.title);

describe("Settings search", () => {
  test("finds a setting by its title, its section, its group or a word for it", () => {
    expect(titles("reminder")[0]).toBe("Reminder");
    expect(titles("text size")[0]).toBe("Text size");
    expect(titles("dark")).toContain("Reading page");
    expect(titles("chatgpt")[0]).toBe("AI provider");
    expect(titles("quick quiz")).toEqual(expect.arrayContaining(["Shortcut", "Show in menu bar", "Open at login"]));
    expect(titles("sound")).toEqual(expect.arrayContaining(["Sound effects", "Mole’s voice"]));
  });

  test("ignores case, accents, curly quotes and extra spaces", () => {
    expect(titles("  MOLE'S   voice ")[0]).toBe("Mole’s voice");
    expect(titles("rémix")[0]).toBe("Remix exercises");
  });

  test("every word must match; nothing for an empty search", () => {
    expect(titles("")).toEqual([]);
    expect(titles("   ")).toEqual([]);
    expect(titles("reminder zebra")).toEqual([]);
  });

  test("a title that starts with what was typed comes before one that only holds it", () => {
    const r = titles("model");
    expect(r[0]).toBe("Model");
  });

  test("shortcuts come after settings, and every shortcut can be found", () => {
    const r = searchSettings("quiz");
    const firstKey = r.findIndex((x) => x.key);
    expect(firstKey).toBeGreaterThan(0);
    expect(r.slice(firstKey).every((x) => x.key)).toBe(true);
    for (const b of BINDINGS) expect(searchSettings(b.label).some((x) => x.key === b.id)).toBe(true);
  });

  // The index is kept by hand, as T3 Code's is: a new Row in Settings that it leaves out fails here.
  test("every Row in Settings can be found", () => {
    const src = ["Settings.tsx", "Tables.tsx"].map((f) => readFileSync(join(import.meta.dir, "../src", f), "utf8")).join("\n");
    const rows = [...src.matchAll(/<Row\s+title="([^"]+)"/g)].map((m) => m[1]!);
    // Shown only in one state of the Ore Cloud account or Ore Sync: found through their group, "Ore Cloud".
    const viaGroup = new Set(["Signed in with Apple", "Delete account", "Account", "Recovery code"]);
    const indexed = new Set(SETTINGS.map((s) => s.title));
    const missing = rows.filter((t) => !indexed.has(t) && !viaGroup.has(t));
    expect(missing).toEqual([]);
    expect(rows.length).toBeGreaterThan(20);
    // And the other way: a Row taken out of Settings leaves the search too, or picking it jumps to nothing (F-new-settings-search-gone-row).
    const found = new Set([...rows, ...[...src.matchAll(/<Group\s+title="([^"]+)"/g)].map((m) => m[1]!)]);
    // The rows under "By job" are drawn from the list of jobs, not written out.
    expect(SETTINGS.filter((s) => !s.key && s.group !== "By job" && !found.has(s.title)).map((s) => s.title)).toEqual([]);
  });

  test("every Row in the iPhone's Settings can be found there", () => {
    const src = readFileSync(join(import.meta.dir, "../src/phone/Settings.tsx"), "utf8");
    const rows = [...src.matchAll(/<Row\s+title="([^"]+)"/g)].map((m) => m[1]!);
    const indexed = new Set(PHONE_SETTINGS.map((s) => s.title));
    // Time shows under Reminder only once it is on: found through Reminder.
    expect(rows.filter((t) => !indexed.has(t) && t !== "Time")).toEqual([]);
    expect(searchSettings("icloud", PHONE_SETTINGS)[0]?.title).toBe("Library");
    expect(searchSettings("model", PHONE_SETTINGS)).toEqual([]);
  });

  test("anchors are stable slugs", () => {
    expect(settingId("Mole’s voice")).toBe("mole-s-voice");
    expect(settingId("Headings, tables and formulas in PDFs")).toBe("headings-tables-and-formulas-in-pdfs");
  });
});
