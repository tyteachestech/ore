# Tutor from the keyboard — five days

Used the supplied Mac release build in connected WebKit at 1280×800, with 2× screenshots, across **December 3–7, 2026**. Operated the app only with keyboard input: one short review each day, reading the seeded article, real tutor conversations about recall and transfer, Stop, both retry controls, sent-message editing, queued-message editing, chat switching, reopening, a failed chat write and restart recovery. Queried the labels of the menus encountered, plus Ore's app-menu labels read from its menu specification. **Two S2 findings reproduced twice; three separate UX misses. F1193 and F1194 passed.** These were compressed, scripted visits with inspection between actions, not five uninterrupted study sessions. Skipped iPhone (this assignment was Mac), native menu invocation, native OS quit, imports, full daily goals/bonus laps, new-exercise limits, a deliberately missed day, and diagram editing: no diagram was encountered. Seed prose is synthetic, so its factual content was not treated as authoritative. Earlier reports and known rows were screened; no repository or library file was edited directly. [Friction log](log.md) · [Menu inventory](menu-inventory.md) · [Timings](felt-slow.md).

## Findings

### 1. “All sources” from Feed asks the tutor instead of navigating

**S2 · Mac · 2/2, on Days 4 and 5, across reload.** This interrupted the ordinary move from Feed back to saved material, created unwanted tutor turns, and required stopping the reply and finding the sidebar route.

1. From a fresh page, wait for Home to load. Open Feed with Command-3 or Command-K → Go to Feed.
2. Open Command-K and type **All sources**. Wait for Searching to finish.
3. Observe that there is no All sources navigation action; the remaining relevant row is **Ask your library: “All sources”**.
4. Press Enter. The tutor opens and sends those words as a question.
5. Press Command-period to stop it. Reach Feed in the sidebar, Down to All sources, and Enter: that route works.

**Expected:** the named destination shown in the sidebar is available as a navigation action in the palette from Feed. **Actual:** an ordinary navigation request becomes an AI request. The two canceled requests spent **18,924 ms and 212 ms** at the bridge before cancellation; these include my time before pressing Stop, not an unexplained UI stall.

**Evidence:** [first unwanted question](d4-all-sources-asked-tutor.png), [second missing navigation action](d5-feed-all-sources-missing.png), [second unwanted question stopped](d5-all-sources-asked-tutor.png). The first question remains as a stopped turn in `chats/mx7qrfli-1.json`; the second made `chats/mxdgsuku-1.json` in this scratch library. [Final audit](final-audit.json).

**Suspected code:** `apps/desktop/src/App.tsx:1869` offers All sources only when `skill || onHome || onlyNoSkill(filters)`. Feed without a selected skill meets none of these conditions.

**Suggested fix:** offer All sources whenever that destination is not already open, including Feed. Keep navigation actions ahead of Ask and guard this exact label from Feed with a keyboard journey.

### 2. A chat's Delete control cannot be reached with ordinary keyboard navigation

**S2 · Mac · 2/2, including a fresh reload on Day 5.** I wanted to remove the unwanted All sources conversation made by the first finding. The visible trash control was unavailable without a pointer.

1. From a fresh page, open the tutor with Command-J. Have at least one saved chat; this run has **All sources**.
2. Reach the chat-title button with Option-Tab/Shift-Option-Tab and press Enter to open Chats.
3. Type **All sources**. The matching row is selected and its trash control is visible.
4. Press Option-Tab. Focus leaves the picker instead of reaching Delete. Traversing forward and backward does not reach the trash control. Repeat after reload.
5. Control-Enter opens the selected chat rather than its actions. Shift-F10 did not expose its menu in this Mac WebKit. Searching **Delete chat** in Command-K supplies no deletion action either.

**Expected:** reach and activate Delete from the keyboard, with the existing Undo afterward. **Actual:** the chat can be opened, but the visible deletion control is skipped. The recorded first Tab leaves focus on BODY before traversal reaches the page controls; I am not treating the browser's boundary focus as a separate native-app focus-loss bug.

**Evidence:** [first picker](d5-chat-delete-unreachable-1.png), [after reload](d5-chat-delete-unreachable-2.png), [first focus traversal](chat-delete-focus-1.json), [second traversal](chat-delete-focus-2.json). Each trace contains eight forward and eight reverse steps. The inspected trash button has `tabIndex: -1`.

**Suspected code:** `apps/desktop/src/Tutor.tsx:1390–1402`: deletion exists in a pointer context menu and in a button explicitly removed from the tab order. ChatList provides no corresponding selected-row keyboard action.

**Suggested fix:** expose the selected chat's actions from the keyboard, or make its Delete button reachable after the search field. Keep the existing undoable deletion behavior and test filter → Delete → Undo without a pointer. This is separate from F1113's pending-write Undo defect; no chat deletion was executed here.

