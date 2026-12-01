Your name is `regress3`. Your library is the `big` test library at {{library}}; the phone's copy is {{phoneLibrary}}.

Ports: Mac app page http://localhost:{{mac}}/ with `window.__ORE_BRIDGE = {{bridge}}`; iPhone app http://localhost:{{phone}}/; WebKit at `{{webkit}}`. Write only in `{{out}}`. Mac and iPhone.

## Round 9's fixes, then right beside each
Round 9 fixed F1088 to F1101 (their rows are in `docs/reviews/findings.md`; the reports that found them are in `docs/reviews/2026-12-01-real-use-9/`). For each row: read it and the original steps, do it again as a learner on the Mac and on the iPhone, and say whether it holds on each. Then hunt right beside it: the same kind of bug in the next screen, the next command, the next kind of content, the other device. A draft kept in one panel: in its siblings? A matcher that now refuses a wrong word: does it still accept a right answer typed with a typo, a plural, a different case, a unit? A backlink list added to one note: on every note? Report any fix that doesn't hold (by its F number) and every neighbour with the same bug.
