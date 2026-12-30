import { expect, test } from "bun:test";
import { act } from "react";
import type { Item } from "../src/ore";
import { useSourceSearch } from "../src/source-rows";
import { withRoot } from "./fixtures/root";

test("a list's search reads the text again after a source over it closes, so words he took out of its note go", () => withRoot(async (w, slot, root) => {
  let note = "acorns here", reads = 0;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    if (args[0] !== "search") return [];
    reads++;
    return note.includes("acorn") ? [{ kind: "notes", ref: "a", item: "a", title: "My notes", snippet: "[acorns] here" }] : [];
  } } });
  const rows = [{ id: "a", title: "Trees", type: "article", status: "reading", skills: [], captured_at: "2026-11-01T00:00:00Z" }] as unknown as Item[];
  const skills: never[] = [];
  function List({ covered }: { covered: boolean }) {
    const { byText, hits } = useSourceSearch(rows, skills, "acorn", true, covered);
    return <p>{byText.map((r) => `${r.title}: ${hits.snip.get(r.id)}`).join()}</p>;
  }
  const show = async (covered: boolean) => {
    await act(async () => root.render(<List covered={covered} />));
    await act(() => Bun.sleep(200));
  };
  await show(false);
  expect(slot.textContent).toBe("Trees: [acorns] here");
  await show(true);
  expect(reads).toBe(1);
  note = "leaves";
  await show(false);
  expect([slot.textContent, reads]).toEqual(["", 2]);
}));
