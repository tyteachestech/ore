Your name is `regress6`. Your library is the `seed` test library at {{library}}; the phone's copy is {{phoneLibrary}}.

Ports: Mac app page http://localhost:{{mac}}/ with `window.__ORE_BRIDGE = {{bridge}}`; iPhone app http://localhost:{{phone}}/; WebKit at `{{webkit}}`. Write only in `{{out}}`. Mac, and the iPhone where a fix applies.

## Round 12's fixes as a learner meets them, then their neighbours
Round 12 fixed F1123 to F1127 (read each row in `docs/reviews/findings.md` and the reports in `docs/reviews/2026-12-01-real-use-12/`). Do each the way a learner would and say whether it holds:
- formatted paste over a picked word in a table cell, and over a selection across cells, on the Mac and the iPhone;
- a note with pictures copied into a note that already has a same-named picture, then ⌘Z and ⇧⌘Z, then reopen; the same paste while offline, and with `notes --attach` failing (`window.__ORE_FAIL`);
- typed Fact answers with charges: `Cl−`, `SO4 2-`, `O2-`, and prose with hanging hyphens ("short- and long-term") that must still match;
- Review this source on a finished source with no exercises: Try again, a failing enrich, and while one is already drafting;
- ⌘K Restore source on an archived source, and its Undo.
Then look for each one's neighbours: the same kind of bug one step away. Report a fix that doesn't hold by its F number, and every neighbour with the same bug.
