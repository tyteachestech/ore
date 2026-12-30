# Mac changes and their iPhone paths

I started with `git log --since="8 days ago" --stat` and expanded the comparison to the two weeks ending December 30, 2026. The table covers all 96 commits from `git log --since="2026-12-16 00:00" -- apps/desktop/src apps/desktop/src-tauri/src apps/phone` through `653fec9c3`, including phone-only and tooling entries so the comparison can be reproduced. The dates are author dates. These are source-path checks of the current behavior, with [separate focused reproductions](checks.md). A finding listed beside a change identifies related code. It does not necessarily date the introduction of the bug. In large mixed commits the table covers the learner-facing paths, without claiming to replay every individual fix.

| Date | Change | What reached iPhone or why the paths differ |
| --- | --- | --- |
| 12-28 | [#987] `9071656f7` | Explained, applied and real use. Both consume Shown counts and shared session results. The open phone skill misses the refresh and its explanation lets a tap through [PARITY-17, 18]. |
| 12-28 | [#986] `f22d6683a` | Memory line. Shared Timeline in Review, with the intentional phone time range [D479]. |
| 12-28 | [#985] `92e54a4ba` | The session ending uses EndScreen on both. Mouse hover and Tutor motion are Mac concerns. |
| 12-28 | [#984] `3580af47f` | Rehearsal and the two follow-up questions reach the phone through TriesView, ReviewCheckIn and the shared run. Setting present. Direct-plan recovery needs [PARITY-13]. |
| 12-28 | [#983] `bbad746cf` | Both SkillPage and SkillDesk use the revised icon and level header. Phone retains its one-column page. |
| 12-28 | [#982] `1a8cec17f` | Shared Marks, TriesView and QuestionsView carry the filled progress marks. |
| 12-28 | [#981] `a45581cff` | Both pages use the level treatment. Pointer reactions and side-pane motion belong to Mac. |
| 12-28 | [#980] `ca1792b2f` | The phone retains its sheet version of the note, Reading, Questions, Recall and Tries. See [PARITY-07, 11, 13–16, 27] for specific differences. |
| 12-28 | [#979] `e26fc52f3` | Shared Reader, Finish, Review, headings, transcripts and pasted text. Mac’s inline skill creation in Add has a different entry route on phone. |
| 12-27 | [#978] `aad02cb3f` | Shared chapter, formula and restored-place paths in Reader, places and prose. Mac drawing exports are outside phone editing. |
| 12-27 | [#977] `c4a6e0e8d` | Tutor pointer animation is Mac-only. Video measures wrapping phone error text to keep the end of the transcript clear. |
| 12-27 | [#973] `2ad9877c5` | Shared landing, text, Reader, Review and Forge changes. Both PhoneApp and the FTS4 adapter are present. Pre-group search gaps remain [PARITY-08, 09]. |
| 12-27 | [#975] `020e92d72` | Review, review-checks and review-drafts are shared for immediate Show answer, newer drafts and the confidence question. |
| 12-27 | [#974] `761c5caaf` | Tutor and mouse following belong to Mac [D78.3]. No phone AI counterpart expected. |
| 12-27 | [#972] `eb59cb740` | Reader, places, source-rows and way-back restore position across devices. Topic scheduling is shared core. |
| 12-26 | [#971] `d5cf81f0f` | Search Back is in both Palette and PhoneApp. Shared Reader, Notes and Forge carry the action reset. |
| 12-26 | [#970] `3b797b590` | Theme, fonts and reading controls have phone-specific equivalents in appearance, ReadingLooks, Settings and the native launch and share surfaces. No visual judgment. |
| 12-26 | [#969] `aea4404d5` | Phone-only write recovery in fs, single-flight and native scan. No equivalent Mac queue required. |
| 12-26 | [#968] `2e8d84839` | Shared Find, landing, question checking and Finish. Both Feed versions have the empty and unavailable states. First follow in Later remains [PARITY-20]. |
| 12-26 | [#967] `9dc6ca7fd` | Both shells received menu, icon, title, settings and interaction work. The later count popover misses the dismissal protection [PARITY-18]. |
| 12-26 | [#965] `f52905577` | Shared icon sets, editor keyboard bar and phone share icons carry the distinction between objects and controls [D454]. |
| 12-26 | [#964] `04b64fb85` | Shared passage selection, exercise order, Review and source-note handling. Search grouping remains a separate issue. |
| 12-26 | [#963] `77144ec84` | Shared Reader, Outline, paste and reading text paths. Heavy import conversion remains device-dependent [D227]. |
| 12-26 | [#956] `f074e73cf` | Phone install script only. No learner-facing Mac control. |
| 12-26 | [#962] `1f0686b4e` | Both shells use the revised course and passage information. Phone figure, highlight and navigation paths present. Course verb differs [PARITY-33]. |
| 12-26 | [#961] `20f68122b` | Explain’s immediate Escape handler is Mac-only [D78.3]. |
| 12-26 | [#951] `478e63155` | Shared formula, session, note and lesson paths. Both shells pass source-note jumps but controls are blocked in the phone note [PARITY-10]. |
| 12-26 | [#960] `16e568848` | Shared Outline handles presses on far sections. This is separate from skill-note Contents [PARITY-16]. |
| 12-26 | [#959] `212bf7666` | Reader shares player teardown. The Mac Escape action corresponds to leaving the reader on phone. |
| 12-26 | [#958] `143ed433d` | Shared Reader restores the later place after reflow and quick scrolling. |
| 12-26 | [#957] `acafdcaf9` | Shared way-back and Reader clear the return after use. |
| 12-26 | [#955] `498b42a72` | Mac groups before capping results and checks the text of marks. Phone caps raw matches and searches generated labels [PARITY-08, 09]. |
| 12-26 | [#954] `b47326b19` | Mac pointer drag and list motion have touch equivalents. Shared Home and list rendering retained. |
| 12-26 | [#953] `bb55cdf97` | Mac restart and service notices concern the desktop Sync process. The phone has its own lifecycle. |
| 12-26 | [#942] `e878cebe0` | Video shares the final skip and player state. CI changes have no screen. |
| 12-26 | [#952] `525c8844d` | Tutor context filtering runs on Mac. Shared Finish still shows the resulting exercise path. |
| 12-26 | [#921] `c4554acba` | Exercise text, outlines, Review, questions and notes are shared. FigureView handles the phone zoom path. |
| 12-26 | [#950] `c7a1eda71` | Mac Add and phone AddLink both support Escape. The phone still handles composition keys as commands [PARITY-22]. |
| 12-25 | [#949] `d03c55259` | Shared Menu dispatch handles phone taps immediately. No idea uses shared Finish. Background AI is Mac-only. |
| 12-25 | [#939] `fb15f5ea1` | Dependency, build and editor selection changes use the shared editor. No separate learner action. |
| 12-25 | [#941] `601cc4011` | Shared player pause. Mac drop and row motion follow pointer rules. Phone uses touch rows. |
| 12-25 | [#936] `d7343dcac` | Optional confidence and Finish are shared. Both shells use feed-actions for previews. |
| 12-25 | [#934] `fbd553232` | Shift-stretch belongs to the Mac diagram editor [D235.4]. Phone viewing remains available. |
| 12-25 | [#933] `cbac54c6e` | Shared end-says and session logic choose the session ending. Later memory-line changes are also shared. |
| 12-25 | [#935] `ee634ad7e` | PhoneApp, shared Toast and motion styles cover transitions. Sidebar and desktop panes are device-specific. |
| 12-25 | [#932] `58ed236bc` | Phone Sync has a quota handling path. Server limit changes fall outside the UI comparison. |
| 12-25 | [#928] `b1fe856e7` | Shared video teardown and skill state. Phone FigureView and core have the corresponding device handling. |
| 12-25 | [#931] `f56e19db5` | Failed Add keeps its draft through phone AddLink’s own state. Tutor’s pending question is Mac-only. |
| 12-25 | [#930] `9ad94205b` | Cleanup in shared core and retro styles. No additional phone control. |
| 12-25 | [#913] `7c6afe05f` | Shared Reader, PartRecall, Forge and editor fixes. Phone appearance included. Menu-bar utilities remain Mac-only. |
| 12-25 | [#924] `1e620777b` | Shared cleanup, with both SkillPage and PhoneSheet paths. No separate command removed by the cleanup found. |
| 12-25 | [#917] `280afe335` | Reader, note editor and long-text handling are shared. PhoneApp also changed. CI scheduling is separate. |
| 12-25 | [#915] `fef748072` | Grading and Tutor checks are Mac responsibilities. Phone retains manual feedback [D443]. |
| 12-25 | [#920] `0db435fa4` | Agent documentation, including the phone README. No runtime surface. |
| 12-25 | [#914] `4cdfa402e` | Desktop window and sidebar composition [D460]. Phone keeps its navigation and single reading surface [D430]. |
| 12-25 | [#918] `3824145a8` | Shared ReviewPick, review-session and list reads with separate phone headers and launch path. Search bypasses the picker [PARITY-12]. |
| 12-25 | [#911] `4698cbfb1` | Importer-specific changes. iPhone uses the common supported importers and defers unavailable formats [D227]. |
| 12-25 | [#908] `0a386dbe1` | Shared editor, menu and Reader cleanup. Home’s desktop column drag has no touch obligation. |
| 12-22 | [#901] `e7dbfcd12` | Shared Fact check and immediate comparison run where no grader is used. |
| 12-21 | [#897] `53434c7a6` | Empty skills, Home or Today, ReviewCheckIn and one-time try prompts share the same underlying state. |
| 12-21 | [#895] `b25529900` | Phone catch-up for raised groups, bare icons and empty Sources. Palette and PhoneSheet are included. |
| 12-21 | [#894] `49a580071` | Shared Home and recall lines. Desktop columns and background AI environment are Mac-specific. |
| 12-21 | [#896] `7aa5b007d` | Shared toggle blocks, colors and block menu. Phone KeyboardBar provides touch actions. Option-drag is Mac-specific. |
| 12-21 | [#893] `c257458d0` | Lists, tables and paste are shared. Outdent in the phone toolbar bypasses the new top-level guard [PARITY-04]. |
| 12-21 | [#892] `bf686fe4a` | Shared Review rating cues. Mac row density is device-specific. Later Review changed the progress feedback again. |
| 12-21 | [#891] `272c739e5` | Mac raised group styling was followed by the phone pass [#895]. |
| 12-21 | [#887] `4c8a9b14b` | Shared editor selection handling. The desktop Sources column is device-specific. Empty phone surfaces followed [#895]. |
| 12-21 | [#885] `4c2ea9906` | Desktop panel treatment has phone launch and share equivalents and follow-up styling [#895]. |
| 12-20 | [#884] `80f10a0c4` | Shared Review and Home, plus phone empty-source and bare-icon paths [#895]. |
| 12-20 | [#883] `9bae62cbc` | Today uses shared Home content and its own composition. The media controls are shared. |
| 12-20 | [#876] `cc52ed05a` | Phone-only cleanup of iCloud and failed-link explanations. Paste guidance has since become relevant [PARITY-28]. |
| 12-20 | [#877] `be53e74bf` | Both skill flows skip tries in Read what you missed. Phone Ten minutes uses its touch treatment. |
| 12-20 | [#872] `ca7f298e1` | Single local phone library and Share Inbox. Intentional storage choice [D435, D436]. |
| 12-20 | [#873] `db5522a22` | Phone implementation of Recall a part, Read what you missed, recap and Ten minutes [D443]. |
| 12-20 | [#871] `a0e09392f` | Desktop sidebar refresh uses the store. Phone skills reload through the phone shell. Creation from Search still differs [PARITY-03]. |
| 12-19 | [#870] `c500a0c70` | Shared feed-actions, Reader and store for preview retention and post list changes. |
| 12-19 | [#869] `aaa2e8bbe` | Shared question reads use the store during pending writes. |
| 12-19 | [#868] `9870b5106` | Home and Today use the shared goal read and store notifications. |
| 12-19 | [#867] `b14717af0` | Shared Reader source state and source-rows reflect filing changes. Selection after filing is shell-specific [PARITY-01]. |
| 12-19 | [#865] `0572201a3` | Both shells consume the same store-backed source rows. The surrounding lists choose filters and ordering. |
| 12-19 | [#866] `c6d8f152e` | Shared Reader preserves position through header changes. Known title before loading differs [PARITY-29]. |
| 12-19 | [#864] `c4efc54d9` | Collected’s extra filter is deliberately Mac-only [D219.2]. Shared feed actions were also touched. |
| 12-19 | [#863] `4aa97717c` | Mac All sources field persistence. Phone uses global Search and separate filters [D145, D348]. Outline changes are shared. |
| 12-18 | [#783] `5ca1328b6` | WebKit journey changes and shared Hint, Reader and editor handling. No native or browser run in this hunt. |
| 12-18 | [#858] `8db5a967f` | Mac Recall, missed passages and Ten minutes were brought to phone [#873, #877]. |
| 12-18 | [#857] `a72ca56b8` | Mac note beside the list and phone note with sheets follow separate decisions [D438, D440]. |
| 12-18 | [#848] `1cb0cd26d` | Phone skill note and sheets implemented. Shelf actions, covered controls and search have gaps [PARITY-07, 14, 15]. |
| 12-17 | [#851] `9d39b1f14` | Shared feed-actions and reads guard pending saves. |
| 12-17 | [#850] `49bdcc72c` | Shared source-rows handles edits following a saved list read. |
| 12-17 | [#849] `53031dec2` | Phone-specific core and filesystem write boundaries. No Mac UI action. |
| 12-17 | [#847] `1184ab9ba` | First Mac skill layout was superseded by the next slices. The phone equivalent is the note and sheets [#848]. |
| 12-16 | [#838] `823e6b694` | Sync and restore mechanics are outside the hunt. Phone filesystem and Mac notices have device-specific roles. |
| 12-16 | [#837] `d779d8b39` | Phone install tooling only. |
| 12-16 | [#834] `28b5e3794` | Phone queued writes and Mac rollback tooling. No counterpart screen change. |
| 12-16 | [#833] `b4decbb68` | Mac’s top player handles transcript selection. The bottom phone player reserves space for changing error text [#977]. Error direction remains [PARITY-30]. |
| 12-16 | [#832] `600103812` | Reliability bundle spans both shells, review, capture, feed, settings, read state and native storage. Shared guards are in place. See the individual findings for current exceptions. |

## Core and CLI changes outside those app paths

The same window contains 14 further commits under `packages/core/src` or `packages/cli/src` with no changes to the app paths above. These were screened for a separate command or result the phone would need.

| Change | Scope |
| --- | --- |
| `27091d8c7` | Mac Codex runner restrictions. No phone runner. |
| [#937] | Web importer corrections in shared intake. |
| [#927] | Exercise checking and Tutor generation on Mac [D78.3]. |
| [#929] | bioRxiv intake in core. |
| [#906] | Sync deletion guard, outside UI scope. |
| [#922] | Import grid and real sites. Shared format handling where the device can read it. |
| [#916] | Internal cleanup, no new screen or action. |
| [#860] | Shared source table for list and queue. |
| [#806] | Import corpus and parsing corrections. |
| [#844] | Saved catalog path handling. Shared read layer, Mac aliases specific to that filesystem. |
| [#843] | Source catalog unavailable state. Both shells have a source read error path. |
| [#841] | Sync restore after a Mac move. |
| [#840] | Locating Mac AI executables. |
| [#839] | Old iCloud folder migration on Mac [D435, D436]. |

