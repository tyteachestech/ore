# Searcher — finding things again over three days

Used the supplied release Mac app on November 30–December 2, 2026, and the independent iPhone library on December 2: **47 logged library searches using 41 distinct queries**, plus list filters, source/note Find, immediate-after-reload searches and fast Enter. Covered titles, typos, authors, body text, highlights, source notes, exercise questions, skills, collections, commands, archived material, accented Spanish, emoji, a 142-word query, and three real tutor replies. **Three repeatable S2 findings; no demonstrated data loss.** The library began with 238 sources and 288 exercises; one original short source and its note were added through the Mac UI. These were compressed retrieval-focused visits with one brief rating per day, not full 10–60-minute learning sessions. Skipped native iOS keyboard/simulator, sync, full daily goals/bonus laps, missed-day scheduling, new-exercise-limit saturation, Explain grading and import-format coverage. Read the agreements, daily-session design, prior report coverage/findings and current relevant rows, including F982 onward. No product files or findings rows were changed, and nothing was committed. All output is in this folder; library changes went through the app. Checkout observed: `af915609a82799ab1092c57084a0cece75fc5e33` (shared checkout, not a cryptographic attestation of the served build).

[Chronological friction log](log.md) · [Search ledger: every query and first three rows](search-ledger.md) · [Every measured wait](felt-slow.md) · [Mac saved-file audit](audit.json) · [Phone saved writes](phone-files.json)

## Findings, ordered by learner cost

### 1. Fast Enter sends a text search to the tutor before the matching passage arrives

**S2 · Mac · 2/2 ordinary fast-entry attempts**, with two additional delayed-search observations. This caused the largest avoidable detour: an already-saved passage that normally appears in roughly 0.3 seconds became an AI conversation lasting seconds, and one answer falsely said the saved note was absent (finding 2).

1. From a fresh Mac page, use Add to paste [probe.md](probe.md). Open the resulting **Café corazón 🧠 — Retrieval field notes**.
2. In Source note, save `My copper compass reminder: explain from memory before checking the source. Tomorrow use a different example.` Leave and reopen it to verify persistence.
3. Let the library finish loading. Open ⌘K, type/paste `copper compass`, and press Enter immediately, before the text results settle.
4. Repeat with `cobalt orchard`, a phrase in the source's final paragraph.
5. As a control, repeat each search while waiting for results before Enter.

**Expected:** Enter opens the matching note/passage, or visibly waits for the pending text search. **Actual:** the only initial row is **Ask your library**. Enter at **47 ms** and **30 ms** sent the phrases to the tutor. The normal settled searches found the wanted note/source first in **314 ms** and **313 ms**. The cobalt reply returned by **16,275 ms** after Enter; its text was still being revealed at that observation. Its eventual citation opened the correct source. The first copper turn's backend duration was **21,497 ms**; no valid full UI interval was captured for that first reply.

With the documented `__ORE_SLOW = {search: 1400}` hook, both searches still displayed only Ask after 1.1 seconds, with no indication that text results were pending. The matching rows arrived at **1,992 / 1,980 ms**. These are injected delays, not normal speed measurements.

Evidence: [first wrong destination](d2-fast-note-search.png), [second wrong destination](d2-fast-text-search.png), [pending search 1](d3-slow-search-1.png), [pending search 2](d3-slow-search-2.png), [normal note landing](d3-note-still-found.png), [eventual citation](d2-tutor-citation.png), [citation opened](d2-citation-open.png).

Suspect: `apps/desktop/src/Palette.tsx:96` starts a separately delayed text search, while `:289` offers Ask based on the initial sources-loading flag, not the pending full-text request. This is an **extension of F993's failure mode**, not a recurrence of its exact startup-title case: immediate title searches after reload did not start the tutor in this run.

### 2. Ask your library says a saved source note cannot be found

**S2 · Mac · 2/2 real Codex replies, across Days 2 and 3.** The learner is told their saved writing is absent and asked to remember where they put it, while ordinary search already knows its location.

1. From a fresh page with the source and note created above, confirm `copper compass` in ⌘K finds **Café corazón… · source note** as the first result.
2. Go Home, open ⌘K, enter `copper compass`, and deliberately select Ask your library (or use the rapid-Enter path above).
3. In a new conversation from Home after reload, ask `Where is my copper compass reminder?` through Ask your library.
4. After the reply, search `copper compass` normally again and open its first result.

**Expected:** identify the saved source note and open/cite it, or clearly explain that source notes are outside the search scope. **Actual:** first reply: “I didn’t find any passages in your Ore library for ‘copper compass.’” The second says it found no match and asks which source or skill contains it. Neither provides a citation. The second reply returned after **28,646 ms**; the screenshot was taken 1.8 seconds later. Immediately afterward, normal search found and highlighted the note in **465 ms**. The saved `notes.md` still contains the exact phrase.

