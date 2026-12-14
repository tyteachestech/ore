import { describe, expect, test } from "bun:test";
import { findCard, writeCardContent, writeCardMeta } from "../src/cards.ts";
import { addCellCard } from "../src/cell.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { tempLibrary } from "./helpers.ts";

async function source() {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "Sampling\n\n| Setting | What it changes | Range |\n|---|---|---|\n| **Top-p** | How much of the *probability mass* stays in play | 0.8 to 1 |\n| Top-k | How many candidates stay | 20 to 100 |\n\nNot a table: Top-k and 0.8 to 1." });
  return { lib, id: item.meta.id };
}

describe("cards from a table's cell (D200)", () => {
  test("a cell becomes a Fact card that asks its row and column, round-tripped through its file", async () => {
    const { lib, id } = await source();
    const c = await addCellCard(lib, id, { row: " Top-p ", column: "What it changes", answer: "How much of the probability mass\n stays in play" });
    expect(c.meta.kind).toBe("card");
    expect(c.meta.content_type).toBe("fact");
    expect(c.meta.state).toBe("draft");
    expect(c.meta.item).toBe(id);
    const again = findCard(lib, c.meta.id);
    expect(again.question).toBe("Top-p · What it changes?");
    expect(again.answer).toBe("How much of the probability mass stays in play");
  });

  test("refuses an empty cell, a missing row or column, and a row and answer no table row holds", async () => {
    const { lib, id } = await source();
    await expect(addCellCard(lib, id, { row: "Top-p", column: "Range", answer: " " })).rejects.toThrow("nothing to recall");
    await expect(addCellCard(lib, id, { row: "", column: "Range", answer: "0.8 to 1" })).rejects.toThrow("row and column");
    await expect(addCellCard(lib, id, { row: "Top-k", column: "Range", answer: "0.8 to 1" })).rejects.toThrow("aren’t in one row");
    await expect(addCellCard(lib, id, { row: "Top-p", column: "Range", answer: "1 to 2" })).rejects.toThrow("aren’t in one row");
  });

  test("a table inside a quotation or a list item gives an exercise too (F1006)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Affinity\n\n> | Typename | Resulting Affinity |\n> |---|---|\n> | CHARACTER(20) VARCHAR(255) | TEXT |\n> > | BLOB | NONE |\n\n- A list:\n\n  | Kind | Size |\n  |---|---|\n  | REAL | 8 bytes |\n\n> Not a table: CLOB and INTEGER." });
    const c = await addCellCard(lib, item.meta.id, { row: "CHARACTER(20) VARCHAR(255)", column: "Resulting Affinity", answer: "TEXT" });
    expect(c.question).toBe("CHARACTER(20) VARCHAR(255) · Resulting Affinity?");
    await addCellCard(lib, item.meta.id, { row: "BLOB", column: "Resulting Affinity", answer: "NONE" });
    await addCellCard(lib, item.meta.id, { row: "REAL", column: "Size", answer: "8 bytes" });
    await expect(addCellCard(lib, item.meta.id, { row: "CLOB", column: "Resulting Affinity", answer: "INTEGER" })).rejects.toThrow("aren’t in one row");
  });

  test("a cell's exercise reworded is still that cell's: the cell makes no second one (real-use round 18)", async () => {
    const { lib, id } = await source();
    const c = await addCellCard(lib, id, { row: "Top-k", column: "Range", answer: "20 to 100" });
    expect(findCard(lib, c.meta.id).meta.cell).toEqual({ row: "Top-k", column: "Range", value: "20 to 100" });
    writeCardContent(findCard(lib, c.meta.id), { question: "How many candidates does Top-k usually keep?", answer: "20 to 100", rubric: [] });
    await expect(addCellCard(lib, id, { row: "Top-k", column: "Range", answer: "20 to 100" })).rejects.toThrow("already has an exercise");
    // The cell as the reader shows it (bold, spacing) is the same cell.
    await expect(addCellCard(lib, id, { row: " top-k", column: "Range ", answer: "20 to 100" })).rejects.toThrow("already has an exercise");
    await addCellCard(lib, id, { row: "Top-p", column: "Range", answer: "0.8 to 1" });
  });

  test("rows whose names differ only in symbols are two cells (code review, #672)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Languages\n\n| Language | Year |\n|---|---|\n| C | 1972 |\n| C++ | 1985 |" });
    await addCellCard(lib, item.meta.id, { row: "C", column: "Year", answer: "1972" });
    await addCellCard(lib, item.meta.id, { row: "C++", column: "Year", answer: "1985" });
  });

  test("two tables that share a row and a column name are two cells: each makes its own exercise (real-use round 20)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Explaining\n\n| Stage | Evidence |\n|---|---|\n| Recall | Unaided explanation 3 |\n\nDemonstrations\n\n| Stage | Evidence |\n|---|---|\n| Recall | Independent demonstration |" });
    await addCellCard(lib, item.meta.id, { row: "Recall", column: "Evidence", answer: "Unaided explanation 3" });
    const second = await addCellCard(lib, item.meta.id, { row: "Recall", column: "Evidence", answer: "Independent demonstration" });
    expect(second.answer).toBe("Independent demonstration");
    await expect(addCellCard(lib, item.meta.id, { row: "Recall", column: "Evidence", answer: "Independent demonstration" })).rejects.toThrow("already has an exercise");
    // Values that differ only in symbols are two cells too (code review, #675).
    const marks = (await addSnippet(lib, { text: "One\n\n| Stage | Done |\n|---|---|\n| Recall | ✓ |\n\nTwo\n\n| Stage | Done |\n|---|---|\n| Recall | ✗ |" })).item.meta.id;
    await addCellCard(lib, marks, { row: "Recall", column: "Done", answer: "✓" });
    await addCellCard(lib, marks, { row: "Recall", column: "Done", answer: "✗" });
  });

  test("a cell under a heading asks with the heading first, so two lessons' same table ask different words (F1204)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "# Stages of a skill\n\n## Lesson 1: *Explaining*\n\nSome words.\n\n| Stage | Evidence |\n|---|---|\n| Recall | Unaided explanation 3 |\n\n## [Lesson 2](https://example.com): Demonstrating\n\n| Stage | Evidence |\n|---|---|\n| Recall | Independent demonstration |" });
    expect((await addCellCard(lib, item.meta.id, { row: "Recall", column: "Evidence", answer: "Unaided explanation 3" })).question).toBe("Lesson 1: Explaining · Recall · Evidence?");
    expect((await addCellCard(lib, item.meta.id, { row: "Recall", column: "Evidence", answer: "Independent demonstration" })).question).toBe("Lesson 2: Demonstrating · Recall · Evidence?");
    // A heading that only repeats the source's title says nothing Review doesn't already show.
    const plain = (await addSnippet(lib, { text: "# Sampling settings\n\n| Setting | Range |\n|---|---|\n| Top-p | 0.8 to 1 |" })).item;
    expect((await addCellCard(lib, plain.meta.id, { row: "Top-p", column: "Range", answer: "0.8 to 1" })).question).toBe("Top-p · Range?");
    // A comment in a code block is not a heading.
    const code = (await addSnippet(lib, { text: "# Sampling in code\n\n## Settings\n\n```python\n# set the seed\n```\n\n| Setting | Range |\n|---|---|\n| Top-p | 0.8 to 1 |" })).item;
    expect((await addCellCard(lib, code.meta.id, { row: "Top-p", column: "Range", answer: "0.8 to 1" })).question).toBe("Settings · Top-p · Range?");
  });

  test("a cell makes one exercise, and another once that one is retired", async () => {
    const { lib, id } = await source();
    const c = await addCellCard(lib, id, { row: "Top-k", column: "Range", answer: "20 to 100" });
    await expect(addCellCard(lib, id, { row: "Top-k", column: "Range", answer: "20 to 100" })).rejects.toThrow("already has an exercise");
    writeCardMeta(findCard(lib, c.meta.id), { ...findCard(lib, c.meta.id).meta, state: "retired" });
    expect((await addCellCard(lib, id, { row: "Top-k", column: "Range", answer: "20 to 100" })).meta.id).not.toBe(c.meta.id);
  });
});
