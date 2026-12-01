import { beforeAll, expect, test } from "bun:test";
import { Window } from "happy-dom";

const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle"] as const) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
(globalThis as Record<string, unknown>).requestAnimationFrame = (f: () => void) => setTimeout(f, 0);
let ed: typeof import("../src/editor/editor");
let core: typeof import("@milkdown/kit/core");
let pm: typeof import("@milkdown/kit/prose/state");
beforeAll(async () => {
  ed = await import("../src/editor/editor");
  core = await import("@milkdown/kit/core");
  pm = await import("@milkdown/kit/prose/state");
});

async function paste(md: string, plain: string, html = "", select = 0) {
  const root = document.createElement("div");
  document.body.append(root);
  const editor = await ed.createEditor(root, md, () => {});
  try {
    const view = editor.action((ctx) => ctx.get(core.editorViewCtx));
    let at = 1;
    view.state.doc.descendants((node, pos) => {
      if (node.isText && node.text?.startsWith("KEEP")) at = pos;
    });
    view.dispatch(view.state.tr.setSelection(pm.TextSelection.create(view.state.doc, at, at + select)));
    const event = new w.Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: {
      getData: (type: string) => type === "text/plain" ? plain : type === "text/html" ? html : "",
      files: [], items: [], types: html ? ["text/plain", "text/html"] : ["text/plain"],
    } });
    view.dom.dispatchEvent(event as unknown as Event);
    return { markdown: ed.markdownOf(editor), doc: view.state.doc };
  } finally {
    await editor.destroy();
    root.remove();
  }
}

for (const newline of ["\n", "\r\n", "\r"]) {
  for (const selected of [0, 2]) {
    test(`plain multiline paste at a table caret preserves unselected text (${JSON.stringify(newline)}, selected=${selected})`, async () => {
      const out = await paste("| A | B |\n| - | - |\n| KEEP | NEIGHBOR |", `First${newline}Second`, "", selected);
      expect(out.doc.firstChild!.child(1).childCount).toBe(2);
      expect(out.doc.firstChild!.child(1).child(0).textContent).toBe(`First Second${selected ? "EP" : "KEEP"}`);
      expect(out.doc.firstChild!.child(1).child(1).textContent).toBe("NEIGHBOR");
    });
  }
}

async function reopen(markdown: string) {
  const root = document.createElement("div");
  document.body.append(root);
  const editor = await ed.createEditor(root, markdown, () => {});
  try {
    return editor.action((ctx) => ctx.get(core.editorViewCtx).state.doc);
  } finally {
    await editor.destroy();
    root.remove();
  }
}

function rows(doc: import("@milkdown/kit/prose/model").Node) {
  const out: string[][] = [];
  doc.firstChild!.forEach((row) => {
    const cells: string[] = [];
    row.forEach((cell) => cells.push(cell.textContent));
    out.push(cells);
  });
  return out;
}

for (const span of ["2", "0"]) {
  test(`pasted row spans (${span}) keep values under their headings after reopening`, async () => {
    const out = await paste("", "Group\tValue\nAlpha\tBeta\n\tGamma", `<table><thead><tr><th>Group</th><th>Value</th></tr></thead><tbody><tr><td rowspan="${span}"><strong>Alpha</strong></td><td>Beta</td></tr><tr><td>Gamma</td></tr></tbody></table>`);
    const expected = [["Group", "Value"], ["Alpha", "Beta"], ["Alpha", "Gamma"]];
    expect(rows(out.doc)).toEqual(expected);
    expect(rows(await reopen(out.markdown))).toEqual(expected);
  });
}

test("pasted combined row and column spans expand to rectangular cells", async () => {
  const out = await paste("", "Group\tDetail\tValue", '<table><tr><th>Group</th><th>Detail</th><th>Value</th></tr><tr><td rowspan="2" colspan="2">Alpha</td><td>Beta</td></tr><tr><td>Gamma</td></tr></table>');
  const expected = [["Group", "Detail", "Value"], ["Alpha", "Alpha", "Beta"], ["Alpha", "Alpha", "Gamma"]];
  expect(rows(out.doc)).toEqual(expected);
  expect(rows(await reopen(out.markdown))).toEqual(expected);
});

