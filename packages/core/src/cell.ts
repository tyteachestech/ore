import { type Card, cardStates, listCards, writeNewCard } from "./cards.ts";
import { findItem } from "./items.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";

/** What a cell card asks: the row and the column that meet at the cell he recalls. */
export const cellQuestion = (row: string, column: string) => `${row} · ${column}?`;

/** Letters and digits only, lower-cased: a cell as the reader shows it against the Markdown that wrote it. */
const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** A Fact card from one cell of a table (D200): the question names its row and column, the answer is what
 *  the cell says. The source must have a table row that holds both the row's name and the answer, and
 *  a cell makes one exercise. */
export async function addCellCard(lib: Library, ref: string, f: { row: string; column: string; answer: string }): Promise<Card> {
  const [row, column, answer] = [f.row, f.column, f.answer].map((s) => s.trim().replace(/\s+/g, " ")) as [string, string, string];
  if (!answer) throw new Error("the cell is empty: there is nothing to recall");
  if (!row || !column) throw new Error("name the cell’s row and column: they are the exercise’s question");
  return withLock(paths.lock(lib), () => {
    const item = findItem(lib, ref);
    // A table in a quotation or a list item is a table too: its rows start `> |` (F1006).
    const lines = item.body.split("\n").filter((l) => /^[\s>]*\|/.test(l)).map(bare);
    if (!lines.some((l) => l.includes(bare(row)) && l.includes(bare(answer)))) throw new Error(`“${row}” and “${answer}” aren’t in one row of a table in ${item.meta.title}`);
    const question = cellQuestion(row, column);
    const state = cardStates(lib);
    // By the cell it names, since its question can be reworded; one made before cells were recorded, by its question.
    // Names are compared whole (case aside): "C" and "C++" are two rows.
    const name = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
    // Two tables can share a row and a column name: what the cell said tells them apart (one made before it was kept, by its names).
    const same = (c: Card) => (c.meta.cell ? name(c.meta.cell.row) === name(row) && name(c.meta.cell.column) === name(column) && (c.meta.cell.value === undefined || name(c.meta.cell.value) === name(answer)) : c.question === question);
    if (listCards(lib, item.meta.id).some((c) => same(c) && state(c) !== "retired")) throw new Error("that cell already has an exercise");
    return writeNewCard(lib, { kind: "card", item: item.meta.id, skills: item.meta.skills, topics: item.meta.topics.slice(0, 1), content_type: "fact", question, answer, rubric: [], cell: { row, column, value: answer } });
  });
}
