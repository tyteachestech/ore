# Pocket3 — four phone reading days

Used the assigned iPhone page in connected WebKit at 390×844, touch/mobile, dark OS appearance and 2× screenshots, advancing December 2–5, 2026 with `setSystemTime`. Read portions of an original **29,354-word, 24-chapter** pasted book; used its outline, distant Find, footnotes, return control, cross-paragraph highlights, kind changes, Key points, notes and Collected. Added a web link, listened to the seeded audio lecture, sought through its transcript, and interrupted reading and writing with viewport changes, visibility events and reloads. **Three repeated findings** survived checking. This was a compressed interaction simulation, not four fully timed reading sessions or reading the entire book. The seed has six sources and eight exercises, **no video**, and no diagram was encountered. Tutor chat is not offered on this phone; a saved question and its exercise request were checked instead. Native keyboard, selection handles, finger scrolling, safe areas, background suspension and sync remain unverified. One test-driver failure on Day 2 destroyed its temporary browser context; the book was reconstructed through Add, and Days 2–4 then shared one context. Day 1 evidence was retained, but this is not uninterrupted four-day persistence evidence.

## Findings

### 1. A queued web request blocks opening saved reading material

**S1 · iPhone browser · blocks the reading loop while the network request is pending.** This cost the most time: a new pasted book took **26,952 ms** to open while the link was pending; later, reopening the already-saved book stayed on **Opening…** beyond a 15-second probe and subsequent checks. The exact total of that natural stall was not continuously timed.

1. From a fresh assigned phone page, add a link to `https://www.gutenberg.org/ebooks/11` on a connection where that request stalls or fails slowly.
2. While it is in Coming in, add an ordinary pasted source, or open an existing saved source.
3. Reload with that source open and the link still queued. Ore retries the link automatically.
4. Try to resume reading. The source waits on Opening until the unrelated network request finishes.
5. For a bounded reproduction, hold the Gutenberg request for 3 seconds and fail it; repeat from reload with a 6-second hold. Do not hold localhost resources.

**Actual:** the offline book becomes usable after **3,995 ms** and **6,999 ms**, respectively. Immediate failure of only the Gutenberg request let the same saved book reopen in **900 ms**. After the context reset, adding the identical text with no queued web request took **193 ms**. The controlled trials therefore separate network dependency from book-rendering cost. These timings are reload/action endpoints, not pure rendering benchmarks.

**Expected:** saved reading and local note work remain usable while an unrelated source downloads. Coming in can retain its progress/error and Mac fallback.

**Reproduced:** initial natural add/reopen obstruction plus **2/2 bounded network trials**, from separate reloads. A native-network reproduction is still needed; the browser's inability to fetch this URL is not itself the finding.

**Screenshots:** [settled natural obstruction](d1-reload-opening.png), [first controlled opening](d2-link-blocks-reader.png), [repeat](d2-link-blocks-reader-repeat.png). The controlled shots catch the opening transition before its label paints; the settled first image shows Opening. Measurements are in [the log](log.md).

**Suspected code:** `apps/desktop/src/phone/core.ts:163` serializes commands; `:252` keeps the whole command inside that queue, including `inbox --import`. `apps/desktop/src/phone/PhoneApp.tsx:724` runs that import automatically. The same file already describes running owed-media downloads outside the command queue.

**Suggested fix:** do network fetching outside the serialized library-write section; serialize only applying its result. Keep stalled imports cancellable/bounded so they cannot hold local reading or writing behind them.

### 2. An unsent Add draft disappears when the app reloads

**S1 · iPhone · loss of unfinished text, not an already-added source.** A short thought typed directly into Add has no retained copy after reopening.

1. From a fresh page, tap **Add a source**.
2. Type or paste text without pressing Add. The original short reproduction was: `# Pocket interruption check`, followed by a paragraph beginning `Recall is useful when I check my explanation against the source.`
3. Rotate the browser and return if desired; the text remains at this stage.
4. Reload the page, then tap **Add a source** again.

**Actual:** the field is empty. The first trial lost a **183,027-character** pasted draft; the second lost **128 characters**. A fresh-page supplemental check with a short thought reproduced it again. In the long-paste case the external input remained available to paste again; a thought composed in the field need not have another copy.

**Expected:** recover the unfinished Add draft after reopening, as other retained writing does, until it is added or explicitly discarded.

**Reproduced:** **2/2 original trials**, plus the fresh-page screenshot check.

**Screenshots:** [short draft before reload](verify-add-before.png), [empty field afterward](verify-add-after.png), [original long draft before interruption](d1-add-draft.png).

**Suspected code:** `apps/desktop/src/phone/AddLink.tsx:21–25` explicitly keeps `leftLinks` in memory only; `:54` initializes from it and `:70` updates it. It cannot survive a reload. Related to F449/F553's Add-draft work, but those rows cover leaving the sheet/retaining rich paste, not phone relaunch persistence.

