# Highlighter2 — four days of Reader and Feed highlighting

Covered four compressed Mac reading visits on December 1–4, 2026, plus one iPhone visit on December 4, using the supplied release pages and WebKit. Tested Esc on new highlights, plain/Key point/Question/Try it kinds, unfinished notes, selections across paragraphs and inside table cells, Delete, Undo, next-day persistence, a failed note save, Feed auto-keeping, deleting the first of two highlights, and saved-file agreement. **Two S2 findings: one recurrence of F1103 through additional removal paths, and one phone-only selection mismatch.** Esc keeping the new highlight itself passed. These were reading-focused visits, not full daily review sessions: no ratings, Finish quiz, review endings, bonus laps, new-exercise-limit saturation, or missed-day scheduling were tested. No diagram was encountered. Native iOS selection handles, the software keyboard, device sync, and unrelated UX batches were not tested. Relevant prior reports and the findings registry were checked; unchanged known rows are not refiled.

## Findings

### 1. F1103 returns: removing the only Feed highlight can leave an empty saved source

**S2 · Mac and iPhone · Mac 2/2; iPhone 2/2.** This left four unwanted saved posts across the two independent libraries. The Mac's two empty posts remained through the fourth-day reload. It undermines the Feed's statement that highlighting or writing a note is what keeps a post.

**Mac, from a fresh page:**

1. Open Feed and follow `https://simonwillison.net/atom/everything/` if necessary. Open a post not already kept. Tested with **sqlite-utils 4.2.2** and **datasette-charts-pie 0.1a0**.
2. Select a plain phrase, with no kind or note: respectively, “A pretty sizable bugfix release” or “I needed to build a plugin”. The post stops saying **Not saved**.
3. Press Esc. The highlight correctly stays.
4. Select those same words again to reopen that highlight; press Delete (Playwright `Backspace`, the Mac Delete key).
5. Leave for All sources, then reload and return.

**iPhone, from a fresh page:**

1. Follow the same feed and open a previously unkept post. Tested with **Week Progress** and **sqlite-utils 4.2.2**.
2. Select a phrase and tap **Highlight**. Do not type a note or choose a kind.
3. Immediately tap the popup's **Remove highlight**. No Esc or reopening is needed on this path.
4. Go Back, then open Sources.

**Actual:** the only highlight is removed, but **Not saved** never returns. The otherwise empty source stays in the source list. Mac `doc.md` files have `status: inbox`, no `preview`, and only a deleted annotation; the phone's IndexedDB files likewise keep the sources with their sole annotation deleted. The Mac even completes background enrichment on these unwanted sources.

**Expected:** when this automatically kept post has no remaining work, removing the highlight should restore the unsaved preview and leaving should drop it. A second highlight or note must still keep it. The immediate Mac Delete control did restore **Not saved** in **300 ms** and dropped Week Progress on departure; the two-highlight control kept the surviving highlight and its note on both devices.

**Evidence:** [Mac first removal](d1-feed-esc-delete-retained.png), [Mac repeat](d1-feed-esc-delete-repeat.png), [still saved on day four](d4-empty-posts-still-saved.png), [phone first removal](d4-phone-feed-remove-first.png), [phone repeat](d4-phone-feed-remove-repeat.png), [phone source list](d4-phone-empty-sources-retained.png), [Mac saved state](saved-state-summary.json), [phone saved state](phone-after-feed-removal.json). Mac source ids: `01M8S5F0PBTFNFDZ5C8DCXJ2EV`, `01M8S5G7S3KF26E98JKZ48R73A`.

**Suspected cause:** `apps/desktop/src/Reader.tsx:3079` calls `feed unkeep` only in the keyboard branch when `fresh.current` still equals the first highlight. Reopening via selection clears that flag at line 2479; clicking a highlight also clears it at line 3482. The phone Remove button at line 4473 calls `remove()` directly, bypassing the unkeep branch. `packages/core/src/feeds.ts:716` already checks whether other work remains before allowing unkeep.

**Suggested fix:** put the release check in the shared highlight-removal operation, preserving whether the post was automatically kept independently of which popup was last opened. Apply it to keyboard, touch and menu removal, with the existing core check protecting any remaining work.

### 2. Selecting part of a saved highlight on iPhone creates a second, empty note

**S2 · iPhone · 2/2 distinct passages.** I was trying to revisit an annotation as I had on the Mac. The blank note looked like my earlier thought was missing; checking the saved files revealed two overlapping highlights. The original note was not lost.

1. From a fresh phone page, Add the text in [reading.md](reading.md), then open **Highlighter field guide**.
2. Select “Tomorrow I will recall one idea before opening my notes.”, tap **Highlight**, and write `Morning plan: recall before reading.` in its note.
3. Close the popup with Esc, or leave the field and close the popup.
4. Select just “recall one idea” inside that highlight and tap **Highlight**.
5. Inspect the note and Collected count. Close and reopen the passage if needed.

