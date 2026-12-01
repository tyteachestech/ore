# Regression coverage

A pass below certifies only the named path. Most passes were checked once; failures needed two reproductions. Mac days 1–4 preceded phone days 1–4; a final Mac return at day 4, 09:00 checked remaining Undo cases and build differences. Dates never went backwards on a page. This is not exhaustive coverage of every neighbour requested.

| Row | Outcome and scope |
|---|---|
| F1009 | Pass: Home Ask retrieved and quoted the Copper compass source note from the big library. |
| F1010 | Pass for blur/save/reopen: final Linked Notes prequestion guess saved in canonical `prequestions[].before` after clicking the text. Finish's comparison was not repeated. |
| F1011 | Pass: older Craft → Workshop rename undone after Life Studies → Life Practice; Craft returned, Life Practice stayed. |
| F1012 | Pass: Again followed immediately by Escape during a 1,200 ms injected save; one press ended after save. |
| F1013 | Pass: failed source-note write, reload, reopen retained the exact new sentence. Phone source and skill notes also survived ordinary reloads. |
| F1014 | Pass: changed boxes in a saved drawing survived a failed save and reload. |
| F1015 | Neighbour pass: source-note drawing copied/pasted before canvas focus did not put JSON into the note. The original skill-note route was not rerun. |
| F1016 | Pass: drawing rename, Done, immediate panel switch retained a working renamed note link. |
| F1017 | Pass with pointer Undo after settled reopening. The first rapid keyboard attempt was inconclusive; no keyboard regression claimed. |
| F1018 | Pass: search found the source note by “Recall before rereading” in its drawing. |
| F1019 | Pass: delayed drawing Done showed Saving and closed after 1,771 ms, including a 1,200 ms injected delay. |
| F1020 | Pass: completed Explain feedback and typed answer survived Good → Cmd-Z; Hard required no retyping or second check. |
| F1021 | Pass: imported paper.pdf eventually rendered the Method/Effect size table with 0.61 and 0.13; column cover worked. Initial background page reading was allowed to finish. |
| F1022 | Not exercised: actual recording seek from review. Synthetic video-labelled seed documents do not establish playback behaviour. |
| F1023 | Not exercised: abort/retry of an actual audio-file fetch. |
| F1024 | Pass: Teaching note just edited, Delete skill / Keep them, one Cmd-Z restored Teaching and the sentence. Phone has no Delete skill; its ordinary note-reload neighbour passed. |
| F1025 | Partial: Mac nonmatching wording invoked the real grader; phone revealed the reference answer and manual ratings. Did not certify that a semantically correct alternative was judged correct. |
| F1026 | Pass in phone link neighbour: Index → Rivers, immediate Back, reopen retained Rivers at y=44.09 px. Exact Find/outline path was not repeated. |
| F1027 | Not exercised: numbered *chapter recall*. Linked Notes headings render correctly but its short chapters do not expose recall. |
| F1028 | Pass: Linked Notes internal index links navigated on Mac and phone. |
| F1029 | Test-tooling row; no independent CI journey run. |
| F1030 | Test-tooling known limit; no midnight CI run. It is not a fixed app bug. |
| F1031 | Pass: edited source note open, archive via menu, one Cmd-Z restored source and sentence. Phone archive/Undo also retained note. Exact Shift-Cmd-A route not repeated. |
| F1032 | Pass: N while note read delayed 1,500 ms focused the loaded editor; full sentence entered. |
| F1033 | Pass: old AI move undone after a different collection rename; later name stayed. |
| F1034 | Pass: dragged from list after 620 px scroll onto sidebar AI; canonical source filing includes AI. |
| F1035 | Pass: seeded pin timestamp without milliseconds restored exactly after Unpin / Cmd-Z. |
| F1036 | Pass: Mac and phone explicitly distinguished no exercises from none due. Phone named Mac drafting after Finish on days 2 and 4. |
| F1037 | Pass: finished source returned to To read without a crash on Mac and phone. One initial Mac menu refresh observation was not reproduced. |
| F1038 | Pass: Home failed load followed by slow Try again showed Trying again, then recovered. The 291 ms sample measures acknowledgement, not recovery. |
| F1039 | Pass: new drawing saved once, another box failed to save, reload recovered that box. |
| F1040 | Pass: saved highlight note retained with popup still open across reload on Mac and phone. |
| F1041 | Pass: rejected If plan text survived reload and could be submitted. Other plan fields were not exhaustively tested. |
| F1042 | Pass: one-key-point Dig recorded the idea without a state and displayed no missed stone. |
| F1043 | Finish/key controls readable. Return chip and footnote remained unreadable in the served Mac release; this is the separately tracked float defect, now marked fixed #648. Current phone floats passed. Not an exhaustive audit of every reader control. |
| F1044 | Pass: No idea during real Fact grading revealed the answer; late result did not reopen a second attempt or alter that view. |
| F1045 | Not constructed: exact 24 empty-note search-candidate crowding. Successful big-library note retrieval does not establish this edge case. |
| F1046 | Pass: source tutor and Teaching skill tutor each quoted their respective saved note. |
| F1047 | Partial: imported book's examined links target existing headings. The omitted-page/no-heading fixture was not separately exercised. |
| F1048 | Not exercised: PDF formula-symbol prose with page reader. Ordinary table success does not establish this guard. |
| F1049 | Pass: same source-note citation clicked twice, switching to Collected between; both opened the note. Same search match and phone citation routes not certified. |

## Other boundaries

No missed calendar day, exhausted new-exercise limit, full daily goal/bonus lap, native app quit, real iOS keyboard, device rotation or sync. Reload was the interruption/quit proxy. No automated repository tests or live-import corpus were run. Existing excluded rows were not relabelled as new findings. Initial unsuccessful selectors and expired Undo toasts are not evidence of app failures.
