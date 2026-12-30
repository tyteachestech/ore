# Reader hunt on d9eff9228

## Coverage

I checked both supplied WebKit pages at 1280 × 800 and 390 × 844, using the seeded Arabic, Japanese and mixed sources and temporary texts including a 572,548-byte source. I exercised opening, scrolling, returning, outline navigation, Find while loading, keyboard focus, reading settings, mixed and overlapping selections, structured text, margin marks, popup notes, copying, timestamps and playback. Some proofs use the shared modules directly. I skipped native device gestures, actual VoiceOver and IME hardware, external media, live AI and the full suite. Clipboard probes captured the payload in the page. I checked the findings ledger, previous hunt reports and verdicts, and cached Git refs. Both attempts to run `bun run claims` were blocked by the sandbox's network allowlist for api.github.com, so live PR ownership remains unverified.

## Findings

**31 verified findings** across the Reader. Two involve lost work [S1], 26 affect daily use [S2], and three affect readability or convenience [S3]. All are candidates for a tested bug fix. No pitches. Start with the two note-loss cases and the wrong equation [READER-01–03].

Delta and Elm checked navigation, Birch and Alder checked selection, and Cedar and Ivy checked notes, direction and playback. For 12 findings, both members of at least one pair reported the same issue. One helper identified each of the other 19. Each entry names its finders.

From the repo root, set `R=codex-out/reader`. Run one command at a time with the assigned services already running. For **Both**, repeat the Mac browser command with `phone` in place of `mac`. Shared Bun tests run once. Paths to app code start at `apps/desktop/src/`. Counts and coordinates below are observations. Delays are test conditions.

### READER-01 · Play from here deletes an existing highlight and can take its note with it

**S1 · iPhone verified · Ivy only · Ship**

`node $R/play-note.cjs` extends the Arabic podcast highlight, holds the highlight response, taps Play from here, releases the response and reopens the episode. The saved note “جرّب هذا غدًا ✅” and highlight vanished at 0:22 [3/3]. Waiting for the response kept both [2/2, append `control`]. In the final pair the phone’s own `show --annotations` returned an empty list after the failure and an open note in the control. Even without delay, `node $R/play-existing.cjs` extended the existing plain highlight in Lecture 4 and lost it on playback at 0:12 [1/1]. Only a genuinely new, untouched selection may disappear [D49].

`Reader.tsx:2727,2773,3091–3096` calls the temporary ID fresh even when the response merges an old passage. The temporary note is empty even when the existing passage has a note. `remove(false)` resolves to the saved ID and deletes it without Undo [2955–2968]. Start playback immediately, but defer cleanup until the create result confirms a new untouched highlight. Clear fresh on reuse or extension.

### READER-02 · Removing an open highlight and undoing loses the last line of its note

**S1 · iPhone · Cedar only · Ship**

`node $R/cedar/undo-open-note.cjs` saves an Arabic line, reopens the popup, adds a Japanese line, taps Remove twice, then undoes the removal with ⌘Z. “Undone” restored just the first line [2/2]. Restore both lines as they stood at removal [D82, D275]. Earlier cases [F350, F633] had writes in flight. Here the last line never enters the write queue.

`Reader.tsx:2955–2968` drops all drafts and closes without saving. `highlights.ts:185–194` can only restore the old words. Keep dirty fields through the existing ordered save path before an undoable removal, including the failure path.

### READER-03 · Selecting one equation saves a different equation

**S2 · Both · Alder only · Ship**

`bun $R/alder/equations.ts` selects rows 1, 8 and 10 in 20-item lists labelled Solve, 計算 and احسب. Both interior rows failed in all three lists [6/6], first rows passed [3/3]. Row 8 with “Solve” selected x+17, quoted x+20, then painted row 15 on reopening. A correct saved quote alone painted row 12. `node $R/structured.cjs mac equation` confirmed the wrong quote in the outgoing Mac command and in the saved iPhone annotation [2/2]. Save and repaint row 8. No reimport or changed source [related F352, F2635].

