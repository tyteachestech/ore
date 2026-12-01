# Notetaker friction log

Three compressed Mac visits followed by three phone visits, Dec 1–3. Steps refer to the daily-session design. Clipboard events carry browser HTML/plain data; phone keys simulate a hardware keyboard. Action timings use Node performance.now(); not every first visible response was sampled.

- Day 1 | Read / source note | Compare practice methods in a table | Right-clicking a cell exposed no actions; found separate hover-only row and column handles. Extra menu hunt; duration not measured.
- Day 1 | Read / skill note | Reuse the Learning plan in Teaching | Copied rich note kept diagram, text, table, links, but image became broken (naturalWidth 0); saved Markdown points at absent Teaching/images/pasted.png. First reproduction.
- Day 2 | Read / source note | Reuse yesterday's complete study plan | Repeated rich-note paste into a source: text and table copied, image broken with naturalWidth 0, no error. 2/2 image destinations; later inspection also found the diagram empty.
- Day 2 | Read / source note | Paste yesterday's copied diagram after reopening Ore | Diagram is Empty diagram after reload; clipboard text and HTML retained but drawing source was forgotten. F991-related path, needs repeat.
- Day 2 | Read / table | Add two copied paragraphs at end of Reread | Collapsed caret at offset 6; paste replaced Reread and adjacent Today with Check errors / Explain again. Earlier Retrieval/Tomorrow row did the same. Related F688/F691 rich-text-at-caret gap, 2/2 rows; saved contents lost until Undo.
- Day 2 | Read / skill note | Reuse copied diagram after restarting | Fresh copy from Learning, reload, paste into Habits: Empty diagram again. F991 after-reload path 2/2; same-session Learning→Teaching passed.
- Day 3 | Read / table | Add formatted explanation after Reread on fresh reopen | At collapsed caret, bold/italic two-paragraph paste overwrites Reread and Today again (3/3 rich pastes); plain control retained Reread and Today.
- Day 2 | Read / phone skill note | Add two formatted paragraphs at end of Tuesday | Paste replaced Tuesday and adjacent Explain retrieval, same destructive table behavior as Mac. First phone reproduction.
- Day 3 | Read / phone skill note | Paste two paragraphs after reopening on day three | Same two-cell replacement at collapsed cursor. 2/2 phone rich pastes, 3/3 Mac.
- Day 3 | Read / phone source note | Reopen mixed note on Day 3 | Edited formula, toggle body, callout, code and final sentence survived reload; image bytes exist in IndexedDB but browser-only /library-file rendering remains broken (harness limit, not counted as finding).

## Measured waits added from the action record

These are completion intervals, not proof of absent feedback.

- Day 1 | Open / Read | Open Mac | 477 ms to setup-only launch.
- Day 1 | Open / Read | Open Mac | 460 ms to setup-only launch.
- Day 1 | Open / Read | Open Testing Effect | 259 ms to screen/control ready.
- Day 1 | Open / Read | Open Mac | 444 ms to Home ready.
- Day 1 | Open / Read | Save diagram and close | 325 ms to screen/control ready.
- Day 2 | Open / Read | Day2 reopen notes | 475 ms to screen/control ready.
- Day 2 | Open / Read | Native-path image drop | 195 ms to screen/control ready.
- Day 1 | Open / Read | Phone Day1 open | 1194 ms to screen/control ready.
- Day 1 | Open / Read | Phone open Testing Effect | 150 ms to screen/control ready.
- Day 2 | Open / Read | Phone Day2 reload | 578 ms to screen/control ready.
- Day 2 | Open / Read | Phone follow note link | 197 ms to screen/control ready.
- Day 3 | Open / Read | Phone Day3 reload | 534 ms to screen/control ready.

- Day 2 | Read / source note | Resume after failed autosave | Explicit failure injection showed Try again; draft and mixed blocks survived reload. No lost writing on this path.
- Scope correction: rich table-paste behavior is an uncovered rich-at-caret path related to F688/F691; their exact plain-text and whole-table-input controls were not shown to regress.
