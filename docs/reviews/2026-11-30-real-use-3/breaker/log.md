# Breaker friction log

- Day 1: Step 3 Review — rating Good with a second 3 while the response was delayed 3 s; rating buttons dimmed, with no explicit Saving label; checking receipts for duplicates.
- Day 1: Step 6 Read — a failed highlight disappeared and only the raw ENOSPC error remained; no retry button, so selecting the passage again is required (two failures).
- Day 1: Step 6 Read — highlight note failure kept my sentence and explicitly said to reopen the highlight to save again; recovery worked. Source note failure showed only Notes not saved with no Try again (known F-new-note-save-retry still visible in served build).
- Day 1: Step 6 Read — tutor failure retained the question and offered Try again; retry reached a real answer.
- Day 2: Step 2 Open — next morning Home reset to 0 minutes (499 ms). Day 1 Add retry was not completed: driver used an incorrect accessible button name; excluded as an app failure.
- Day 2: Step 3 Review — disk-full rating retained my answer and the rating buttons; retry with a 3 s held write plus Command-Z withdrew the intended rating, then Redo restored it.
- Day 2: Step 6 Notes — repeated the known missing-retry gap: Disk temporarily unavailable, no Try again (2/2); recovery still requires a pane close after clearing failure.
- Day 2: Step 6 Notes — closed pane during a held save, then Command-Z. Releasing the write undid only the new sentence.
- Day 2: Step 6 Notes — a library reread during a held note save did not replace newer typing; the complete sentence survived reload in notes.md. Add retry retained text and imported successfully in 799 ms.
- Day 2: Step 6 Add — batch saved its first source and refused missing second file in 893 ms; explains the missing file and how to fix it. Undo removed the successful import.
- Day 3: Step 3 Review — AI grading down twice retained the answer, offered manual key-point marking and try again. Real retry took 11,989 ms. Failed rating again kept the answer and ratings.
- Day 3: Step 5 Close — clicked Leave review while Good was saving with a 3 s delayed response. It did nothing; after saving the next exercise opened. No ending within 12 s. Repeat pending.
- Day 3: Step 5 Close — Leave during a 3 s rating save was ignored again (2/2); next exercise appeared. An extra Leave press was required.
- Day 3: Step 6 Read — failed highlight and failed highlight-note save both left their success toast beside the error, again (F616 behavior). Highlight-note draft survived reload, then saved on reopening.
- Day 3: Step 6 Collected — failed typed Key point kept its words. Retry with a 3 s write hold plus double Enter produced one key point; Undo removed it.
- Day 3: Step 6 Notes — reload while the first note save was held before dispatch lost the new sentence from the reopened editor; disk remained the complete old note. Investigating whether this is limited to the browser hold hook.
- Day 3: Step 6 Notes — failed source-note save followed by reload lost typed sentences twice with only FAIL notes (no hold): 58 and 59 characters. Earlier saved note stayed whole. A failed highlight note did survive the same reload earlier.
- Day 3: Step 6 Read — third-day tutor returned a useful rehearsal question in 15,502 ms. Partial batch failure repeated in 907 ms; failed path retained, complete first source readable.
- Day 3: Step 3/5 Review — resumed for one new FSRS exercise, rated Good, and left normally. Final ending shows 1 minute today; this second session kept 1 memory and added 2 days. Counts audited against files.

## Measured waits (completion, not first paint)

- Day 1: D1 slow rating duplicate key — 3,422 ms to the named endpoint; see timings.jsonl.
- Day 1: D1 failed highlight — 375 ms to the named endpoint; see timings.jsonl.
- Day 1: D1 tutor unavailable — 106 ms to the named endpoint; see timings.jsonl.
- Day 1: D1 real tutor retry — 18,541 ms to the named endpoint; see timings.jsonl.
- Day 1: D1 failed Add — 324 ms to the named endpoint; see timings.jsonl.
- Day 2: D2 reload to Home — 499 ms to the named endpoint; see timings.jsonl.
- Day 2: D2 practical reflection save — 863 ms to the named endpoint; see timings.jsonl.
- Day 2: D2 failed rating — 966 ms to the named endpoint; see timings.jsonl.
- Day 2: D2 rating and Undo during held write — 3,715 ms to the named endpoint; see timings.jsonl.
- Day 2: D2 Add retry — 799 ms to the named endpoint; see timings.jsonl.
- Day 2: D2 real tutor retry — 20,079 ms to the named endpoint; see timings.jsonl.
- Day 2: D2 partially failed batch Add — 893 ms to the named endpoint; see timings.jsonl.
- Day 3: D3 repeat failed grade — 123 ms to the named endpoint; see timings.jsonl.
- Day 3: D3 real grade retry — 11,989 ms to the named endpoint; see timings.jsonl.
- Day 3: D3 ignored Leave repeat after rating — 3,642 ms to the named endpoint; see timings.jsonl.
- Day 3: D3 key point retry double Enter — 3,499 ms to the named endpoint; see timings.jsonl.
- Day 3: D3 partial batch repeat — 907 ms to the named endpoint; see timings.jsonl.
- Day 3: D3 tutor question — 15,502 ms to the named endpoint; see timings.jsonl.
