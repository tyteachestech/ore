Your name is `regress4`. Your library is the `seed` test library at {{library}}; the phone's copy is {{phoneLibrary}}.

Ports: Mac app page http://localhost:{{mac}}/ with `window.__ORE_BRIDGE = {{bridge}}`; iPhone app http://localhost:{{phone}}/; WebKit at `{{webkit}}`. Write only in `{{out}}`. Mac and iPhone where a fix applies.

## Round 10's fixes, and right beside each
Round 10 fixed F1103 to F1111 (read each row in `docs/reviews/findings.md` (round 10's reports are not in this checkout; the rows hold the steps)). Do each again as a learner, on the Mac and on the iPhone where it applies, and say whether it holds. Then hunt right beside it. For the two-windows diagram fix: not only additions but deletes, moves, resizes, renames and recolours in one window while the other edits, and an undo in one after the other saved. For the answer matcher: other signs, operators, units, number formats (1,000 / 1000 / 1e3), fractions, chemical formulas, code. For each fix's neighbours on the other device and the next screen over. Report a fix that doesn't hold by its F number, and every neighbour with the same bug.
