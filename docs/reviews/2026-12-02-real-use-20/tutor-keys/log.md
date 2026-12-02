# Tutor keyboard friction log

Only keyboard input operates the UI. Option-Tab traverses all controls in this Mac WebKit. Dates move forward with setSystemTime; timers remain live.

- Day 1 · 6 Read/tutor · F1193 pass: Try again returned focus in 39 ms; immediate follow-up text retained. Enter queued it with visible Sends when this reply is done. AI still reading sources after more than 20 s; status shown.
- Day 1 · 6 Read/tutor · ArrowUp edited the sent message; Enter sent it and immediately returned typing to the composer. Queued a follow-up, reopened it with Edit the waiting message, revised and requeued it.
- Day 1 · 6 Read/tutor · Revised queued follow-up sent automatically after preceding answer, composer kept focus.
- Day 1 · 6 Read/tutor · Try another reply returned focus; immediate question preserved in composer (397 ms including typing).
- Day 2 · 6 Read/tutor · F1193 retry passed again after next-day reload; focus and immediate typing remained in composer.
- Day 2 · 6 Read/tutor · Old chat reopened in 212 ms and received focus. Try another reply also handed focus to the composer on its second retest. New chat kept the unsent draft: I accidentally appended my new question to it; visible retained draft, not lost data.
- Day 2 · 6 Read/commands · Sidebar actions did not appear in Tab traversal; Shift-F10 on Learning did nothing. Read Sidebar.tsx to discover Right Arrow from the skill reaches its ellipsis. Screen should expose that route.
- Day 2 · 6 Read/commands · On Learning, its menu Edit exercises… finds only Ask your library in the palette. Menu route exists, but its exact wording cannot reach it.
- Day 3 · 6 Read/tutor · Switching chats while a follow-up was queued returned that queued text to the composer in the other chat. Nothing explained that it would no longer send; switching back kept the words. No text lost.
- Day 4 · 6 Read/tutor · Repeat: switched from Delayed recall to Checking understanding while the reply ran and the follow-up said Sends when this reply is done. The follow-up became an unsent draft in the other conversation, with no explanation. 2/2.
- Day 4 · 6 Read/commands · On Feed, typed All sources into Command-K and Enter opened the tutor instead of All sources. Had to stop the unwanted AI reply and use the sidebar.
- Day 5 · 6 Read/tutor · Injected a failed chat write. Chat not saved stayed visible while the real answer arrived; checking reload recovery next.
- Day 5 · 6 Read/tutor · Failed-write recovery: after reload, the complete answer and the unsent Tomorrow sentence were restored. No fresh failure hook; checking canonical chat file.
- Day 5 · 6 Read/commands · All sources missing from Feed palette reproduced after reload: only Ask, Enter again opened the tutor. Stopped it. 2/2. Feed view labels also repeated missing.
- Day 5 · 6 Read/tutor · Tried to delete the accidental All sources chat using keys. Chats search found it, but Tab left the picker; its delete button is not a tab stop. Ctrl-Enter opened the chat; Shift-F10 did not expose Delete. First traversal recorded in chat-delete-focus-1.json.
- Day 5 · 6 Read/tutor · Delete-chat keyboard reachability repeated after reload: Tab again left the picker without reaching Delete; 2/2.

## Measured waits reconciled from the action and bridge records

- Day 5 · 6 Read/tutor · Day five: summarise the distinction between recognition and recall in one sentence.: 42167.1 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 3 · 6 Read/tutor · Can I test understanding with a new example? Give me a short exercise without its answer.: 31296.7 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 2 · 6 Read/tutor · Can you give one short example of a useful check after failed recall?: 30568.3 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 4 · 6 Read/tutor · How should I change my practice when I recall a definition but cannot use it in a new situation?: 23781.5 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 4 · 6 Read/tutor · Please make that a short plan for tomorrow.: 23466.3 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 2 · 6 Read/tutor · My next question is about delayed practice.How can I tell whether I understand a concept instead of just recog: 21415.3 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 4 · 6 Read/tutor · All sources: 18924.4 ms (AI stopped; UI had loading text for pending replies/reviews).
- Day 3 · 6 Read/tutor · I would check the explanation, close it and explain the missing step; tomorrow I would choose a different hill: 17256.9 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 2 · 6 Read/tutor · Can you give one short example of a useful check after failed recall?: 15773.3 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 1 · 6 Read/tutor · Does reconstructing the idea expose gaps that rereading hides? Explain in two sentences.: 14788.9 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 1 · 6 Read/tutor · What should I do after a wrong recall, before trying tomorrow?: 14494.6 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 1 · 6 Read/tutor · What should I do after a wrong recall, before trying tomorrow?: 13172.6 ms (AI reply; UI had loading text for pending replies/reviews).
- Day 5 · 2 Open / 6 Read · D5 review ready: 1330.0 ms (UI; UI had loading text for pending replies/reviews).
- Day 4 · 2 Open / 6 Read · D4 review ready: 1318.0 ms (UI; UI had loading text for pending replies/reviews).
- Day 3 · 2 Open / 6 Read · D3 review ready: 1316.0 ms (UI; UI had loading text for pending replies/reviews).
- Day 2 · 6 Read/tutor · Can you give one short example of a useful check after failed recall?: 630.0 ms (AI stopped; UI had loading text for pending replies/reviews).
- Day 1 · 2 Open / 6 Read · D1 Try another reply then type: 397.0 ms (UI; UI had loading text for pending replies/reviews).
- Day 3 · 2 Open / 6 Read · D3 switch chat while queued: 358.0 ms (UI; UI had loading text for pending replies/reviews).
- Day 2 · 2 Open / 6 Read · D2 reopen old chat: 212.0 ms (UI; UI had loading text for pending replies/reviews).
- Day 5 · 6 Read/tutor · All sources: 211.5 ms (AI stopped; UI had loading text for pending replies/reviews).

## Excluded harness attempts

- Initial driver restart happened before the learning journey; it sent no review or chat write. A too-long PTY command was discarded by macOS terminal line limits and never reached the app.
- Day 3: a failed readiness assumption was followed by text keys on the wrong surface; Backspace navigated the browser to about:blank. Returned to the assigned page at the same forward-only date. This is not reported as a native-app crash or a learner focus failure.
- Opening Quiz me on Day 5 correctly started Review; its focus trap explained a later unsuccessful attempt to reach the hidden chat title. Left it unrated; one zero-rating session is in the ledger.
- A source-menu extraction initially included shortcut glyphs in labels. Repeated using the words alone; excluded the bad extraction from palette.jsonl. Source-text search hits in that file were shortened; no action results removed.
