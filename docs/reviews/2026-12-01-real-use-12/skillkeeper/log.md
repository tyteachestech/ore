# Skillkeeper friction and verification log

Times use host performance.now(). Completion latency is not a measurement of first visual feedback. Harness errors are identified separately and excluded from Felt slow. Days refer to Pacific dates, December 1–7. Phone visits were on Days 3 and 6; its Days 4–5 were forward-only reloads with no study.

- Day 1: Review: open daily skill chooser — 91 ms to checked state.
- Day 1: Review: start to question — 1338 ms to checked state.
- Day 1: Review: Again then leave — 833 ms to checked state.
- Day 1: Organize: create Workshop Practice — 822 ms to checked state.
- Day 1: Organize: created Workshop Practice, renamed Workshop Design, Undo/Redo preserved both; created Teaching Lab collection and Facilitation via command palette.
- Day 1: Organize: collection rename, reorder and delete each undone; names and memberships restored in skills.yaml.
- Day 2: Open: advanced to December 2, 08:00 Pacific and reloaded.
- Day 2: Organize: file Context windows under Workshop Design — 41 ms to checked state.
- Day 3: Open: advanced to December 3, 08:00 Pacific and reloaded.
- Day 3: Review: open Teaching — 862 ms to checked state.
- Day 3: Review: save Again and end — 844 ms to checked state.
- Day 3: Organize: file two sources — 45 ms to checked state.
- Day 3: Organize: two-source filing and archive both saved and undone. Palette lacks bulk actions by D178; toolbar required.
- Day 3: Phone Review: start to question — 171 ms to checked state.
- Day 3: Phone: created and renamed skill with tap Undo/Redo; wrote a skill note.
- Day 4: Review: open Learning — 1374 ms to checked state.
- Day 4: Review: save Again and end — 841 ms to checked state.
- Day 4: Read/organize: renamed Recall diagram. Copy was not completed: row-center clicks hit the Skills button; corrected the driver to click the title. Back/Forward operated on the skill/list state only.
- Day 5: Open: advanced to December 5, 08:00 Pacific and reloaded.
- Day 5: Review: open AI — 1418 ms to checked state.
- Day 5: Review: save Again and end — 825 ms to checked state.
- Day 5: Read: diagram copy succeeded with the whole note selected (two Cmd+A presses); copied scene exists beside source. Renamed/saved drawing Undo survived reopening. Skill delete and Undo restored its note and three sources.
- Day 6: Open: advanced to December 6, 08:00 Pacific and reloaded.
- Day 6: Review: open Workshop Design — 844 ms to checked state.
- Day 6: Review: save Again and end — 826 ms to checked state.
- Day 6: Organize: refused skill rename shows error — 19 ms to checked state.
- Day 6: Organize: failed skill rename retained its field, showed the disk error in 19 ms, and Enter retried successfully; Undo returned Workshop Design.
- Day 6: Quick quiz: real answer check to rating controls 17514 ms (includes command dispatch gap); working line visible at 100 ms.
- Day 6: Quick quiz: Ctrl+Option+Q cannot reach native registration in browser mock; exercised quiz-open substitute, real check, Hard and leave.
- Day 7: Open: advanced to December 7, 08:00 Pacific and reloaded.
- Day 7: Review: open Learning — 1372 ms to checked state.
- Day 7: Review: save Again and end — 838 ms to checked state.
- Day 7: Organize: archived reader offers Restore in its menu, but Cmd+K Restore finds only Ask. Cmd+K Archive source restores instead. First confirmed occurrence; Day 2 had same missing command. Needed App.tsx to discover the mislabeled action.
- Day 7: Harness correction: second restore attempt did not reach the reader after reload; not a reproduction. File remained archived. Retrying through All sources and its Archived tab.
- Day 7: Organize: restore mislabel confirmed 2/2; second valid trial after reload, archived menu checked first. Cmd+K Restore absent; Archive source removed archived_at.
- Day 7: Read: open workshop runbook from palette — 58 ms to checked state.
- Day 7: Read: way-back chip returns to opening — 37 ms to checked state.
- Day 7: Read: Find jumped to copper compass; way-back returned to opening. Runbook filed and pinned through palette, pin Undo/Redo saved.
- Day 7: Organize: failed bulk archive returns selection — 86 ms to checked state.
- Day 7: Organize: failed two-source archive preserved both selected rows (F1111 held); retry and Undo restored them. Bulk menu offers no importance or pin control.

- Day 6, phone, Open: Pocket Teaching and its note survived three forward-only reloads. The subsequent source-action script lost its place; phone archive/restore is not certified.
- Day 7, Organize: four Workshop Design source rows agree with four active doc.md assignments; its zero cut gems agrees with all three reviewed exercises remaining below 21 days of stability.
- Day 7, Read: new source saved in the background; Add did not automatically open it. An initial driver expected automatic opening and timed out; opening through the palette succeeded. This timeout is not app latency.
- Coverage: merge could not be found in the skill menus or palette; bulk pin/importance were absent from the picked-source menu. Collection rename/reorder/delete used sidebar controls; bulk palette actions are deliberately excluded by D178.
- Cleanup: closed the working context and disconnected. A first noninteractive runner had left an extra idle Home page; interrupted its own execution session at cleanup (exit 130). No shared service was stopped.