**Suggested fix:** persist the per-location text and rich-paste draft on each edit using the existing retained-draft mechanism. Clear only the draft successfully added or explicitly discarded.

### 3. Collected shows an old note while a newer retained draft exists

**S3 · iPhone · repeated uncertainty and two extra taps to recover the visible latest version.** The new words are not lost, but the place used to find them again looks as though they are.

1. From a fresh phone page, add a short text source and highlight a passage.
2. Mark it as a Key point, write `Original saved note.`, and dismiss the popup so that version saves.
3. Reopen the highlight and append `New unfinished thought.` Leave the popup open and reload.
4. Open **Source actions → Collected**.
5. Tap the note row to reopen the highlight, then dismiss its popup.

**Actual:** Collected shows only `Original saved note.` with no draft indication. The popup contains the appended sentence. Closing it commits the recovered draft; Collected then shows the full note. In the long-book journey this affected the Day 4 additions `A confident explanation still needs a test.` and `Keep the contrary example.`

**Expected:** Collected/searchable note presentation reflects the latest locally retained writing, or clearly identifies the retained draft and offers to resume it.

**Reproduced:** **2/2 Day 4 edits**, plus a fresh-page short-source verification. The draft is present in `ore.highlight-note-unsaved`; the annotation log initially holds the older note and gains the newer revision after popup dismissal.

**Screenshots:** [settled old note in Collected](verify-collected-old.png), [new words recovered in the popup](verify-popup-new.png), [long-book draft recovered](d4-popup-new-draft-repeat.png). Earlier `d4-…collected…` screenshots caught the panel slide and are not evidence of persistent layout clipping.

**Suspected code:** `apps/desktop/src/Reader.tsx:4389` stores the draft separately, and `:2242` restores it when opening the popup. `apps/desktop/src/Collected.tsx:270` draws the saved annotation's note. This is a presentation gap beside F76/F1040, not their fixed text-loss bug recurring.

**Suggested fix:** merge a valid retained note draft into the annotation presentation used by Collected, with a small draft cue if necessary, or recover/save it when its source opens. Preserve the existing conflict check before replacing a changed saved note.

## UX misses

- **Footnote references require unusually precise taps.** In Chapters 23 and 24, the reference was **15.2×14.5 pt** with no expanded pseudo-element target. A tap 15 pt below its center opened no preview; a center tap opened it, **2/2**. Expected a forgiving thumb target. Enlarge the effective hit region without taking adjacent links' taps, or provide an equally direct 44 pt note control. [First](d4-small-footnote.png), [repeat](d4-small-footnote-repeat.png). `styles.css:834` makes references small; the every-control sweep deliberately excludes running source text (`e2e/controls.ts:28`). This is logged as a reading usability miss, not a claim that every inline web link must become a large button.
- **The phone's exercise-request handoff is vague.** Collected → Ask one stores a question; answering it with **Answered + exercise** says **“Answered. An exercise is on its way.”** Its saved annotation correctly has `card: true`, but there is no new exercise file and the phone has no AI. Expected to know that the Mac must do the next step. Suggested wording: “Answered. Your Mac will draft the exercise.” `Questions.tsx:312` uses the shared message. This was one observed handoff and a file check, so it is not promoted to a twice-reproduced defect. No tutor answer quality was assessed.

## Known rows seen come back

No fixed row was confirmed to recur. F1058's Light-page footnote preview is readable: dark **rgb(42,44,49)** text on white. F76/F1040 retain the popup's unfinished note; finding 3 concerns where that retained text is shown. F956's known early-rendering window was not deliberately tested. The specified open exclusions were not refiled.

## What passed

- Pasted text imported with the beginning, final chapter, 24 headings and footnotes intact.
- Outline reached Chapter 20; Find reached passages in Chapters 4, 20, 23 and 24.
- Footnote previews and Back to where you were worked; Light and Dark preview text remained readable.
- A held mouse-drag proxy selected across two paragraphs; its 139-character saved quote includes the paragraph break.
- Question → Try it → Key point changes and the attached note are recorded in successive annotation revisions.
- The book's Key point was found again in Collected on a later day and jumped to its passage.
- Highlight-note drafts survived reload, including both Day 4 revisions; closing the popup saved the recovered text.
- The audio lecture played, +30 sought forward, and the 00:30 transcript control started at 0:30.
- Audio reopened paused at 0:30, including on Day 4; its transcript Key point and note remained in Collected.
- Settled landscape/portrait resizing kept the final checked passage within two pixels, and reload retained it.
- Back returned from Collected to its source, and from the source to Home.
- Reading and listening created no review rating and left Home at 0 of 10 min.

## Saved data and day checks

The phone writes to IndexedDB, so the disk seed is not mistaken for the destination of edits. Compact per-day audits read that store's Markdown/frontmatter and annotation records; [verification.json](verification.json) groups their relevant facts. No full source dump is kept in the audits. The large original text is in `inputs/field-guide.md` only.

