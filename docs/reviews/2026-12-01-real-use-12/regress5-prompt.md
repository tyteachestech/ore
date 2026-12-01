Your name is `regress5`. Your library is the `seed` test library at {{library}}; the phone's copy is {{phoneLibrary}}.

Ports: Mac app page http://localhost:{{mac}}/ with `window.__ORE_BRIDGE = {{bridge}}`; iPhone app http://localhost:{{phone}}/; WebKit at `{{webkit}}`. Write only in `{{out}}`. Mac, and the iPhone where a fix applies.

## Round 11's fixes as a learner meets them, then their neighbours
Round 11 fixed F1113 to F1122 (read each row in `docs/reviews/findings.md` and the reports in `docs/reviews/2026-12-01-real-use-11/`). Do each the way a learner would and say whether it holds:
- a tutor chat deleted, then ⌘Z at once;
- a Find jump, then quitting (reload) at once;
- typed Fact answers: `Na⁺` and `Na+` against `Na`, `1 000` against `1,000` and `1000`, Title Case against lower case, units (`kW`/`KW`, `s`/`S`), chemical symbols;
- one diagram in two windows: resize and recolour the same shape, rename it in one window, remove it in one window, and Undo after a merge in each;
- formatted paste into table cells: paragraphs, a list, a link, with a selection inside one cell and across several cells;
- a note copied into another note with pictures and drawings, with and without a reload between copy and paste, twice into the same note, and into a skill note;
- Settings with a slow and a failed read (`__ORE_SLOW`, `__ORE_FAIL` on `settings`), and its retry.
Then look for each one's neighbours: the same kind of bug one step away. Report a fix that doesn't hold by its F number, and every neighbour with the same bug.
