import { expect, test } from "bun:test";
import { Schema } from "@milkdown/kit/prose/model";
import { EditorState, TextSelection } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { ghostPlugin, ghosts, nextPrompt } from "../src/editor/prompts";

const schema = new Schema({ nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*" }, text: {} } });
/** A chapter's recall as it opens: a line of his note, then three empty prompt lines, the caret on the first. */
function recall() {
  const p = (text?: string) => schema.nodes.paragraph!.create(null, text ? schema.text(text) : null);
  const doc = schema.nodes.doc!.create(null, [p("My note."), p(), p(), p()]);
  let state = EditorState.create({ doc, plugins: [ghostPlugin()] });
  const lines = [10, 12, 14].map((at) => Decoration.node(at, at + 2, { class: "ghost" }));
  state = state.apply(state.tr.setMeta(ghosts, DecorationSet.create(doc, lines)).setSelection(TextSelection.create(doc, 11)));
  return {
    type: (text: string) => { state = state.apply(state.tr.insertText(text)); },
    enter: () => nextPrompt(state, (tr) => { state = state.apply(tr); }),
    at: (pos: number) => { state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos))); },
    lines: () => state.doc.children.map((n) => n.textContent),
  };
}

// Month rehearsal, book M8: three answers stacked under the first prompt, the other two left empty below them.
test("↵ at the end of a chapter recall's prompt goes to the next prompt, and leaves the last one's to the note", () => {
  const r = recall();
  r.type("The claim.");
  expect(r.enter()).toBe(true);
  r.type("An example.");
  expect(r.enter()).toBe(true);
  r.type("A change.");
  expect(r.lines()).toEqual(["My note.", "The claim.", "An example.", "A change."]);
  expect(r.enter()).toBe(false);
});

test("↵ splits a line as ever inside an answer, on a line of his own, and before a prompt he has written on", () => {
  const r = recall();
  r.type("One. Two.");
  r.at(15);
  expect(r.enter()).toBe(false);
  r.at(9); // the end of his note's own line
  expect(r.enter()).toBe(false);
  r.at(20);
  expect(r.enter()).toBe(true);
  r.type("Written.");
  r.at(20);
  expect(r.enter()).toBe(false);
});