| Day | Checked saved state | Review / schedule claims |
|---|---|---|
| 1 · Dec 2 | Book `01M8VQW5YREFRGRX233PH5F0XT`, captured 16:02:20Z; highlight revisions 1–5, ending `intent: card`, note intact. Link retained its connection error. | No added review, session or exercise files. No review ending shown. |
| 2 · Dec 3 | After driver reset, rebuilt book `01M8YA51SSF4CRQSW4RVNEBHEX`, captured 16:00:14Z; same source hash; 139-character Chapter 20 highlight with Day 2 note. Answered question has its actual answer, `status: done`, `card: true`. | No added review, session or exercise files. The request is a pending exercise request, not a created exercise. |
| 3 · Dec 4 | Lecture opened as Reading; its phone annotation contains the Day 3 note and Key point intent. Book note retained. Audio UI/local position returns to 0:30. | No added review, session or exercise files. |
| 4 · Dec 5 | Both Day 4 book-note additions were recovered and committed; latest annotation revision retains them. Book remains Reading. Final Home shows 0 of 10 min. | No added review, session or exercise files. |

The original six-source seed has eight exercise files and twelve historical review records. This run did not rate or finish a review, so no FSRS due-date change, new-exercise limit, missed-day scheduling or end-screen result is claimed. Day transitions were forward-only. The supplemental fresh-page screenshot check ran Dec 5 at 08:30 local, after the four-day journey, and is separate from its daily audits.

## Where the minutes went

No reliable full wall-time reading budget was captured: tool setup, reading, composing and diagnosis were interleaved. The table separates what was measured from what was not; zeros are used only for actions not done. Waiting values are selected non-overlapping action endpoints, not a claim of total silent waiting.

| Day | Review | Reading / listening | Adding | Waiting | Lost / repeated effort |
|---|---:|---|---|---|---|
| 1 | 0 | Start, Chapter 20, footnote, return to Chapter 4; unmetered | 26.952 s pasted-book endpoint, including queue wait | Natural reopen exceeded the 15 s probe; total unmetered. Recovery reload 0.900 s. | Two Add drafts lost; repaste/retype unmetered. Network diagnosis required code. |
| 2 | 0 | Chapter 20, highlight note, Collected, question, footnote; unmetered | 0.193 s book add after harness reset | 3.995 + 6.999 = **10.994 s** controlled network trials | Driver cleanup failure forced reconstruction; harness cost, not a product loss. |
| 3 | 0 | Audio play/seek/transcript annotation and return; unmetered | 0 | Book reload **0.578 s**; other measured controls listed below | No lost learning work observed. |
| 4 | 0 | Chapters 23–24, old Key point, note revision; unmetered | 0 in journey | Four scroll steps **0.682 s**, including 0.640 s deliberate spacing; other endpoints below | Two stale-note appearances required opening/closing the popup; two footnote near-taps missed. |

## Felt slow

All valid retained action/wait endpoint measurements follow, slowest first. Node `performance.now()` surrounded the actions. A Playwright tap returning after 100 ms does **not** establish 100 ms without feedback: it may include actionability or an ongoing slide. No general first-100-ms feedback guarantee is claimed. The 3,017 ms Find probe used a wrong selector and is excluded. Likewise, 500/650/700 ms intentional pauses for screenshots, mouse-hold selection and resize settling are not app waits. The 3/6-second network trials are explicitly injected waits; the initial 26.952-second add was not injected. [Standalone timing list](felt-slow.md).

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

## Limits and cleanup

Only `codex-out/pocket3/` was written directly. No repo source, findings registry, live library, installed app, server, other port or tester folder was changed. No commits or pushes were made because this run explicitly forbids repository changes. All owned pages/contexts and browser connections are closed.

The supplied phone endpoint served Vite development modules. The inspected checkout was `18fdc24a6d7ffec168a348ad6a9810e87d0d83ea`; the running bundle commit was not independently fingerprinted. Browser network behavior is not native iOS networking. The native app is portrait-only (`apps/phone/src-tauri/Info.ios.plist:7`), so landscape checks are browser-layout checks. A rapid resize/background/reload combination sampled an unsettled position; a settled repeat kept the passage at y279 →281 and reopened at y281, so no native rotation regression is filed.

A 390×500 viewport stood in for reduced keyboard space and produced a known browser-only blank region; it does not certify keyboard avoidance. Cross-paragraph highlights used a held mouse drag in a touch page; the supplemental simple highlight used two touchscreen taps. Actual long-press handle dragging and one-handed inertial scrolling remain open native checks. Geometry checks include expanded hit targets: Sections and the return chip have pseudo-elements, so their small visual rectangles were not called failures. No claim that every control on every phone screen was audited.

Some early screenshots caught transitions; those are identified above and are not clipping findings. The supplemental script `verify-screens.cjs` repeats the two writing findings with 500 ms settling pauses and records its assertions in `supplemental-verification.json`.
