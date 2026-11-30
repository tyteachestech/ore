- Day 1 | 6 Read | Continue reading opened in 205 ms; ArrowDown/Shift-Down/H and Tab saved a passage note. N first closed the already-open note panel; second N focused Source note.
- Day 1 | 6 Read / Finish | Shift-Command-Enter opened Recall but kept focus in the hidden source reader, still there after 500 ms; one Tab was needed to enter Free recall. Screenshot d1-recall-focus.png.
- Day 1 | 2 Open / navigation | Plain Tab from Start review visited gem-count spans; Option-Tab reached Review settings and Continue reading. Browser keyboard preference, not classified as an Ore bug. Rename, palette filing to Learning, archive and Archived > Restore worked.
- Day 2 | 3 Review | Answered in my head (Option-Enter) from the Fact answer field produced no reveal; still the same answer form after 8 seconds. Checking scope before treating as a defect.
- Day 2 | 3 Review | Option-Enter also did nothing on the next Fact (sleep and memory); the sheet does not say it requires in_head_ok, which I had to read in Review.tsx.
- Day 2 | 6 Read / Finish | Repeated on RAG: Finish left the reader focused after 400 ms. Typing Recall practice helps me explain ideas. did not go to Free recall.
- Day 2 | 6 Read / Feed | Follow completed in 1796 ms and returned focus to the post list.
- Day 3 | 3 Review | Initial grade timing endpoint was invalid: rating controls already exist disabled while Checking your answer is visible; discarded the 3 ms measurement.
- Day 3 | 6 Read / Tutor | Tutor Stop control disappeared at 13935 ms (response received; typeout was still in progress); clearing Selected by keyboard returned focus to composer.
- Day 3 | 6 Read / Finish | Control: with Source note closed before Finish, Free recall did receive focus. The failure is tied to hiding an open note panel.
- Day 4 | 3 Review | A rating key pressed about 150 ms after revealing No idea was ignored twice; after waiting and pressing again it saved. Review.tsx deliberately ignores keyboard ratings during the first 300 ms after reveal. No second-press hint is shown.
- Day 4 | 6 Read / Add | Multiline Add using Shift-Enter preserved both paragraphs. Adding while in a reader left the old source open; palette opening took 203 ms. Day 1 used newline keystrokes that submitted the title early: driver mistake, not data loss.
- Day 4 | 6 Read / Finish | Third reproduction, a complete new source: Finish left focus in reader after 300 ms; had to Tab to Free recall again.
- Day 4 | 3 Review | Timed repeats of rapid No idea then Again: first key interval 106 ms; second 160 ms. Both still showed the same checked exercise after another 700 ms; a later Again saved.

## Measured wait ledger (supplement to moments above)

- Day 1 | Navigation / review / reading | Review chooser Enter to answer: 806.6 ms to the stated endpoint; first feedback not separately measured.
- Day 1 | Navigation / review / reading | Continue reading Enter to reader: 205.1 ms to the stated endpoint; first feedback not separately measured.
- Day 1 | Navigation / review / reading | Good rating to next question: 191.3 ms to the stated endpoint; first feedback not separately measured.
- Day 1 | Navigation / review / reading | Title-only source Add: dialog closed (not reader ready): 187.0 ms to the stated endpoint; first feedback not separately measured.
- Day 1 | Navigation / review / reading | Home Enter to review chooser: 78.9 ms to the stated endpoint; first feedback not separately measured.
- Day 2 | Navigation / review / reading | Follow feed from Add: 1796.4 ms to the stated endpoint; first feedback not separately measured.
- Day 2 | Navigation / review / reading | Feed Enter to article: 789.3 ms to the stated endpoint; first feedback not separately measured.
- Day 2 | Navigation / review / reading | Day 2 Good to next exercise: 287.7 ms to the stated endpoint; first feedback not separately measured.
- Day 3 | Navigation / review / reading | Tutor send to Stop disappearing (typeout not complete): 13935.4 ms to the stated endpoint; first feedback not separately measured.
- Day 3 | Navigation / review / reading | Explain Good to next: 1857.3 ms to the stated endpoint; first feedback not separately measured.
- Day 3 | Navigation / review / reading | Remaining Explain grading wait after answer shown: 792.1 ms to the stated endpoint; first feedback not separately measured.
- Day 3 | Navigation / review / reading | Failed rating to visible error: 294.3 ms to the stated endpoint; first feedback not separately measured.
- Day 4 | Navigation / review / reading | Day 4 Again to next exercise: 290.5 ms to the stated endpoint; first feedback not separately measured.
- Day 4 | Navigation / review / reading | Open new multiline source via palette: 202.6 ms to the stated endpoint; first feedback not separately measured.
- Day 2 | Waiting | feed open: 1135.8 ms service completion. Background service time can overlap reading and is not a silent wait claim.
- Day 3 | Waiting | tutor Give me one concrete example of retrieval for a meeting, using no more than two sentences.: 13763.3 ms service completion. Background service time can overlap reading and is not a silent wait claim.
- Day 3 | Waiting | grade 01M8PM5CX5NSCDDY36VTD6KAYZ: 8315.1 ms service completion. Background service time can overlap reading and is not a silent wait claim.
- Day 3 | Waiting | review 01M8PM5CX5NSCDDY36VTD6KAYZ: 1303.8 ms service completion. Background service time can overlap reading and is not a silent wait claim.
- Day 3 | Waiting | session end: 1082.5 ms service completion. Background service time can overlap reading and is not a silent wait claim.
- Day 4 | Waiting | enrich 01M8YAB2HBGKQQC9TJYB0M431H: 37526.5 ms service completion. Background service time can overlap reading and is not a silent wait claim.
- Day 4 | Waiting | key-points 01M8YAB2HBGKQQC9TJYB0M431H: 20459.0 ms service completion. Background service time can overlap reading and is not a silent wait claim.
- Day 4 | Waiting | recall 01M8YAB2HBGKQQC9TJYB0M431H: 16616.7 ms service completion. Background service time can overlap reading and is not a silent wait claim.
- Day 4 | Waiting | check 01M8YAB2HBGKQQC9TJYB0M431H: 9129.1 ms service completion. Background service time can overlap reading and is not a silent wait claim.
- Day 4 | Waiting | check 01M8YAB2HBGKQQC9TJYB0M431H: 8323.1 ms service completion. Background service time can overlap reading and is not a silent wait claim.
- Day 4 | Waiting | check 01M8YAB2HBGKQQC9TJYB0M431H: 6433.1 ms service completion. Background service time can overlap reading and is not a silent wait claim.

## Final file-check correction

- Day 3 | 6 Read / highlight note | The attempted sentence “Day 3: compare retrieval with stored model knowledge.” is absent from the canonical annotations and no annotate request carried it. I had not checked its field value before leaving; not reproduced, so this attempt is unresolved rather than a save/data-loss claim. Day 1 and Day 4 highlight notes are verified saved.
