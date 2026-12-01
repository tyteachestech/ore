# Measured action and wait endpoints

Measured with Node `performance.now()` around Playwright actions. Tap completion is not first visible feedback. These are not all silent waits; deliberate delay probes are named. Locator failures, screenshots and diagnosis time are excluded.

| ms | Day and action |
|---:|---|
| 26,952 | Day 1 — Any time adding — Pasted book to visible reader 26952 ms. |
| 6,999 | Day 2 — Step 2 Open — Repeat queued link blocks offline book 6999 ms with 6-second network failure. |
| 3,995 | Day 2 — Step 2 Open — Queued Gutenberg link delays offline book: 3995 ms reload-to-book with one bounded 3-second network failure; [{"ms":3002,"url":"https://www.gutenberg.org/ebooks/11"}] |
| 900 | Day 1 — Step 6 Read — Recovery reload with Gutenberg request aborted to model offline: 900 ms to book. |
| 682 | Day 4 — Step 6 Read — Four bounded 300px scroll steps 682 ms including 640 ms intentional pauses. |
| 578 | Day 3 — Step 2 Open — Overnight book reload 578 ms; [{"text":"Practice 20-03. Choose one detail from the observation and explai","y":-157,"h":228},{"text":"Field observation 20-04. Revision becomes useful when a learner c","y":87,"h":253},{"text":"Practice 20-04. Choose one detail from the observation and explai","y":357,"h":202}] |
| 537 | Day 3 — Step 6 Read — Tap Lecture 4 the testing effect completed in 537 ms (action completion, not first feedback). |
| 430 | Day 4 — Step 6 Read — Tap Pocket Field Guide to Learning completed in 430 ms (action completion, not first feedback). |
| 429 | Day 4 — Step 6 Read — Tap Collected completed in 429 ms (action completion, not first feedback). |
| 418 | Day 3 — Step 6 Read — Tap Collected completed in 418 ms (action completion, not first feedback). |
| 403 | Day 2 — Step 6 Read — Tap Collected completed in 403 ms (action completion, not first feedback). |
| 399 | Day 4 — Step 6 Read — Tap Collected completed in 399 ms (action completion, not first feedback). |
| 383 | Day 4 — Step 6 Read — Tap Collected completed in 383 ms (action completion, not first feedback). |
| 374 | Day 4 — Step 6 Read — Tap Collected completed in 374 ms (action completion, not first feedback). |
| 193 | Day 2 — Any time adding — Book without pending web import opened in 193 ms. |
| 189 | Day 2 — Step 6 Read — Tap Add completed in 189 ms (action completion, not first feedback). |
| 87 | Day 4 — Step 6 Read — Tap Source actions completed in 87 ms (action completion, not first feedback). |
| 82 | Day 2 — Step 6 Read — Tap Source completed in 82 ms (action completion, not first feedback). |
| 81 | Day 1 — Step 6 Read — Tap Question completed in 81 ms (action completion, not first feedback). |
| 80 | Day 1 — Step 6 Read — Tap Add completed in 80 ms (action completion, not first feedback). |
| 70 | Day 3 — Step 6 Read — Tap Back completed in 70 ms (action completion, not first feedback). |
| 69 | Day 3 — Step 6 Read — Tap Source completed in 69 ms (action completion, not first feedback). |
| 67 | Day 3 — Step 6 Read — Tap Key point completed in 67 ms (action completion, not first feedback). |
| 64 | Day 1 — Step 6 Read — Tap Find in source completed in 64 ms (action completion, not first feedback). |
| 63 | Day 1 — Step 6 Read — Tap Add a source completed in 63 ms (action completion, not first feedback). |
| 59 | Day 2 — Step 6 Read — Tap Answered + exercise completed in 59 ms (action completion, not first feedback). |
| 58 | Day 1 — Step 6 Read — Tap Add a source completed in 58 ms (action completion, not first feedback). |
| 58 | Day 1 — Step 6 Read — Tap Find in source completed in 58 ms (action completion, not first feedback). |
| 58 | Day 4 — Step 6 Read — Tap Back completed in 58 ms (action completion, not first feedback). |
| 55 | Day 1 — Step 6 Read — Tap Try it completed in 55 ms (action completion, not first feedback). |
| 55 | Day 1 — Step 6 Read — Tap Key point completed in 55 ms (action completion, not first feedback). |
| 55 | Day 4 — Step 6 Read — Tap Source actions completed in 55 ms (action completion, not first feedback). |
| 54 | Day 4 — Step 6 Read — Tap Find in source completed in 54 ms (action completion, not first feedback). |
| 52 | Day 2 — Step 6 Read — Tap Source actions completed in 52 ms (action completion, not first feedback). |
| 49 | Day 2 — Step 6 Read — Tap Add a source completed in 49 ms (action completion, not first feedback). |
| 48 | Day 3 — Step 6 Read — Tap Pause completed in 48 ms (action completion, not first feedback). |
| 45 | Day 2 — Step 6 Read — Tap Close find completed in 45 ms (action completion, not first feedback). |
| 45 | Day 4 — Step 6 Read — Find Field observation 23-07 to visible passage 45 ms. |
| 45 | Day 4 — Step 6 Read — Tap Find in source completed in 45 ms (action completion, not first feedback). |
| 44 | Day 4 — Step 6 Read — Tap Close find completed in 44 ms (action completion, not first feedback). |
| 42 | Day 2 — Step 6 Read — Find Field observation 20-01 to visible passage 42 ms. |
| 42 | Day 4 — Step 6 Read — Find Practice 23-03 to visible passage 42 ms. |
| 42 | Day 4 — Step 6 Read — Tap Close find completed in 42 ms (action completion, not first feedback). |
| 40 | Day 1 — Step 6 Read — Tap Close find completed in 40 ms (action completion, not first feedback). |
| 39 | Day 1 — Step 6 Read — Tap Add a source completed in 39 ms (action completion, not first feedback). |
| 39 | Day 4 — Step 6 Read — Tap Find in source completed in 39 ms (action completion, not first feedback). |
| 38 | Day 2 — Step 6 Read — Tap Find in source completed in 38 ms (action completion, not first feedback). |
| 38 | Day 2 — Step 6 Read — Tap Text and page completed in 38 ms (action completion, not first feedback). |
| 38 | Day 4 — Step 6 Read — Tap Close find completed in 38 ms (action completion, not first feedback). |
| 38 | Day 4 — Step 6 Read — Tap Back completed in 38 ms (action completion, not first feedback). |
| 37 | Day 2 — Step 6 Read — Tap Find in source completed in 37 ms (action completion, not first feedback). |
| 37 | Day 2 — Step 6 Read — Tap Close find completed in 37 ms (action completion, not first feedback). |
| 37 | Day 4 — Step 6 Read — Tap Close find completed in 37 ms (action completion, not first feedback). |
| 36 | Day 3 — Step 6 Read — Tap Pause completed in 36 ms (action completion, not first feedback). |
| 35 | Day 4 — Step 6 Read — Tap Source actions completed in 35 ms (action completion, not first feedback). |
| 34 | Day 1 — Step 6 Read — Outline jump to chapter 20 34 ms. |
| 34 | Day 2 — Step 6 Read — Tap Key point completed in 34 ms (action completion, not first feedback). |
| 34 | Day 4 — Step 6 Read — Tap Source actions completed in 34 ms (action completion, not first feedback). |
| 33 | Day 1 — Step 6 Read — Tap Sections completed in 33 ms (action completion, not first feedback). |
| 32 | Day 2 — Step 6 Read — Tap Source actions completed in 32 ms (action completion, not first feedback). |
| 32 | Day 2 — Step 6 Read — Find Practice 20-03 to visible passage 32 ms. |
| 31 | Day 4 — Step 6 Read — Tap Find in source completed in 31 ms (action completion, not first feedback). |
| 30 | Day 1 — Step 6 Read — Tap Back to where you were completed in 30 ms (action completion, not first feedback). |
| 30 | Day 3 — Step 6 Read/listen — Play to Pause control 30 ms. |
| 27 | Day 2 — Step 6 Read — Tap Ask one completed in 27 ms (action completion, not first feedback). |
| 27 | Day 3 — Step 6 Read — Tap Forward 30 seconds completed in 27 ms (action completion, not first feedback). |
| 27 | Day 3 — Step 6 Read — Tap Source actions completed in 27 ms (action completion, not first feedback). |
| 27 | Day 4 — Step 6 Read — Find Field observation 23-07 to visible passage 27 ms. |
| 26 | Day 1 — Step 6 Read — Tap Add a source completed in 26 ms (action completion, not first feedback). |
| 26 | Day 1 — Step 6 Read — Tap Close find completed in 26 ms (action completion, not first feedback). |
| 24 | Day 1 — Step 6 Read — Tap Add completed in 24 ms (action completion, not first feedback). |
| 24 | Day 3 — Step 6 Read — Tap Play completed in 24 ms (action completion, not first feedback). |
| 17 | Day 4 — Step 6 Read — Find Practice 24-03 to visible passage 17 ms. |