`text.ts:68–75,114–129,152–177` compares the beginning of the context with the estimated position of the selection. Formulas each occupy one marker. Rank hits by their position **after** the prefix and derive the reverse hint from the normalized source offsets within the range being mapped. Keep raw TeX in the stored quote.

### READER-04 · Find jumps 42 chapters backward as a book finishes loading

**S2 · Both · Delta and Elm · Ship**

`node $R/seek.cjs mac draw` pauses background rendering, opens Chapter 52 from the outline, finds 検索 and resumes rendering. On both pages [2/2 Mac, 1/1 iPhone] the active result changed from passage 52.0 [315/356] to 10.14 [315/2400] without a keypress. Next went to 10.15. Keep 52.0 selected and go next to 52.1 [D219].

`Find.tsx:232–257` recounts after the earlier text appears and reuses the old result number. Preserve the current range's start node and offset on recount, falling back to the old index only if the match disappeared.

### READER-05 · Undo can write an edge move that failed to save

**S2 · Both · Birch and Alder · Ship**

`bun $R/birch/resize.ts` uses the actual highlight store and Undo history, holding the first write while extending “alpha” twice. Refuse both writes and the page shows “alpha beta” while disk still has “alpha”. Refuse only the first, then undo the second, and the outgoing write is “alpha beta”. Both paths should return to “alpha” [2/2 wrong, both accepted-first controls passed]. This is the new span path in patch 1 [79b81ba0f]. It differs from undoing too soon [DAY-03], lost Redo [NEWBUG-06] and failed note edits [STATE-20].

`highlights.ts:356–373` uses the previous visible span as the rollback and history base. `Reader.tsx:2917–2934` uses its corresponding DOM range. Track the last successful span and range through the queued writes and use that pair for rollback and Undo.

### READER-06 · Keyboard focus gives away a covered answer

**S2 · Mac · Birch and Alder, also Delta and Elm · Ship**

`node $R/alder/covered.cjs dark` covers the last column in the Arabic article and walks it with ↓. Both values [2/2] went into the live status while both cells still said “Covered. Show it”. `node $R/elm/focus.cjs mac cover` exposed “Tokyo” as well [1/1]. This measures the app’s accessible output. The answer should remain hidden until Show [D200, recall before answer].

`Reader.tsx:1154–1156,4808–4810` sends the whole focused range as text. Replace the text of covered cells with the covered state when building this announcement, including cells inside a Shift selection.

### READER-07 · Looking up a passage changes where the recording resumes

**S2 · Both · Cedar only · Ship**

`node $R/look.cjs mac` seeks Lecture 4 to 0:15 and leaves. Search for “the gap only”, open its question at 0:30, then leave without pressing Play. Saved time was 15 before and during the preview and 30 afterward [2/2 devices]. A paused preview should preserve the listening place until deliberate playback or seeking [F1022, search path].

`Reader.tsx:1833–1841` requests a preview. `Video.tsx:339,355–365,417–420` skips the initial save but persists the preview on unmount. Guard persistence for the whole preview, ending the guard on Play or a deliberate seek.

### READER-08 · Growing the text while a book opens loses the visible passage

**S2 · Both · Elm only · Ship**

`node $R/early.cjs mac held`, then `whole`. On passage 50 of 2,500, raise the size twice while 22 sections are still waiting to render. The paragraph moved from y=83 to 722 on Mac and 82 to 1491 on iPhone, relative to the reading pane. The first passages below the top controls became 43 and 42. Finishing the draw left both displaced [2/2]. In the fully loaded controls, passage 50 stayed visible [2/2]. Keep the same passage while changing type [D311].

`Reader.tsx:1844–1848` captures the place only for the completed article. Use the already mounted article in `drawing.current` for this capture when `docEl.current` is unavailable.

### READER-09 · The outline drops every Japanese and Arabic chapter in a long book

**S2 · Both · Delta and Elm · Ship**

