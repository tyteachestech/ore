import { beforeAll, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";

// The ⋮⋮ handle's block actions (move, duplicate, delete, turn into) on the real note editor, headless.
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle"] as const) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
(globalThis as Record<string, unknown>).requestAnimationFrame = (f: () => void) => setTimeout(f, 0);

let ed: typeof import("../src/editor/editor");
let core: typeof import("@milkdown/kit/core");
let ops: typeof import("../src/editor/blockops");
let core0: typeof import("@milkdown/kit/prose/state");
beforeAll(async () => {
  ed = await import("../src/editor/editor");
  core = await import("@milkdown/kit/core");
  ops = await import("../src/editor/blockops");
  core0 = await import("@milkdown/kit/prose/state");
});

type View = import("@milkdown/kit/prose/view").EditorView;

/** Opens `md`, finds the block whose text starts with `start`, runs `act` on it and returns the new Markdown. */
async function act(md: string, start: string, run: (v: View, b: import("../src/editor/blockops").Block, at: number) => import("@milkdown/kit/prose/state").Transaction | null) {
  const root = document.createElement("div");
  document.body.appendChild(root);
  const editor = await ed.createEditor(root as unknown as HTMLElement, md, () => {});
  let out = "";
  editor.action((ctx) => {
    const v = ctx.get(core.editorViewCtx);
    let at = -1;
    v.state.doc.descendants((n, p) => {
      if (at < 0 && n.isTextblock && n.textContent.startsWith(start)) at = p + 1;
      return at < 0;
    });
    if (at < 0) throw new Error(`no block starts with ${start}`);
    const b = ops.blockAt(v.state.doc, at)!;
    const tr = run(v, b, at);
    if (tr) v.dispatch(tr);
  });
  out = ed.markdownOf(editor);
  editor.destroy();
  root.remove();
  return out;
}

const NOTE = "## Ideas\n\nFirst line.\n\n- Apple\n- Pear\n  - Nested\n- Plum\n\nLast line.\n";

describe("block actions (⋮⋮ handle)", () => {
  test("a dropped image's gaps: before, between and after the note's top-level blocks, never in a list", async () => {
    let gaps: number[] = [];
    await act(NOTE, "First", (v) => {
      gaps = ops.topGaps(v.state.doc).map((g) => g.pos);
      const ends: number[] = [0];
      v.state.doc.forEach((n, p) => void ends.push(p + n.nodeSize));
      expect(gaps).toEqual(ends);
      return null;
    });
    expect(gaps.length).toBe(5); // heading, line, list, line: 4 blocks, 5 gaps
  });

  test("each list item is its own block; a one-item list is the list", async () => {
    expect(await act(NOTE, "Pear", (v, b) => ops.remove(v.state, b))).toBe("## Ideas\n\nFirst line.\n\n- Apple\n- Plum\n\nLast line.\n");
    expect(await act("Top.\n\n- Only\n\nEnd.\n", "Only", (v, b) => ops.remove(v.state, b))).toBe("Top.\n\nEnd.\n");
  });

  test("move up and down passes one sibling and keeps nested items with their parent", async () => {
    expect(await act(NOTE, "Pear", (v, b) => ops.moveBy(v.state, b, -1))).toBe("## Ideas\n\nFirst line.\n\n- Pear\n  - Nested\n- Apple\n- Plum\n\nLast line.\n");
    expect(await act(NOTE, "First", (v, b) => ops.moveBy(v.state, b, 1))).toBe("## Ideas\n\n- Apple\n- Pear\n  - Nested\n- Plum\n\nFirst line.\n\nLast line.\n");
    expect(await act(NOTE, "Apple", (v, b) => ops.moveBy(v.state, b, -1))).toBe(NOTE); // the first item stays
  });

  test("drag: a block goes to any gap; an item dropped at the top comes in a list; never into itself", async () => {
    // "Last line." above the heading.
    expect(await act(NOTE, "Last", (v, b) => ops.moveTo(v.state, b, ops.gaps(v.state.doc, b).find((g) => g.pos === 0)!))).toBe(
      "Last line.\n\n## Ideas\n\nFirst line.\n\n- Apple\n- Pear\n  - Nested\n- Plum\n",
    );
    expect(await act(NOTE, "Plum", (v, b) => ops.moveTo(v.state, b, ops.gaps(v.state.doc, b).find((g) => g.pos === 0)!))).toBe(
      "- Plum\n\n## Ideas\n\nFirst line.\n\n- Apple\n- Pear\n  - Nested\n\nLast line.\n",
    );
    let inside = -1;
    await act(NOTE, "Pear", (v, b) => {
      inside = ops.gaps(v.state.doc, b).filter((g) => g.pos > b.from && g.pos < b.to).length;
      return null;
    });
    expect(inside).toBe(0);
    // Into the nested list, under "Nested".
    expect(
      await act(NOTE, "Plum", (v, b) => {
        let nested = -1;
        v.state.doc.descendants((n, p) => void (n.type.name === "list_item" && n.textContent === "Nested" && (nested = p + n.nodeSize)));
        return ops.moveTo(v.state, b, ops.gaps(v.state.doc, b).find((g) => g.pos === nested)!);
      }),
    ).toBe("## Ideas\n\nFirst line.\n\n- Apple\n- Pear\n  - Nested\n  - Plum\n\nLast line.\n");
  });

  test("duplicate puts a copy right after", async () => {
    expect(await act(NOTE, "Apple", (v, b) => ops.duplicate(v.state, b))).toBe("## Ideas\n\nFirst line.\n\n- Apple\n- Apple\n- Pear\n  - Nested\n- Plum\n\nLast line.\n");
  });

  test("turn into: keeps the text and the blocks under it; an item leaving its list splits the list", async () => {
    expect(await act(NOTE, "First", (v, b) => ops.turnInto(v.state, b, "h3"))).toContain("### First line.\n");
    expect(await act(NOTE, "First", (v, b) => ops.turnInto(v.state, b, "todo"))).toContain("- [ ] First line.\n");
    expect(await act(NOTE, "First", (v, b) => ops.turnInto(v.state, b, "callout"))).toContain("> [!note]\n> First line.\n");
    expect(await act(NOTE, "First", (v, b) => ops.turnInto(v.state, b, "toggle"))).toContain("<details><summary>First line.</summary>\n");
    expect(await act(NOTE, "Pear", (v, b) => ops.turnInto(v.state, b, "todo"))).toContain("- [ ] Pear\n  - Nested\n");
    expect(await act(NOTE, "Pear", (v, b) => ops.turnInto(v.state, b, "text"))).toBe("## Ideas\n\nFirst line.\n\n- Apple\n\nPear\n\n- Nested\n- Plum\n\nLast line.\n");
    expect(await act("<details><summary>Why</summary>\n\nBecause.\n\n</details>\n", "Why", (v, b) => ops.turnInto(v.state, b, "text"))).toBe("Why\n\nBecause.\n");
    expect(await act("## Head\n", "Head", (v, b) => ops.turnInto(v.state, b, "quote"))).toBe("> Head\n");
    // A line turned into a list item beside a list joins it, as in Notion: one list, not two.
    expect(await act(NOTE, "Last", (v, b) => ops.turnInto(v.state, b, "bullet"))).toContain("- Plum\n- Last line.\n");
    expect(await act("Top\n\n- One\n", "Top", (v, b) => ops.turnInto(v.state, b, "bullet"))).toBe("- Top\n- One\n");
  });

  test("turn into keeps the words selected in the block selected, so the key typed next replaces them (F2376)", async () => {
    // The caret went to the block's start: with "line" selected and Heading 2 picked, a Z typed next read "ZFirst line.".
    for (const [start, word, kind] of [["First", "line", "h2"], ["Pear", "Pea", "h2"], ["First", "First", "todo"], ["Apple", "ppl", "text"], ["Last", "line", "quote"]] as const) for (const byKeys of [false, true]) {
      let got = "";
      await act(NOTE, start, (v, b, at) => {
        const from = at + v.state.doc.resolve(at).parent.textContent.indexOf(word);
        v.dispatch(v.state.tr.setSelection(core0.TextSelection.create(v.state.doc, from, from + word.length)));
        const tr = (byKeys ? ops.turnAtCaret(v.state, kind) : ops.turnInto(v.state, b, kind))!;
        got = tr.selection.empty ? `the caret at ${tr.selection.$from.parentOffset}` : tr.doc.textBetween(tr.selection.from, tr.selection.to);
        return tr;
      });
      expect(`${start} → ${kind}: ${got}`).toBe(`${start} → ${kind}: ${word}`);
    }
    // Code keeps the words and drops their bold.
    expect(await act("Some **bold** words.\n", "Some", (v, _, at) => {
      v.dispatch(v.state.tr.setSelection(core0.TextSelection.create(v.state.doc, at + 5, at + 9)));
      return ops.turnAtCaret(v.state, "code")!.insertText("Z");
    })).toContain("Some Z words.");
  });

  test("kindOf names what Turn into marks", async () => {
    const kinds: (string | null)[] = [];
    for (const s of ["Ideas", "First", "Apple"]) await act(NOTE, s, (v, b) => { kinds.push(ops.kindOf(v.state.doc, b)); return null; });
    expect(kinds).toEqual(["h2", "text", "bullet"]);
  });
});

/** Opens `md`, selects the blocks from the one starting with `a` to the one starting with `h` (Esc,
 *  then ⇧↑ ⇧↓), runs `run` and returns the new Markdown and what is selected after. */
async function picked(md: string, a: string, h: string, run: (v: View) => void) {
  const root = document.createElement("div");
  document.body.appendChild(root);
  const editor = await ed.createEditor(root as unknown as HTMLElement, md, () => {});
  let sel = "";
  editor.action((ctx) => {
    const v = ctx.get(core.editorViewCtx);
    const at = (start: string) => {
      let pos = -1;
      v.state.doc.descendants((n, p) => {
        if (pos < 0 && n.isTextblock && n.textContent.startsWith(start)) pos = p + 1;
        return pos < 0;
      });
      return ops.blockAt(v.state.doc, pos)!.from;
    };
    v.dispatch(v.state.tr.setSelection(ops.selectBlocks(v.state.doc, at(a), at(h))!));
    run(v);
    const s = v.state.selection;
    sel = s instanceof ops.BlockSelection ? v.state.doc.textBetween(s.from, s.to, "|", "|") : `caret ${s.empty}`;
  });
  const out = ed.markdownOf(editor);
  editor.destroy();
  root.remove();
  return { md: out, sel };
}
/** A key press as the editor's plugins get it. */
const key = (v: View, k: string, shift = false, meta = false) =>
  v.someProp("handleKeyDown", (f) => f(v, { key: k, code: k.length === 1 ? `Key${k.toUpperCase()}` : k, shiftKey: shift, metaKey: meta, ctrlKey: false, altKey: false } as never));

describe("selected blocks (Esc, then ⇧↑ ⇧↓)", () => {
  test("items of one list stay items; taking in a block outside the list takes the whole list", async () => {
    expect((await picked(NOTE, "Apple", "Pear", () => {})).sel).toBe("Apple|Pear|Nested");
    expect((await picked(NOTE, "First", "Nested", () => {})).sel).toBe("First line.|Apple|Pear|Nested|Plum");
    // From a nested item back up past its parent: the parent and what follows.
    expect((await picked(NOTE, "Plum", "Nested", () => {})).sel).toBe("Pear|Nested|Plum");
  });

  test("Backspace and cut take them out whole; a whole list goes with its last item", async () => {
    expect((await picked(NOTE, "Apple", "Pear", (v) => v.dispatch(v.state.tr.deleteSelection()))).md).toBe("## Ideas\n\nFirst line.\n\n- Plum\n\nLast line.\n");
    expect((await picked(NOTE, "First", "Plum", (v) => v.dispatch(v.state.tr.deleteSelection()))).md).toBe("## Ideas\n\nLast line.\n");
    expect((await picked(NOTE, "Apple", "Plum", (v) => v.dispatch(v.state.tr.deleteSelection()))).md).toBe("## Ideas\n\nFirst line.\n\nLast line.\n");
  });

  test("move, duplicate and Turn into act on all of them, and they stay selected", async () => {
    const down = await picked(NOTE, "Apple", "Pear", (v) => v.dispatch(ops.moveBy(v.state, ops.selectedBlock(v.state)!, 1)!));
    expect(down.md).toBe("## Ideas\n\nFirst line.\n\n- Plum\n- Apple\n- Pear\n  - Nested\n\nLast line.\n");
    expect(down.sel).toBe("Apple|Pear|Nested");
    const twice = await picked(NOTE, "First", "First", (v) => v.dispatch(ops.duplicate(v.state, ops.selectedBlock(v.state)!)));
    expect(twice.md).toContain("First line.\n\nFirst line.\n\n- Apple");
    expect(twice.sel).toBe("First line.");
    const bullets = await picked("A.\n\nB.\n\n- C.\n", "A.", "B.", (v) => v.dispatch(ops.turnInto(v.state, ops.selectedBlock(v.state)!, "bullet")!));
    expect(bullets.md).toBe("- A.\n- B.\n- C.\n");
    expect(bullets.sel).toBe("A.|B.");
    const text = await picked(NOTE, "Pear", "Plum", (v) => v.dispatch(ops.turnInto(v.state, ops.selectedBlock(v.state)!, "text")!));
    expect(text.md).toBe("## Ideas\n\nFirst line.\n\n- Apple\n\nPear\n\n- Nested\n\nPlum\n\nLast line.\n");
    const kinds: (string | null)[] = [];
    await picked(NOTE, "Apple", "Plum", (v) => void kinds.push(ops.kindOf(v.state.doc, ops.selectedBlock(v.state)!)));
    await picked(NOTE, "First", "Apple", (v) => void kinds.push(ops.kindOf(v.state.doc, ops.selectedBlock(v.state)!)));
    expect(kinds).toEqual(["bullet", null]);
  });

  test("keys: ↑ ↓ step through blocks (into children going down), ⇧ grows, Enter types, typing does nothing", async () => {
    const walk = await picked(NOTE, "First", "First", (v) => ["ArrowDown", "ArrowDown", "ArrowDown"].forEach((k) => key(v, k)));
    expect(walk.sel).toBe("Nested");
    // Nested is already in once Pear is: the second ⇧↓ goes on to Plum.
    const grow = await picked(NOTE, "Apple", "Apple", (v) => (key(v, "ArrowDown", true), key(v, "ArrowDown", true)));
    expect(grow.sel).toBe("Apple|Pear|Nested|Plum");
    const typed = await picked(NOTE, "Apple", "Apple", (v) => expect(key(v, "x")).toBe(true));
    expect(typed.md).toBe(NOTE);
    expect((await picked(NOTE, "Apple", "Apple", (v) => key(v, "Enter"))).sel).toBe("caret true");
    expect((await picked(NOTE, "Apple", "Apple", (v) => key(v, "Escape"))).sel).toBe("caret true");
  });

  test("⌘A: the line's text, then every block; Backspace then leaves an empty note", async () => {
    const all = await picked(NOTE, "First", "First", (v) => {
      v.dispatch(v.state.tr.setSelection(core0.TextSelection.create(v.state.doc, v.state.selection.from + 2)));
      const cmdA = () => key(v, "a", false, true);
      cmdA();
      expect(v.state.doc.textBetween(v.state.selection.from, v.state.selection.to)).toBe("First line.");
      cmdA();
    });
    expect(all.sel.startsWith("Ideas|First line.|Apple")).toBe(true);
    expect((await picked(NOTE, "Ideas", "Last", (v) => v.dispatch(v.state.tr.deleteSelection()))).md.trim()).toBe("");
  });
});

describe("toggle headings", () => {
  const TH = "<details><summary><h2>Why it works</h2></summary>\n\nBecause.\n\n</details>\n";
  test("save as a heading inside the toggle's summary, and load back the same", async () => {
    expect(await act(TH, "Why", () => null)).toBe(TH);
    const kinds: (string | null)[] = [];
    await act(TH, "Why", (v, b) => { kinds.push(ops.kindOf(v.state.doc, b)); return null; });
    expect(kinds).toEqual(["th2"]);
    // A summary that is only partly a heading stays the toggle's text.
    const odd = "<details><summary><h2>A</h2> b</summary>\n\nC.\n\n</details>\n";
    expect(await act(odd, "<h2>", () => null)).toBe("<details><summary>&lt;h2&gt;A&lt;/h2&gt; b</summary>\n\nC.\n\n</details>\n");
  });

  test("Turn into: a line becomes a toggle heading, and back; a toggle keeps its body", async () => {
    expect(await act(NOTE, "First", (v, b) => ops.turnInto(v.state, b, "th1"))).toContain("<details><summary><h1>First line.</h1></summary>\n");
    expect(await act(TH, "Why", (v, b) => ops.turnInto(v.state, b, "toggle"))).toBe("<details><summary>Why it works</summary>\n\nBecause.\n\n</details>\n");
    expect(await act(TH, "Why", (v, b) => ops.turnInto(v.state, b, "h2"))).toBe("## Why it works\n\nBecause.\n");
    expect(await act("<details><summary>Why</summary>\n\nBecause.\n\n</details>\n", "Why", (v, b) => ops.turnInto(v.state, b, "th3"))).toBe(
      "<details><summary><h3>Why</h3></summary>\n\nBecause.\n\n</details>\n",
    );
  });
});


// Month 5, historian M12: the toggle stood empty over its text, so folding it hid nothing (Notion takes the section in).
test("a heading turned into a toggle heading takes in its text, to the next heading as high", async () => {
  const note = "Before.\n\n## Dig\n\nOne.\n\n### Smaller\n\n- Two\n\n## Next\n\nAfter.\n";
  const folded = "Before.\n\n<details><summary><h2>Dig</h2></summary>\n\nOne.\n\n### Smaller\n\n- Two\n\n</details>\n\n## Next\n\nAfter.\n";
  expect(await act(note, "Dig", (v, b) => ops.turnInto(v.state, b, "th2"))).toBe(folded);
  expect(await act(folded, "Dig", (v, b) => ops.turnInto(v.state, b, "h2"))).toBe(note);
  expect(await act(folded.replace("Before.", "### Top"), "Top", (v, b) => ops.turnInto(v.state, b, "th3"))).toMatch(/Top<\/h3><\/summary>\s*<\/details>\s*<details>/);
});

for (const kind of ["toggle", "th1", "th2", "th3", "code"] as const) {
  test(`turn into ${kind} retains inline equations through save, reopen and undo`, async () => {
    const input = "Equation $$x+1$$ and $$y^2$$\n";
    const out = await act(input, "Equation", (v, b) => ops.turnInto(v.state, b, kind));
    expect(out).toContain("x+1");
    expect(out).toContain("y^2");
    const reopened = await act(out, "Equation", () => null);
    expect(reopened).toBe(out);
    const history = await import("@milkdown/kit/prose/history");
    expect(await act(input, "Equation", (v, b) => {
      v.dispatch(ops.turnInto(v.state, b, kind)!);
      history.undo(v.state, v.dispatch);
      return null;
    })).toBe(input);
  });
}

for (const kind of ["toggle", "code"] as const) {
  test(`turn into ${kind} retains image and diagram references`, async () => {
    const out = await act('See ![Photo](images/photo.png "Caption") and ![Diagram](diagrams/map.excalidraw)\n', "See", (v, b) => ops.turnInto(v.state, b, kind));
    expect(out).toContain("images/photo.png");
    expect(out).toContain("diagrams/map.excalidraw");
    expect(out).toContain("Photo");
    expect(out).toContain("Caption");
    expect(await act(out, "See", () => null)).toBe(out);
  });
}

test("turning an empty inline equation into code makes an empty code block", async () => {
  const out = await act("Equation\n", "Equation", (v) => {
    const equation = v.state.schema.nodes.math_inline!.create({ value: "" });
    v.dispatch(v.state.tr.replaceWith(1, v.state.doc.firstChild!.nodeSize - 1, equation));
    return ops.turnInto(v.state, ops.blockAt(v.state.doc, 1)!, "code");
  });
  expect(out.trim()).toBe("```\n```");
});

// Notion: every block has its own handle, the lines in a toggle, a callout or a quote and those nested under a list
// item too, and moves, drags, selects and duplicates on its own, in and out of what holds it (F2279).
const TOG = "<details><summary>Why</summary>\n\nOne.\n\nTwo.\n\n</details>\n\nAfter.\n";
describe("blocks inside toggles, callouts, quotes and list items (Notion)", () => {
  test("a line in a toggle's body is its own block: delete, duplicate and Turn into take only it", async () => {
    expect(await act(TOG, "Two", (v, b) => ops.remove(v.state, b))).toBe("<details><summary>Why</summary>\n\nOne.\n\n</details>\n\nAfter.\n");
    expect(await act(TOG, "One", (v, b) => ops.duplicate(v.state, b))).toBe("<details><summary>Why</summary>\n\nOne.\n\nOne.\n\nTwo.\n\n</details>\n\nAfter.\n");
    expect(await act(TOG, "Two", (v, b) => ops.turnInto(v.state, b, "h2"))).toBe("<details><summary>Why</summary>\n\nOne.\n\n## Two.\n\n</details>\n\nAfter.\n");
    // Its title is the toggle's: the whole toggle.
    expect(await act(TOG, "Why", (v, b) => ops.remove(v.state, b))).toBe("After.\n");
  });

  test("the body's last line taken out leaves the toggle an empty line, as Notion's empty toggle", async () => {
    const one = "<details><summary>Why</summary>\n\nOne.\n\n</details>\n";
    const out = await act(one, "One", (v, b) => ops.remove(v.state, b));
    expect(out).toContain("<summary>Why</summary>");
    expect(out).not.toContain("One.");
  });

  test("⌘⇧↑ ↓ pass a sibling inside the body, and at its edge take the line out of the toggle", async () => {
    expect(await act(TOG, "Two", (v, b) => ops.moveBy(v.state, b, -1))).toBe("<details><summary>Why</summary>\n\nTwo.\n\nOne.\n\n</details>\n\nAfter.\n");
    expect(await act(TOG, "One", (v, b) => ops.moveBy(v.state, b, -1))).toBe("One.\n\n<details><summary>Why</summary>\n\nTwo.\n\n</details>\n\nAfter.\n");
    expect(await act(TOG, "Two", (v, b) => ops.moveBy(v.state, b, 1))).toBe("<details><summary>Why</summary>\n\nOne.\n\n</details>\n\nTwo.\n\nAfter.\n");
  });

  test("drag: a block goes into a toggle's body, under a list item, into a callout; an item into a toggle comes in a list", async () => {
    const into = (md: string, start: string, where: (doc: import("@milkdown/kit/prose/model").Node) => number) =>
      act(md, start, (v, b) => {
        const pos = where(v.state.doc);
        const g = ops.gaps(v.state.doc, b).find((x) => x.pos === pos);
        if (!g) throw new Error(`no gap at ${pos}: ${ops.gaps(v.state.doc, b).map((x) => x.pos)}`);
        return ops.moveTo(v.state, b, g);
      });
    const after = (text: string) => (doc: import("@milkdown/kit/prose/model").Node) => {
      let at = -1;
      doc.descendants((n, p) => void (at < 0 && n.isTextblock && n.textContent === text && (at = p + n.nodeSize)));
      return at;
    };
    expect(await into(TOG, "After", after("One."))).toBe("<details><summary>Why</summary>\n\nOne.\n\nAfter.\n\nTwo.\n\n</details>\n");
    expect(await into("- Apple\n- Pear\n\nMore.\n", "More", after("Apple"))).toBe("- Apple\n\n  More.\n- Pear\n");
    expect(await into("> [!note]\n> Lead\n\nMore.\n", "More", after("Lead"))).toBe("> [!note]\n> Lead\n>\n> More.\n");
    expect(await into(TOG + "\n- Item\n", "Item", after("Two."))).toContain("Two.\n\n- Item\n\n</details>");
  });

  test("a line under a list item, and a callout's or quote's later line, is its own block too", async () => {
    expect(await act("- Apple\n\n  More.\n- Pear\n", "More", (v, b) => ops.remove(v.state, b))).toBe("- Apple\n- Pear\n");
    expect(await act("> [!note]\n> Lead\n>\n> Child\n", "Child", (v, b) => ops.remove(v.state, b))).toBe("> [!note]\n> Lead\n");
    expect(await act("> Lead\n>\n> Child\n", "Child", (v, b) => ops.remove(v.state, b))).toBe("> Lead\n");
    // The lead line is the callout's own: the whole callout.
    expect(await act("Top.\n\n> [!note]\n> Lead\n>\n> Child\n", "Lead", (v, b) => ops.remove(v.state, b))).toBe("Top.\n");
  });

  test("selected lines in a body stay in it: ↓ steps into it, ⇧↓ grows inside it, ⌘D copies them there", async () => {
    const walk = await picked(TOG, "Why", "Why", (v) => key(v, "ArrowDown"));
    expect(walk.sel).toBe("One.");
    const both = await picked(TOG, "One", "Two", (v) => v.dispatch(ops.duplicate(v.state, ops.selectedBlock(v.state)!)));
    expect(both.md).toBe("<details><summary>Why</summary>\n\nOne.\n\nTwo.\n\nOne.\n\nTwo.\n\n</details>\n\nAfter.\n");
    expect(both.sel).toBe("One.|Two.");
    // Out past the toggle: the whole toggle and what follows.
    expect((await picked(TOG, "Two", "After", () => {})).sel).toBe("Why|One.|Two.|After.");
  });

  test("Turn into from the caret (/, ⌘⌥ keys) turns a body line as a block, a list item's later line too", async () => {
    const turned = await act(TOG, "Two", (v) => {
      let at = -1;
      v.state.doc.descendants((n, p) => void (at < 0 && n.textContent === "Two." && n.isTextblock && (at = p + 3)));
      return ops.turnAtCaret(v.state.apply(v.state.tr.setSelection(core0.TextSelection.create(v.state.doc, at))), "todo");
    });
    expect(turned).toBe("<details><summary>Why</summary>\n\nOne.\n\n- [ ] Two.\n\n</details>\n\nAfter.\n");
  });
});

test("⌥ held as a block drops puts a copy there, the block staying where it was (Notion's ⌥-drag)", async () => {
  expect(await act(NOTE, "Last", (v, b) => ops.moveTo(v.state, b, ops.gaps(v.state.doc, b).find((g) => g.pos === 0)!, true))).toBe(
    "Last line.\n\n## Ideas\n\nFirst line.\n\n- Apple\n- Pear\n  - Nested\n- Plum\n\nLast line.\n",
  );
});

describe("the ⋮⋮ menu's Color, and /red (Notion; F2282)", () => {
  type Menu = import("../src/Menu").MenuAction[];
  const pick = (menu: Menu, ...ids: string[]) => {
    let rows = menu;
    for (const id of ids.slice(0, -1)) rows = rows.find((a) => a.id === id)!.sub!;
    return rows.find((a) => a.id === ids.at(-1))!;
  };
  let m: typeof import("../src/editor/block-menu");
  beforeAll(async () => void (m = await import("../src/editor/block-menu")));
  const menuOf = (v: View, b: import("../src/editor/blockops").Block) => {
    v.dispatch(v.state.tr.setSelection(ops.selectBlocks(v.state.doc, b.from, b.from)!));
    return m.blockMenu(v, { move: [] });
  };

  test("Color paints all of the block's text, a colour or a background, and ticks the one it has", async () => {
    let ticked: (string | undefined)[] = [];
    const md = await act("Some *words* here.\n\nNext.\n", "Some", (v, b) => {
      pick(menuOf(v, b), "color", "text-red").run();
      pick(menuOf(v, ops.blockAt(v.state.doc, 2)!), "color", "back-blue").run();
      const now = menuOf(v, ops.blockAt(v.state.doc, 2)!);
      ticked = pick(now, "color", "text-red").checked ? ["text-red"] : [];
      if (pick(now, "color", "back-blue").checked) ticked.push("back-blue");
      if (pick(now, "color", "text-default").checked) ticked.push("text-default");
      return null;
    });
    expect(md).toBe('<mark data-color="blue"><span data-color="red">Some *words* here.</span></mark>\n\nNext.\n');
    expect(ticked).toEqual(["text-red", "back-blue"]);
  });

  test("Default takes the colour off the whole block; a block of two colours ticks neither", async () => {
    let ticked = true;
    const md = await act('<span data-color="red">Some</span> <span data-color="blue">words</span>\n', "Some", (v, b) => {
      ticked = !!pick(menuOf(v, b), "color", "text-red").checked || !!pick(menuOf(v, b), "color", "text-blue").checked;
      pick(menuOf(v, b), "color", "text-default").run();
      return null;
    });
    expect(ticked).toBe(false);
    expect(md).toBe("Some words\n");
  });

  test("/red paints the caret's block, in a list only its item", async () => {
    const md = await act("- Apple\n- Pear\n", "Pear", (v, b) => {
      v.dispatch(v.state.tr.setSelection(core0.TextSelection.create(v.state.doc, b.from + 3)));
      return m.paintCaretBlock(v.state, { on: "back", color: "green" });
    });
    expect(md).toBe('- Apple\n- <mark data-color="green">Pear</mark>\n');
  });
});

describe("review: picked blocks in a toggle, a closed toggle, /red on an empty line", () => {
  const T = "<details><summary>T</summary>\n\nFirst.\n\n---\n\n- only\n\n</details>\n\nAfter.\n";
  const find = (v: View, name: string) => {
    let at = -1;
    v.state.doc.descendants((n, p) => {
      if (at < 0 && n.type.name === name) at = p;
      return at < 0;
    });
    return at;
  };

  test("a divider, and a list of one, in a toggle's body are picked alone by the ⋮⋮, not the whole toggle", async () => {
    let picked: string[] = [];
    await act(T, "First", (v) => {
      for (const name of ["hr", "bullet_list"]) {
        const at = find(v, name);
        const sel = ops.selectBlocks(v.state.doc, at, at)!;
        picked.push(`${v.state.doc.nodeAt(sel.from)!.type.name}:${sel.from === at && sel.to === at + v.state.doc.nodeAt(at)!.nodeSize}`);
      }
      return null;
    });
    expect(picked).toEqual(["hr:true", "bullet_list:true"]);
  });

  test("a closed toggle's body is no place to drop and no stop for ↓", async () => {
    const { spot } = await import("../src/editor/BlockHandle");
    const { step, folded } = await import("../src/editor/blocksel");
    let drops = 0;
    let stops: string[] = [];
    await act(T, "After", (v, b) => {
      const toggle = find(v, "toggle");
      (v.nodeDOM(toggle) as HTMLElement).classList.add("closed");
      const inBody = ops.gaps(v.state.doc, b).filter((g) => g.pos > toggle && g.pos < toggle + v.state.doc.nodeAt(toggle)!.nodeSize);
      drops = inBody.filter((g) => spot(v, g)).length;
      v.dispatch(v.state.tr.setSelection(ops.selectBlocks(v.state.doc, 0, 0)!));
      stops.push(v.state.doc.nodeAt(step(v.state, 1, false, (p) => folded(v, p)).from)!.textContent);
      (v.nodeDOM(toggle) as HTMLElement).classList.remove("closed");
      stops.push(v.state.doc.nodeAt(step(v.state, 1, false, (p) => folded(v, p)).from)!.textContent);
      return null;
    });
    expect(drops).toBe(0);
    // Closed: from the toggle past it; open: into its body.
    expect(stops).toEqual(["After.", "First."]);
  });

  test("/red on an empty line colours what he types next (Notion)", async () => {
    const m = await import("../src/editor/block-menu");
    const md = await act("Before.\n\nAfter.\n", "After", (v, b) => {
      const tr = v.state.tr.insert(b.from, v.state.schema.nodes.paragraph!.create());
      v.dispatch(tr.setSelection(core0.TextSelection.create(tr.doc, b.from + 1)));
      v.dispatch(m.paintCaretBlock(v.state, { on: "text", color: "red" })!);
      return v.state.tr.insertText("hello");
    });
    expect(md).toBe('Before.\n\n<span data-color="red">hello</span>\n\nAfter.\n');
  });
});

test("a click below the note puts the caret on a new empty line (Notion), reuses one it ends in, and an empty one saves as nothing", async () => {
  const n = await import("../src/editor/notion");
  const typed = await act("Last line.\n", "Last", (v) => {
    v.dispatch(n.lineAtEnd(v.state));
    return v.state.tr.insertText("New");
  });
  expect(typed).toBe("Last line.\n\nNew\n");
  let size = 0;
  const left = await act("Last line.\n", "Last", (v) => {
    v.dispatch(n.lineAtEnd(v.state));
    v.dispatch(n.lineAtEnd(v.state));
    size = v.state.doc.childCount;
    return null;
  });
  expect(size).toBe(2);
  expect(left.trim()).toBe("Last line.");
});

describe("a block's own menu", () => {
  const extras = () => import("../src/editor/block-extras");
  const TODO = "Plan.\n\n- [x] Read\n- [ ] Quiz\n  - [x] Part one\n- [x] Explain\n\nEnd.\n";
  test("the ticked to-dos go at once, or are all unticked to use the list again", async () => {
    const x = await extras();
    await act(TODO, "Quiz", (v, b) => (expect(x.tickedIn(v.state.doc, b)).toHaveLength(3), null));
    expect(await act(TODO, "Quiz", (v, b) => x.dropTicked(v.state, b))).toBe("Plan.\n\n- [ ] Quiz\n\nEnd.\n");
    expect(await act(TODO, "Read", (v, b) => x.untick(v.state, b))).toBe("Plan.\n\n- [ ] Read\n- [ ] Quiz\n  - [ ] Part one\n- [ ] Explain\n\nEnd.\n");
    expect((await act("Plan.\n\n- [x] Read\n- [x] Quiz\n\nEnd.\n", "Read", (v, b) => x.dropTicked(v.state, b))).replace(/\n+/g, "\n")).toBe("Plan.\nEnd.\n");
  });
  test("a callout's sign and a code block's language are saved in the file", async () => {
    const x = await extras();
    expect(await act("> [!note]\n> Words.\n", "Words", (v) => x.setAttr(v.state, ops.blockAt(v.state.doc, 0)!, "kind", "tip"))).toBe("> [!tip]\n> Words.\n");
    expect(await act("```\nx = 1\n```\n", "x", (v, b) => x.setAttr(v.state, b, "language", "python"))).toBe("```python\nx = 1\n```\n");
  });
  test("only a picture alone in its block can be replaced, and never a drawing", async () => {
    const x = await extras();
    await act("Top\n\n![](images/a.png)\n\n![Diagram](diagrams/d.excalidraw)\n", "Top", (v) => {
      const at: (number | null)[] = [];
      v.state.doc.forEach((n, p) => void at.push(x.pictureIn({ from: p, to: p + n.nodeSize, node: n, item: false })));
      expect(at).toEqual([null, 1, null]);
      return null;
    });
  });
  test("a link's menu takes all of its words, bold ones too", async () => {
    const { linkMenu } = await import("../src/editor/object-menu");
    const md = "See [the **whole** page](https://quarry.example/a) now.\n";
    const out = await act(md, "See", (v) => {
      const mark = v.state.doc.nodeAt(6)!.marks.find((m) => m.type.name === "link")!;
      const list = linkMenu(v, { from: 5, to: 19, href: "https://quarry.example/a", mark }, { open: () => {}, edit: () => {} });
      expect(list.map((a) => a.label)).toEqual(["Open in browser", "Copy link", "Edit link…", "Remove link"]);
      return null;
    });
    expect(out).toBe(md);
  });
});