## UX misses

### 1. Switching chats quietly turns an already-queued follow-up into a draft in another chat

**Where:** tutor on Days 3 and 4; **2/2**. I asked a question, sent a follow-up while the reply was pending, saw **Sends when this reply is done**, and switched from **Delayed recall and rereading** to **Checking understanding after a delay**. The first reply continued in its own chat, but the queued follow-up moved into the other chat's composer as unsent text. Returning to the original chat kept the draft, and I could send it myself. No words were lost.

I expected a sent, queued follow-up to remain attached to its conversation, or a clear explanation that switching had canceled its send. I had to inspect the code to understand why a message already accepted into the queue was waiting in an unrelated conversation. A related Day-2 moment: New chat carried the existing composer text along, and my new question appended to it. Preserving writing is useful; its conversation ownership is unclear.

**Evidence:** [Day 3 queued](d3-queued.png), [moved to the other chat](d3-switched-queued.png), [back in the original chat](d3-returned-chat.png), [Day 4 queued](d4-before-chat-switch.png), [Day 4 other-chat draft](d4-queue-in-other-chat.png). `Tutor.tsx:405–407` calls `unqueue()` before opening another chat; `:150–151` moves the waiting message into the shared composer. `:397` does the same when clearing a chat.

**Suggested change:** keep a queued follow-up with the conversation that accepted it. If switching must cancel it, show a brief message saying it is now a draft and name its original chat; offer a direct return. Do not silently send it in the new conversation.

### 2. Menu wording is an unreliable way to find actions in Command-K

**Where:** skill and collection menus, Feed's view menu, and app-menu wording. Repeated the meaningful missing-label queries twice, often across days/reload. The highest-cost examples are **Edit exercises…** on an open skill, **No collection**, **Check for new posts**, and **Toggle Note** while reading. The controls exist, but their own words lead to Ask or unrelated search hits. Finding #1 is the navigation case that actually caused unwanted AI requests; it is not counted again here.

**Expected:** typing an available menu action's name finds that action. **Suggested change:** share action definitions between each screen's menu and the palette, or add the menu's wording as aliases. Prioritize skill exercise editing and the reader's frequent commands. [Every queried label and every missing-label group](menu-inventory.md); raw action results are in [palette.jsonl](palette.jsonl).

**Evidence:** [skill menu containing Edit exercises](d2-skill-menu.png), [the same label missing from the skill palette](d3-skill-edit-missing.png), [Feed menu](d4-feed-menu.png). Inspect `App.tsx:1889–1905` for the skill omissions and `App.tsx:1860–1940` against `menubar.ts:37–76` for label mismatches. The source menu itself passed all 17 labels in two passes.

### 3. Discovering the sidebar's keyboard action route required reading code

**Where:** Learning in the sidebar, Day 2; one discovery episode. The ellipsis was absent from ordinary Tab traversal, and Shift-F10 did nothing. I inspected `Sidebar.tsx:595–615` to discover **Right Arrow from the focused skill**, which reaches its Actions button; Enter then opens the menu. That path worked and was used for the inventory. This is discoverability, not a claim that the menu is inaccessible.

**Suggested change:** when a sidebar row has keyboard focus, expose its actions affordance and the Right Arrow route in its focus hint. Avoid a standing explanatory subtitle.

## Known rows and named retests

- **F1193 passed:** Enter on Try again followed immediately by typing kept the words in the message field twice, across next-day reload. Measured retry-to-field checks were **39 ms and 24 ms**. Try another reply also passed twice: **63 ms** for the second field check; the first combined Enter-and-typing interval was **397 ms**, not focus latency alone. [Day 1 retry](d1-retry-typing.png), [Day 2 retry](d2-retry-focus.png), [Day 1 another reply](d1-another-typing.png), [Day 2 another reply](d2-another-focus.png).
- **F1194 passed:** on Learning, **Review this skill** found **Review Learning** on Days 2, 3 and 4. [Day 2](d2-review-this-skill.png). The different missing actions above are not a recurrence of that exact row.
- **F1146 recovery passed once:** injected a `chat` write failure, received a complete real answer, typed an unsent next question, then reloaded. The failed answer was written to the canonical chat, reopened intact, and the unsent sentence returned. [Failure](d5-chat-save-failed.png), [reopened complete answer](d5-full-chat-recovered.png), [before/after file check](recovery-proof.json).
- No previously fixed row was conclusively observed to recur. The named open exclusions were not promoted to new findings.

## Saved days, ratings and endings

The library's December review and session logs agree on **one rated exercise on each of five forward-only dates**. All five exercises were already due according to their recorded pre-review schedule; none sampled was new. The selected ratings were Again, Again, Hard, Good, Again. These brief rating checks exercise the daily flow, not an assessment of how well I learned the synthetic seed material.