`bun $R/elm/outline.ts` builds five parts and 40 chapter headings per language. The source parser found all 40 in every book. The outline retained 40 English chapters, zero Japanese and zero Arabic. In `bun $R/delta/outline.ts` the mixed book retained only the 12 English chapters of 36. Keep chapters when thinning a large outline [F2721 reproduced].

`Outline.tsx:55–63` exempts only titles beginning “Chapter” or “Appendix”. Preserve explicit chapter headings and recognize the tested numbered forms 第1章 and الفصل 1 in the fallback.

### READER-10 · After Find, H highlights a passage far above the screen

**S2 · Mac · Delta only · Ship**

`node $R/delta/focus.cjs stale` focuses passage 9 with ↓, finds 算術, closes Find with Esc and presses H. The outgoing highlight still quotes passage 9 [1/1], with its focus box more than 8,300 px above the viewport. A jump must clear stale keyboard focus so H cannot mark an unseen passage [D86].

`Reader.tsx:2808–2811` checks visibility only for stepping. The action at `3407–3412` accepts the old focus. Clear focus on a Find jump or revalidate the head before applying a keyboard mark.

### READER-11 · After a tall table, enlarging the text skips paragraphs

**S2 · Both · Delta only · Ship**

`node $R/delta/size.cjs mac light`, then append `control`. Place paragraph 5 just below a fully loaded 104-row Arabic table at the top of the pane. The saved place named hidden row 24. Growing to 26 px put paragraph 8 first on Mac and 7 on iPhone [2/2], moving paragraph 5 up 191 and 107 px. Without the table, paragraph 5 stayed within 2 px of the top [2/2]. Anchor to the visible prose.

`reading.ts:116–126,143–160` searches rows by vertical position assuming document order. Clipped rows extend below later prose. Bound their positions to the scrollable table for lookup, preserving the existing block numbering and saved format.

### READER-12 · Find loses the keyboard just as the book finishes opening

**S2 · Mac · Delta only · Ship**

`node $R/delta/keys.cjs light`, then `dark`. Open Find by ⌘F during a paused draw, type “line 17 i”, let the remaining 15 sections finish and type n. The input still said “line 17 i” and the note panel toggled in both runs [2/2]. Keep the caret in Find and append n [F396 reproduced for keyboard-opened Find].

`Reader.tsx:1700–1709` protects a clicked field, the tutor and a modal, then focuses the scroll pane. Leave focus alone when it is already in the Find bar.

### READER-13 · Arabic highlight handles change the opposite ends

**S2 · Both · Birch and Alder · Ship**

`node $R/rtl-edge.cjs mac` opens the existing first highlight in the Arabic article and compares both slider centers to the first and last glyphs. All four ends are misplaced [4/4]. Mac start and end sit at x=373 and 814 instead of 814 and 373. On two phone lines they sit at x=42 and 366 instead of 366 and 179. Dragging must adjust the endpoint under the handle [D117].

`Grab.tsx:23–30,102–104` always assigns the first box's left and last box's right. Derive each end from its logical endpoint and local glyph direction, including mixed runs, before placing the handles.

### READER-14 · The recording skips ahead but leaves the transcript behind

**S2 · Both · Cedar only · Ship**

`node $R/cedar/follow.cjs mac` pairs the test recording with 55 timestamped lines. Skip to 0:30, scroll back to the top, press −15, +30, then scrub to 0:30. The time changed on all six actions across the two devices and the transcript stayed at scrollTop 0. At 0:45 the target was at y=2354 on Mac and 2464 on iPhone. Back to current brought it into view on both. Each deliberate seek should resume following [D49, D167].

`Video.tsx:647,693,703` calls the player directly. Route confirmed seeks and skips through the follow behavior of `Reader.tsx:1377–1381`. Keep paused previews separate.

### READER-15 · Find counts a hit past the edge of a table or code line without showing it

**S2 · Both · Delta and Elm · Ship**

`node $R/elm/find.cjs mac wide` finds コード終端 at the end of a code line and جدول in a table's last cell. All four searches said 1/1 while the container stayed at horizontal offset 0. The matches began at x=1941 and 2248 on Mac, 1967 and 2233 on iPhone, far outside their boxes. Show the current result [D219].

