# Highlighter friction log

Days: Nov 30, Dec 1, Dec 2 (phone), Dec 3. Action timings use performance.now. Endpoint durations over 100 ms were conservatively logged; they do not prove 100 ms without feedback. See report.md and felt-slow.md for helper waits, invalid endpoint labels and polling gaps. Reading dwell was not continuously timed.

- Day 1 | Read | Initial Home ready | 959 ms (action to stated endpoint)
- Day 1 | Read | Good to next exercise | 205 ms (action to stated endpoint)
- Day 1 | Read | Add EPUB to readable chapter | 834 ms (action to stated endpoint)
- Day 1 | Read | Drag first claim to highlight popup | 141 ms (action to stated endpoint)
- Day 1 | Read | Drag across two paragraphs | 162 ms (action to stated endpoint)
- Day 1 | Read | List item drag | 164 ms (action to stated endpoint)
- Day 1 | Read | Footnote passage drag | 141 ms (action to stated endpoint)
- Day 1 | Read | Overlapping selection | 178 ms (action to stated endpoint)
- Day 1 | Read | Undo restores list highlight | 206 ms (action to stated endpoint)
- Day 1 | Read | Double-click word to highlight popup | 803 ms (action to stated endpoint)
- Day 2 | Read | Day 2 Home ready | 535 ms (action to stated endpoint)
- Day 2 | Read | Table cell highlight | 115 ms (action to stated endpoint)
- Day 2 | Read | Wanted an exercise from the TEXT table cell; right-click showed no exercise action. Read Reader.tsx to discover I must hide the column first. The table should expose the exercise action or explain that prerequisite.
- Day 2 | Read | Code block highlight | 158 ms (action to stated endpoint)
- Day 2 | Read | Make an exercise of TEXT failed: app says the visible row and TEXT are not in one table row; no exercise saved. Screenshot d2-cell-result.png.
- Day 2 | Read | Table exercise retry to error | 460 ms (action to stated endpoint)
- Day 2 | Read | TEXT cell exercise failed again after reload/reopen (2/2). Quoted table is visible but core only accepts Markdown lines starting with |.
- Day 2 | Read | Waited for a real exercise from the selected highlight, progress shown | 20092 ms upper bound including polling gap
- Day 2 | Read | Selected passage to usable exercise action, progress shown | 53847 ms
- Day 2 | Read | Add formula source to text | 831 ms (action to stated endpoint)
- Day 2 | Read | Plain table exercise succeeds | 554 ms (action to stated endpoint)
- Day 2 | Read | Transcript import to timestamped text | 825 ms (action to stated endpoint)
- Day 2 | Read | Transcript sentence highlight | 142 ms (action to stated endpoint)
- Day 3 | Read | Day 3 phone Home ready | 1125 ms (action to stated endpoint)
- Day 3 | Read | Phone book opens | 185 ms (action to stated endpoint)
- Day 3 | Read | Phone double tap to highlight | 370 ms (action to stated endpoint)
- Day 3 | Read | Phone highlight note typing 46 chars | 205 ms (action to stated endpoint)
- Day 3 | Read | Phone article queue submit | 444 ms (action to stated endpoint)
- Day 3 | Read | Phone could not fetch sqlite.org; visible message says Mac will try it. Browser-run network limit; using saved original HTML through file picker for same-source reading.
- Day 3 | Read | Phone saved article file import | 815 ms (action to stated endpoint)
- Day 3 | Read | Phone table double tap | 143 ms (action to stated endpoint)
- Day 3 | Read | Phone transcript file import | 817 ms (action to stated endpoint)
- Day 4 | Read | Day 4 Mac Home ready | 362 ms (action to stated endpoint)
- Day 4 | Read | Returning to transcript found the Day 2 note absent. It was typed before closing the browser context; investigate normal in-app navigation before claiming product loss.
- Day 4 | Read | Collected passage jump with return chip | 109 ms (action to stated endpoint)

## Reconciliation notes

- Day 1 | Read | Seven distinct book highlights saved with exact words; no loss in overlap, cross-paragraph selection, list or footnote. The 803 ms double-click endpoint includes the intentional sentence-selection wait.
- Day 2 | Read | Highlighted text became a real tutor exercise; progress was visible. Polling gaps prevent an exact usable-response latency claim.
- Day 2 | Read | Reimport said the article was unchanged. The initial timer wrongly expected “Reimported”; that 30-second driver wait is excluded.
- Day 3 | Read | First transcript double-tap produced no popup; after fresh coordinates and settling, retry took 67 ms. Layout timing is unresolved; not a twice-confirmed finding.
- Day 3 | Read | Direct article fetch failed visibly; three additional file-import/open actions were needed to continue with saved HTML. No measured total recovery duration.
- Day 4 | Read | Forced note write failure shown in 25 ms; unsaved words recovered on reopening and saved after clearing the fault.
- Day 4 | Read | Back chip returned to the same notebook passage twice; the second action took 69 ms. An initial test assumed pixel-identical return, but the app restores a passage. No new finding.
- Day 4 | Review | Book-highlight exercise appeared as New, received real feedback, and saved the explicitly chosen Good rating.
- Day 4 | Audit | 12 Mac and 3 phone active highlights match their exact source offsets, no duplicates. All 23 Mac Today totals match ratings at request time.
