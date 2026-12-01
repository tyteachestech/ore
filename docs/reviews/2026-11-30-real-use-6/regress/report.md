# Regress — four days of returning to repaired paths

Used the supplied big scratch library in release-CSP WebKit at 1280×800, then the phone copy at 390×844 with touch, across November 30–December 3, 2026, moving each page forward with `setSystemTime`. Covered review/Undo, interrupted and rejected note/drawing saves, old layout Undo, scrolled filing, source Finish/reopen, real tutor and grading, one-idea Dig, EPUB links, a PDF table and Light reading controls. A final Mac visit stayed on day 4 at 09:00 to finish the two-rename, skill-delete, prequestion and skill-tutor checks. These were compressed visits, not four measured 10–60-minute sessions. The phone remained in one page/context across its four days. Actual audio playback/retry, numbered chapter recall, the exact empty-note search-crowding case, formula-symbol PDF prose, omitted-page EPUB links, missed days, exhausted new-exercise limits, bonus laps, native quit/keyboard and sync remain unverified. [Coverage](coverage.md) gives the exact result for every row F1009–F1049; it does not claim every requested neighbour was reached. Only this output folder was written directly; library changes went through the app.

## Findings, most costly first

**No newly distinct defect or confirmed recurrence of a fixed path.** One substantial reading obstruction reproduced in the supplied Mac release. It is already the round-6 bookworm finding, `F-new-light-page-floats`, marked **fixed #648** in the registry during this run. Do not add another row or reopen #648 from these observations: the Mac release's CSS does not contain that fix. The phone's current page passes the same colour check.

### Known obstruction in the served Mac build: Light hides footnotes and the return label

**S2 · Mac · existing `F-new-light-page-floats`, adjacent to F1043.** Reading a cited note or returning from a book link becomes guesswork because the words are nearly invisible. This is functional readability, not visual taste. The lost reading time was not measured; this was the only repeated obstruction that survived checking.

1. Start a fresh Mac page at `http://localhost:1776/`, with bridge 1777 and the supplied Tauri init script. Import `packages/core/test/fixtures/intake/files/linked-notes.epub` through Add if absent.
2. Open **Linked Notes**. In **Settings → Reading**, choose **Light**, then close Settings. A new browser context does not inherit the previous page setting.
3. Scroll to **Index** and click the `3` beside **rivers**. Read **Back to where you were** after the jump to **1. Rivers**.
4. Hover the first footnote marker beside “The river floods each spring.” Read its preview, “Records begin in 1820.”
5. Reload/reopen and repeat. The pointer route should actually scroll to Index first; an automation-only scroll into view is not an adequate assertion of the prior reading location.

**Expected:** footnote text and the return control remain readable on a Light page. **Actual:** foreground `rgb(42,44,49)` on `rgb(40,40,40)`, approximately **1.06:1**. The action works if its position is known, but its label/content is obscured. Finish itself remains readable, so the original key-cap fix was not shown to regress.

**Repetition:** return chip **2/2**, footnote preview **2/2** including reopening; a later fresh Mac page confirmed the footnote again. Phone comparison on days 3 and 4 gave the same dark foreground on **white** and passed.

**Evidence:** [return 1](d4-light-return-1.png), [return 2](d4-light-return-2.png), [footnote 1](d4-light-footnote-1.png), [footnote 2](d4-light-footnote-2.png), [fresh Mac comparison](d4-refreshed-build-light.png), [phone white footnote](phone-d4-light-footnote-repeat.png), [colour measurements](contrast.jsonl).

**Cause/build boundary:** `apps/desktop/src/retro.css:313` gives the floats `--bg-float`; Light text is defined at `apps/desktop/src/styles.css:934`. The current source now overrides the float colour, but served `assets/index-CrcqrYVw.css` does not include `--bg-float` in its Light rule. The supplied Mac page loaded `index-CSuyLSDg.js` and that CSS even on the final fresh page. [Build evidence](build-evidence.json) records end-of-run artifact hashes; its checkout HEAD is not claimed as the compiled release's commit. No build/server was replaced or restarted.

## Known rows seen come back

