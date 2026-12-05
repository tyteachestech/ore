// Libraries as past Ore wrote them (fixtures/old-libraries, made by make.sh with that version's CLI): today's Ore
// must read each one whole. A change that drops an old field or file shape fails here, not in his library.
// A new fixture: `make.sh <checkout of the old commit> <dir>`, then copy it in without .git and .index.
import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readAnnotations } from "../src/annotations.ts";
import { listCards } from "../src/cards.ts";
import { openIndex } from "../src/db.ts";
import { doctor } from "../src/doctor.ts";
import { listItems } from "../src/items.ts";
import { openLibrary } from "../src/library.ts";
import { readNotes } from "../src/notes.ts";
import { readReviews } from "../src/reviews.ts";
import { cardHistory, dueQueue } from "../src/study.ts";
import { today } from "../src/today.ts";

const root = join(import.meta.dir, "fixtures/old-libraries");
const dates = readdirSync(root).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d));

const made: string[] = [];
afterEach(() => {
  setSystemTime();
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe.each(dates)("a library Ore wrote on %s", (date) => {
  const open = () => {
    const dir = mkdtempSync(join(tmpdir(), "ore-old-"));
    made.push(dir);
    cpSync(join(root, date), dir, { recursive: true });
    return openLibrary(dir);
  };

  test("its sources, highlights, note and exercise read back whole", () => {
    const lib = open();
    const items = listItems(lib);
    expect(items.map((i) => i.meta.title).sort()).toEqual(["Correlation is not causation.", "Regression to the mean"]);
    const article = items.find((i) => i.meta.title === "Regression to the mean")!;
    expect(article.meta.skills).toEqual(["statistics"]);
    expect(readAnnotations(article).map((a) => a.exact).sort()).toEqual(["Extreme results tend to be followed by ordinary ones", "The luck part does not repeat"]);
    expect(readNotes(article)).toContain("Skill plus luck; luck fades.");
    const [card] = listCards(lib);
    expect(card!.question).toBe("Why do extreme results drift back toward the average?");
    expect(card!.rubric).toEqual(["skill plus luck", "luck does not repeat"]);
  });

  test("its review counts: the exercise comes back on the day FSRS set, and Home counts the session", () => {
    const lib = open();
    const [review] = readReviews(lib);
    expect(review!.rating).toBe(3);
    const due = new Date(review!.state_after.due);
    const [card] = listCards(lib);
    expect(cardHistory(lib, card!.meta.id).reviews).toHaveLength(1);
    expect(dueQueue(lib, new Date(due.getTime() - 3600e3)).map((e) => e.id)).not.toContain(card!.meta.id);
    expect(dueQueue(lib, new Date(due.getTime() + 3600e3)).map((e) => e.id)).toContain(card!.meta.id);
    setSystemTime(new Date(review!.ts));
    const t = today(lib, new Date(review!.ts));
    expect(t.goal_minutes).toBe(15);
    expect(t.exercises).toBe(1);
  });

  test("doctor finds nothing wrong and search finds its words", async () => {
    const lib = open();
    const report = await doctor(lib);
    expect(report.issues.filter((i) => i.level === "error")).toEqual([]);
    const index = openIndex(lib);
    expect(index.search("luck").length).toBeGreaterThan(0);
    index.close();
  });
});
