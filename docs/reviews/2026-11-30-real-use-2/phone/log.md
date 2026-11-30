# Friction log

Retained journey: November 30–December 3, phone only. Entries distinguish learner friction from harness/setup work. The initial process was restarted before any retained rating or source change because the interactive driver lacked usable stdin; discarded setup is not a fifth day.

- Day 1, Open → Review: Start review opened a skill picker, then a second Start review began the exercise. Two taps; no confusion claim, the picker explains itself.
- Day 1, Review: next exercise became available in 183, 107, 90 and 95 ms after Good. No absent-feedback claim; completion latency includes automation overhead.
- Day 1, Read/Add: pasted original source opened in 206 ms. Initial highlighting attempt used an unsupported tapCount assumption and merely hid reader controls. Tester read Reader.tsx to discover that two successive touchscreen taps are required by this harness; not a product failure or missing instruction claim.
- Day 1, Read: restoring reader controls and opening Note took an observed 894 ms tap interval, including animation/stability waiting. The note saved. Screenshot while the reader was entering was not treated as clipping.
- Day 2, Open: reload to background Start review available took 1,216 ms. Reader was restored on top because reload occurred before Back's departure animation completed. This endpoint is not an accurate fully usable Home measurement. No blank-wait finding.
- Day 2, Read/organize: new skill automatically opened its skill page; harness tried Close menu unnecessarily. Recovered through the visible Today back control. Filing, rename, pin, archive and restore all succeeded. Selector errors excluded from learner costs.
- Day 2, Review/Close: Check→ratings took 53/50 ms; Good→next took 89/95 ms. Session reached the five-minute goal and two kept memories.
- Day 3, Open: reload to Start review took 986 ms. The changed five-minute goal remained.
- Day 3, Review/Edit: Edit exercise is offered after revealing the answer, not in the initial Later/Retire menu. This cost a reveal before editing; not newly reported because no regression was established. Saved edit returned to ratings in 93 ms.
- Day 3, Review: an input appeared empty during immediate menu-close/fill sequences; later normal filling/checking worked. Timing and harness ordering were not isolated, so no data-loss claim. Subsequent Check→ratings 44 ms, Good→next 75 ms.
- Day 3, Read: two real successive touchscreen taps highlighted the paragraph. Its note saved. Forced landscape showed a blank-looking surface; code inspection established native portrait-only configuration, so the forced browser resize is excluded from product findings.
- Day 3, Feed: intended to follow Simon Willison's feed; the app retained the URL and refused with a connection message. The harness waited 20 seconds for the wrong endpoint (closed dialog), so this is not a measured 20-second network wait. No posts could be read or saved for Later.
- Day 4, Open: 234 ms reload measurement stopped at Opening your library and is excluded from usable-screen latency.
- Day 4, Review/Close: Check→ratings 79/78 ms; Good→next 92/90 ms. Two ratings reached the goal; saved date and receipt matched.
- Day 4, Read/Finish: recall Continue reached the completion choices in 80 ms. Recall saved and Done persisted. No new exercise for the source appeared; standalone AI generation remains unavailable in this supplied phone build.
- Day 4, Feed: same follow attempt refused again in 1,142 ms with a busy state first, 2/2 failures. Browser versus native networking not isolated. Synthetic pull on empty Feed left it usable but could not exercise post refresh.
- Day 4, Read/interrupt: edited note, then synthetic left-edge swipe returned to source and another returned to list. Final IndexedDB snapshot retained the revision.
- Day 4, Touch audit: Note effective horizontal hit-test span measured 41.5 pt twice. The coordinate probe predicted a neighbour at an edge, but an actual touchscreen tap there opened Note successfully. The initial log's prediction that it opened Find was wrong; the screenshot and DOM showed Source/back and the note editor, with no search field. Not promoted to a finding.

No continuous reading/organizing stopwatch was kept. No frame-level first-feedback measurement supports a claim that a tap went unanswered for 100 ms. Valid action intervals are in timings.jsonl and felt-slow.md; failed selectors are excluded there.
