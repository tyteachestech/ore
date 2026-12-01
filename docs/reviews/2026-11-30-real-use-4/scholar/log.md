- Day 1 · 6 Add · Imported textbook.pdf, paper.pdf, slides-table.pptx, front-matter.epub through a four-file batch; progress shown and all four saved with enrichment started. Fixture sizes do not supply a long textbook or a two-column paper with all media.
- Day 1 · 6 Read · Looked in Outline CSS to learn that the four faint horizontal strokes open on hover. The reader should make the outline discoverable without source inspection; scripted direct button click hit the page because the outline was folded (automation timeout excluded).
- Day 1 · 6 Read · Quiz feedback needed a 6,188 ms real AI check; key-point preparation ran for 22,123 ms in the background. The answer was accepted with both points.
- Day 1 · 6 Read · Formula and prose highlights saved; wide table reached its final columns. The footnote opened, but the chapter-recall sign appeared above the last paragraph (repeat pending).
- Day 2 · 6 Read · Continue reading reopened at observation 1-379 after I left at 1-078/079 near Find result 1-080. Open-to-text 258 ms. Need repeat after ordinary scrolling to distinguish Find detour semantics from lost progress.
- Day 2 · 6 Read · Finished slides; chapter recall and four book highlights are saved. Long book now left after several ordinary scrolls, to recheck tomorrow.
- Day 3 · 6 Read · Second open confirms the saved chapter note heading visibly reads 1\. Forgetting. Source heading reads 1. Forgetting. Chapter recall is intact.
- Day 3 · 6 Read · Textbook running heads still appear as paragraphs after Reimport: 2 Chapter 1Learning, 3 Section 1.1Why Retrieval Works, Chapter 1 Learning 4. First seen Day 1; confirmed Day 3.
- Day 3 · 6 Read · Begin Reading and A Note About the Author in the EPUB front matter are plain paragraphs, not working links. Confirmed after Reimport; the original EPUB has valid destinations. Used the outline instead.
- Day 3 · 6 Read · Reimport kept the long book’s formula/prose highlights, notes and chapter recall. Next-day ordinary scroll position matched exactly.
- Day 4 · 6 Read · Repeated early Find on the long book; raw samples saved in day4-early-find.json.
- Day 4 · 6 Read · Fast departure after Find reproduced lost position twice: left near 1-118/119 and 2-198/199, returned near 2-375/376. Home click completed in 68/55 ms. A 600 ms pause control was also checked; this is an interruption timing issue, not ordinary next-day restoration.
- Day 4 · 6 Read · Whole-book Finish showed Source finished in 235 ms; chapter recall had left the source reading. All seven new highlights still paint the selected words on Day 4, including both paragraphs and the formula.
- Day 4 · 6 Finish · The Slow Lamp took 19,482 ms from Just mark done to Source finished. Both finished books remained in Continue reading immediately afterward; checking whether reload is required.
- Day 4 · 6 Finish · Correction: the short book was absent from Continue reading after 1.5 s, and stayed absent after reload. The long-book row was only checked immediately after Done; stale-list bug not confirmed.
- Day 4 · 6 Read · Injected a notes write failure: Notes not saved showed the reason and Try again; draft stayed in place and retry persisted it through reopen.

## Measurement reconciliation after the journeys

These lines transcribe the saved timing trace; they were not all written at the moment of the press. A completion over 100 ms does not prove that first feedback took over 100 ms.

- Day 1 · 6 Read · key-points completed in 22,123 ms at the bridge. AI feedback or preparation was still in progress; duration is not necessarily foreground blocking time.
- Day 1 · 6 Read · check completed in 6,188 ms at the bridge. AI feedback or preparation was still in progress; duration is not necessarily foreground blocking time.
- Day 2 · 6 Read · recall completed in 16,056 ms at the bridge. AI feedback or preparation was still in progress; duration is not necessarily foreground blocking time.
- Day 2 · 6 Read · explain completed in 7,091 ms at the bridge. AI feedback or preparation was still in progress; duration is not necessarily foreground blocking time.
- Day 2 · 6 Read · key-points completed in 43,167 ms at the bridge. AI feedback or preparation was still in progress; duration is not necessarily foreground blocking time.
- Day 3 · 4 Review · grade completed in 9,905 ms at the bridge. AI feedback or preparation was still in progress; duration is not necessarily foreground blocking time.
- Day 4 · 6 Read · key-points completed in 18,689 ms at the bridge. AI feedback or preparation was still in progress; duration is not necessarily foreground blocking time.
- Day 2 · 6 Read · Chapter recall generated the visible title `1\. Forgetting`; retained after reopening on Day 3. The source heading itself displays `1. Forgetting`.
- Day 3 · 6 Read · Early Find said Not found through the 359 ms sample, then displayed the existing distant match at 463 ms. Known F956. Day 4 control returned it at 37 ms because the text was already drawn; not a second failure.
- Day 4 · 6 Read · The 600 ms pause after Find control restored the new chapter position. Only departure before the 150 ms scroll-save delay reproduced the lost position.
- Day 2 · 6 Read · The chapter sign was correctly placed after layout settled. Day 1 transient sign placement was not reproduced and is excluded from findings.
- Day 4 · 6 Finish · The short-book Home row was absent after 1.5 seconds. The earlier log prediction that both books remained was incorrect; no stale-Home finding.

All recorded action-to-completion timings, including sub-100 ms actions, are in [felt-slow.md](felt-slow.md). Reading dwell and time spent reconstructing a lost position were not separately timed.
