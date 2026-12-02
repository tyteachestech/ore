# Menu labels in Command-K

Typed each label below with keyboard input. A source/text hit or Ask is not counted as finding the requested action. Repeated the source menu, skill menu, collection menu, Feed menu, app-menu labels and tutor action queries; the source-row and Row details inventories were single passes. [Recorded results](palette.jsonl) · [Menus observed](menus.jsonl).

The native app menu cannot be opened in this browser bridge. Ore's own labels were read from `apps/desktop/src/menubar.ts` and queried in the appropriate reader/review surface. Native OS menu entries (Services, Quit, window management, system clipboard items) were not tested. Conditional commands with no target are listed separately from actionable misses.

## Labels that did not find the requested action

| Menu / context | Exact missing labels | Interpretation |
|---|---|---|
| Feed → navigate elsewhere | **All sources** | Two queries and two submissions opened the tutor instead. Finding 1. |
| Open Learning skill | **Edit exercises…**, **No collection** | Both twice. Edit exercises exists in the skill menu; No collection is a Move to submenu choice, but the palette calls it Move Learning out of Ty Teaches Tech without that alias. |
| Ty Teaches Tech collection | **Move down**, **Delete collection** | Both twice. New skill and Rename… do find the applicable actions. |
| Feed view menu | **Recent**, **By feed**, **Later**, **Unread**, **All**, **Check for new posts** | All six twice. Some are current filter choices, which need no change, but the alternate views and manual refresh also have no palette action. No feeds were followed in this seed, so feed/post-specific menus were not available. |
| App View menu while reading | **Command Palette…**, **Toggle Sidebar**, **Toggle Side Panel**, **Toggle Note**, **Your Questions** | Twice. Command Palette is self-referential; the other labels fail to locate controls that work by their dedicated keys. |
| App File/Source wording while reading | **Copy Link to Original**, **Recall This Chapter…**, **Look Up Word**, **Listen / Stop Listening**, **Pin or Unpin Source** | Twice. Copy link, Listen and Pin to top do find their actions under the reader's shorter wording. Look Up requires a word; no selected-word lookup was certified. |
| App Edit / Go names | **Undo**, **Redo**, **Forward**, **Previous Lesson**, **Next Lesson** | Twice. These query results alone are not bugs: Undo/Redo had no preserved edit history after reload; the article was not a course. Forward history was not certified. |
| App Review menu | **Quick Quiz**, **No Idea**, **Hint**, **Answered in My Head**, **Later**, **Edit Exercise…**, **Retire Exercise**, **Ask About This Exercise…**, **Show the Original Exercise** | Queried twice over Review. First pass was before reveal; second after reveal. No Idea/Hint are relevant before reveal; Answered in My Head and Show the Original Exercise need eligible exercises, not present in this sample. Dedicated review keys used in the journey still worked. |
| Tutor Chats | **Delete chat** | Twice; also no ordinary keyboard route to its visible trash button. Finding 2. |

**Back** found **Back to Learning** or **Back to sources**, depending on context. That is the reader exit action, not proof of finding the native Go → Back history command.

Two supplementary tutor queries, **New chat** and **Chats**, also found only Ask in the final test. That test was on a fresh empty conversation: New chat's button was disabled and its palette entry is conditional on existing turns. Do not treat that result as a demonstrated missing enabled New chat command. The chat-title button itself worked by keyboard.

### Selected source row: global palette scope is intentionally different

From All sources, selected a pinned row, opened its menu with Control-Enter, then queried its labels in the global palette. The following did not find that row's operation:

**Open; Review this source; Edit exercises…; Rename…; Unpin; Move down; Move to Done; Skills; Importance; Reveal in Finder; Copy as Markdown; Copy path; Archive.**

**Show** found individual Show type/site/date-added commands rather than its parent submenu. **Open** found Open file, not opening the selected source. **Rename…** found collection renames, not that source's rename.

This is a **recorded limitation, not a new bug claim**: D178 and `App.tsx:1852–1854` explicitly make the global palette follow the open source/skill, not the selected list row. The code documents a source-result → Tab action page, with deliberate exclusions for Rename, pin reordering and Show; that alternate page was not exercised here. These row-query results are one pass, not twice-reproduced findings.

## Labels that found their actions

- **Reader source menu, 17/17 in both passes:** Rename…; Edit author…; Pin to top; Finish source; Review this source; Edit exercises…; Add a key point here…; Listen; Collected; Open original; Copy link; Copy path; Reveal in Finder; Reimport; Add audiobook…; Importance; Archive.
- **Skill menu:** Review this skill → Review Learning; Edit skill…; Move to; Importance; Archive skill; Delete skill…. Generic Open does not reopen the already-open skill. Craft and Life submenu labels find both those collections and the matching Move Learning action. No collection is the miss listed above.
- **Skill importance query choices:** Normal and Light find Importance of Learning actions. Focus was already selected, so its absence as a change is not a finding; its keyword also finds the other importance levels and ambience.
- **Collection menu:** New skill; Rename… (offers the named collections). Move down and Delete collection are missing.
- **Row details, 4/4:** Type; Author; Site; Date added, under their Show/Hide wording.
- **App menu while reading:** Settings…; Add Source…; Open File…; Copy Path; Open Original; Find…; Collected; Home; Feed; To Read; Done; Finish Source; Rename Source…; Archive Source; Keyboard Shortcuts; Reveal in Finder.
- **App Review:** Start Review.

## Coverage boundaries

Menus were inventoried as encountered in this tutor-led journey. No mouse or synthetic context-menu events were used. Sidebar ellipses were reached with Right Arrow from the row; the source list's menu with Control-Enter; the reader and Feed buttons with Option-Tab and Enter. Shift-F10 did not open the tested context menus in Mac WebKit. The Chats context-menu label Delete chat was confirmed in the implementation because its UI route was unreachable by the permitted input. Unseen course, archived-source, note/table, drawing, followed-feed/post and changed-state menu variants are not certified. Source search-hit snippets were trimmed in the saved JSON to keep the evidence compact; action rows were retained.