None confirmed after their own fix. The Light float observation above corroborates an already tracked issue in an older served artifact. F1043's Finish/key control was readable. Initial impressions of lost Explain text and a stale source menu were not promoted to regressions: textarea inspection disproved the first, and the second did not reproduce twice. See the corrections in [log.md](log.md).

## What passed

- **Archive and note history:** one Mac Cmd-Z restored the archived source and its edited note; phone Archive/Undo and reload also retained its note (F1031).
- **Loading note focus:** N during a 1,500 ms delayed note read focused the arriving editor and accepted the full sentence (F1032).
- **Layout Undo:** both an older move followed by a rename and two successive renames preserved the later name when undoing the earlier step (F1033, F1011).
- **Skill deletion:** Teaching deleted with its edited note open returned with its sentence after one Cmd-Z (F1024; [screenshot](d4-delete-skill-note-undo.png)).
- **Scrolled filing and pin history:** source dragged after 620 px scroll gained AI in its saved metadata; Unpin/Undo restored the seed's timestamp without milliseconds (F1034, F1035).
- **Interrupted notes:** failed source-note write and saved highlight-note drafts survived reload; phone source, highlight and skill notes also retained their text (F1013, F1040).
- **Drawing recovery:** a new drawing saved once recovered the next failed edit; rename/panel switch retained its link; pointer Undo survived reopening; drawing label search and Saving feedback worked (F1014, F1016–F1019, F1039). Source-note paste neighbour passed; original skill-note paste route was not repeated.
- **Try plan and Dig:** rejected If text survived reopening and could be saved; a one-key-point Dig did not mark its untested idea missed (F1041, F1042).
- **Review exits:** Escape during a delayed rating was remembered and ended the session after saving (F1012).
- **Review answer state:** completed Explain answer/feedback survived rating Undo; late Fact grading after No idea did not reopen a second attempt (F1020, F1044).
- **Phone without AI:** alternative Fact wording revealed the reference answer and manual ratings; I chose Hard without a forced mismatch step. Semantic grading quality itself remains unverified (F1025 neighbour).
- **No exercises:** source review stated that no exercises existed and gave the drafting step on both devices; phone repeated this on days 2 and 4 (F1036).
- **Return to reading:** Move to To read from a finished source did not crash on either device (F1037).
- **Retry feedback:** Home's retry showed Trying again during the injected delay, then recovered (F1038).
- **Own words in AI context:** Home Ask found the Copper compass source note; source and skill tutors each quoted their own saved note (F1009, F1046; [skill reply](d4-tutor-skill-note.png)).
- **Repeated citation:** the same source-note citation opened that note twice after switching away between clicks (F1049).
- **Prequestion save:** the last guess clicked away from was saved in the source's canonical `before` field, without Enter (F1010 save branch).
- **Book navigation:** imported internal index links worked on Mac and phone; an immediate phone exit after the jump reopened at Rivers, y=44.09 px (F1028, F1026 neighbour).
- **PDF table:** after background reading finished, `paper.pdf` contained the two-column Method/Effect size table with 0.61 and 0.13 intact; covering its column worked (F1021; [screenshot](d3-pdf-table-final.png)).

## What the saved days say

The Mac comparison reads canonical review journals, excludes undone events, and compares returned rating/due values with the saved events. Active time uses the per-answer three-minute cap in `packages/core/src/study.ts:143–145`. Today uses those effective reviews (`packages/core/src/today.ts:172`). Reading time is intentionally outside the goal.

| Day | Mac effective ratings | Mac credited time | Phone effective ratings | Phone credited time | Nonempty end receipts: Mac / phone |
|---|---:|---:|---:|---:|---|
| Nov 30 | 1 Again | 17.401 s | 1 Again | 0.456 s | 1 reviewed, 0 kept / 1 reviewed, 0 kept |
| Dec 1 | 1 Again | 16.641 s | 1 Again | 0.418 s | 1 reviewed, 0 kept / 1 reviewed, 0 kept |
| Dec 2 | 1 Again | 14.786 s | 1 Again | 0.442 s | 1 reviewed, 0 kept / 1 reviewed, 0 kept |
| Dec 3 | 1 Again + 1 Hard | 174.592 s | 1 Hard | 25.226 s | 2 reviewed, 1 kept / 1 reviewed, 1 kept |

