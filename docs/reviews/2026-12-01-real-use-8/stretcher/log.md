# Stretcher friction log

Compressed daily visits; all times Pacific. Completion timings use performance.now around the action.
- Day 1 | Read | 300-character title at 800×600 plus note panel fills 638 px before article; must scroll or hide side panel.
- Day 1 | Open/organize | Long skill and collection saved intact; sidebar truncation and palette wrap stayed inside 800×600 and 2560×1440.
- Day 2 | Read | Double-click at the large book’s final marker reached the highlight popup in 978 ms, including locator scroll. It selected the entire unpunctuated 9,734-character sentence, as D224 specifies. Esc cancelled this untouched highlight; it was NOT retained. Find the final marker took 21 ms after all slabs drew; programmatic scroll-end proxy took 15 ms.
- Day 3 | Read | Imported math.md still displays $R(t)=e^{-t/S}$, $S$, $t$ as raw prose after reload on Day 3. Double-dollar companion renders. Read code to learn this format difference; screen gives no repair cue.
- Day 3 | Review | Math Explain grade took 8,217 ms in bridge; Checking your answer shown and rating controls remained available. Initial 49 ms timing is answer reveal, not finished grade. Both key points correctly recognized.
- Day Phone 2 | Add | Empty Markdown upload on iPhone says Couldn’t read empty.md here. Your Mac will try it (2/2), while Mac identifies no text. Recovery guidance does not explain the empty file.
- Day Phone 3 | Read | Arabic and Hebrew source titles use left-to-right base direction, so the leading RTL phrase sits left of the English suffix; body paragraphs and numbered lists correctly switch RTL. Seen for both titles on Mac Day 1 and phone Days 1 and 3.
- Day Phone 3 | Read | math.md inline dollar formulas remain literal on phone after reload; companion using Ore double-dollar notation renders. Same import gap as Mac.
- Day Phone 3 | Organize | Phone collection renamed to 300 characters, then 🌍📚✨, and reopened after reload. No clipping of controls; hold menu exercised with synthetic touch-start (native long-press not measured).

## Reconciled measurements and persistence checks

These lines are transcribed from timings.jsonl and the saved library after the journeys. Durations measure the named endpoint, not time to the first visual response. A duration over 100 ms does not by itself prove a silent press. No continuous first-paint trace was captured.

- Day 1 | Review | Day1 picker to exercise: 831 ms.
- Day 1 | Review | Day1 rate Again to next exercise: 208 ms.
- Day 1 | Add | Import 300-character title: 809 ms.
- Day 1 | Add | Arabic import → dialog closed (not full reader readiness): 305 ms.
- Day 1 | Add | Import hebrew to confirmation: 298 ms.
- Day 1 | Add | Import emoji to saved response: 151 ms.
- Day 1 | Add | Import table to saved response: 283 ms.
- Day 2 | Review | Day2 table source review opens: 819 ms.
- Day 2 | Add | Import code to saved response: 321 ms.
- Day 2 | Add | Import math to saved response: 299 ms.
- Day 2 | Add | Import big to saved response: 459 ms.
- Day 2 | Read | 400,000 words: double-click final unpunctuated sentence → highlight popup (then cancelled with Esc): 978 ms.
- Day 2 | Read | 400000 words reopen to visible text: 249 ms.
- Day 2 | Add | Empty source refusal repeat: 134 ms.
- Day 2 | Add | Import math-native to saved response: 230 ms.
- Day 2 | Read | 500-line code Find last constant: 514 ms.
- Day 3 | Read | 400,000 words: double-click final unpunctuated sentence → highlight popup (note saved): 2,317 ms.
- Day Phone 1 | Review | Phone Day1 review opens: 111 ms.
- Day Phone 1 | Add | Phone import emoji: 143 ms.
- Day Phone 2 | Add | Phone import math: 202 ms.
- Day Phone 2 | Read | Phone Find code line 500: 265 ms.
- Day Phone 2 | Add | Phone import big: 543 ms.
- Day Phone 2 | Read | Phone 400000 words reopen to text: 298 ms.
- Day Phone 2 | Read | Phone big paragraph highlight: 105 ms.
- Day 3 | Review | Explain: real grading command completed; Checking your answer was visible: 8,217 ms.
- Day 3 | Read/save | The repeat final-sentence selection took 2,317 ms; adding a note and closing kept the highlight. Canonical revisions distinguish the earlier Esc cancellation from this saved note. The same 9,734-character sentence and phone note survived the phone’s next-day reload.
- Day 1–3 | Read | Mixed Arabic/Hebrew titles stayed LTR across reopening; only inspecting the title element identified the missing automatic direction. The screen should preserve the source’s reading order.
- Day 2–3 | Read | The math source required comparing a second import and reading the parser to understand single-dollar versus double-dollar formulas. Imported math should arrive rendered; this knowledge should not be required of the learner.
- Day 1–3 | Review/end | Mac saved 1 / 1 / 10 ratings and 21,773 / 49,480 / 52,737 ms of active review. Phone saved 1 / 1 / 1 ratings and 105 / 94 / 10,064 ms. Review totals remained below one minute per day on each device, consistent with the endings. Fast phone ratings were deliberate layout visits, not human study-time benchmarks.
- Day 3 | Persistence | All 12 accepted source bodies match their inputs on both devices. The Mac also retains exact original file bytes. The 400,000-word body, code line 500, column 40, long names, and saved final-paragraph notes survived reopening. No lost text found.
- Day 3 | Test limitation | The 1,343 ms phone initial-open sample crossed a navigation and reset performance.now’s origin; excluded. Several locator waits failed because the script guessed a label or screen incorrectly; excluded from learner wait totals. ScrollTop changes and the phone collection hold are synthetic UI proxies, not native touch performance measurements.
