# Noter2 — chronological friction and checks

Days: December 1–3, 2026. Actions use the supplied scratch apps. Passed checks are retained to explain the journey; findings below derive only from observed failures. Harness errors are excluded.

- Day 1: Read/notes: source link pasted in prose resolved; same brackets inside fenced code stayed text. First fold survived reload/reopen.
- Day 1: Read/notes: all four table operations tested with undo and redo; matrices printed to session evidence. Initial selected-word probe hit an empty cell and is excluded.
- Day 1: Read/diagram: Tab clearly says Link label, Enter then says Idea; created Recall → then → Check and named it retrieval-loop.
- Day 2: Read/notes: renamed a closed toggle and reopened; fold retained. Table selected-word repeat uses When (yesterday picked an empty cell, so that first selection check is excluded).
- Day 2: Read/diagram: 1500 ms rename hook completed while typing a label; focus remained in the label and all of Try again tomorrow survived.
- Day 2: Read/notes: skill note forgot both closed toggles on reload, including the uniquely titled Check afterwards; all four reopened. Repeated by folding them and navigating Home → Learning → Your note: both reopened again (2/2). Source-note fold remains separate. F1154 uncovered skill-note path; two extra fold presses per return. Screenshots d2-duplicate-fold-before/after and d2-skill-fold-repeat.
- Day 2: Read/table: selecting the actual word When with a DOM text range then right-clicking left Ore’s table menu absent (0 menu items); this verifies custom-menu suppression, not native OS menu contents.
- Day 2: Read/notes: with two Example toggles in the source note, reopening moved the closed state from the second Example to the first. Both bodies stayed in notes.md. Correcting costs two fold presses. First observed reproduction.
- Day 3: Read/notes: Day 3 reopened source again with first Example closed and second open despite repairing both before leaving Day 2: duplicate-title fold swap confirmed 2/2.
- Day 3: Read/diagram: 1500 ms rename hook completed while typing a label; focus remained in the label and all of Try again tomorrow survived.
- Day 3: Read/notes: injected notes write failure displayed Notes not saved with Try again; reload recovered Tomorrow I will recall before checking, and library audit confirms it saved after recovery.
- Day 3: Read/phone notes: duplicate Example folds swapped on reload twice (2/2); ordinary unique fold survived. Source → Note without leaving the reader preserves mounted editor and did not reproduce (0/1).
- Day 3: Read/phone skill note: both closed toggles reopened after reload, twice (2/2), including unique Check afterwards. F1154 recurrence matches Mac skill note.
- Day 3: Read/notes: fresh Mac page rechecked two source notes with identical toggle titles but opposite folds; each kept its own state after switching away and back. Skill-note failure is specific to skill notes, not leakage between sources.
- Day 3: Read/notes: fresh Mac context confirmed unique skill fold loss once more on Day 3 (3/3 Mac total).

## Measured actions

- Day 1: Open/Read — Mac first open: 414 ms from action to completion condition; first-feedback latency not sampled.
- Day 1: Open/Read — D1 review picker: 42 ms from action to completion condition; first-feedback latency not sampled.
- Day 1: Open/Read — D1 open retrieval source: 252 ms from action to completion condition; first-feedback latency not sampled.
- Day 1: Open/Read — D1 reload and reopen note: 632 ms from action to completion condition; first-feedback latency not sampled.
- Day 1: Open/Read — D1 table Insert row below: 56 ms from action to completion condition; first-feedback latency not sampled.
- Day 1: Open/Read — D1 table Insert column right: 268 ms from action to completion condition; first-feedback latency not sampled.
- Day 1: Open/Read — D1 table Delete row: 258 ms from action to completion condition; first-feedback latency not sampled.
- Day 1: Open/Read — D1 table Delete column: 249 ms from action to completion condition; first-feedback latency not sampled.
- Day 2: Open/Read — D2 diagram Done after slow rename: 840 ms from action to completion condition; first-feedback latency not sampled.
- Day 2: Open/Read — D2 reopen skill folds: 466 ms from action to completion condition; first-feedback latency not sampled.
- Day 3: Open/Read — D3 diagram Done after slow rename: 37 ms from action to completion condition; first-feedback latency not sampled.
- Day 3: Open/Read — Phone initial open: 1307 ms from action to completion condition; first-feedback latency not sampled.
- Day 3: Open/Read — Phone open note: 49 ms from action to completion condition; first-feedback latency not sampled.
- Day 3: Open/Read — Phone reload note: 632 ms from action to completion condition; first-feedback latency not sampled.

## Canonical day checks

- Day 1: Review/Close — one Again, 21,014 ms, next due December 2 at 08:00:53.268 Pacific; 1 reviewed/0 kept; ring <1 min. Diagram link and file match.
- Day 2: Review/Close — one Again, 7,709 ms, next due December 3 at 08:00:30.315 Pacific; 1 reviewed/0 kept; ring <1 min and 1 missed. Renamed diagram and complete label saved.
- Day 3: Review/Close — one Again, 286 ms, next due December 4 at 08:00:50.189 Pacific; 1 reviewed/0 kept; ring <1 min and 1 missed. This fast action checks persistence, not meaningful study. Final diagram and recovered note sentence saved.
