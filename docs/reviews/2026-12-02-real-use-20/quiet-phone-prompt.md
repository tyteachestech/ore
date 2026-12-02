Your name is `quiet-phone`. Your library is the `seed` test library at {{library}}; the phone's copy is {{phoneLibrary}}.

Ports: Mac app page http://localhost:{{mac}}/ with `window.__ORE_BRIDGE = {{bridge}}`; iPhone app http://localhost:{{phone}}/; WebKit at `{{webkit}}`. Write only in `{{out}}`. iPhone only (390 pt, touch).

## The quiet iPhone, five days
The iPhone now makes everyday changes without a toast (D398 in `docs/DECISIONS.md`: read it first). Use it as a daily learner would: move, rename, pin and archive sources and skills, put an exercise off with Later, rate exercises. None of these should show a toast. Take each back with the shake's key (⌘Z in this harness) and bring it back with ⇧⌘Z. Deletes ask first, with one red row: Unfollow a feed, Delete collection, Delete question, Delete a draft exercise, and the bin on a highlight that has a note. Settings › Undo should name the gestures.
Look for:
- a change that can no longer be taken back;
- a toast that still has an Undo or Redo button;
- a delete that goes through without asking;
- silence that leaves him unsure whether a change worked;
- stacked "Undone" toasts that get in the way;
- where focus lands, and what VoiceOver would read (accessible names), after an undo.
Check every claim against the page's own copy of the library.
Retest (F1195): add a source, then take the add back with ⌘Z. Focus must land on the menu button, not on nothing.
