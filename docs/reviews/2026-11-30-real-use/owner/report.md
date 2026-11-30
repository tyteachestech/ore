# Owner: seven-day learner run — partial validation

I followed the November 30–December 6 week, with December 4 missed, using the Mac page for an article, a YouTube transcript, a PDF paper, a long book, a pasted workshop paragraph and a Feed article; the phone sessions were December 1, 3 and 5. I exercised reading, highlights, notes, recall, selected tutor context, filing, multi-select, sidebar drag, rename, pin, archive, Undo, Feed OPML import, Later and mute words. Two S2 issues reproduced twice. **This is not a completed validation of the requested weekly loop:** the supplied Mac bridge kept wall-clock November 30 and returned null for AI commands, so later Mac reviews, new AI exercises, real grading, quizzes and tutor answers could not be tested as specified. Phone review dates and counters were valid. Playable audiobook coverage and native phone Feed networking were also blocked by the test setup. Pure taste and the named open findings were excluded.

Baseline: `f5303e26aee9b06c215cb30da7facf84aa3947a3`; WebKit, Mac 1280×800, phone 390×844 with touch, screenshots at 2×. The supplied “big” library actually contained **238 sources and 288 exercises**. All direct writes were confined to this output folder; library changes went through the app. No repo fixes or commits were made.

## Findings

### 1. Lettered book footnotes become ordinary paragraphs, breaking the reading flow

**S2 · Mac and iPhone · F952 extension, not a numbered-note regression**

While returning to William James's book on days 6 and 7, the `[A]` reference could not open its note. The explanatory note ran directly into the chapter instead of sitting under the shut Notes row. This made a long aside unavoidable while reading, and removed the normal route back from a note to its reference.

Reproduce from a fresh page:

1. Use Add to import [talks-to-teachers.epub](talks-to-teachers.epub). On the existing owner library, open the already imported book instead of making a duplicate.
2. Open **Talks to Teachers on Psychology**.
3. Open Find: ⌘F on Mac, or the reader's Find control on the phone. Search `Wundt`, then go to the second match. Close Find.
4. Read the paragraph ending “will amply suffice.[A]” and the `[A] In the light…` text immediately below. Try to use `[A]` as a note reference.

**Expected:** preserve the original two-way reference; open the note in place, with the chapter's note text behind Notes. **Actual:** both marks are ordinary text, with no link or note control. The multi-paragraph aside stays in the main reading stream. Text is retained; this is lost structure and navigation, not missing words.

**Reproduced:** 2/2 independent imports of this same book wrapper, one on phone and one on Mac. The reference paragraph contained **zero links** on both. A separate numbered-note control EPUB opened its note in place and folded it under Notes, so the folding UI itself is not generally broken.

Evidence:

- [Phone lettered note](d6-phone-letter-note-actual.png) and [Mac lettered note](d7-mac-letter-note.png).
- Passing control: [numbered note popup](d6-phone-number-note.png), [expanded Notes row](d6-phone-notes-open.png).
- Original HTML: [talks-to-teachers.html](talks-to-teachers.html), anchors `FNanchor_A_1` and `Footnote_A_1`. Imported Mac `doc.md` has the bare marks around lines 231–233.
- Suspected cause: `packages/core/src/ingest/epub.ts:47` accepts digits and a small set of symbols as untyped note marks, but no letters; line 55 rejects this reference before recognizing its backlink.

