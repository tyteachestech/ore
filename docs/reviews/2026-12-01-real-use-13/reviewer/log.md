# Reviewer friction log

Seven simulated dates, December 1–7, 2026. Review only; clock advances are explicit.
- D1 / Review: Check after typing and hints needed a confidence selection; only orange How sure are you explained it. Same UX miss as round-10 listener; not new. Hints responded in 20/34 ms. Undo restored the typed answer and hint state; Redo advanced again.
- D1 / Close: ending, Undo from ending, and Redo returned to active review with the rating restored; no loss observed. Later and Again exercised.
- D2 / Review: edited Fact survived reopening. Real wording check took 12473 ms, showed Reading your answer, then Couldn’t check your wording. One more try. Exact second try completed in 63 ms; no false mismatch. Failed rating displayed Review disk unavailable in 231 ms and kept the checked exercise.
- D2 / Review: delayed rating, Undo and immediate Redo serialized successfully (2 s injected per response). New exercise Delete / Undo / Redo / Undo restored the same exercise file, for a later review. No duplicate effective rating.
- D3 / Close: failed session end returned Home with Session disk unavailable; saved ratings still counted but no ending/retry was shown. Candidate UX friction; repeat before reporting.
- D4 / Review: real Explain grade still Checking your answer at 98 s, with This can take about 20 seconds. Main answer stayed intact while quick quiz rated a separate exercise; the native shortcut is unavailable in this browser, so quiz-open/quiz-away exercised the window handler.
- D4 / Close: repeated session-end failure after last source exercise returned to source, with a transient error and no retry/ending (2/2 with D3). Ratings remain saved.
- D5 / Review: interrupted typed answer survived reload and reappeared when its exercise returned after Later. Esc during a 2200 ms delayed rating was remembered; ending usable after 2987 ms (F1012 holds).
- D6 / Close: Undo from ending with session reopen refused removed the rating and returned to its question. Clearing the failure then Redo restored it; F618 holds.
- D5–D6 / Close: a 3000 ms delayed session end leaves the unanswered next exercise dimmed, with no finishing text (2/2). Captured at 500 ms and 1200 ms. Ending eventually arrives.
- D7 / Review: real Explain grading completed in 15054 ms including a 2000 ms injected response delay; 2/2 key points correct, AI suggested Easy, my Good was saved. Undo/Redo preserved the completed answer/check. Rating while a second grade was pending then Undo restored the typed answer ready to check again, not a stuck spinner. Injected grade failure again allowed manual key-point marks and Good.
- D7 / Coverage: Remix remains on, but the seed had no variants and only Facts until background drafting made Explain exercises. Two original Good ratings were not reached until today; their next due lies beyond this week. No remix appeared. Native quick-quiz shortcut unavailable in this WebKit harness; its supplied event handler was used.
- Phone D1 / Review: after Good → Undo last rating → Redo, the Rating/Undo toast covers No idea. Tapping No idea at (246.7,790) undoes the previous rating and returns its question instead of revealing the current answer: 2/2 controlled trials after fresh reloads, plus first sighting. Responses in 196/199 ms. Evidence phone-toast-2/3 and toast-trials.json.
- Phone D2 / Review: exercise edit survived reopening; unavailable wording check offered a second try and exact correction worked. No false assertion of a mismatch.
- Phone D3 / Review–Close: 6 ratings, goal crossed and bonus ring; saved-day audit captured. 
- Phone D4 / Review–Close: 3 ratings, short session; saved-day audit captured. Later / Undo / Redo worked; waited for its known obstructing toast before continuing.
- Phone D5 / Review–Close: 3 ratings, short session; saved-day audit captured. Unfinished typed answer was checked after reload; see phone-d5-resumed.
- Phone D6 / Review–Close: 3 ratings, short session; saved-day audit captured. 
- Phone D7 / Review–Close: 4 ratings, goal crossed and bonus ring; saved-day audit captured. 
