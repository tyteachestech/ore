import type { Node as PmNode } from "@milkdown/kit/prose/model";
import type { NodeView } from "@milkdown/kit/prose/view";
import { codeBlockSchema } from "@milkdown/kit/preset/commonmark";
import { $view } from "@milkdown/kit/utils";
import { canColour, colourCode } from "../Code";
import { LANGUAGES } from "./block-extras";

/** How long he stops typing before the code is coloured again. */
const REST_MS = 150;

/** A note's code block, drawn as the Reader draws one (Code.tsx): its parts coloured when it names a language, and the
 *  language with Copy on hover. The colours are ranges over the text, so the editor's own nodes stay as they are. */
export const codeView = $view(codeBlockSchema.node, () => (first) => noteCode(first));

export function noteCode(first: PmNode): NodeView {
  let node = first;
  const dom = document.createElement("pre");
  dom.className = "code-block";
  const code = document.createElement("code");
  code.spellcheck = false;
  const copy = document.createElement("button");
  copy.className = "icon-btn code-copy note-code-copy";
  copy.type = "button";
  copy.contentEditable = "false";
  copy.textContent = "Copy";
  copy.setAttribute("aria-label", "Copy code");
  copy.addEventListener("mousedown", (e) => e.preventDefault()); // the caret stays where it was
  let said: ReturnType<typeof setTimeout> | undefined;
  copy.addEventListener("click", () => {
    void navigator.clipboard.writeText(node.textContent).then(() => {
      copy.textContent = "Copied";
      clearTimeout(said);
      said = setTimeout(() => (copy.textContent = "Copy"), 1500);
    }, () => {});
  });
  dom.append(code, copy);
  let off = () => {};
  let wait: ReturnType<typeof setTimeout> | undefined;
  const draw = () => {
    off();
    off = () => {};
    const lang = String(node.attrs.language ?? "").toLowerCase();
    if (lang && code.isConnected && canColour()) off = colourCode(code, lang);
  };
  const named = () => {
    const lang = String(node.attrs.language ?? "");
    if (lang) dom.dataset.lang = LANGUAGES.find((l) => l.id === lang)?.label ?? lang;
    else delete dom.dataset.lang;
  };
  named();
  wait = setTimeout(draw);
  return {
    dom,
    contentDOM: code,
    update: (n) => {
      if (n.type !== node.type) return false;
      const other = n.attrs.language !== node.attrs.language;
      const typed = !n.content.eq(node.content);
      node = n;
      if (other) named();
      if (other || typed) {
        clearTimeout(wait);
        wait = setTimeout(draw, other ? 0 : REST_MS);
      }
      return true;
    },
    ignoreMutation: (m) => m.type !== "selection" && !code.contains(m.target),
    stopEvent: (e) => copy.contains(e.target as Node),
    destroy: () => {
      clearTimeout(wait);
      off();
    },
  };
}