`Find.tsx:141–145,162–170` visits only vertically scrolling ancestors and changes only scrollTop. Reveal the range horizontally in each clipping scroll area too, allowing for pinned columns.

### READER-16 · Choosing Japanese text in Find moves to another result or closes the bar

**S2 · Both · Delta and Elm · Ship**

`node $R/delta/find.cjs mac ime` dispatches composing ↓, a confirmation Return reporting key code 229 after composition, then composing Esc. Both devices prevented all three keys [6/6], moved from result 1 to 2 to 3, then closed Find. `node $R/elm/find.cjs mac ime` also moved and closed on composing Return and Esc [4/4 across both devices]. Leave candidate handling to the input method [related F694, F1340 and PHONE-25, here in Find].

`Find.tsx:302–313` handles these keys without checking composition. Skip its shortcuts for native isComposing or key code 229 without preventing candidate selection.

### READER-17 · The keyboard selection frames a table row while H saves an unseen cell

**S2 · Mac · Birch and Alder, also Delta and Elm · Ship**

`node $R/delta/focus.cjs table` starts on Column1 and presses ↓ through Column7. The frame spans the whole row, the table ends at x=814, the target is x=908–1012 and H sends just Column7 [1/1]. Frame the actual cell and keep it visible as the keyboard moves [D86].

`Focus.tsx:7–12,65–79` steps through individual cells but measures the article's width. `Reader.tsx:2815–2820` scrolls only the outer page. For a cell, reveal it in the table's scroll area, account for the pinned header and column, and update the frame from the cell bounds on inner scroll.

### READER-18 · Copying the selected Collected row copies only the source link

**S2 · Mac · Alder only · Ship**

`node $R/alder/collected-copy.cjs` arrows down and up between two existing Arabic highlights and presses ⌘C with no text selection. Both copies were identical title links [2/2]. Include the focused passage, its note if present, and attribution [D87].

`Reader.tsx:3336–3340` checks only the popup before falling back to the source. Let the focused highlight row in `Collected.tsx:256–266,289` invoke Copy with source before that fallback. Preserve ordinary selected-text copying.

### READER-19 · A copied quote includes broken formatting and a hidden URL

**S2 · Both · Birch and Alder · Ship**

