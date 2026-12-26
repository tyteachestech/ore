import { Plugin } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";

// Words he selects just as the note takes focus stay selected (F2261). 20 ms after focus, ProseMirror puts its own
// selection back on the page when the two differ. When Ore is busy that timer can run after he selected the words and
// before the editor has heard of it, and the words were let go. Its own way of reading the page's selection is asked
// first here: this timer is set just before ProseMirror's, for the same moment. A bare caret is left to ProseMirror:
// focus by Tab puts the page's at the top of the note, and its timer is what brings his own back.

export const focusSelectionPlugin = $prose(
  () =>
    new Plugin({
      props: {
        handleDOMEvents: {
          focus(view) {
            // `domObserver` is internal, so its type is left out of the package's.
            const { domObserver } = view as EditorView & { domObserver: { flush(): void } };
            setTimeout(() => {
              if (!view.isDestroyed && view.hasFocus() && !getSelection()?.isCollapsed) domObserver.flush();
            }, 20);
          },
        },
      },
    }),
);