Evidence: [first absence claim, alongside successful body-text answer](d2-tutor-citation.png), [second absence claim](d3-own-note-answer.png), [same note found and highlighted](d3-note-still-found.png), [Find in note](d3-find-own-note.png). Canonical note: `codex-out/libs/searcher/items/2026/cafe-corazon-retrieval-field-notes-01M8PK3QVAHP6MHPWXFTHK0B70/notes.md`. The original note survived the forward-only day changes and reloads.

Suspect: `packages/core/src/ai/ask.ts:71` selects matching sources and `:80` splits only `item.body`; `packages/core/src/ai/tutor.ts:275` also builds passages from source bodies. Source-note search results are not being supplied as passages. This is narrower than a general AI-quality complaint: the allegedly absent text is verified on disk and in the app's own search.

### 3. iPhone text results have no selected row, so Enter does nothing

**S2 · iPhone · 4/4 different text queries, plus a repeat after closing/reopening Search.** Every failure required an extra tap on a result. Title and author searches in the same journey accepted Enter.

1. From a fresh iPhone page with the supplied big seed, tap Search.
2. Type `Researchers found the effect`. Wait until the results appear; this query occurs in many seed sources.
3. Press Enter/Return in the search field. Nothing opens. Press it again; Search remains open.
4. Tap the first result: its source/passage opens.
5. Close/reopen Search and repeat with `complexity should be earned`. Also reproduced with `How would I test this?` and `What is the key idea behind agent memory?`.

**Expected:** Return opens the first/current result, as it does for title matches. **Actual:** visible results have **zero** `[role=option][aria-selected=true]` rows. Enter leaves the sheet unchanged even after a 700 ms settled wait; tapping works. Initial results for the four logged queries appeared after **287, 261, 189 and 189 ms**. The exercise question's exercise result was within the first three (second), but the phone ranked a source-body match first; this ranking is recorded separately from the failed Enter.

Evidence: [research phrase](d3-phone-enter-failed-Researchers_found_the_effect.png), [complexity phrase](d3-phone-enter-failed-complexity_should_be_earned.png), [annotation note](d3-phone-enter-failed-How_would_I_test_this_.png), [exercise query](d3-phone-enter-failed-What_is_the_key_idea_behind_.png), [reopened repeat](d3-phone-repeat-enter.png), [tap opens passage](d3-phone-passage-tap.png).

Suspect: `apps/desktop/src/Palette.tsx:294` through `:304`, where selection follows the first result, and the controlled `Command` value at `:337`. The phone has no Ask row; a text-only search goes through an empty result list before asynchronous hits arrive. Cause is not proven. This resembles **F558** (first result selected and in sight), but the recorded old defect was scroll position, not this exact phone text-result sequence. The browser's Enter event was tested; a physical iOS software keyboard was not available.

## Known rows and other repeated friction

- **F993:** exact startup-title misrouting was not reproduced on Days 2 or 3. On Day 2, the early press waited; a second Enter opened the source. Finding 1 covers pending text results after the library has loaded.
- **F558:** related selection contract fails on phone text results as above; not claimed as a verified recurrence of its original scrolling cause.
- No other exact fixed-row recurrence was established. The excluded open rows were not re-reported.
- **Collection lookup:** on Learning, searching `Ty Teaches Tech` puts **Move Learning out of Ty Teaches Tech** first, with no collection-navigation result. Enter moved Learning on both Days 1 and 2; Undo restored it each time. [Before](d2-collection-command.png), [after](d2-collection-moved.png). This costs recovery, but the action is explicitly labelled and D36 defines collections as sidebar groupings, so it is recorded as navigation friction rather than a fourth bug.
- **Archive lookup:** the archived **Journaling like Marcus Aurelius: a practical guide** was absent from global search, but found and opened from the list's Archived tab. [No global result](d2-archive-palette-missing.png), [Archived list](d2-archive-found.png), [opened](d2-archive-open.png). `packages/core/src/items.ts:96` explicitly describes archive as hidden from lists/search, and `db.ts:247` excludes it. The search screen gives no archive hint; this required checking the code to distinguish absence from that policy. No regression claimed.
- **Question-shaped exercise searches:** the Mac places Ask before a matching exercise when its question is used verbatim. The wanted exercise was in rows 2–3, so the first Enter would ask rather than navigate; the ledger records this without judging it as a separate defect.
- The phone's Search offered neither collection `Craft` nor command `Settings`; both remain reachable through navigation. No AI option was offered, and no phone AI answer was implied.

