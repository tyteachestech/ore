---
name: interaction-check
description: Run before calling any change to apps/desktop done, and when asked to audit the app's UX. Checks every object on the surfaces you touched for the interactions a Mac user expects (create, rename, move, reorder, delete with undo, right-click, drag, keyboard) and lists what is missing.
---

# Interaction check

Impeccable judges how a screen looks. This checks that it behaves the way every good Mac app has
taught Tyler to expect, so he never has to ask for "the obvious thing". The rules are below;
the rest of this file is how to run them and the detail behind them.

## Rules
- Full lifecycle for every object he sees (skill, collection, source, highlight, card, question, note, diagram): create, open, rename, move or re-file, reorder where the order is his, delete or archive. A missing one is a bug unless a decision rules it out; list any you skip in the PR.
- Three ways to every action: a visible control (the row's hover ⋯, Linear-style, which holds them all; a button of its own only for an action he uses often, so rows don't fill with controls, per the purpose rule), the right-click menu (same actions as ⋯, destructive last), and a key or ⌘K. ⌘K follows what is open (a source, a skill page), never what is selected in a list (D178, Tyler 2026-11-10): a row's actions are on its ⋯, its right-click and its keys.
- Create in place: the new object appears where it lives, selected, name field focused; Enter commits, Esc drops it.
- Rename inline on the title and from its menu ("Rename…", or the "Edit…" dialog when one holds the name and the rest); Enter saves, Esc restores. One menu item per dialog: never two items that open the same dialog.
- Delete or any destructive step acts at once and shows a toast with Undo; it goes on the app history, so ⌘Z takes back a run of steps and ⇧⌘Z redoes them. No "Are you sure?" unless undo is impossible. Every other change he makes (create, rename, type, pin, reorder, edit) goes on that history too, without a toast. Make each one with `change()` (`apps/desktop/src/change.ts`); the few that keep their own steps are listed under `change.ts` in `docs/agents/modules.md`. A change ⌘Z can't take back is a bug. On the iPhone the toast is left out and a row that deletes asks first (D398; `.claude/skills/ios-check`).
- Drag and drop wherever he would try it (reorder, file into a group, drop files to add); the target lights up, Esc cancels, and a "Move to…" menu item does the same by keyboard.
- Nothing highlighted until the keyboard moves; one click opens; arrows, Enter, Esc (closes the top layer only and returns focus); Tab reaches every control.
- Every click shows its result within 100 ms (optimistic, rolled back with an error toast); every list has an empty state with its create action; every error says what to do next.
- Every wait on the AI, the network or long work on the Mac (an audiobook heard, a reimport) shows that it is working at once, where the result will land, or in a `progress` toast when it can outlast the screen (apps/desktop/CLAUDE.md, "Every slow action shows its status"): `<Working label="Checking your answer…">` (`apps/desktop/src/Working.tsx`: pixel spinner and what it is doing, `slow=` says how long once it passes 5 s). Never a blank, a still line, or a button that only greys out. `apps/desktop/test/waits.test.ts` lists every slow `ore` call with the label its screen shows (or why nothing waits on it); a new call fails until it is listed.
- Every state, not just the happy path: after any action he knows what happened, can take it back, and knows what to do next. Background work (enrich, remix, grading) that fails says why, with a retry, as soon as it fails, never a silent wait. A status line never hides what is waiting ("All caught up" while new cards are held back).
- Break it before calling it done: AI signed out or missing, offline in the middle of an add, a link that won't open, a scanned PDF, an empty library, the daily limit reached. Each says what happened and the next step, and keeps what he typed. A retry never repeats what already worked.
- Scroll, tab, collapsed groups and selection survive navigation and relaunch. The same object behaves the same on every screen.
- Conventions by surface: every list, reader, palette, picker, editor and window behaves the way that kind of surface does in the best app (the Conventions table below). When Tyler has to ask for something obvious, add it to that table in the same PR, so it is never missed again.

## Run it

