# Linker friction log

Dates: December 1–3, 2026. Timings use page performance.now(); polling/automation overhead included.

- Day 1 · Review · Answer checked with real AI; Reading your answer… stayed visible. Full AI wait not retained after the 7-second probe expired.
- Day 1 · Read · Followed source → Learning and wrote a return link. Source showed Learning under Linked from, but Learning showed no Linked from for its source-note link, including after Back (first observation).
- Day 1 · Read · Correction to preceding observation: Back did show the source backlink; initial forward navigation had read backlinks before the note save. Not a confirmed finding.
- Day 1 · Read · Pasted [[Teaching]] remained literal text; picker insertion worked. Image pasted through ClipboardEvent (not native clipboard), saved and reopened.
- Day 1 · Read · Closed toggle reopened expanded after reload and after Home → Learning (2/2). Extra collapse needed each return.
- Day 1 · Read · Workshop Notes fold opens and closes; source note links to Learning. Added source in 798 ms with Writing prequestions feedback.
- Day 2 · Read · Source and skill renamed through UI. Existing ID links still open correct destinations; saved display text keeps old names. Backlinks show current names.
- Day 2 · Read · Edited the same Learning note in two open Mac pages twice, in different paragraphs; checked combined text on disk. No failure hook.
- Day 2 · Read · Pasted [[Learning]] into a second source note; again literal text, not a link (2/2 simple pasted titles). Needed picker to make it navigable.
- Day 3 · Read · Distant footnote and way-back chip worked.
- Day 3 · Read · Deleted link gave edit/remove explanation twice. Undo from the reader restored Learning and its note; first shortcut while focus remained in note did not restore it.
- Day 3 · Read / iPhone · Typed picker link opened the source and Back returned to open skill note twice (F1001 passes). Pasted [[Teaching]] stayed literal here too.
- Day 3 · Read / iPhone · Backlink opened the exact skill note. Both Back transitions reached the editor in 1156/1155 ms; transition feedback was not instrumented, so not called a silent stall.
- Day 3 · Read / iPhone · Source note saved a reverse Learning link, but the skill note shows no Linked from section after waiting seven seconds. Investigating before reporting.
- Day 3 · Read / iPhone · Missing skill backlink reproduced after reload (2/2): source notes.md contains ore:skill/learning, skill note has no Linked from. Code confirms PhoneSkillNote renders NoteBody only; desktop SkillPage also renders LinkedFrom.

## Recorded action completion times

These include automation and readiness checks; they do not establish time to first visual acknowledgement. Failed locator probes are excluded.

- Day 1 · Open / Review · Open Mac home: 369 ms to the stated completion guard.
- Day 1 · Open / Review · Day 1 start selected review: 802 ms to the stated completion guard.
- Day 1 · Read / adding · Open retrieval article: 233 ms to the stated completion guard.
- Day 1 · Read / adding · Source link to Learning: 360 ms to the stated completion guard.
- Day 1 · Read / adding · Skill link to retrieval article: 229 ms to the stated completion guard.
- Day 1 · Read / adding · Back to skill writing: 321 ms to the stated completion guard.
- Day 1 · Read / adding · Paste note image: 207 ms to the stated completion guard.
- Day 1 · Read / adding · Add workshop source: 798 ms to the stated completion guard.
- Day 2 · Read / adding · Rename linked source: 289 ms to the stated completion guard.
- Day 3 · Read / adding · Follow deleted skill link: 255 ms to the stated completion guard.
- Day 3 · Read / adding · Phone skill link 1: 217 ms to the stated completion guard.
- Day 3 · Read / adding · Phone Back returns to skill note 1: 1156 ms to the stated completion guard.
- Day 3 · Read / adding · Phone Back returns to skill note 2: 1155 ms to the stated completion guard.