## Saved days, ratings and counts

| Day | Device | Saved rating | Recorded active time | End ring | Next due |
|---|---|---|---|---|---|
| Nov 30 | Mac | Again, agent-memory exercise `01M8Q2DXJGB3XBSTKXT09JCZRN` | 12,254 ms | 0 whole minutes | Dec 1, 08:00:23.747 Pacific |
| Dec 1 | Mac | Again, live-coding exercise `01M8Q2DXJTCRABYTT5VQKQJ2KJ` | 51,278 ms | 0 whole minutes | Dec 2, 08:01:11.088 Pacific |
| Dec 2 | iPhone, separate seed | Again, agent-memory exercise `01M8Q2DXJGB3XBSTKXT09JCZRN` | 501 ms | 0 whole minutes | Dec 3, 08:00:23.866 Pacific |

Each rated exercise was due before it was shown. Both Mac nonempty session receipts and the phone's nonempty receipt say one review, zero kept; they match the selected Again ratings. Phone also saved an empty session start/end beside the nonempty one; not investigated or reported as a bug. Day 2 and Day 3 Mac Home reset to zero before reviewing; the phone is an independent seed, not a sync continuation. The ring uses whole minutes below goal (`Ring.tsx:73`); active time is saved per rated exercise and capped at three minutes (`review-session.ts:643`). A zero ring after these short reviews is correct. The Mac's day-1 exercise was not yet due at exactly day-2 08:00, because its next due was 23.747 seconds later. This is not a full FSRS replay/queue-order audit.

The new source retained its complete original text, source note, prequestions and `codex / gpt-6.2-sol / enrich@17` provenance. Background enrichment finished on November 30. No source Finish/new-exercise-limit or missed-day claim is made.

## What passed

- Half-title, typo and author searches found useful matches among the first three on both devices; exact rows are in the ledger.
- Mac accentless `cafe corazon` and emoji `🧠` found the new source first.
- Spanish body text and the whole 142-word query found the saved source.
- Settled Mac body searches opened Find on the passage; highlight search opened its popup; source-note search opened and highlighted the note.
- The list filter opened the matching `blue lantern` passage, rather than merely the source's top.
- Source/note Find worked, including accentless `corazon` and the phone's repeated phrase.
- The cobalt tutor answer cited the correct source; its citation opened it.
- Skill lookup opened the skill; the Mac Settings command opened Settings.
- Note persistence, both collection-move undos, and three saved rating dates/counts checked out.
- Final owned context closed; all owned driver sessions were stopped. No shared service was started or stopped.

## Where the minutes went

| Day | Review | Reading / finding | Adding | Instrumented waits | Lost / recovery |
|---|---|---|---|---|---|
| 1 | 0:12.254 credited | Short source/seed passages and notes; duration unmeasured | One 142-word source (930 ms add), one source note | 0:06.866 across recorded actions | One mistaken collection move; one Undo. Recovery duration unmeasured. |
| 2 | 0:51.278 credited, includes tester selector delays | Source and note retrieval, archive, local Find; duration unmeasured | None | 0:20.724 measured; first copper backend separately 21.497 s, not added because it overlapped work | Two unintended AI requests; second collection move/Undo; archive route discovery. |
| 3 | Phone 0:00.501; no Mac rating | Own-note Ask check, phone source/author/skill/passage searches; duration unmeasured | None | 0:37.229 measured, including 3.972 s in deliberately delayed searches | False note-absence answer; four text-query Enter failures plus repeated verification, each recovered with a tap. |

These are sums of recorded action intervals, not a complete wall-clock time budget or estimates of productive human minutes. Reading, typing, navigation and recovery were not continuously timed. Fixed settling waits, selector errors, and terminal-driver recovery are excluded from app latency. The initial driver was restarted after a harness mistake; its inactive connection was explicitly stopped during cleanup. No goal was artificially filled with clock jumps.

## Felt slow

[Every valid recorded interval, slowest first](felt-slow.md). The largest waits were the false own-note answer (**28,646 ms**), the accidental cobalt answer returning (**16,275 ms**, before text reveal finished), phone Home (**2,266 ms**), injected text searches (**1,992 / 1,980 ms**), source Add (**930 ms**) and the list's deep-text filter (**809 ms**). Ordinary Mac settled search results were generally **309–640 ms** in this run; phone title/author rows appeared in **11–53 ms**, and the sampled text-only rows in **189–287 ms**. These measurements include automation overhead. The multiline-query timer that reported 8,053 ms was a matcher error, not a product delay.