1. **List the objects** on every surface you touched: skill, collection (sidebar section), source,
   highlight, card, question, source note, skill note, diagram, review session.
2. **Purpose check** (AGENTS.md "Purpose rule"): for every element on the surfaces you touched
   (labels, counts, pills, lines of copy, icons, cards, buttons), write its purpose for Tyler in one
   line. An element with no purpose goes; list each removal in the PR.
3. **Fill the matrix** for each object, one cell per action: ✓ works, ✗ missing, or `n/a (D##)`
   when a decision in `docs/DECISIONS.md` or `docs/SPEC.md` rules it out. Nothing else counts as n/a.

   | Object | Create | Open | Rename | Edit | Move / re-file | Reorder | Delete / archive + Undo | Right-click | Drag | ⌘K | Keyboard |
   |---|---|---|---|---|---|---|---|---|---|---|---|

4. **Run the Conventions table** (below) for every kind of surface you touched: mark each row ✓, ✗
   or `n/a (D##)`. The object grid asks what he can do to a thing; this asks whether the surface
   behaves like the same kind of surface in the app he already uses.
5. **Do each ✓ for real** in the mocked app (`apps/desktop/scripts/mock/`, Playwright) with
   real-length and junk data: click it, right-click it, drag it, press the keys, undo it.
6. **Break it** on every surface you touched and fix what you find (detail below).
7. **Fix every ✗ that is in scope.** For the rest, add a row to the PR's "Interaction gaps" list with
   why it was left (another thread owns it, needs a decision, needs a core command).
8. Put the matrix and the Conventions rows for the objects you touched, and what you broke, in the PR description.

## Conventions by surface

Naming the app you copy is not enough: list what that app does with keys, clicks and modifiers on
this kind of surface, and match it. These are the ones already learned the hard way. **When Tyler
has to ask for something obvious, add a row here in the same PR.**

**"Any list" means every list of rows: All sources, a skill page and the Feed.** Home's sources (today's reading and Jump back in) and the covers on a skill's overview keep a row's menu, keys, ⌘C and drag, and none of the picks.
A rule added for one of them is built for all three in the same PR, or the PR says why one is left out
(sweep 1 of 2026-11-12 found type-select, ⇧↑↓, the row ⌘ keys and a click on empty space built for the
lists only).