for (const content of [
  '<p><strong>Alpha</strong></p><p><a href="https://example.com">Beta</a></p>',
  '<div><p><strong>Alpha</strong></p><div><a href="https://example.com">Beta</a></div></div>',
  '<ul><li><strong>Alpha</strong></li><li><a href="https://example.com">Beta</a></li></ul>',
]) {
  test(`pasted block content stays in one table cell (${content.slice(0, 12)})`, async () => {
    const out = await paste("", "Title\nAlpha\nBeta", `<table><tr><th>Title</th></tr><tr><td>${content}</td></tr></table>`);
    const expected = [["Title"], ["Alpha Beta"]];
    expect(rows(out.doc)).toEqual(expected);
    expect(rows(await reopen(out.markdown))).toEqual(expected);
    expect(out.markdown).toContain("**Alpha**");
    expect(out.markdown).toContain("[Beta](https://example.com)");
  });
}

test("pasted paragraphs and row spans are normalized together without moving neighbors", async () => {
  const out = await paste("", "Group\tValue", '<table><tr><th>Group</th><th>Value</th></tr><tr><td rowspan="2"><p>Alpha</p><p>Beta</p></td><td>One</td></tr><tr><td>Two</td></tr></table>');
  const expected = [["Group", "Value"], ["Alpha Beta", "One"], ["Alpha Beta", "Two"]];
  expect(rows(out.doc)).toEqual(expected);
  expect(rows(await reopen(out.markdown))).toEqual(expected);
});

test("formatted paragraphs pasted at the caret in a table cell go into that cell, and its neighbour keeps its words (real-use round 11)", async () => {
  const out = await paste("| A | B |\n| --- | --- |\n| KEEP Reread | Today |\n", "Check errors\nExplain again", "<p><b>Check errors</b></p><p><i>Explain again</i></p>");
  const expected = [["A", "B"], ["Check errors Explain againKEEP Reread", "Today"]];
  expect(rows(out.doc)).toEqual(expected);
  expect(rows(await reopen(out.markdown))).toEqual(expected);
  expect(out.markdown).toContain("**Check errors**");
});

test("formatted paragraphs pasted over a word picked in a table cell replace that word only (real-use round 12)", async () => {
  const out = await paste("| A | B |\n| --- | --- |\n| KEEP Recall | Tuesday |\n", "Check gaps\nExplain again", "<p><b>Check gaps</b></p><p><i>Explain again</i></p>", 4);
  const expected = [["A", "B"], ["Check gaps Explain again Recall", "Tuesday"]];
  expect(rows(out.doc)).toEqual(expected);
  expect(rows(await reopen(out.markdown))).toEqual(expected);
});

test("a formatted list pasted over a selection that runs into the next cell stays in the first cell, and the table stays whole (real-use round 12)", async () => {
  const out = await paste("| A | B |\n| --- | --- |\n| KEEP one | Tuesday |\n| two | Wednesday |\n", "Retrieve\nCompare", '<ul><li>Retrieve</li><li><a href="https://example.com">Compare</a></li></ul>', 14);
  expect(rows(out.doc).length).toBe(3);
  expect(rows(out.doc)[2]).toEqual(["two", "Wednesday"]);
  expect(rows(out.doc)[1]![0]).toBe("Retrieve Compare");
  expect(out.doc.childCount).toBeLessThanOrEqual(2);
});

test("pasted [[Title]] text becomes the link typing makes, for a title that is exactly one source's or skill's (real-use rounds 9 to 13)", async () => {
  const { linkTitles } = await import("../src/editor/paste-links");
  const root = document.createElement("div");
  document.body.append(root);
  const editor = await ed.createEditor(root, "See [[the testing effect]] and [[Nothing Called This]], [[Twice]] and `[[Learning]]`, then [[Learning]].", () => {});
  try {
    const view = editor.action((ctx) => ctx.get(core.editorViewCtx));
    const targets = [
      { kind: "item" as const, id: "01A", title: "The Testing Effect" },
      { kind: "skill" as const, id: "learning", title: "Learning" },
      { kind: "item" as const, id: "01B", title: "Twice" },
      { kind: "item" as const, id: "01C", title: "Twice" },
    ];
    const linked = view.state.doc.copy(linkTitles(view.state.doc.content, view.state.schema.marks.link!, targets));
    const links: [string, string][] = [];
    linked.descendants((n) => void n.marks.forEach((m) => m.type.name === "link" && links.push([n.text ?? "", String(m.attrs.href)])));
    // The source's own capitals; a title no source has, one two sources share, and one in code stay as pasted.
    expect(links).toEqual([["The Testing Effect", "ore:item/01A"], ["Learning", "ore:skill/learning"]]);
    expect(linked.textContent).toBe("See The Testing Effect and [[Nothing Called This]], [[Twice]] and [[Learning]], then Learning.");
  } finally {
    await editor.destroy();
    root.remove();
  }
});
