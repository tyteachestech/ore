import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// The iCloud grid: every kind of file in a library, against every way iCloud (the free sync, even beside Ore Sync)
// leaves one. Like intake-grid.test.ts: each cell names the test that covers it (a unique part of its title, in core's
// tests or the app's), or "n/a: why", or "gap: why", so a hole is seen, not forgotten. A new kind of file gets a row.
// What to fill next: grep "gap:" here. Tests made for this grid: icloud.test.ts.

const HAZARDS = [
  "evicted", // ".<name>.icloud" and no file: not downloaded yet (the iPhone; a Mac before Sonoma)
  "copy", // "<name> 2.<ext>" beside it: two devices wrote it at once
  "half", // brought down or written half: cut mid-line, or frontmatter without its end
  "late", // a device's lines arrive after another's later ones
  "order", // lines not in time order within a file or across files
] as const;
type Hazard = (typeof HAZARDS)[number];
type Row = Record<Hazard, string>;

const ONE = "n/a: one file, no lines from other devices";
/** The phone never writes over a file still coming down, and reads it once it lands (apps/desktop/test/phone-icloud.test.ts). */
const PHONE_WAITS = "the phone reads the folder, writes back to it, and reads in the Mac's edits";
const COPIES = "a synced copy of skills.yaml, a card or a doc.md that differs is named";
const LOG_COPY = "a synced copy of a review or session log counts each line once";
const LATE = "a phone's log that arrives after the Mac's later reviews replays in time order";

const GRID: Record<string, Row> = {
  "review log (reviews/<month>.<device>.jsonl)": { evicted: PHONE_WAITS, copy: LOG_COPY, half: "an append after a last line that lost its newline keeps both records", late: LATE, order: LATE },
  "session log (sessions/)": { evicted: "an offloaded session log cannot hide a retry owed past midnight", copy: LOG_COPY, half: "a cut-off session or variants log line is reported", late: "gap: a session's end arriving before its start from another device", order: "gap: receipts out of time order" },
  "highlights (annotations.<device>.jsonl)": { evicted: PHONE_WAITS, copy: "gap: a conflicted copy of a highlights log read once", half: "gap: a cut-off highlights line", late: "gap: a highlight edited on two devices offline", order: "gap: a highlight's edits out of order across devices" },
  "source text (doc.md)": { evicted: "a source whose doc.md iCloud hasn't downloaded is waiting, never an add to delete", copy: COPIES, half: "gap: a doc.md cut short re-anchors its highlights", late: ONE, order: ONE },
  "source folder": { evicted: "an add killed before its doc.md was written leaves a folder doctor names", copy: "a copied source folder or card file lists once", half: "gap: a folder with doc.md but not its original yet", late: ONE, order: ONE },
  "source note (notes.md)": { evicted: PHONE_WAITS, copy: "a synced copy of a source's note holding lines the note doesn't is named by doctor", half: "gap: a note cut short", late: ONE, order: ONE },
  "exercise (cards/<id>.md)": { evicted: "an offloaded exercise cannot count as caught up on Mac", copy: COPIES, half: "a card cut before its frontmatter ends leaves review and is named", late: ONE, order: ONE },
  "skills.yaml": { evicted: "a library missing only skills.yaml is not a missing library", copy: COPIES, half: "skills.yaml that can't be read says which skill and what to do", late: ONE, order: ONE },
  "fsrs-params.json": { evicted: "gap: weights not downloaded yet fall back to the default", copy: "gap: a copy of the weights", half: "a damaged fsrs-params.json falls back to the default weights", late: ONE, order: ONE },
  "skill note (skills/)": { evicted: "a skill note waits for its folder before reading or saving", copy: "a copy of a skill's folder kept in a folder of his own is not taken for the skill's", half: "gap: a skill note cut short", late: ONE, order: ONE },
  "feed read marks (feeds/read.jsonl)": { evicted: PHONE_WAITS, copy: "gap: a copy of the read marks", half: "gap: a cut-off read mark", late: "the latest mark wins across devices, as read marks do", order: "the latest mark wins across devices, as read marks do" },
  "inbox entry (inbox/)": { evicted: PHONE_WAITS, copy: "a removed sync copy keeps its payload for Undo when the live copy is consumed", half: "gap: an inbox entry cut short", late: ONE, order: ONE },
  "chat (chats/<id>.json)": { evicted: PHONE_WAITS, copy: "the list skips a file that isn't a chat (Finder junk, a half-synced copy)", half: "the list skips a file that isn't a chat (Finder junk, a half-synced copy)", late: ONE, order: ONE },
};

/** Every test title in core's and the app's tests. */
function titles(): string[] {
  const out: string[] = [];
  for (const dir of [import.meta.dir, join(import.meta.dir, "../../../apps/desktop/test")])
    for (const f of readdirSync(dir).filter((f) => /\.test\.tsx?$/.test(f) && f !== "icloud-grid.test.ts")) {
      const src = readFileSync(join(dir, f), "utf8");
      for (const m of src.matchAll(/\btest\(\s*(["'`])((?:\\.|(?!\1).)*)\1/g)) out.push(m[2]!.replace(/\\(.)/g, "$1"));
    }
  return out;
}

describe("iCloud grid", () => {
  const all = titles();

  test("every kind of file has a cell for every hazard", () => {
    const empty = Object.entries(GRID).flatMap(([kind, row]) => HAZARDS.filter((h) => !row[h]?.trim()).map((h) => `${kind} × ${h}`));
    expect(empty).toEqual([]);
  });

  test("every cell names one test that exists, or says n/a or gap: why", () => {
    const bad: string[] = [];
    for (const [kind, row] of Object.entries(GRID))
      for (const h of HAZARDS) {
        const c = row[h];
        if (/^(n\/a|gap): \S/.test(c)) continue;
        const hits = all.filter((t) => t === c).length || all.filter((t) => t.includes(c)).length;
        if (hits !== 1) bad.push(`${kind} × ${h}: "${c}" matches ${hits} tests`);
      }
    expect(bad).toEqual([]);
  });
});
