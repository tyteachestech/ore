# Owner — friction log

Nov 30–Dec 6, 2026. Day 5 missed. Mac and phone use separate libraries. One owned context and page at a time; phone IndexedDB was saved/restored between phone visits. Review thinking time was advanced with `setSystemTime`; all reported service/action waits use `performance.now()` and exclude those clock jumps.

- Day 1 · Mac · 6 Read / add · Adding the retrieval article took 1,825 ms. I was already in another reader and used Command-K to get to the added article. This is an extra navigation step, not a reproduced bug.
- Day 1 · Mac · 6 Read / tutor · Asking about the selected paragraph showed “Reading your sources”. The answer connected retrieval to a practical AI demo. Exact full wait was not instrumented for this first tutor call.
- Day 1 · Mac · 6 Read / Finish · Two real answer checks took 6,402 and 6,225 ms; recall feedback took 20,670 ms. The wait was shown, but I had to stay in the Finish flow. Drafting afterward took 39,027 ms in the background.
- Day 2 · Mac · 6 Read / add · Video import took 4,397 ms. The timestamped transcript was usable. Playback was unavailable in the supplied shell; excluded from app findings.
- Day 2 · Mac · 6 Read / Finish · Key points took 42,457 ms; recall feedback took 17,114 ms. These were separate AI stages, with progress shown.
- Day 2 · iPhone · Feed · Follow returned a connection error. A 60-second automation wait watched dialog closure, not the displayed error, so it is excluded from latency findings. The supplied phone shell rejects native HTTP requests; I did not treat this as an Ore defect.
- Day 3 · Mac · 6 Read / add · PDF import took 2,889 ms. Text opened before background repair of headings/tables/formulas; the reader showed that work was continuing.
- Day 3 · Mac · 6 Read / notes · With `notes` forced to fail, the app retained my text and showed “Notes not saved”. One Try again after restoring writes saved it, and a further edit saved too. The hook also failed note reads, so this was a broader injected failure than a disk-write-only error.
- Day 3 · Mac · 6 Read / Finish · Key points took 50,914 ms, followed by recall feedback taking 19,272 ms. This was the longest completed key-point call measured.
- Day 4 · Mac · 6 Read / audiobook · After attaching and playing the recording, Command-Z undid adding the book: the reader closed and the book vanished from Continue reading. Recovery required Redo and reopening the book. First attachment cycle.
- Day 4 · Mac · 6 Read / audiobook · I removed the recording, pinned the book, and attached the recording again. Command-Z unpinned the book and left the audio attached. The same wrong-Undo behavior occurred in 2/2 attachment cycles.
- Day 4 · Mac · Feed / import · OPML import took 1,353 ms. With `feed unfollow` forced to fail, Undo said “Undone: Following 2 feeds” but both subscriptions and their posts remained, with no error. Redo then Undo reproduced it: 2/2 attempts. Cleared the hook afterward.
- Day 4 · Mac · 6 Read / Finish · Continue with “Skip the preface and chapters I through X” stayed on “Leaving that out…” for more than 60 seconds. I closed the quiz to move to the phone. This is a lower-bound observation, not a completed latency measurement or a twice-reproduced defect.
- Day 4 · iPhone · 6 Read / add · Picking the EPUB queued it for the Mac rather than opening a book. I used a short pasted teaching paragraph for the phone session instead. The attempted 360 KB text paste and the automation's wait for an imported-book heading are excluded from product latency findings.
- Day 5 · Both · Missed session · No reading or review. No saved ratings on this date.
- Day 6 · Mac · 1 Home · Home opened in 426 ms after the missed day, with zero minutes today and the four earlier completed days still counted. No reset of earned skill levels observed.
- Day 6 · Mac · 6 Read / Finish · The pasted demo paragraph produced a three-question quiz. Finding key points took 16,144 ms and feedback 18,503 ms. Rename, archive and Undo recovered the same source and highlight.
- Day 6 · iPhone · 6 Read / interruption · Day 4's unfinished recall reopened with the original words. I continued and finished it, then added, highlighted and finished a new failure-case paragraph. No retyping was needed.
- Day 7 · Mac · 3 Review · Check exposed the answer and rating controls in 46 ms. The real Explain grader took 15,110 ms overall, with “Checking your answer…” shown. I could change a key-point mark and then choose Good myself; Undo/Redo of that rating worked.
- Day 7 · Mac · 6 Read / filing · Two-source selection, right-click Archive and Command-Z restored both rows. A stepped mouse drag filed the new source under Teaching. The first `dragTo` attempt did not file it; excluded as an automation gesture limitation, not a reproduced app bug.
- Day 7 · Mac · 6 Read / returning to the book · Day 4's interrupted recall was empty when reopened three days later. I needed the code to learn that unsaved Finish drafts expire after a day; the screen had not told me the retention period. Same-day close/reopen and reload kept my replacement text, and the eventual scope call saved it to the book. Not promoted to a defect: the multi-day loss was not reproduced twice.