**Fixture limitation:** Gutenberg EPUB downloads failed, so [make-book.py](make-book.py) put the unmodified [GITenberg public-domain HTML](https://github.com/GITenberg/Talks-To-Teachers-On-Psychology--And-To-Students-On-Some-Of-Life-s-Ideals_16287) in a single-spine EPUB wrapper. This proves the letter-mark case in Ore's accepted import, not fidelity against an untouched publisher EPUB. It should extend F952's test coverage rather than be filed as a fresh report of its already-fixed numeric case.

### 2. Failed Undo says it removed imported feeds when neither feed was removed

**S2 · Mac**

After trying an OPML list, Undo falsely confirmed success under a failed write. A learner cannot tell that the feeds are still followed, and the failed step has already moved to Redo.

Reproduce from a fresh page with these two feeds initially unfollowed:

1. Add [feeds.opml](feeds.opml), containing Simon Willison and Latent Space. Wait for **Following 2 feeds**.
2. Set the supported failure hook in the page: `window.__ORE_FAIL = { 'feed unfollow': 'Disk is read-only (owner test)' }`.
3. Press ⌘Z outside a text field.
4. Read the toast and inspect this scratch library's `feeds.yaml` read-only.

**Expected:** say the Undo could not save, retain a retryable Undo step, and show the actual follow state. **Actual:** the toast says **Undone: Following 2 feeds**, offers **Redo**, and shows no error. Both feed records remain saved. The confirmation arrived in **40 ms**, but represented no successful reversal.

**Reproduced:** 2/2 attempts, restoring the normal state between attempts. Both unfollow writes failed; this was not a partial batch. Normal OPML Undo/Redo passed when the failure hook was cleared. The final library retains the two intentionally followed feeds.

Evidence:

- [First failed Undo](d4-opml-undo-failed-1.png), [second failed Undo](d4-opml-undo-failed-2.png).
- [Saved feeds after the failed Undo](d4-opml-failed-feeds.yaml).
- Suspected cause: `apps/desktop/src/App.tsx:824–828`; line 825 catches and discards every `feed` error, allowing the Undo callback to resolve successfully.

This differs from F7's accepted lack of rollback after a partly completed batch: **every write failed and the app still claimed success**. It is also a different operation from F702's failed Mark read history bug.

## Known rows seen again

- **F952:** the same user-visible loss of two-way EPUB notes occurred with alphabetical marks. Numeric-note behavior passed. Treat finding 1 as an uncovered extension of that row, not proof that its fix regressed.
- **F739:** its old symptom occurred because the running bridge did not apply the page clock. The implementation is present and gated by `ORE_BRIDGE_PAGE_CLOCK`; this is a runner configuration problem, not evidence that the fixed app code regressed.
- No other known row is claimed to have returned. The long book here is about 340 KB of imported Markdown, much smaller than F930/F948's 1.5–6 MB stress books; its results do not close those rows.

## What passed

- Mac ⌘K opened sources; Enter started review through its selection screen.
- Mac rating Undo excluded the withdrawn rating from the saved daily total and session receipt.
- A Mac Again exercise returned after three intervening ratings in the same session.
- The Mac end screen settled at 11 minutes, 3 memories kept and +37 days, matching saved records.
- Phone days reset to zero while preserving earlier met days; the missed day did not erase prior work.
- Phone day 6 reached the bonus lap: 15 of 10 minutes, 6 memories kept and +3 months, consistent with the saved 83-day receipt.
- Article, timestamped YouTube transcript, PDF, long EPUB wrapper, pasted paragraph and Feed article were saved through the Mac app.
- Reading highlights, notes and recall survived reopening; the long book stayed unfinished while the short sources were marked done.
- The PDF outline reached Attention; the tutor request carried the source, chapter and selected passage, and the Selected chip was visible. Answer quality was not testable.
- Staged mouse drag to Learning and two-source multi-select filing under Teaching worked; filing Undo/Redo worked.
- Rename, pin, archive and restoration were exercised on the retrieval-practice article.
- A failed source-note save showed **Notes not saved**, kept the text, and saved a subsequent edit after recovery; the text survived reopening.
- Normal OPML import/Undo/Redo, Read later/Undo/Redo, the Later filter and mute-word Undo worked.
- Reading and annotating a Feed preview retained it as a library source; its recall and final done status are saved in `final-files.json`.
- A numbered EPUB note opened in place, and its Notes row expanded and collapsed on the phone.

## Saved files and daily accounting

[review-accounting.md](review-accounting.md) lists every rated exercise's due date before and after, plus independent receipt checks. [review-accounting.json](review-accounting.json) preserves the numbers; [audit.json](audit.json) includes Mac clock mismatches and null AI responses.

| Day / date | Mac sources / exercises after additions | Effective ratings | New first reviews | End/count evidence |
|---|---:|---|---:|---|
| 1 / Nov 30 | 239 / 288 | Mac 4 | 0 | 630862 ms; displayed 11 min; kept 3; +37 days |
| 2 / Dec 1 | 240 / 288 | Phone 4; Mac blocked | 0 | 601486 ms; displayed 10 min; kept 4; saved +67 days, displayed +2 months |
| 3 / Dec 2 | 241 / 288 | Mac blocked | — | Mac still uses Nov 30 |
| 4 / Dec 3 | 242 / 288 | Phone 4; Mac blocked | 0 | 601277 ms; ring 10 min; saved receipt kept 4, +30 days; screenshot caught the receipt before all text settled |
| 5 / Dec 4 | No addition | 0 | 0 | Missed deliberately; no new review rows |
| 6 / Dec 5 | 243 / 288 | Phone 6; Mac blocked | 1 | 902039 ms; displayed 15 min; kept 6; saved +83 days, displayed +3 months |
| 7 / Dec 6 | 244 / 288 | Mac blocked | — | Still reports Nov 30's 630862 ms and 159 queued exercises |

All **18 effective ratings** were due or new according to their saved pre-rating state. The one first review appeared fifth in the day-6 phone session. That checks this instance of the one-in-five mix, not exhaustion of the ten-new-per-day limit. Two phone exercises reviewed on day 2 had become due again by day 6; their records remained intact across the missed day. This run did not independently certify the entire queue order.

The Mac remained at 288 exercises despite six added sources. No real enrichment output was available. The phone received a paragraph on day 2, the long book on day 4, and a small numbered-note control EPUB on day 6; the latter was a diagnostic control, not another substantive learning source. Phone library changes were audited from its page's IndexedDB exports, not the unchanged server seed.

## Where the minutes went

Review totals below are **app-credited simulated time**. I advanced the clock 150 seconds per rating to check the goal and bonus-lap accounting. They are not claims of 45 minutes of human study. Active review time is capped at 180 seconds per rating (`packages/core/src/study.ts:145`); the initial withdrawn rating contributes nothing. Reading, setup and recovery were not continuously timed, so unknown totals are left unknown rather than estimated.

| Day | Review credited | Reading | Adding / opening measured | Waiting measured | Lost effort |
|---|---|---|---|---|---|
| 1 | Mac 10:30.862 | Retrieval practice; highlight, note, recall. Minutes unmeasured. | Article Add 2.340 s | Included in Add; no extra sum | Two recall-feedback attempts returned null; code inspection needed to distinguish runner AI from a product failure |
| 2 | Phone 10:01.486 | Neural-network transcript; phone paragraph. Minutes unmeasured. | Video command 3.647 s; phone Add action 0.163 s, not a full reader-ready measurement | Phone launch 1.093 s | Mac date did not advance; phone Follow could not use the absent native networking bridge |
| 3 | Mac blocked | Attention paper, selected tutor question, recall. Minutes unmeasured. | PDF command 1.451 s | No real tutor response | Tutor unexpected-reply state; no meaningful AI retry test possible |
| 4 | Phone 10:01.277 | Long-book chapter and source note; Feed browsing. Minutes unmeasured. | Book Add dialog completion 0.854 s; OPML 0.835 s | Audiobook canceled after 15.061 s with invalid test audio; excluded from app performance | Two falsely successful OPML Undo attempts; recovery duration unmeasured |
| 5 | 0 | None | None | None | None |
| 6 | Phone 15:02.039 | Workshop paragraph; book and footnote control. Minutes unmeasured. | Mac paragraph Add 0.832 s | No foreground wait over 1 s recorded | Lettered note forced Find/Next navigation; failed note save recovered without text loss |
| 7 | Mac blocked | Revisited book; Feed illustration article and recall. Minutes unmeasured. | Feed article open 0.912 s | Included in opening | Lettered-note issue repeated on Mac; full weekly scheduling still blocked |

## Felt slow

The slowest captured operations, in descending order:

| Day / device | Operation | Measured time | Interpretation |
|---|---|---:|---|
| 4 / Mac | Audiobook attachment until cancel | 15.061 s | Invalid harness audio; Listening and Stop were shown; not an app speed finding |
| 2 / Mac | YouTube import command | 3.647 s | Backend completion; not first feedback or full reader-ready time |
| 1 / Mac | Add retrieval-practice article | 2.340 s | Foreground readiness measurement; action returned in 42 ms |
| 3 / Mac | PDF import command | 1.451 s | Backend completion |
| 2 / phone | Open app | 1.093 s | Foreground Home readiness |
| 1 / Mac | Initial launch | 0.972 s | Harness initialization; a second launch measured 0.444 s |
| 7 / Mac | Open Feed illustration article | 0.912 s | Foreground source readiness |
| 4 / Mac | Add long book | 0.854 s | Dialog completion, not complete book layout |
| 4 / Mac | Import OPML | 0.835 s | Foreground completion |
| 6 / Mac | Add workshop paragraph | 0.832 s | Foreground completion |

**Every captured measurement** is sorted in [felt-slow.md](felt-slow.md): 57 foreground actions and 224 command completions. Raw measurements are [timings.jsonl](timings.jsonl) and [backend-times.jsonl](backend-times.jsonl). They overlap and must not be added together. Phone answer reveals completed in 221–413 ms, while phone rating saves completed in 69–110 ms. Those action durations include Playwright touch/animation time; no separate first-paint measurement establishes a silent 100 ms response failure. No measured wait alone is promoted to a product finding.

## Coverage blocked or limited

1. **Mac date and AI setup:** requests carried moved page times but saved review/session timestamps stayed at wall time. On day 7 the request's date was December 6 while Home still showed November 30's minutes. Settings returned `ai: claude`, `ai_env: null`; recall feedback, tutor and enrichment returned HTTP 200 with `null`. The current bridge gates these behaviors at `apps/desktop/scripts/mock/bridge.ts:43–58`. The runner was asked to verify `ORE_BRIDGE_PAGE_CLOCK=1`, `ORE_MOCK_REAL_AI=1`, `ORE_MOCK_ENRICH=1`, and `ORE_AI=codex`; no correction arrived during the run. Later Mac ratings were withheld to avoid treating another November 30 session as a new day. Real Explain grading, reader quiz, tutor answer quality, Feed AI summaries and next-day generated exercises remain untested.
2. **Phone Feed:** the prescribed `invoke` stub rejects native commands. External feed requests go through `http_fetch` in `apps/desktop/src/phone/core.ts:69–84`, so Follow failed with a connection message. No native iPhone networking claim follows from this.
3. **Audiobook:** sandbox speech synthesis produced a 4096-byte invalid audio file. The visible import/wait/cancel state was exercised, but not playback, alignment or resume. The YouTube player also lacked its native host and showed its explicit fallback; the transcript was available.
4. **Phone simulation:** a shared touch-enabled context was resized to 390×844 but was not created with `isMobile: true`. This is narrower evidence than the exact requested phone configuration and not an iOS simulator run. Each phone journey kept one page alive; IndexedDB also persisted when reopened within that context.
5. **Harness mistakes excluded:** an initial noninteractive driver could not be reattached for cleanup; it may have retained an idle Home page. The active driver used one context and closed its owned pages/context at the end. A duplicated driver command briefly opened a second Mac page and submitted the PDF twice; import deduplication held. That command also reset the page clock by seconds within day 3, with no ratings then. No cross-day backward move was made. These deviations limit the resource/chronology guarantee and are not app findings. Shared servers and the browser service were not stopped.
6. **Not exhaustive:** no claim of every Undo variant on the phone, full keyboard/menu coverage, real audiobook use, complete long-book reading, new-limit exhaustion, all ending animations, or the full daily AI loop. Later-day snapshots sometimes preceded an asynchronous write; `final-files.json` verifies the short sources' final done/recall state. The full daily loop needs a fresh run after the bridge setup is corrected.
