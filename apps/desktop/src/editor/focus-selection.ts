import { Plugin } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";

// What he selects or clicks just as the note takes focus stays (F2261). 20 ms after focus, ProseMirror puts its own
// selection back on the page when the two differ. When Ore is busy that timer can run after he selected the words and
// before the editor has heard of it, and the words were let go. Its own way of reading the page's selection is asked
// first here: this timer is set just before ProseMirror's, for the same moment. A bare caret he did not place is left
// to ProseMirror: focus by Tab puts the page's at the top of the note, and its timer is what brings his own back.

export const focusSelectionPlugin = $prose(() => {
  /** He has pressed or typed in the note since it last lost focus, so the caret is where he put it. */
  let his = false;
  return new Plugin({
    props: {
      handleDOMEvents: {
        mousedown(view) {
          his = true;
          // A press that takes no focus (a to-do's box) placed no caret.
          setTimeout(() => void (his &&= view.hasFocus()));
        },
        keydown: () => void (his = true),
        blur: () => void (his = false),
        focus(view) {
          // `domObserver` is internal, so its type is left out of the package's.
          const { domObserver } = view as EditorView & { domObserver: { flush(): void } };
          setTimeout(() => {
            if (!view.isDestroyed && view.hasFocus() && (his || !getSelection()?.isCollapsed)) domObserver.flush();
          }, 20);
        },
      },
    },
  });
});