All seven Mac rating writes matched their saved rating and due fields. Two day-4 Good ratings were undone; only the later Hard remained. Each day's effective credited sum matched its final captured Today response. Dates were the intended mornings. The first three Again answers on both devices became due the following day at their rating time. Mac day-4 Again became due December 4; its final Explain Hard became due December 7. Phone day-4 Hard became due December 9. These are journal/response consistency checks, not an independent FSRS implementation.

The Mac's next mornings began at zero active time, with previous short days retained in the week. Final captured `new_today` was 0, 0, 0, 1, matching the one effective first review marked finishing. The configured ten-new limit was not exhausted. Captured due totals were 160, 172, 173, 172 at the sampled end points; these include the app's retry/new selection rules and were **not independently reconstructed for the whole library**. Exact rated-item schedules are in [reconciliation.json](reconciliation.json). Phone writes live in IndexedDB, not its on-disk seed: [phone-reconciliation.json](phone-reconciliation.json) checks its written review and end-receipt files. No missed calendar day or bonus lap was simulated. The ring's animated numerals were not independently pixel-audited; receipt counts and Home time were the accounting checks.

## Where the minutes went

These are measured components, not a complete wall-clock budget. Review credit can include time spent waiting for a grade. UI and bridge intervals overlap. Reading, troubleshooting and composition were not continuously metered; no duration is estimated where it was not recorded.

| Day | Review credited, Mac / phone | Reading and curation | Adding | Waiting captured | Lost or repeated effort |
|---|---|---|---|---|---|
| 1 | 17.401 / 0.456 s | RAG, notes, archive/Undo, citation; unmetered | None | Tutor 11.895 s; injected save/leave 1.828 s; injected note load 1.790 s; phone Home 2.028 s | No confirmed lost data; waiting was the measured cost. |
| 2 | 16.641 / 0.418 s | Drawing, filing, layout and highlight note; unmetered | Phone text source 0.151 s | Drawing closure 1.771 s with injection; phone review start 0.896 s | Reopening after injected failure; duration unmetered. |
| 3 | 14.786 / 0.442 s | PDF table, book, try plan, Dig, phone skill note; unmetered | PDF + EPUB on Mac, EPUB on phone; totals unmetered | Phone review start 1.478 s; Home retry acknowledgement 0.291 s, recovery unmetered | One unconfirmed source-menu refresh; no repeated failure. |
| 4 | 174.592 / 25.226 s | Explain, book links, failed note, source/skill retrieval, Undo; unmetered | None | Fact bridge 10.243 s; Explain bridges 13.932 and 12.184 s; Home Ask 13.754 s; skill reply 10.367 s to Stop disappearing | Unreadable Mac footnotes/return control, duration unmetered. No confirmed lost answer or note. |

## Felt slow

The slowest retained intervals were Explain grading **13,932 ms**, Home Ask **13,754 ms**, another Explain check **12,184 ms**, source tutor **11,895 ms**, and skill tutor **10,367 ms**. Waiting controls existed; this run did not establish a repeated silent wait over one second or a press with no acknowledgement within 100 ms. First-feedback onset was not comprehensively measured.

[Every measured interval, slowest first](felt-slow.md), includes the overlapping bridge measurements, injected delays, short transitions and invalid grading endpoints with their qualifications. Raw measurements: [timings.jsonl](timings.jsonl). Failed selector waits are excluded.

## Cleanup and limits

No repository source, findings registry, installed app or live library was edited. No servers, watchers or browsers were launched. All Playwright pages/contexts opened by the final driver were closed, its remote connection disconnected, and both owned driver processes terminated. An initial noninteractive driver connection remained idle until cleanup; therefore I cannot claim the one-context limit was maintained during the whole run. No other tester's context, port, files or process was changed. Git had no tracked modifications at the final check. Scripts, screenshots and reports remain only in `codex-out/regress/`; non-image output is below 200 KB.