Method limits: reading time and first visible feedback were not continuously instrumented. A completion over 100 ms is not evidence of 100 ms without feedback. Wrong selectors, waiting for a dialog that properly remains open, clicking behind a phone note pane, and waiting for Done after the source had already finished are harness errors, not app friction. Their failed waits are excluded. The raw successful timings remain available for review.

## Measured waiting ledger

Completion timings only: feedback often appeared earlier. CLI and action rows overlap. Background work is named.

- Day 1 · Mac · 6 Read / Finish · check completed in 6.402 s; CLI duration; see screenshots for the displayed wait state.
- Day 1 · Mac · 6 Read / Finish · check completed in 6.225 s; CLI duration; see screenshots for the displayed wait state.
- Day 1 · Mac · 6 Read / Finish · recall completed in 20.670 s; CLI duration; see screenshots for the displayed wait state.
- Day 1 · Mac · 6 Read / add · enrich completed in 39.027 s; background drafting continued while reading.
- Day 2 · Mac · 6 Read / add · add completed in 4.046 s; CLI duration; see screenshots for the displayed wait state.
- Day 2 · Mac · 6 Read / Finish · key-points completed in 42.457 s; CLI duration; see screenshots for the displayed wait state.
- Day 2 · Mac · 6 Read / Finish · recall completed in 17.114 s; CLI duration; see screenshots for the displayed wait state.
- Day 3 · Mac · 6 Read / add · add completed in 2.337 s; CLI duration; see screenshots for the displayed wait state.
- Day 3 · Mac · 6 Read / Finish · key-points completed in 50.914 s; CLI duration; see screenshots for the displayed wait state.
- Day 3 · Mac · 6 Read / Finish · recall completed in 19.272 s; CLI duration; see screenshots for the displayed wait state.
- Day 4 · Mac · 6 Read / add · audiobook completed in 1.854 s; CLI duration; see screenshots for the displayed wait state.
- Day 4 · Mac · 6 Read / add · audiobook completed in 1.515 s; CLI duration; see screenshots for the displayed wait state.
- Day 4 · Mac · 6 Read / Finish · feed completed in 1.623 s; CLI duration; see screenshots for the displayed wait state.
- Day 4 · Mac · 6 Read / tutor · tutor completed in 18.912 s; CLI duration; see screenshots for the displayed wait state.
- Day 6 · Mac · 6 Read / Finish · key-points completed in 16.144 s; CLI duration; see screenshots for the displayed wait state.
- Day 6 · Mac · 6 Read / Finish · recall completed in 18.503 s; CLI duration; see screenshots for the displayed wait state.
- Day 6 · Mac · 6 Read / add · enrich completed in 33.769 s; background drafting continued while reading.
- Day 7 · Mac · 6 Read / Finish · grade completed in 15.110 s; CLI duration; see screenshots for the displayed wait state.
- Day 7 · Mac · 6 Read / Finish · recall completed in 14.102 s; CLI duration; see screenshots for the displayed wait state.
- Day 7 · Mac · 6 Read / Finish · key-points completed in 17.618 s; CLI duration; see screenshots for the displayed wait state.
- Day 7 · Mac · 6 Read / add · enrich completed in 35.540 s; background drafting continued while reading.
- Day 7 · Mac · 6 Read / Finish · scope completed in 6.139 s; CLI duration; see screenshots for the displayed wait state.