**Actual:** the note is blank and another highlight is saved for the inner words. Subsequent editing applies to this new highlight, while the original annotation and note remain. The other reproduction began with the two-paragraph selection from “Recognition alone can feel fluent…” through “Feedback repairs a mistaken explanation.” and its note `Fluency needs a check, and the`. Selecting just “Recognition alone can feel fluent” created a separate annotation with an empty note; changing it to Key point left the original plain highlight underneath.

**Expected:** selecting inside an existing highlight should reopen that highlight with its note, matching the Mac. The Mac did this repeatedly for the same cross-paragraph source, including on days two through four.

**Evidence:** [empty inner note, second reproduction](d4-phone-inner-note-empty-repeat.png), [overlapping marks](d4-phone-nested-highlights.png), [before](phone-before-reload.json), [after both reproductions](phone-final.json). The first pair has annotation ids `01M90WK0SE6MH249HMH5A5RFH2` and `01M90WPVS07R6JBMHK4HKEPKWC`; both remain open with different notes. The second pair is also present in `phone-final.json`.

**Suspected cause:** `apps/desktop/src/Reader.tsx:3590` handles the phone selection bar with `createHighlight(snapRange(r), intent)` directly. The Mac path, `highlightRange` at line 2476, first finds an enclosing highlight and opens it with its saved note.

**Suggested fix:** make the phone selection bar use the same existing-highlight lookup as the Mac, including its kind-changing behavior. Keep deliberately overlapping selections that extend outside an existing highlight distinct.

**Scope of reproduction:** text ranges were set with the browser Selection API; **Highlight**, kinds and **Remove highlight** were real touch taps. This verifies the phone selection-bar application logic, not the native iOS handle gesture.

## UX misses

- **Feed removal gives no explanation of why the post remains saved.** After the first finding, I had to inspect `Reader.tsx` and the saved files to discover that reopening the popup changes whether removal releases the post. The screen should behave consistently; a learner should not need to know the popup's internal “fresh” flag. Fix the shared behavior rather than adding standing instructions about this distinction.
- **The phone's blank nested note makes saved work look absent.** I initially read it as the old note reopening empty, and only file inspection showed the separate annotation. Reusing the existing highlight, as on the Mac, removes that uncertainty. This is the second finding's user-facing cost, not an additional bug.

No additional independent, twice-confirmed UX miss is claimed. One Mac drag beginning on the **Calendar heatmaps** link produced no highlight; nearby plain text worked. This was not repeated, so it is not reported as a recurrence of F3.

## Known rows seen come back

- **F1103:** reproduced through Mac Esc → reopen → Delete and through immediate phone Remove highlight. Its current immediate-Mac-Delete guard passed. D393/F1150's Esc-keeps-highlight behavior itself passed.
- No confirmed recurrence of F1040/F76 note persistence. A Mac note whose save was deliberately refused survived reload, then saved successfully.
- The phone nested-selection issue was not found in the registry. F354 concerns choosing among already overlapping highlights; this is the earlier step that unexpectedly creates one.

## Saved files and the four days

The Mac library ended with **10 sources**: six seed sources, the original reading fixture, three kept Feed sources (two unintentionally empty). Week Progress was correctly discarded by immediate Mac Delete. Every daily audit retained **12 seed review rows and 2 seed session-event rows**; no review was performed and no new rating or session ending was written. Home remained **0 of 10 min** on the sampled days. Reading did not claim review credit. Due order, new-exercise limits and end-screen receipts are explicitly untested; reading the review timer code showed that review credit comes from exercise time, with away/source-reading pauses, not general time in this Reader.

| Day | Checked against the files |
|---|---|
| Dec 1 | Plain selection deleted after Esc; incomplete note and Key point note saved in Testing Effect. Original guide stores the paragraph break in `exact`, the unfinished note, and the table's `apply` kind/note. Immediate Feed Delete drops Week Progress. The two reopened-then-deleted posts remain saved with only tombstoned annotations. |
| Dec 2 | Guide reopens with both notes and kinds. Cross-paragraph annotation changes to `card` (Key point) with its completed note. Table Delete/Undo restores its note and `apply` kind; another plain cell is deleted. Feed charts post has its first highlight deleted and its second Key point/note open. |
| Dec 3 | Failed cross-paragraph note save recovers all **72 characters** after reload; the next canonical annotation revision contains them. New Question and plain-table annotations with unfinished notes are subsequently deleted. Feed's surviving Key point and note reopen unchanged. |
| Dec 4 | Recovered note and Key point reopen unchanged. Table Try it remains, deliberately deleted marks remain deleted. Both unwanted Day 1 posts are still listed. Phone table note survives reload, then removes cleanly; its Feed second highlight/note survives first-highlight removal and reload. Phone's unwanted posts and nested annotations agree with IndexedDB. |