`bun $R/alder/quote.ts` starts inside a link, italics or bold and ends beyond it. All three text and HTML pairs contain broken delimiters [3/3], including “guide](https://example.org/manual) and practise.” Collected displayed the correct words, and plain prose passed [1/1]. Copy the selected words with the source [D87]. Real popup copies with `node $R/birch/copy.cjs` and the same command with `phone` included a stray asterisk and link markup in the rich quote for “practice in 東京 and القاهرة” [2/2].

`Reader.tsx:4300–4302` sends the raw Markdown slice to `cite.ts:14–19`. Resolve prose edges in their document context as Collected does with `passagesIn`, keeping code and line breaks. Leave the storage quote unchanged.

### READER-20 · Scrolling across an Arabic table loses the row labels

**S2 · Both · Cedar and Ivy, also Delta and Elm · Ship**

`node $R/cedar/rtl-table.cjs mac` scrolls a 14-column Arabic table to the far end. The first header and row label lost all visible width on both screens [2/2]. The first column begins on the right as intended [F1412] and should stay there [D305]. A right-edge override restored 88.36 px on Mac and 97.17 px on iPhone, the original full widths.

`styles.css:1027` pins every first cell to the left. Pin to the table's inline start, using a scoped right edge for RTL tables so an individual cell's direction cannot reverse the rule.

### READER-21 · A chapter heading takes the first spoken word’s timestamp

**S2 · Both · Ivy only · Ship**

`bun $R/ivy/chapter.ts` parses captions with a chapter named after its first spoken word. In Japanese, Arabic and English [3/3], 0:30 highlighted the heading and the paragraph's first word mapped to 0:42. With “Overview” instead, all three mapped correctly to 0:30. Play from here should seek to the first spoken word [D49].

`transcript.ts:24–37` skips time labels but accepts heading text in its forward search. `Reader.tsx:1240–1245` uses the next mapped word. Skip chapter headings when matching a timestamped transcript, preserving audiobook alignment.

### READER-22 · Closing Find hides the recording passage behind the iPhone controls

**S2 · iPhone · Delta only · Ship**

`node $R/delta/audio-find.cjs light`, then `dark`. Find 数式 in the extended Arabic episode and close Find. The result landed at y=797–821, below the player [700–772]. Collected covered its center when the tools returned [2/2 themes]. The recording should keep the match above the player [F1504 reproduced through Find].

`Find.tsx:151–156` treats every pinned player as a header. Use the bottom-player case from `Reader.tsx:1285–1292`, bounding the visible bottom by the player's top.

### READER-23 · Resizing across a heading leaves the quote in the wrong section

**S2 · Mac verified · Birch only · Ship**

`node $R/birch/section.cjs` supplies a reopened highlight from Introduction through Exercises. Arrow to “Practice in 京都 and القاهرة.” and press H to narrow it. The outgoing start was correctly 44, but Collected still listed the narrowed quote under Introduction [1/1]. File it under Exercises immediately. This is a saved passage being resized, distinct from a new one awaiting its first save [F2567].

`highlights.ts:326–330,356–359` updates start and end while retaining the old resolved anchor supplied by `packages/cli/src/cmd-items.ts:407–408`. `Collected.tsx:213,232,316` prefers that anchor. Invalidate or update it whenever a span changes, including rollback and history moves.

### READER-24 · An English transcript line beginning in Arabic reads in reverse order

**S2 · Both · Cedar and Ivy · Ship**

`node $R/cedar/rtl-stamp.cjs mac` inserts the prior regression example “الشمس - the sun, a solar letter” into a heading and timed paragraph. Both headings ran left to right and both transcript lines ran right to left [2/2]. The English phrase began to the left of the Arabic word. Restoring the computed direction put the Arabic word first while the Arabic-only control stayed RTL [F3204 reproduced in transcripts].

`Reader.tsx:186–192` replaces the direction from `prose.tsx:42` with auto. Forward the computed direction in both paragraph branches.

### READER-25 · A late source note says 1/1 but opens thousands of pixels above the match

**S2 · Mac · Elm only · Ship**

`node $R/note.cjs slow` chooses a source-note search result, holding the note response for 2.4 seconds. “Not found” became 1/1 with the match at y=4249, outside y=94–792 [2/2]. Next brought it to y=676. With `fast` the first hit was already at 676 [2/2]. Reveal the first hit on arrival [D219]. The bar itself is visible here, distinct from the iPhone case [PARITY-10].

`Find.tsx:130–134,224,249–257` stops waiting after 60 frames and only schedules a first-hit reveal while the source is drawing. Include a pending note jump in that condition until it lands or the learner navigates away.

### READER-26 · Arrow keys skip the parent line in a nested list

**S2 · Mac · Birch and Alder, also Elm · Ship**

`bun $R/alder/keyboard-list.ts` tests “Retrieval”, “復習” and “اختبار” above two child bullets. Arrows skip every parent in a compact list [3/3], while the same lists with blank lines expose all three. `node $R/elm/focus.cjs mac nested` went directly from “Before” to “Child example”. The parent should have its own H target [D86].

`Focus.tsx:9–12,39–53` excludes an item containing another block even when its own label has no paragraph wrapper. Represent that item's direct inline content as its own keyboard range, excluding descendants' text.

### READER-27 · Find highlights the invisible copy of a formula

**S2 · Both · Elm only · Ship**

`node $R/math-find.cjs mac light`, then `dark`. Search for 730491 in an inline formula. Find reported 1/1 but its active range lay entirely in a 1 px MathML box clipped by 50% on each side. It did not intersect the displayed number, 61.72 px wide on Mac and 72.61 on iPhone [4/4 platform and theme combinations]. The visible words beside it gave a normal hit. Highlight the visible number once [D81].

`Find.tsx:72–91` skips the aria-hidden visual layer but accepts its clipped accessibility twin. Map the match to a visible formula range for reveal and paint, retaining a single logical result and the accessible copy.

### READER-28 · Find keeps searching a closed note

**S2 · Mac · Elm only · Ship**

`node $R/note.cjs fast` opens the note hit and switches the side panel to Collected. Find stayed open saying “Find in note” and “Not found”, yet it had no search area. The same happened after a delayed load [4/4 total]. Close note-only Find on leaving the note, as on iPhone [D219].

`Reader.tsx:2250–2253,4691–4692` clears the note scope only on iPhone. When the Mac hides the note, cancel the pending note search and close note-only Find too. Preserve a normal source search.

### READER-29 · A second margin mark is clipped while Note is open

**S3 · Mac · Cedar only · Ship**

`node $R/marks.cjs` uses Wide, 26 px text and two separate highlights in the Arabic article. With Note open, the second button started 18 px outside the pane, only 2 px of its icon reached inside, and its center failed hit testing [2/2 measurements]. With Note shut both centers worked [2/2]. Both marks should remain reachable.

`Marks.tsx:51–56` limits icons within one highlight but shifts each additional highlight another 20 px left, past the 32 px margin. Keep each button inside the gutter and use the next free vertical position when it fills.

### READER-30 · An Arabic note’s preview puts its English aside first

**S3 · Mac · Cedar only · Ship**

`SHOTS=1 node $R/cedar/hover.cjs light`, then `dark`. Hover over المعلومة in the first highlight. On both themes the question began left of its trailing English parenthesis [2/2]. In right-to-left reading order that presents the aside before the question [F1411 reproduced]. The in-page trial put هل at x=832 and Karpicke at 640, in the correct order. [Light before](cedar/crop-hover-light-before.png) · [after](cedar/crop-hover-light-after.png) · [Dark before](cedar/crop-hover-dark-before.png) · [after](cedar/crop-hover-dark-after.png)

`Reader.tsx:5149–5154` renders the tip as a div, outside the directional text rule at `styles.css:51`. Apply `unicode-bidi: plaintext` to the Reader's note preview [styles.css:1171].

### READER-31 · Find misses a mixed-script phrase with an extra space

**S3 · Both · Elm only · Ship**

`bun $R/elm/spaces.ts` looks up “東京 إلى 京都”. Matching spacing worked [1/1]. Extra spaces in the source, in the query, or a tab followed by spaces gave no match [3/3]. Equivalent spacing should match within one paragraph [D81].

`Find.tsx:14–23,36–64` normalizes one space at a time. Collapse runs in both strings while mapping back to original offsets and preserving paragraph boundaries.

## Leads

- In `node $R/early.cjs mac held`, ↓ did nothing before drawing completed. Check how the intended wait for highlights [F956] should handle a keyboard step on an already visible paragraph.

## What held

- `node $R/trip.cjs mac` and `phone` opened 572,548 bytes of mixed text. Jumping to part 66 and using Back restored the same paragraph at scrollTop 1200 and 1180 respectively. Leaving and reopening then restored 1422 and 1322 within each page session.
- `node $R/structured.cjs mac mixed` and `phone mixed` kept a Japanese-to-Arabic range across a list, table, fenced code and formula, including the exact intervening Markdown.
- `node $R/play-mac.cjs mac pending` and `mac plain` used the Mac right-click menu with a simulated extension response. Neither issued a delete request. The confirmed playback loss [READER-01] is on iPhone.
- `node $R/play-existing.cjs control` reselected exactly the original plain highlight. Playback left it in place on reopening.
- `node $R/elm/find.cjs mac large` counted 160,000 matches with the Reader still open and 159,999 other matches painted.
- `node $R/appearance.cjs mac` and `phone` applied Geist, a dark page, loose spacing, new margins or width and larger text. Passage 10 stayed within 3 px of its original position on both devices.
- With no manual scroll, the first playback jump followed the transcript. Back to current recovered it after manual scrolling on both devices.