| Surface | Convention | Copied from |
|---|---|---|
| Any list | A slow first read shows what is loading until rows, an empty state or an error arrives. Search cannot report no matches before the list arrives. | Mail, Ore Feed |
| Any list | ⇧-click and ⇧↑↓ extend a selection from its anchor, ⌘-click toggles, ⌘A selects all, Esc clears; ⋯ and right-click act on the whole selection with one Undo (not ⌘K, D178) | Linear, Finder |
| Any list | Dragging a selection files every item in it | Finder, Things |
| Any list | A drag let go outside the list (the page beside the sidebar) moves nothing: its collision detection goes through `dropWithin` (`drag.ts`), never a bare `closestCenter` that finds the nearest row wherever the pointer is (`test/drop-outside.test.ts`) | Finder, Linear |
| Any list | Typing a title's first letters selects its row (letters within a second make one prefix; the same letter again steps to the next row starting with it; no match leaves the selection). So a plain letter never acts on a row: list actions take ⌘ (Rename ⌥⌘R, Pin ⌥⌘P, Archive ⇧⌘A, Open original ⇧⌘O, D232) | Finder, ChatGPT |
| Any list | ⌘-click adds a row to the pick, ⇧-click picks a run, Esc clears; the menu on a picked row acts on the whole pick; a row (or the pick) drags onto a sidebar skill to file it (D234) | Finder, Linear |
| Any list | A drag from blank space (the list's padding, below the last row, the column beside it) draws the box and selects the rows it crosses, live; ⇧ adds, ⌘ toggles, Esc puts the selection back; a click there with no drag clears it. Never from a row, a control or a scrollbar (D194, `marquee.ts`; the note editor's D188) | Finder |
| Any list | ⌘C on a selected row copies it as Markdown with its link: All sources, a skill page, Home's focused reading, the Feed's post | Notion, Linear |
| Any list | A row archived or deleted hands focus to the one after it (else the one before, else the list), and a pick from a row's menu (Rename…, Edit…) leaves focus on that row once its field or dialog closes (`keepFocusNear`, `focus-near.ts`); focus never falls to <body>, which the e2e hygiene guard (`e2e/harness.ts` HYGIENE) fails | Finder |
| Any list or row with actions | One control per row for a screen reader: the title (or the list's own focus) opens it, the row's ⋯ and chips sit beside it, never inside a `button` or `option`; a list whose rows hold controls is a `grid` of `row`s (ARIA's layout grid). A click anywhere on the row still opens it. axe's `nested-interactive` runs in the e2e a11y journey | Linear, WAI-ARIA APG |
| Sidebar | One Tab stop: the item last focused (or the view shown) keeps it; ↑↓ Home End move between items, → reaches the row’s ⋯ and + (on a closed collection it opens it), ← comes back (on an open collection closes it, on a skill goes up to its collection), Tab goes on to the content. The places are a row of tiles: ← → move along it, ↑ ↓ leave it | VS Code’s tree, Finder’s sidebar |
| Sidebar | Its right edge drags to resize between a min (180) and a max (360, or 40% of a narrow window), as the source note and tutor dividers do: double-click resets it to 216, Esc mid-drag puts it back, the width is remembered and kept through hiding and showing it; no keyboard resize, as none of the panels has one (⌘\ hides it) | Finder, Linear, Notion |
| Any list of sources | Each row starts with the source's thumbnail (`<Thumb>`), or its kind icon, wherever it is listed: All sources, skill page, ⌘K | Raindrop, Readwise Reader |
| Any list of sources | A source's skill chips open its skill picker on click, wherever the row is listed (All sources, skill page); the row itself still opens on click | Linear labels, Notion multi-select |
| Popover, menu or picker | Closes on the first click anywhere outside it, on blank space or on another control, even right after a press inside it (WebKit moves no focus on a click, so only the press can close it); Esc closes it and focus goes back to its trigger (or, off a bar whose buttons never take focus, to where it was: the note's format bar puts it back on the words); a pick sends it where the pick goes; a press outside leaves it where it landed, never pulled back. `test/menu-focus.test.ts` lists every `onCloseAutoFocus` with where focus goes. A control never stops a press to keep its row still: it says `data-no-drag` (`src/drag.ts`). Journey: "a popover closes on any click outside it" | Linear, Notion |
| Modal dialog or sheet | Tab and ⇧Tab stay inside it (`<Trap>`), Esc closes it from wherever focus is and focus goes back to the control that opened it (`useFocusWhileMounted`, which reads it before the dialog's field takes focus), or, when that is gone or there was none (Review started from What to review or by ⌘R), to the screen's own place (its `fallback`: Home's Start review, the list, the reader's text); the tutor's goes back to its mole button. Nothing behind it takes a key. every e2e journey fails on an `aria-modal` dialog that opens outside one | macOS sheets, Radix Dialog |
| Modal dialog or sheet | A click on its backdrop closes it, but a field that saves on a click away saves first, as a click anywhere else would (D211), and one that fails validation keeps the sheet open, saying why: such a sheet's backdrop goes through `onBackdrop` (`Trap.tsx`); every backdrop that still closes bare is listed with why in `test/backdrops.test.ts`. A sheet's foot that names its ↵ action (↵ Add, ↵ Follow) is a button that does the same thing, so a pointer finishes it too (journeys "… sweep 5") | Finder, macOS sheets |
| Title edited in place | One field everywhere (`TitleField.tsx`): Enter or a click away saves (Finder, Notion, Linear; leaving the app doesn't count), Esc keeps the old one (D211), and a save that fails leaves what he typed in the field to try again; after Enter or Esc focus is on the renamed thing (its row, tile, collection or name; the reader's title, which is no control, gives it to the text), a click away leaves it where it landed. Any field that closes in place (a new question, an answer piece, Try it) does the same: back to what opened it, or to what replaced it | Finder, Notion |
| Whole app | An Undo or Redo returns its write's promise (the `Notify` type refuses one that doesn't), so a failed one says why and stays on the history; a screen that keeps its own copy of the data reads it again when a step made before it opened lands (`useLibraryChanges`) | Every Mac app |
| Note editor clipboard | Whatever the note holds survives ⌘C then ⌘V and a paste of its own Markdown, through both the HTML and the plain-text flavors: an `ore:` link keeps its destination (Milkdown empties an unknown scheme in the DOM, so a mark that needs one carries it in a `data-` attribute and parses it back). Plain text from a spreadsheet (tab-separated rows) pastes as a table; other tab-indented plain text pastes as a code block, so the file keeps plain tabs any Markdown editor reads; Markdown with tabs (an Obsidian list, a fence) pastes as Markdown; in a table cell it stays on the cell's line. Add each new mark or node to the copy cases in `test/notion-parity.test.ts` ("paste") | Notion, Google Docs |
| Anything that names another object | A list that shows another skill's or source's name (Linked from, chips) reads again when that object is renamed, deleted or put back (`useLibraryChanges`; the write wakes open screens in `ore.ts`), and leaves out what can no longer be opened | Notion backlinks, Obsidian |
| Video or recording player | Its file or embed shows a loading line once a wait is long enough to see, and after 15 s says it hasn't come with a next step (Try again, Open on YouTube); one player per source saves the position, never an idle one beside it | Apple Podcasts, YouTube |
| Note autosave | Leaving a source or skill, closing its note pane, or reopening it while a save waits keeps the last words. Preview cleanup waits for the note; a failed save keeps its source and draft for retry. A note that keeps a Feed post updates the reader and lists at once | Notion, Apple Notes |
| Settings | Rapid choices write in order, including after closing and reopening the panel. An older failure never replaces the latest choice; the shown value and saved value agree once writes finish | macOS Settings |
| Undo while saving | A rename joins history when the save starts; Undo waits for it and takes that rename back, never the preceding action. Redo also waits its turn | Finder, Notion |
| Shortcut recorder | A click focuses the recorder explicitly, including in WebKit; the next key combination is captured and Esc cancels recording without closing Settings | Raycast |
| Whole app | Something that finishes loading never opens over the screen he has moved to since (a slow feed post, Read now): compare `viewRef.current` before and after the wait | Safari, Mail |
| Any field that saves | Read-only while its save is in flight, so nothing typed behind a save is lost when the screen moves on | Notion, Linear |
| Menu at the caret or pointer | A menu or popup opened at the caret or pointer stays inside the window: under the line when it fits, above it when it doesn't, and with no room for the whole list on either side its height is capped and the list scrolls, the highlighted row kept in view; never past the right edge; again as typing narrows it, on scroll and on resize. A hand-placed one uses `menuPlace` (`popup-place.ts`), a Radix one `collisionPadding`; the e2e hygiene guard (`e2e/harness.ts` HYGIENE) fails any journey that leaves a floating menu, listbox, dialog or popover out of the window | Notion |
| Back and Forward | A place that no longer exists (a deleted source, a dropped feed preview) leaves the history, so an arrow with nowhere to go is dim, never lit and dead. Back puts a screen where it was scrolled and focus on the row he opened by the keyboard (All sources, a skill page, Home's rows and tiles) | Safari, Finder |
| Find on a page | Searches every word of his on the page, including ones that sit in a button (`data-find`) | Safari |
| Set of pills or tags | Clicking the set opens a multi-select: search, toggle with a click or Enter, create a new one from the query | Notion |
| Command palette | ⌘1–⌘9 run the visible rows; recent items first with an empty query; actions on the open object, never the selected row (D178); Esc clears the query first, then goes back a page, then closes | Raycast |
| Reading page | ⌘F finds in the page with a match count, ⌘G/⇧⌘G or Enter/⇧Enter step, Esc closes and keeps the place, with focus back in the text (on a skill page, its sources list) | Safari, Books |
| Reading page | A drag begun in the text and let go anywhere (the margin beside the page, the panel next to it) highlights what it selected, as a release over the text does (journey "… let go in the margin") | Books, Readwise Reader |
| Reading page | ⌘+ ⌘− change text size (⌘0 is Go to Home here, so Default size is in Settings and ⌘K); width, size and a light page in Settings › Reading and ⌘K, not a popover (PR #52); the paragraph in view stays in view | Books, Readwise Reader |
| Reading page | Highlight without the mouse: ↑↓ move a focus that appears only once the keyboard moves, ⇧↑↓ widen it, H highlights it, 1–3 pick the type, Esc clears; arrows stay with menus, lists and fields | Readwise Reader |
| Reading page | An open highlight's edges can be dragged (handles in its colour, snapping to words, Esc puts it back, ⌘Z undoes); selecting past a highlight's edge grows it instead of stacking a second (D117) | Kindle, Books (iPhone), Readwise Reader |
| Reading page | Look Up on a selected word (force-click, ⌃⌘D, right-click) | Books, Kindle |
| Reading page | Read aloud, the page following the spoken sentence | Readwise Reader, Books |
| Reading page | Reopens at the place he left | Kindle, Books |
| Link in text | Hover shows a peek of the target; one click opens it | Notion, Arc |
| Link in text | A link into the page already open still goes: a second citation into the open source scrolls to its own passage and marks it | Safari, Notion |
| Text field or editor | Keeps its own ⌘Z, ⌘A, ⌘C; app shortcuts never steal them | Every Mac app |
| Text field or editor | Spell check and autocorrect on wherever he writes words (notes, highlight notes, answers, titles, names, diagram labels); `spellCheck={false}` only on search, links and shortcut keys. The app turns WebKit spell checking on at launch (`spelling_on` in `main.rs`); autocorrect follows the Mac's Keyboard setting | TextEdit, Notes |
| Text field or editor | Typed triggers: `[]` + space makes a to-do, `/` blocks, `[[` links, `@` dates (no `:` emoji menu, D157). A menu that opens under a resting pointer keeps its first row selected; only a real mouse move selects another | Notion, Raycast |
| Note editor | Blocks as in Notion: Esc selects the line's block, ↑ ↓ move the selection, ⇧↑ ⇧↓ and ⇧-click take in more, ⌘A twice takes every block, Enter types again, a second Esc lets go; Backspace, cut, copy, ⌘D, ⌘⇧↑ ↓, the ⋮⋮ drag and its menu act on all selected blocks, and ⌘Z brings them back selected. Tables: Tab moves cell to cell and adds a row from the last one, the grip on a row's left edge and a column's top edge opens insert, move and delete, the + under and right of it adds a row or a column. Editing as in Notion (the full list and its tests: `docs/reviews/2026-11-06-notion-parity.md`): Markdown shortcuts at a line's start work in a list item too and turn it, Backspace at a block's start makes it text, Enter after a to-do starts an unticked one, Tab never leaves the note, ⌘⌥0–8 turn the block, pasted Markdown comes in as blocks. A click anywhere on the note's empty space puts the caret at its end (`clickBelow`) | Notion |
| Note editor | A drag selects blocks as in Notion: from the gutter or any empty space beside the note it draws a box and takes every block it passes; from inside text it selects words until it reaches another block, then whole blocks. A diagram or image is always a block of its own: words typed beside one go on a line above or below it (D188) | Notion |
| Whole app | A crash never leaves a blank window: each screen sits in its own `Boundary` (Go home), and the whole app in a last one (`main.tsx`: Reload; the phone: Back to Today), so a sheet, the sidebar or a phone screen that breaks still says what broke with a way back | Every Mac app's crash sheet |
| Toast, pick bar | Never over a field he is typing in: with the tutor open they stand in the room left of it (journey "a toast stands left of the open tutor") | Notion, Linear |
| Whole app | ⌘Z and ⇧⌘Z step back and forward through more than one action, each named in a toast | Every Mac app |
| Whole app | Every command is in the menu bar with its shortcut, generated from the keymap; Help ▸ Search finds it | Apple's apps, Things |
| Whole app | ⌘[ ⌘] go back and forward; ⌘, opens Settings; ⌘/ lists shortcuts | Safari, Linear |
| Shortcut editor | Search by name, or switch the field to keys and press a combo to find what uses it; click a shortcut and press new keys; a combo in use asks to Replace (the other is left Not assigned); ↺ resets one, × removes one, Reset all; every one but a plain rebind has Undo; the ⌘/ sheet and Settings are the same editor | ChatGPT, VS Code |
| Window | Reopens at the size and place he left it, on a screen that still exists | Every Mac app |
| Window | Two windows on one file never lose each other's work: a save keeps what another window saved since this one read it (a chat's turns merge by id) | Notes, Notion |
| Whole app | Right-click never shows the webview's page menu (Reload, AutoFill, Camera). Only fields, the note editor, selected text and the reader's text keep the Mac's own menu (Copy, Paste, Look Up); a field inside a row gets the text menu, not the row's (`native-menu.ts`, `WithMenu`) | Finder, Linear |
| Hover-only controls | A ⋯ or + that shows only on hover gives focus to its row when its menu or field closes, since it can't hold focus itself (`hoverOnly` on `MoreButton`). Hiding the sidebar with focus in it (⇧⌘S) puts focus on the view's list, else the text or the page's first control (Tyler, 2026-11-08) | Finder, Linear |
| Review | An exercise can be put off without a rating, Later (⌘L, the clock in its toolbar, Review ▸ Later): it goes to the end of the session and nothing is recorded; when every exercise left has been put off the session ends and they stay due; ⌘Z brings it back as it was (D192) | Anki's Bury, adapted to a session |
| Right-click by surface | Row, card, title or header: the same actions as its ⋯. Sidebar space and Home/All sources rows: New skill, New collection. A list's space and its card (Sources, Questions): that list's create action (Add source, Add a question). Home, Review, Settings, the reader's side panel outside rows: nothing. A new surface picks one of these and adds its row here | Finder, Notion |
| Canvas tools (diagram) | A drawn shape, arrow, line or text goes back to Select with it selected, its handles showing, so the next click or key acts on it (a tool's key picks that tool; Enter or a double-click labels a shape, never typing straight into it, Tyler 2026-12-12); the pen keeps its tool. Its style panel shows while it is selected. The lock (Q, remembered) keeps any tool for the next shape. Each tool shows its key against its icon (Tyler, 2026-11-11, reversing 2026-11-10) | Excalidraw, tldraw |
| Canvas angles and menus (diagram) | A line, arrow or rotation within 4° of a multiple of 45° lands on it, with a dashed guide through it while the drag lasts; ⌘ turns it off, ⇧ steps by 15°. The right-click menu has Cut, Copy and Paste (Paste on empty canvas too). (Tyler, 2026-11-11) | Excalidraw, Figma |
| Canvas nodes (diagram) | One selected box, ellipse or diamond shows a + on each side no link uses; a click makes a linked node that way with its label open (⌘+arrow from the keyboard). An elbow arrow shows its ends and one handle on its middle segment, which stays where it is dragged. Text and a box's label align left, centre or right, and a box's label can sit at its top (Tyler, 2026-11-11) | FigJam, tldraw, Excalidraw |
| AI chat (tutor) | It takes the open page as context, a source or a skill with sources, shown as a chip he can remove (×, "Leave this … out"); what he took out stays out for that page while the chat is open, and another page brings its own. A skill's chip has its icon and stands in for an @ of the same skill; Quiz me and ⌘K's ask take it (journey "tutor skill page") | Notion AI |
| AI chat (tutor) | While a reply is written the send button is Stop (⌘. too): the words so far stay as the reply, none leaves "Stopped" with Try again, and a late answer is ignored. Every reply has Copy. The field stays typable while it writes | ChatGPT, Claude, Notion AI |
| AI chat (tutor) | A file gets into a message three ways: the paperclip, pasting a copied picture, pasting files copied in Finder. Each shows as a chip with × before sending and over the message after; one it can't read is refused with what to do instead | ChatGPT, Claude |
| AI chat (tutor, Ask) | Its chats menu: Esc closes it and focus goes back to the title that opened it, a picked chat puts focus in the field, a click outside goes where it lands. Send shows "Send ↵" on hover, as Stop shows ⌘. (journey "tutor chats menu") | ChatGPT, Claude |
| Tutor tell apart | With both case answers filled and the chat draft empty, Send submits the two answers. Enter in A moves to B, and Enter in B submits both. | Ore (D163), ChatGPT's visible Send |
| AI chat (tutor, Ask) | A sent message is never in the next draft's undo history: ⌘Z and ⇧⌘Z in the field only step through what he typed since. A `Grow` the app empties (a send, a save) starts over as a new field, focus kept, while one he empties himself stays, since WebKit keeps a cleared field's typing and redoes it into the new draft (WebKit journeys "… in WebKit") | ChatGPT, Claude |
| AI chat (tutor, Ask) | A reply draws what ChatGPT and Claude draw: Markdown, code, tables and formulas (`$$x$$`, and an AI's `$x$`, `\(x\)`, `\[x\]`), a price's `$` staying a dollar. Try another reply asks the same message with all it first went with (its source, the section on screen, its @s and files) | ChatGPT, Claude |
| Icon-only and dismiss buttons | Every icon-only one shows what it does on hover through `<Hint>`, with its key when it has one; a Cancel, Close, Done or Back that Esc runs shows Esc, in its label or its hint (and no Esc while Esc waits). One that can't (phone only, the video itself, Esc doesn't run it) is listed in `test/hints.test.ts` with why; it checks only a literal `<button>` with that exact label and a `<Hint>` wrapping it | Linear, ChatGPT, macOS sheets |
| Video and audio player | Space or K plays and pauses, ← or J back 15 s, → or L on 30 s, `[` `]` speed; never while typing, and a seek turns following back on. L is Listen on a source with no sound of its own (D195) | YouTube |

## Detail behind each rule

**Lifecycle.** If he can make it, he can rename it, move it, and get rid of it (Notion, Linear,
Finder). An object with a create action and no delete or rename is a bug. Library rule: core never
deletes item folders (SPEC "References stay valid"), so "delete" for a source means archive or a
`deleted` status the UI hides, never `rm`.

**Three ways in.** Every action on an object is reachable from (a) a visible control (a hover-revealed
⋯ on the row, Linear-style; its own button only for an action used often), (b) the right-click menu, which lists the same actions as ⋯
in the same order with destructive ones last and red, and (c) ⌘K when the object is open (D178: never for a row that is only selected).
Frequent actions get a shortcut shown through `<Hint keys=…>`. Use Radix `ContextMenu` and
`DropdownMenu` (Linear and Raycast's menu behavior: arrows, type-ahead, Esc), never a hand-rolled menu.

**Create.** The + sits where the object will live (sidebar header, list top) and in ⌘K. The new object
appears in place, selected, with its name field focused (Notion's new page, Finder's new folder).
Enter or a click away commits (an empty name drops it), Esc drops it (D211).

**Rename.** Inline on the title where the object is shown (Notion page title, Finder's Rename…), plus
"Rename…" in its menus. Enter saves, Esc restores the old name, an empty name is refused. Links
store IDs, so a rename never breaks them (D39).

**Delete and undo.** No "Are you sure?" dialog. Act at once, then show a toast "Deleted X · Undo"
for about 6 seconds. The step joins the app history: ⌘Z undoes it (and the ones before it) after the
toast is gone, ⇧⌘Z redoes it, so pass `notify` both the inverse and the step itself (Gmail, Linear, Things). Ask first only
when undo is impossible. Ratings, retiring a card, removing a highlight, moving a source: all undoable.
Every change that isn't destructive joins the same history with no toast, `notify(msg, "quiet", undo, redo)`:
making a highlight, switching its type, renaming, pinning, reordering, editing a card. Check: do the
change, click away, press ⌘Z; if nothing comes back, it's a bug (Tyler, 2026-11-03: five highlights, no undo).

**Drag and drop.** Wherever he would try it: reorder anything whose order is his (skills, collections),
drop an object onto a group to file it (a skill onto a section, a source onto a skill), drop files to
add. The drop target lights up, the rest dims, Esc cancels, and every drag has a menu equivalent
("Move to…") for the keyboard. Use `@dnd-kit` or the HTML drag events; never a hand-rolled pointer loop.

**Selection and keyboard.** Nothing is highlighted until the keyboard moves (Linear). One click opens;
arrows move; Enter opens; Esc closes the topmost layer only and puts focus back where it was; Tab
reaches every control with a visible focus ring. Type-to-filter in any list over ~15 rows.

**Feedback.** Every click changes something on screen within 100 ms (Doherty threshold): update
optimistically, roll back with an error toast on failure. Every AI or network wait shows
`<Working label=…>` at once, in the spot its result will fill (Claude's and ChatGPT's status line): the
pixel spinner plus what it is doing, and with `slow=` how long it takes once it passes 5 s. A greyed
button, a still "Checking…" line or a blank gap is not feedback. Slow the mock with `ORE_MOCK_DELAY=8000`
and look at every wait you touched; `apps/desktop/test/waits.test.ts` must list each new slow call. Every
list has an empty state that carries its create action. Every error says what to do next and offers
Try again when it can.

**Every state.** Walk the core flow and ask three things at each step: does he know what just
happened, can he take it back, does he know what to do next. Design failure states as carefully as
success: a failure handled well can leave him happier than no failure at all (the service recovery
paradox). Give him something instead of nothing: keep what he typed, name the next step, offer the
way out that doesn't need the broken part (grade it yourself when AI grading fails).

**Break it.** Before calling a change done, break what you touched on purpose and look at each result:
- AI: the vendor CLI missing (`PATH` without `claude`), signed out, or replying junk (the fake
  `claude` in `packages/core/test/ai.test.ts`). Background enrich failing must show its reason in the
  reader at once (`enrich_error` from `ore show`/`ls`), not after a timeout.
- Network: offline in the middle of an add; a link that 403s or has no article text; a video with no captions.
- Files: a scanned PDF, an empty file, an unsupported type.
- Data: an empty library, the daily new-card limit reached, junk and very long titles (`/break-ui`).
- Partial success: a pasted list where one entry fails keeps only the failed ones, so a retry never adds the rest twice.

**Memory.** Scroll position, the open tab, collapsed groups and the last selection survive leaving
and coming back, and relaunch (`load`/`save` in `util.ts`).

**Consistency.** The same object behaves the same everywhere it appears (Jakob's law): a source row on
a skill page, in All sources and in search all open, right-click and drag the same way.

## Sources

- Tim Gabe, "The Psychology of Premium Apps" (2026): premium is evidence the product was thought
  through, in every state, across screens, and in its worst moments; AI-built screens skip status,
  undo and error recovery ("design theater").
- Vercel Web Interface Guidelines (vercel-labs/web-interface-guidelines): keyboard everywhere,
  manage focus, confirm destructive or offer Undo, optimistic updates, gestures have alternatives,
  no dead ends, all states designed.
- Apple Human Interface Guidelines: Undo and redo, Context menus, Drag and drop, Menus (destructive
  last), Keyboards.
- Laws of UX: Jakob's law, Doherty threshold, Fitts's law, Hick's law.
- Impeccable (`.claude/skills/impeccable`): visual critique and polish; run it alongside this, not instead.