[Daily Mac snapshots](audit.jsonl) retain the latest tested annotation state at each checkpoint and last seeded review/session evidence. [Compact final Mac state](saved-state-summary.json) identifies paths and latest annotation states. [Phone final state](phone-complete.json) summarizes only this page's own IndexedDB; the on-disk phone folder is its seed, not a record of the page's later writes. This run does not claim cross-device sync. Mac page writes carry the advanced local date (`16:xxZ` = 08:xx PST); the audit envelope's `at` is the actual host capture time, not the simulated day. Seed timestamps were made at host time later than the first simulated morning and are not counted as this tester's reviews.

## What passed

- Esc retained a new plain highlight without a note, a highlight with unfinished writing, and highlights with chosen kinds.
- Paragraph-spanning and table-cell highlights retained exact text, note and kind across forward-day reloads.
- Reopened Mac highlights accepted edits; Delete removed them, and Undo restored a table highlight's note and kind.
- A deliberately failed Mac note save stated the problem and the recovery action, preserved the draft through reload, and saved afterward.
- Immediate Mac Delete on the fresh first Feed highlight restored Not saved and dropped the preview on leaving.
- A second Feed highlight and its note survived deletion of the first and later reopening on Mac and iPhone.
- Phone touch selection-bar actions, kind changes, note editing, Esc, and table-highlight removal worked on the sampled source.
- The empty Feed explained both highlighting and writing a note as ways to keep a post (F1151).
- Real Mac enrichment produced prequestions with Codex/model/prompt provenance; no grading-quality claim is made.

## Where the minutes went

These are compressed reading visits, not fabricated 10–60-minute sessions. Reading/thinking and investigation gaps were not continuously timed. The measured action intervals below overlap reading and adding; they are not additional session totals.

| Day | Review | Reading | Adding | Measured action waits | Lost / detour |
|---|---|---|---|---|---|
| 1 | 0 | Testing Effect, table/paragraph guide, three Feed previews; duration unmeasured | Follow 802 ms; guide Add 797 ms | 3,592 ms across 17 endpoints | Two unwanted saved posts; code/file inspection to explain why Delete behaved differently |
| 2 | 0 | Reopen notes, revise kinds, Delete/Undo, two-highlight Feed post; unmeasured | One Feed preview, unmeasured | 727 ms across 11 endpoints | One unconfirmed link-selection attempt; excluded locator timeout is automation time |
| 3 | 0 | Recover interrupted note; revisit Feed highlight; unmeasured | None | 626 ms across 9 endpoints, including 29 ms to the injected-save error | Reopen/reload recovery; no lost note text |
| 4 | 0 | Mac persistence check and phone companion journey; unmeasured | Phone guide Add 167 ms; feed follow duration not validly measured | 2,082 ms across 7 endpoints | Two unwanted phone posts; two unexpected nested annotations; browser network workaround |

## Felt slow

The slowest valid measured endpoint was **859 ms** to open Mac Week Progress, followed by **834 ms** to open it on the phone, **802 ms** to follow the Mac feed, and **797 ms** to add the original guide. The longest measured selection-to-popup interval was **181 ms**; other sampled Mac selections were 27–89 ms. No twice-confirmed wait over one second with no feedback was isolated. These endpoint timings do not certify first acknowledgment within 100 ms for every press.

The complete measured ledger, slowest first, is [felt-slow.md](felt-slow.md). It includes fast actions so no retained measurement is omitted. Timings use `performance.now()` around actions and include browser automation overhead. Failed waits for an incorrect selector or a covered Home button are excluded, not attributed to Ore.

## Execution limits and cleanup

Checkout `1f9e9058092b2f8490e5689bf1370565645a9d29`. Only `codex-out/highlighter2/` was directly written; scratch-library changes went through the app. No repository source change, commit, push, installed-app change, live-library access, extra server, or other tester's resource was used. One owned browser context and one page at a time: the Mac context closed before the phone context opened; both were closed at the end, leaving the supplied services running.

The phone's direct public-feed fetch showed **Couldn't reach simonwillison.net**. A Playwright route then relayed the actual response unchanged, adding only CORS headers; this is a browser-harness limitation, not a new app finding. Text selection used real mouse drags on Mac and programmatic browser ranges on phone, followed by real touch taps. The phone's Esc checks simulate an external keyboard; native touch dismissal and keyboard geometry are not certified. Evidence exports keep metadata and tested annotation states only, omitting source bodies and unchanged seed records. All artifacts remain below the requested 200 KB total excluding screenshots.