| Day | Local date | Rating | Credited review | Next due, local date | Session kept |
|---|---|---|---:|---|---:|
| 1 | Dec 3 | Again | 12.075 s | Dec 4 | 0 |
| 2 | Dec 4 | Again | 0.790 s | Dec 5 | 0 |
| 3 | Dec 5 | Hard | 0.786 s | Jan 2 | 1 |
| 4 | Dec 6 | Good | 0.577 s | Jan 19 | 1 |
| 5 | Dec 7 | Again | 39.336 s | Dec 8 | 0 |

The short-session rings showed **<1 min**, consistent with the files, not a rounded zero. Day 5's screenshot verifies the ring explicitly; Day 1/2 captures were earlier in the ending animation, so they do not certify every animated result. No full-goal or bonus-lap claim. The extra Day-5 review opened by **Quiz me** was left unrated and has a separate zero-rating end; it added no review credit. Total recorded credit is **53.564 seconds**. Review time is measured per exercise with a three-minute cap (`review-session.ts:434–466, 711–712`); tutor and reading waits did not add ratings or review credit. [Final audit, including exercise IDs and exact due timestamps](final-audit.json).

The final chat files contain 10 turns in **Delayed recall and rereading**, one in **Checking understanding after a delay**, and one in the unwanted **All sources** chat. The long chat includes one earlier unwanted stopped navigation question. Completed real responses carry Codex/model/prompt stamps; the final answer records `codex`, `gpt-6.2-sol`, `tutor@22`. No full library dump was saved.

## What passed

- Command-J opens the tutor with the composer focused; closing and reopening preserves the draft.
- Command-period stops a real pending reply and leaves a retry action; one measured stop acknowledgement was 48 ms.
- Both retry controls preserve immediate typing, twice each.
- ArrowUp in an empty composer edits the last sent message; Enter resends and returns focus. Escape cancels the edit and returns to the composer.
- A follow-up queued during a reply shows its waiting state; editing and requeuing it works. Staying in the chat sends it after the reply.
- Switching chats places the caret in the composer; completed old answers reopen and persist across days.
- Failed chat-save and unsent-draft recovery survived reload and were verified against the library.
- Source-menu labels and skill Row details labels found their actions; Review this skill found the skill-specific action.
- Keyboard ratings, leaving, the ending's Done action, and the tutor's Quiz me entry worked. The saved dates and selected ratings match the UI actions.
- Only the assigned scratch library was changed through the app. Owned page/context and browser connection were closed; supplied servers were left running.

## Where the minutes went

Reading and recovery were not continuously timed; no estimates substitute for missing measurements. AI service totals below sum completed, measured requests, some overlapping other activity. They are **not additive human waiting time**. Early Day-1 AI work predates request timing. No sources were added on any day.

| Day | Review | Reading / tutor work | Adding | Completed measured AI service | Lost / recovery |
|---|---:|---|---|---:|---|
| 1 | 12.075 s | Seed paragraph; recall versus rereading; edits and queue, duration unmetered | None | 42.456 s | No lost text; retry and queue controls worked |
| 2 | 0.790 s | Resume chat, try another reply, second conversation, unmetered | None | 67.757 s | Sidebar-action hunt; missing Edit exercises; draft appended in New chat |
| 3 | 0.786 s | New-example exercise and my explanation, unmetered | None | 48.554 s | Queued follow-up returned to draft during chat switch |
| 4 | 0.577 s | Transfer-practice question and next-day plan, unmetered | None | 47.248 s | Second queue/draft switch; unwanted navigation AI request ran 18.924 s before Stop |
| 5 | 39.336 s | Recognition/recall summary, failed-save recovery, unmetered | None | 42.167 s | Second unwanted request stopped after 0.212 s; two deletion-route traversals |

## Felt slow

The slowest measured real reply was the Day-5 one-sentence summary: **42.167 s** at the bridge. Next were Day 3's example request (**31.297 s**) and Day 2's alternate reply (**30.568 s**). The tutor showed reading/wait text; no silent >1-second tutor stall was established. Review took **1.316–1.330 s** from Start to a usable question in three measured visits, with a loading state. Old-chat opening took **212 ms**, and the queued-chat switch **358 ms**. These cost time, but are not separately promoted to bugs. [All measured interaction and AI waits, slowest first](felt-slow.md).

## Evidence limits

The app's native menu is not rendered by the supplied web bridge: its product command names came from `menubar.ts`, and their palette behavior was tested in WebKit. Native OS items were not invented or tested. The menu inventory covers encountered states, not unseen course, archive, diagram, table, or feed-post menus. Detailed exclusions for wrong automation assumptions and a terminal input-length issue are in the log; neither is counted as a product bug. A screenshot with a focused field proves the observed focus state; this run does not certify VoiceOver or the native macOS menu system.
