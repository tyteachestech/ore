import { beforeAll, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";

// Notion's editing behaviours on the real note editor, headless: each case starts from a note, puts
// the caret at ‸ (or selects ‹…›), types, presses keys or pastes as a keyboard would, and checks the
// saved Markdown. The checklist they come from: docs/reviews/2026-11-06-notion-parity.md.
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle", "KeyboardEvent", "DOMParser"] as const) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
(globalThis as Record<string, unknown>).requestAnimationFrame = (f: () => void) => setTimeout(f, 0);

let ed: typeof import("../src/editor/editor");
let core: typeof import("@milkdown/kit/core");
let pm: typeof import("@milkdown/kit/prose/state");
beforeAll(async () => {
  pm = await import("@milkdown/kit/prose/state");
  ed = await import("../src/editor/editor");
  core = await import("@milkdown/kit/core");
});

type View = import("@milkdown/kit/prose/view").EditorView;
/** A string types it, one key at a time; `{Key}` presses a key (`{Mod-z}`, `{Shift-Tab}`); `paste` pastes; `atOnce` is one
 *  input event with all its words (dictation, a text replacement), in place of the `over` letters before the caret. */
type Step = string | { key: string } | { paste: string; html?: boolean } | { clip: Record<string, string> } | { tab: "Tab" | "Shift-Tab" } | { atOnce: string; over?: number };
const MAC = /Mac|iP(hone|[oa]d)/.test(globalThis.navigator?.platform ?? "");

function press(v: View, combo: string): boolean {
  const parts = combo.split("-");
  const key = parts.pop()!;
  const has = (m: string) => parts.includes(m);
  const e = new KeyboardEvent("keydown", {
    key,
    shiftKey: has("Shift"),
    altKey: has("Alt"),
    metaKey: has("Meta") || (has("Mod") && MAC),
    ctrlKey: has("Ctrl") || (has("Mod") && !MAC),
    cancelable: true,
  });
  return !!v.someProp("handleKeyDown", (f) => f(v, e as never));
}

function type(v: View, text: string, over = 0, atOnce = false) {
  for (const ch of atOnce ? [text] : text) {
    const { from: caret, to } = v.state.selection;
    const from = caret - over;
    const insert = () => v.state.tr.insertText(ch, from, to);
    if (!v.someProp("handleTextInput", (f) => f(v, from, to, ch, insert))) v.dispatch(insert());
  }
}

/** Runs the steps on `md`; the saved Markdown, and each key's handled flag (false: the browser's own). */
async function run(md: string, steps: Step[], probe?: (state: import("@milkdown/kit/prose/state").EditorState, view: View) => string | null, plugins: import("@milkdown/kit/ctx").MilkdownPlugin[] = []) {
  const root = document.createElement("div");
  document.body.appendChild(root);
  const marks = [...md.matchAll(/[‸‹›]/g)];
  const editor = await ed.createEditor(root as unknown as HTMLElement, md.replace(/[‸‹›]/g, "⁂"), () => {}, plugins);
  const handled: boolean[] = [];
  let hint = null as string | null;
  editor.action((ctx) => {
    const v: View = ctx.get(core.editorViewCtx);
    // The markers, found in the document and taken out.
    const at: number[] = [];
    for (let i = 0; i < marks.length; i++) {
      let pos = -1;
      v.state.doc.descendants((n, p) => void (pos < 0 && n.isText && n.text!.includes("⁂") && (pos = p + n.text!.indexOf("⁂"))));
      v.dispatch(v.state.tr.delete(pos, pos + 1).setMeta("addToHistory", false));
      at.push(pos);
    }
    if (at.length) v.dispatch(v.state.tr.setSelection(pm.TextSelection.create(v.state.doc, at[0]!, (at[1] ?? at[0]!) - (at.length > 1 ? 0 : 0))).setMeta("addToHistory", false));
    for (const s of steps) {
      if (typeof s === "string") {
        const k = s.match(/^\{(.+)\}$/);
        if (k) handled.push(press(v, k[1]!));
        else type(v, s);
      } else if ("key" in s) handled.push(press(v, s.key));
      else if ("atOnce" in s) type(v, s.atOnce, s.over, true);
      else if ("clip" in s) {
        // A paste with all the types an app puts on the clipboard (VS Code: text, HTML and its own data).
        const e = Object.assign(new Event("paste"), { clipboardData: { getData: (t: string) => s.clip[t] ?? "" } });
        if (s.clip["text/html"]) v.pasteHTML(s.clip["text/html"], e as never);
        else v.pasteText(s.clip["text/plain"] ?? "", e as never);
      }
      else if ("tab" in s) {
        // A real key event on the editor, so the handlers around it run too: handled means the browser won't move focus.
        const e = new KeyboardEvent("keydown", { key: "Tab", shiftKey: s.tab === "Shift-Tab", bubbles: true, cancelable: true });
        v.dom.dispatchEvent(e);
        handled.push(e.defaultPrevented);
      }
      else {
        // A paste event as the browser gives it, with the clipboard's text and HTML.
        const data = { "text/plain": s.html ? "" : s.paste, "text/html": s.html ? s.paste : "" } as Record<string, string>;
        const e = Object.assign(new Event("paste"), { clipboardData: { getData: (t: string) => data[t] ?? "" } });
        if (s.html) v.pasteHTML(s.paste, e as never);
        else v.pasteText(s.paste, e as never);
      }
    }
    if (probe) hint = probe(v.state, v);
  });
  const out = ed.markdownOf(editor);
  editor.destroy();
  root.remove();
  return { md: out.trim(), handled, hint };
}
const md = async (start: string, ...steps: Step[]) => (await run(start, steps)).md;

describe("markdown shortcuts at the start of a block", () => {
  test("# ## ### make headings, also before text already on the line", async () => {
    expect(await md("‸", "# Title")).toBe("# Title");
    expect(await md("‸", "### Small")).toBe("### Small");
    expect(await md("‸Text after", "# ")).toBe("# Text after");
    expect(await md("# ‸Title", "## ")).toBe("## Title");
  });

  test("# in a list item turns the item into a heading, splitting the list around it", async () => {
    expect(await md("1. What is AI?\n2. ‸The Foundations\n3. Next", "# ")).toBe("1. What is AI?\n\n# The Foundations\n\n1. Next");
    expect(await md("- a\n- ‸b", "## ")).toBe("- a\n\n## b");
    expect(await md("- ‸b", "### ")).toBe("### b");
    // A list in a toggle's body: the item turns there, the toggle stays.
    expect(await md("<details><summary>T</summary>\n\n1. a\n2. ‸b\n\n</details>", "# ")).toBe("<details><summary>T</summary>\n\n1. a\n\n# b\n\n</details>");
  });

  test("[words](address) typed out is that link, and what follows is not", async () => {
    expect(await md("‸", "See [the docs](https://ore.app/a) now")).toBe("See [the docs](https://ore.app/a) now");
    expect(await md("- a\n- ‸", "[the docs](https://ore.app/a)")).toBe("- a\n- [the docs](https://ore.app/a)");
    expect(await md("‸", "`[a](https://ore.app)` x")).toBe("`[a](https://ore.app)` x");
  });

  test("- 1. [] in a list item switch its kind", async () => {
    expect(await md("1. a\n2. ‸b", "- ")).toBe("1. a\n\n- b");
    expect(await md("- a\n- ‸b", "1. ")).toBe("- a\n\n1. b");
    expect(await md("- a\n- ‸b", "[] ")).toBe("- a\n- [ ] b");
  });

  test("- * + 1. make lists, [] a to-do", async () => {
    for (const m of ["-", "*", "+"]) expect(await md("‸", `${m} a`)).toBe("- a");
    expect(await md("‸", "1. a")).toBe("1. a");
    expect(await md("‸", "[] a")).toBe("- [ ] a");
  });

  test("a. and i. make a numbered list too, as in Notion; Markdown numbers it", async () => {
    expect(await md("‸", "a. x")).toBe("1. x");
    expect(await md("‸", "i. x")).toBe("1. x");
    expect(await md("- ‸y", "a. ")).toBe("1. y");
    expect(await md("Say ‸", "a. x")).toBe("Say a. x");
  });

  test('" makes a quote, also in a list item', async () => {
    expect(await md("‸", '" Said')).toBe("> Said");
    expect(await md("- a\n- ‸b", '" ')).toBe("- a\n\n> b");
  });

  test("> makes a toggle (Notion), its line the title; in a list item, and inside a quote", async () => {
    expect(await md("‸", "> Why")).toMatch(/^<details><summary>Why<\/summary>/);
    expect(await md("‸Why it works", "> ")).toMatch(/^<details><summary>Why it works<\/summary>/);
    expect(await md("- a\n- ‸b", "> ")).toMatch(/^- a\n\n<details><summary>b<\/summary>/);
    expect(await md("> a\n>\n> ‸b", "> ")).toMatch(/^> a\n>\n> <details><summary>b<\/summary>/);
  });

  test("``` makes a code block, with its language; in a list item too", async () => {
    expect(await md("‸", "``` x")).toBe("```\nx\n```");
    expect(await md("‸", "```ts x")).toBe("```ts\nx\n```");
    expect(await md("- a\n- ‸b", "``` ")).toBe("- a\n\n```\nb\n```");
  });

  test("--- makes a divider", async () => {
    expect(await md("Above\n\n‸", "---")).toMatch(/^Above\n\n---/);
  });

  test("inside a quote, callout and toggle the shortcuts make blocks there", async () => {
    expect(await md("> a\n>\n> ‸b", "# ")).toBe("> a\n>\n> # b");
    expect(await md("> [!note]\n> ‸b", "- ")).toBe("> [!note]\n>\n> - b");
    expect(await md("<details><summary>T</summary>\n\n‸b\n\n</details>", "- ")).toBe("<details><summary>T</summary>\n\n- b\n\n</details>");
  });

  test("in a table cell they stay text", async () => {
    const out = await md("| A | B |\n| - | - |\n| ‸x | y |", "# ");
    expect(out).toContain("# x");
    expect(out).toContain("| ");
  });

  test("mid-line they stay text", async () => {
    expect(await md("Some ‸", "# not")).toMatch(/^Some \\?# not$/);
  });
});

describe("inline shortcuts", () => {
  test("**bold** *italic* `code` ~strike~ ~~strike~~", async () => {
    expect(await md("‸", "**bold** x")).toBe("**bold** x");
    expect(await md("‸", "*it* x")).toMatch(/^[*_]it[*_] x$/);
    expect(await md("‸", "`code` x")).toBe("`code` x");
    expect(await md("‸", "~s~ x")).toMatch(/^~~?s~~? x$/);
    expect(await md("‸", "~~s~~ x")).toMatch(/^~~?s~~? x$/);
  });

  test("a typed web address becomes a link when the space after it is typed", async () => {
    expect(await md("‸", "see https://ore.app/x now")).toMatch(/^see (<https:\/\/ore\.app\/x>|\[https:\/\/ore\.app\/x\]\(https:\/\/ore\.app\/x\)) now$/);
  });

  const LINKED = /(?:<https:\/\/ore\.app\/x>|\[https:\/\/ore\.app\/x\]\(https:\/\/ore\.app\/x\))/;
  const plain = (s: string) => s.replace(LINKED, "LINK");
  test("Enter right after a web address links it and still starts the next line (F2806)", async () => {
    expect(plain(await md("‸", "Read https://ore.app/x", "{Enter}", "Line two"))).toBe("Read LINK\n\nLine two");
    expect(plain(await md("‸", "Read https://ore.app/x.", "{Enter}", "Line two"))).toBe("Read LINK.\n\nLine two");
    expect(plain(await md("- ‸", "https://ore.app/x", "{Enter}", "Two"))).toBe("- LINK\n- Two");
    expect(plain(await md("- [ ] ‸", "https://ore.app/x", "{Enter}", "Two"))).toBe("- [ ] LINK\n- [ ] Two");
  });

  test("a web address that comes in one go with its space keeps its words and the line above (F2807)", async () => {
    expect(plain(await md("The line above\n\n‸", { atOnce: "https://ore.app/x " }, "now"))).toBe("The line above\n\nLINK now");
    expect(plain(await md("The line above\n\n‸", { atOnce: "Then read https://ore.app/x. " }, "now"))).toBe("The line above\n\nThen read LINK. now");
    expect(plain(await md("Above\n\nSee ‸", { atOnce: "https://ore.app/x " }, "now"))).toBe("Above\n\nSee LINK now");
    expect(plain(await md("Above\n\nSee https:‸", { atOnce: "//ore.app/x, " }, "now"))).toBe("Above\n\nSee LINK, now");
    // A text replacement puts it in place of its shortcut.
    expect(plain(await md("Above\n\nSee xx‸", { atOnce: "https://ore.app/x ", over: 2 }, "now"))).toBe("Above\n\nSee LINK now");
  });

  test("the space after a web address is outside its link, and ⌘Z right after takes back only the link", async () => {
    const linked = (steps: Step[]) => run("‸", steps, (s) => {
      let at = "";
      s.doc.descendants((n) => void (n.isText && n.marks.some((m) => m.type.name === "link") && (at += n.text)));
      return at;
    });
    expect((await linked(["https://ore.app/x now"])).hint).toBe("https://ore.app/x");
    const back = await linked(["https://ore.app/x ", { key: "Mod-z" }]);
    expect(back.hint).toBe("");
    expect(back.md).toContain("https://ore.app/x");
    // Enter after it starts the next line and leaves them plain.
    expect((await linked(["https://ore.app/x ", { key: "Mod-z" }, "{Enter}"])).hint).toBe("");
  });
});

describe("Enter", () => {
  test("at the end of a heading starts text", async () => {
    expect(await md("# T‸", "{Enter}", "x")).toBe("# T\n\nx");
  });

  test("on an empty item leaves the list; nested, it outdents", async () => {
    expect(await md("- a‸", "{Enter}", "{Enter}", "x")).toBe("- a\n\nx");
    expect(await md("- a\n  - b‸", "{Enter}", "{Enter}", "x")).toMatch(/^- a\n  - b\n- x$/);
  });

  test("after a to-do, ticked or not, starts an unticked one", async () => {
    expect(await md("- [x] a‸", "{Enter}", "b")).toBe("- [x] a\n- [ ] b");
    expect(await md("- [ ] a‸", "{Enter}", "b")).toBe("- [ ] a\n- [ ] b");
  });

  test("after a numbered item starts the next number", async () => {
    expect(await md("1. a‸", "{Enter}", "b")).toBe("1. a\n2. b");
  });

  test("in a quote starts text below it (Shift-Enter breaks the line inside)", async () => {
    expect(await md("> a‸", "{Enter}", "x")).toBe("> a\n\nx");
    expect(await md("> a‸", "{Shift-Enter}", "x")).toMatch(/^> a(\\|  )\n> x$/);
  });
});

describe("Backspace at the start of a block", () => {
  test("a heading of any level becomes text", async () => {
    expect(await md("# ‸Title", "{Backspace}")).toBe("Title");
    expect(await md("## ‸Title", "{Backspace}")).toBe("Title");
  });

  test("a list item or to-do becomes text, leaving the list", async () => {
    expect(await md("- a\n- ‸b", "{Backspace}")).toBe("- a\n\nb");
    expect(await md("- [ ] ‸a", "{Backspace}")).toBe("a");
    expect(await md("1. ‸a\n2. b", "{Backspace}")).toBe("a\n\n1. b");
  });

  test("a nested item becomes text under its parent", async () => {
    expect(await md("- a\n  - ‸b", "{Backspace}")).toBe("- a\n\n  b");
  });

  test("a quote or callout becomes text", async () => {
    expect(await md("> ‸a", "{Backspace}")).toBe("a");
    expect(await md("> [!note]\n> ‸a", "{Backspace}")).toBe("a");
  });

  test("a toggle becomes text, its body kept below", async () => {
    expect(await md("<details><summary>‸T</summary>\n\nbody\n\n</details>", "{Backspace}")).toBe("T\n\nbody");
  });

  test("text joins the block above it", async () => {
    expect(await md("# T\n\n‸x", "{Backspace}")).toBe("# Tx");
    expect(await md("- a\n\n‸b", "{Backspace}")).toBe("- ab");
  });

  // Notion: Backspace under an image or embed selects it, and only a second Backspace deletes it (Tyler, 2026-11-07).
  test("under a diagram, the first Backspace selects it and the second deletes it", async () => {
    const D = "![Diagram](diagrams/d.excalidraw)";
    const picked = (st: import("@milkdown/kit/prose/state").EditorState) => (st.selection instanceof pm.NodeSelection ? st.selection.node.type.name : null);
    for (const start of [`${D}\n\n‸`, `${D}\n\n‸x`]) {
      const once = await run(start, ["{Backspace}"], picked);
      expect(once.md).toContain(D);
      expect(once.hint).toBe("image");
      const twice = await run(start, ["{Backspace}", "{Backspace}"]);
      expect(twice.md).not.toContain(D);
    }
    // The line under it stays a line of its own.
    expect((await run(`${D}\n\n‸x`, ["{Backspace}"])).md).toBe(`${D}\n\nx`);
    // ⌘Z brings a deleted diagram back.
    expect(await md(`${D}\n\n‸x`, "{Backspace}", "{Backspace}", "{Mod-z}")).toContain(D);
  });
});

describe("Tab", () => {
  test("indents and outdents a list item", async () => {
    expect(await md("- a\n- ‸b", "{Tab}")).toBe("- a\n  - b");
    expect(await md("- a\n  - ‸b", "{Shift-Tab}")).toMatch(/^- a\n- b$/);
  });

  test("Shift-Tab on an item that is not nested does nothing, as in Notion, and stays in the note", async () => {
    const r = await run("- a‸\n- b", [{ tab: "Shift-Tab" }]);
    expect(r.md).toBe("- a\n- b");
    expect(r.handled).toEqual([true]);
    expect(await md("1. a\n2. b‸", "{Shift-Tab}")).toBe("1. a\n2. b");
    // Nor in a list inside a quote or a toggle.
    expect(await md("> - a‸", "{Shift-Tab}")).toBe("> - a");
    expect(await md("<details><summary>T</summary>\n\n- a‸\n\n</details>", "{Shift-Tab}")).toBe("<details><summary>T</summary>\n\n- a\n\n</details>");
  });

  test("in text it stays in the note instead of moving focus out", async () => {
    expect(await run("‸Text", [{ tab: "Tab" }])).toMatchObject({ md: "Text", handled: [true] });
    expect(await run("# ‸Text", [{ tab: "Shift-Tab" }])).toMatchObject({ md: "# Text", handled: [true] });
  });

  test("on text under a list it nests the line in the last item; Shift-Tab takes it back out", async () => {
    expect(await md("- a\n- b\n\n‸More", "{Tab}")).toBe("- a\n- b\n\n  More");
    expect(await md("- a\n- b\n\n  ‸More", "{Shift-Tab}")).toBe("- a\n- b\n\nMore");
    // Under a nested list the item turns loose: blank lines, or Markdown would read the line as part of b.
    expect(await md("- a\n  - b\n\n‸More", "{Tab}")).toBe("- a\n\n  - b\n\n  More");
  });

  test("on text under a toggle it nests the line in the toggle; Shift-Tab takes it back out", async () => {
    const T = "<details><summary>T</summary>\n\nbody\n\n</details>";
    expect(await md(`${T}\n\n‸More`, "{Tab}")).toBe("<details><summary>T</summary>\n\nbody\n\nMore\n\n</details>");
    expect(await md("<details><summary>T</summary>\n\nbody\n\n‸More\n\n</details>", "{Shift-Tab}")).toBe(`${T}\n\nMore`);
  });

  test("in a code block it indents the line", async () => {
    expect(await md("```\n‸x\n```", "{Tab}")).toBe("```\n  x\n```");
  });
});

describe("keyboard shortcuts", () => {
  test("⌘B ⌘I ⌘E format the selection (⌘U and ⌘⇧X are the app's keys, below)", async () => {
    expect(await md("‹bold›", "{Mod-b}")).toBe("**bold**");
    expect(await md("‹it›", "{Mod-i}")).toMatch(/^[*_]it[*_]$/);
    expect(await md("‹c›", "{Mod-e}")).toBe("`c`");
  });

  test("underline and strikethrough have Notion's ⌘U and, as ⌘⇧S toggles the sidebar here, ⌘⇧X", async () => {
    const { BINDINGS } = await import("../src/keys");
    const combo = (id: string) => BINDINGS.find((b) => b.id === id)?.combo;
    expect(combo("note-underline")).toBe("Meta+KeyU");
    expect(combo("note-strike")).toBe("Shift+Meta+KeyX");
  });

  test("underline saves as <u>, which Markdown readers show", async () => {
    expect(await md("Some <u>key</u> words‸", "!")).toBe("Some <u>key</u> words!");
  });

  test("⌘⌥0–8 turn the block into text, headings, to-do, bullet, numbered, toggle and code (Notion's keys)", async () => {
    expect(await md("‸a", "{Mod-Alt-1}")).toBe("# a");
    expect(await md("‸a", "{Mod-Alt-2}")).toBe("## a");
    expect(await md("‸a", "{Mod-Alt-3}")).toBe("### a");
    expect(await md("# ‸a", "{Mod-Alt-0}")).toBe("a");
    expect(await md("‸a", "{Mod-Alt-4}")).toBe("- [ ] a");
    expect(await md("‸a", "{Mod-Alt-5}")).toBe("- a");
    expect(await md("‸a", "{Mod-Alt-6}")).toBe("1. a");
    expect(await md("‸a", "{Mod-Alt-7}")).toMatch(/^<details><summary>a<\/summary>/);
    expect(await md("‸a", "{Mod-Alt-8}")).toBe("```\na\n```");
    expect(await md("- x\n- ‸a", "{Mod-Alt-1}")).toBe("- x\n\n# a");
  });

  test("⌘Enter ticks and unticks a to-do", async () => {
    expect(await md("- [ ] a‸", "{Mod-Enter}")).toBe("- [x] a");
    expect(await md("- [x] a‸", "{Mod-Enter}")).toBe("- [ ] a");
  });

  test("⌘Z right after a shortcut gives back what was typed", async () => {
    expect(await md("‸", "# ", "{Mod-z}")).toMatch(/^\\?# ?$/);
    expect(await md("‸", "- ", "{Mod-z}")).toMatch(/^\\?- ?$/);
  });
});

describe("paste", () => {
  test("Markdown text pastes as blocks", async () => {
    expect(await md("‸", { paste: "# Title\n\n- a\n- b\n\n**bold** text" })).toBe("# Title\n\n- a\n- b\n\n**bold** text");
  });

  test("a web address pasted over selected text links it; on its own it is a link", async () => {
    expect(await md("‹see this›", { paste: "https://ore.app" })).toBe("[see this](https://ore.app)");
    expect(await md("‸", { paste: "https://ore.app" })).toMatch(/^(<https:\/\/ore\.app>|\[https:\/\/ore\.app\]\(https:\/\/ore\.app\))$/);
  });

  test("HTML pastes as its blocks", async () => {
    expect(await md("‸", { paste: "<h2>T</h2><ul><li>a</li></ul>", html: true })).toBe("## T\n\n- a");
  });

  test("lines of plain text paste as lines", async () => {
    expect(await md("‸", { paste: "one\ntwo" })).toMatch(/^one\n\n?two$/);
  });

  test("words typed after a link are outside it, in a heading as in a paragraph (month rehearsal)", async () => {
    for (const line of ["", "## "]) {
      expect(await md(`${line}See ‸`, { paste: "[Fallacies](ore:item/x)" }, " again later")).toBe(`${line}See [Fallacies](ore:item/x) again later`);
      expect(await md(`${line}See [Fallacies](ore:item/x)‸`, " again later")).toBe(`${line}See [Fallacies](ore:item/x) again later`);
    }
  });

  test("an Ore link keeps its destination through a Markdown paste and the editor's own copy", async () => {
    const link = "[Learning](ore:skill/learning)";
    expect(await md("‸", { paste: link })).toBe(link);
    expect(await md("‸", { paste: `See ${link} and [a page](https://ore.app).` })).toBe(`See ${link} and [a page](https://ore.app).`);
    // What ⌘C puts on the clipboard, pasted back as the browser would: its HTML.
    const copied = await run(`‹See ${link} now.›`, [], (s, v) => v.serializeForClipboard(s.selection.content()).dom.innerHTML);
    expect(await md("‸", { paste: copied.hint!, html: true })).toBe(`See ${link} now.`);
    // A web page's own `data-ore-href` is no way to smuggle another scheme in.
    expect(await md("‸", { paste: '<a href="" data-ore-href="javascript:alert(1)">x</a>', html: true })).not.toContain("javascript");
  });

  test("tab-separated rows (a spreadsheet's plain text) paste as a table; other tabs survive", async () => {
    expect(await md("‸", { paste: "Term\tValue\tNotes\nChain\t2\tFixed stages\nAgent\t3\tDynamic choices" })).toBe(
      "| Term  | Value | Notes           |\n| ----- | ----- | --------------- |\n| Chain | 2     | Fixed stages    |\n| Agent | 3     | Dynamic choices |",
    );
    // Lines indented with tabs, and no Markdown, keep their lines and tabs in a code block: plain tabs in the
    // file, which any Markdown editor reads as written (a tab leading a paragraph would be lost or escaped).
    const outline = await md("‸", { paste: "Plan\n\tClaim\n\t\tEvidence\nEnd" });
    expect(outline).toBe("```\nPlan\n\tClaim\n\t\tEvidence\nEnd\n```");
    expect(await md(outline)).toBe(outline);
    // Every line indented by one tab is indentation, not a table with an empty first column.
    expect(await md("‸", { paste: "\tfoo\n\tbar" })).not.toContain("|");
  });

  test("Markdown with tabs pastes as its Markdown: an Obsidian list, a fenced block, a list with tabs in it (Codex sweep 5 review)", async () => {
    expect(await md("‸", { paste: "- a\n\t- b\n\t\t- c" })).toBe("- a\n  - b\n    - c");
    expect(await md("‸", { paste: "```py\ndef f():\n\treturn 1\n```" })).toBe("```py\ndef f():\n\treturn 1\n```");
    expect(await md("‸", { paste: "- a\tb\n- c\td" })).not.toContain("|");
    // Code with its comments lined up by tabs is no table either.
    expect(await md("‸", { paste: "const a = 1;\t// one\nconst b = 2;\t// two" })).not.toContain("|");
  });

  test("tab-separated text pasted in a table cell goes in the cell, on its line (Codex sweep 5 review)", async () => {
    const out = await md("| A | B |\n| - | - |\n| ‸ | x |", { paste: "one\ttwo\nthree" });
    expect(out.split("\n")).toHaveLength(3);
    expect(out.split("\n")[2]).toMatch(/^\| one\ttwo three +\| x +\|$/);
  });

  test("a table pasted from a page has no column alignment it never had", async () => {
    expect(await md("‸", { paste: "<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>", html: true })).toBe("| A | B |\n| - | - |\n| 1 | 2 |");
    expect(await md("‸", { paste: '<table><tr><th style="text-align: right">A</th></tr><tr><td style="text-align: right">1</td></tr></table>', html: true })).toBe("|  A |\n| -: |\n|  1 |");
  });

  test("code copied from an editor (VS Code) pastes as a code block, its indentation and language kept", async () => {
    const html = '<meta charset="utf-8"><div style="color: #d4d4d4;font-family: Menlo, monospace;white-space: pre;"><div><span style="color: #569cd6;">def</span><span> f():</span></div><div><span>    </span><span>return</span><span> 1</span></div></div>';
    const text = "def f():\n    return 1";
    expect(await md("‸", { clip: { "text/plain": text, "text/html": html, "vscode-editor-data": '{"version":1,"mode":"python"}' } })).toBe("```python\ndef f():\n    return 1\n```");
    // Without VS Code's own data (another editor's HTML of the same shape), it is code all the same.
    expect(await md("‸", { clip: { "text/plain": text, "text/html": html } })).toBe("```\ndef f():\n    return 1\n```");
    // In a line of words the block goes under the line, never splitting it.
    expect(await md("# Ti‸tle", { clip: { "text/plain": "a\nb", "text/html": html, "vscode-editor-data": '{"mode":"js"}' } })).toBe("# Title\n\n```js\na\nb\n```");
    // A note open in VS Code is prose: Markdown pastes as blocks.
    expect(await md("‸", { clip: { "text/plain": "# T\n\n- a", "vscode-editor-data": '{"mode":"markdown"}' } })).toBe("# T\n\n- a");
    // One line of it is words in the line.
    expect(await md("See ‸", { clip: { "text/plain": "return 1", "text/html": html.replace(/<div><span style="color: #569cd6;">def.*?<\/div>/, ""), "vscode-editor-data": '{"mode":"python"}' } })).toBe("See return 1");
  });

  test("⌘⇧V pastes plain text, its lines as lines, nothing read as Markdown (Notion)", async () => {
    const n = await import("../src/editor/notion");
    const plain = async (start: string, text: string) => (await run(start, [], (_, v) => (n.insertPlain(v, text), null))).md;
    expect(await plain("‸", "# not a heading\n- nor a list\n**nor bold**")).toBe("\\# not a heading\n\n\\- nor a list\n\n\\*\\*nor bold\\*\\*");
    expect(await plain("# Ti‸tle", "one")).toBe("# Tionetle");
    expect(await plain("```\n‸\n```", "a\n  b")).toBe("```\na\n  b\n```");
  });

  test("in a code block a paste stays code", async () => {
    expect(await md("```\n‸\n```", { paste: "# not a heading\n- x" })).toBe("```\n# not a heading\n- x\n```");
  });
});

describe("tables", () => {
  const T = "| A | B |\n| - | - |\n| a‸ | b |\n| c | d |";
  test("Enter goes to the end of the cell below; in the last row it leaves the table", async () => {
    expect(await md(T, "{Enter}", "X")).toBe("| A  | B |\n| -- | - |\n| a  | b |\n| cX | d |");
    expect(await md(T, "{Enter}", "{Enter}", "X")).toBe("| A | B |\n| - | - |\n| a | b |\n| c | d |\n\nX");
  });

  test("Shift-Enter breaks the line in a cell, saved as <br> as GitHub and Obsidian read it", async () => {
    expect(await md(T, "{Shift-Enter}", "X")).toBe("| A      | B |\n| ------ | - |\n| a<br>X | b |\n| c      | d |");
    const saved = "| A      | B |\n| ------ | - |\n| a<br>b | c |";
    expect(await md(saved)).toBe(saved);
    const br = await run("| A | B |\n| - | - |\n| a<br>b‸ | c |", [], (st) => [st.selection.$from.parent.textContent, st.selection.$from.parent.childCount].join("|"));
    expect(br.hint).toBe("a\nb|3");
    // A <br> on a line of its own is HTML, kept as it was (it never opened as a break among blocks).
    expect(await md("a\n\n<br>\n\nb")).toBe("a\n\n<br>\n\nb");
  });

  test("with the / menu open, Enter is the menu's, in a cell and a to-do (the menu picks its row)", async () => {
    const tables = await import("../src/editor/tables");
    const { $prose } = await import("@milkdown/kit/utils");
    const { Plugin } = await import("@milkdown/kit/prose/state");
    // Where NoteEditor puts its menu: among the plugins it passes. Open, it takes Enter (here: types "!").
    const menu = $prose(() => new Plugin({ props: { handleKeyDown: (v, e) => (e.key === "Enter" && tables.menuOpen(v) ? (v.dispatch(v.state.tr.insertText("!")), true) : false) } }));
    const withMenu = async (start: string) => (await run(start, [], (_, v) => (tables.setMenuOpen(v, true), press(v, "Enter"), null), [menu])).md;
    expect(await withMenu(T.replace("a‸", "a /h‸"))).toBe("| A     | B |\n| ----- | - |\n| a /h! | b |\n| c     | d |");
    expect(await withMenu("- [ ] buy /to‸")).toBe("- [ ] buy /to!");
  });
});

describe("empty blocks", () => {
  const notion = () => import("../src/editor/notion");

  test("say what / does, or the kind of block", async () => {
    const n = await notion();
    const h = async (start: string, ...steps: Step[]) => (await run(start, steps, n.hintFor)).hint;
    expect(await h("Text\n\n‸", "{Enter}")).toBe("Type / for blocks");
    expect(await h("# T‸", "{Enter}", "# ")).toBe("Heading 1");
    expect(await h("- a‸", "{Enter}")).toBe("List");
    expect(await h("- [ ] a‸", "{Enter}")).toBe("To-do");
    expect(await h("Text\n\n‸", '" ')).toBe("Quote");
    expect(await h("Text\n\n‸", "> ")).toBe("Toggle");
    expect(await h("Text with words‸")).toBeNull();
    // An empty note has its own placeholder.
    expect(await h("‸")).toBeNull();
  });
});

describe("toggles open and close from the keyboard (Notion)", () => {
  const TWO = "<details><summary>One‸</summary>\n\nfirst\n\n</details>\n\n<details><summary>Two</summary>\n\nsecond\n\n</details>";
  /** The toggles' titles, a closed one in brackets, and the line the caret is on. */
  const shown = (state: import("@milkdown/kit/prose/state").EditorState, v: View) =>
    [...v.dom.querySelectorAll(".toggle")].map((t) => (t.classList.contains("closed") ? `[${t.firstElementChild?.textContent}]` : t.firstElementChild?.textContent)).join(" ") +
    ` | ${state.selection.$from.parent.textContent}`;
  const fold = async (start: string, ...steps: Step[]) => (await run(start, steps, shown)).hint;

  test("⌘Enter in a toggle's title closes it, and again opens it", async () => {
    expect(await fold(TWO, "{Mod-Enter}")).toBe("[One] Two | One");
    expect(await fold(TWO, "{Mod-Enter}", "{Mod-Enter}")).toBe("One Two | One");
    // In the body it is not the toggle's key: the line stays as it was.
    expect(await fold(TWO.replace("One‸", "One").replace("first", "fi‸rst"), "{Mod-Enter}")).toBe("One Two | first");
  });

  test("⌘Enter still ticks a to-do", async () => {
    expect(await md("- [ ] a‸", "{Mod-Enter}")).toBe("- [x] a");
  });

  test("⌘⌥T closes every toggle, then opens them all; a caret in a closed body goes up to its title", async () => {
    expect(await fold(TWO, "{Mod-Alt-t}")).toBe("[One] [Two] | One");
    expect(await fold(TWO, "{Mod-Alt-t}", "{Mod-Alt-t}")).toBe("One Two | One");
    expect(await fold(TWO, "{Mod-Enter}", "{Mod-Alt-t}")).toBe("[One] [Two] | One");
    expect(await fold(TWO.replace("One‸", "One").replace("second", "sec‸ond"), "{Mod-Alt-t}")).toBe("[One] [Two] | Two");
    // A selection running into a body it closes: the next key types at the title's end, never over hidden text.
    expect(await md(TWO.replace("One‸", "‹One").replace("first", "fi›rst"), "{Mod-Alt-t}", "X")).toMatch(/^<details><summary>OneX<\/summary>\n\nfirst\n/);
  });
});

describe("equations (Notion's /equation and /math), stored as the reader reads them", () => {
  test("$$…$$ and a $$ block load as equations and save back byte for byte; a single $ stays a dollar", async () => {
    const note = "Energy $$E = m_1 c^2$$ costs $5 or $10.\n\n$$\n\\sum_{i=1}^n x_i\n$$\n\nAfter.";
    expect(await md(note + "‸")).toBe(note);
    const kinds = (await run(note, [], (state) => {
      const k: string[] = [];
      state.doc.descendants((n) => void (n.type.name.startsWith("math_") && k.push(`${n.type.name}:${n.attrs.value}`)));
      return k.join(" | ");
    })).hint;
    expect(kinds).toBe("math_inline:E = m_1 c^2 | math_block:\\sum_{i=1}^n x_i");
  });

  test("typing $$x^2$$ makes an inline equation; in code, and with nothing between, it stays text", async () => {
    const kinds = async (start: string, typed: string) =>
      (await run(start, [typed], (state) => {
        let k = "";
        state.doc.descendants((n) => void (n.type.name === "math_inline" && (k = n.attrs.value)));
        return k;
      })).hint;
    expect(await kinds("‸", "Area $$\\pi r^2$$")).toBe("\\pi r^2");
    expect(await md("‸", "Area $$\\pi r^2$$ grows")).toBe("Area $$\\pi r^2$$ grows");
    expect(await kinds("```\n‸\n```", "$$x$$")).toBe("");
    expect(await kinds("‸", "$$ $$")).toBe("");
    expect(await md("Run `echo ‸ now`", "$$PID$$")).toBe("Run `echo $$PID$$ now`");
  });
});

// Tyler, 2026-11-10: "Gh" typed with the caret beside a diagram became one block with it (D188).
describe("a diagram or image is a block of its own", () => {
  const D = "![Diagram](diagrams/d.excalidraw)";
  /** The caret right before (-1) or after (1) the note's first image. */
  const beside = (side: -1 | 1) => (st: import("@milkdown/kit/prose/state").EditorState, v: View) => {
    let at = -1;
    st.doc.descendants((n, p) => void (at < 0 && n.type.name === "image" && (at = p)));
    v.dispatch(st.tr.setSelection(pm.TextSelection.create(st.doc, side < 0 ? at : at + 1)));
    return null;
  };
  const typed = async (start: string, side: -1 | 1, text: string) => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const editor = await ed.createEditor(root as unknown as HTMLElement, start, () => {});
    editor.action((ctx) => {
      const v: View = ctx.get(core.editorViewCtx);
      beside(side)(v.state, v);
      type(v, text);
    });
    const out = ed.markdownOf(editor).trim();
    editor.destroy();
    root.remove();
    return out;
  };

  test("words typed right before one go on a line above it, and stay together", async () => {
    expect(await typed(D, -1, "Gh")).toBe(`Gh\n\n${D}`);
    expect(await typed(`Above\n\n${D}\n\nBelow`, -1, "Gh")).toBe(`Above\n\nGh\n\n${D}\n\nBelow`);
  });

  test("words typed right after one go on a line below it", async () => {
    expect(await typed(D, 1, "Gh")).toBe(`${D}\n\nGh`);
    expect(await typed("![](images/a.png)", 1, "x y")).toBe("![](images/a.png)\n\nx y");
  });

  // Tyler, 2026-12-06 (picked on a card, F1235): an edit elsewhere left a paragraph he never touched
  // as he wrote it (D38), image and words on one line; the image goes to a line of its own only in a paragraph he edits.
  test("a note saved with one on a line with words keeps it there until he edits that paragraph", async () => {
    expect(await md(`First‸\n\nGh\n${D}`, "!")).toBe(`First!\n\nGh\n${D}`);
    expect(await md(`First‸\n\nGh ${D} and more`, "!")).toBe(`First!\n\nGh ${D} and more`);
    expect(await md(`First‸\n\n${D}${D}`, "!")).toBe(`First!\n\n${D}${D}`);
    expect(await md(`Gh‸ ${D} and more`, "!")).toBe(`Gh!\n\n${D}\n\nand more`);
    expect(await md(`- item‸ ${D}`, "!")).toBe(`- item!\n\n  ${D}`);
  });
});

describe("leaving a code block by keyboard", () => {
  // F434: a code block at the end of a note held the caret; only a click below got out.
  test("↓ on the last line of a code block that ends the note makes a line under it", async () => {
    expect(await md("```\nx = 1‸\n```", "{ArrowDown}", "after")).toBe("```\nx = 1\n```\n\nafter");
    // Not on an earlier line, and not when a block already follows: the browser's own ↓.
    const up = await run("```\na‸\nb\n```", ["{ArrowDown}"]);
    expect(up.handled).toEqual([false]);
    const next = await run("```\nx = 1‸\n```\n\nnext", ["{ArrowDown}"]);
    expect(next.handled).toEqual([false]);
    expect(next.md).toBe("```\nx = 1\n```\n\nnext");
    // Nor when it ends a quote that has a block after it: ↓ goes there.
    expect((await run("> ```\n> x = 1‸\n> ```\n\nnext", ["{ArrowDown}"])).handled).toEqual([false]);
  });

  test("⌘↵ in a code block makes a line under it, wherever the caret is", async () => {
    expect(await md("```\nx‸ = 1\n```\n\nnext", "{Mod-Enter}", "after")).toBe("```\nx = 1\n```\n\nafter\n\nnext");
  });

  test("Enter on a third empty line at the end of a code block leaves it, the empty lines gone", async () => {
    expect(await md("```\nx = 1‸\n```", "{Enter}", "{Enter}", "{Enter}", "after")).toBe("```\nx = 1\n```\n\nafter");
  });
});
