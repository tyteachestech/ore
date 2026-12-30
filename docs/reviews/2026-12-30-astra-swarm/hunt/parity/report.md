# iPhone against the Mac · December 30, 2026

## Coverage

At `653fec9c3` I compared both shells, the phone screens and conditional branches in shared screens, starting with the last eight days and tracing [each app change since December 16](changes.md). I checked actions, menus, wording, waiting, empty, failure and recovery paths across Today, Sources, Archive, courses, Add, Feed, Search, Settings, Skills, Reading, Questions, Tries, progress, Review, editing exercises, Reader, notes, media and diagrams. Six independent readers worked in pairs. Birch and Larch covered lists, navigation and capture, Cedar and Maple covered learning, Aspen and Pine covered reading and editing. I checked the code paths and ran the [failing probes](checks.md) serially. These use in-memory indexes, sessions, editors, isolated components or source-extracted handlers with controlled inputs. Shell routing and DOM ancestry checks are identified below. No browser, app, server, full suite, live library, network import, physical keyboard, native gestures, screen reader or pixel checks. I excluded intentional device differences listed under **What held**. No fixes or layout pitches.

## Findings

All are **iPhone** findings against the Mac. **Ship** means a small fix with a regression test, pending the swarm’s independent check. I found 25 S2 and 10 S3 gaps. No S1 was demonstrated. Both reviewers independently identified 18 findings in full. One had partial overlap [PARITY-14]. Sixteen came from a single reviewer. Counts describe controlled cases in the final verification pass. Device incidence is unknown. Run from the repo root using `bun codex-out/parity/<probe>`. The [transcript](checks.md) gives the full commands, scratch environment and results. Paths without a package prefix are relative to `apps/desktop/src/`. Each heading credits both readers who found it independently or names the single reader. Where the pairs overlapped, the credit names both pairs.

### [PARITY-01] Archive includes sources that disappeared from the list
**S2 · iPhone · Ship · Birch + Larch**

- `birch-hidden-picks.ts` and `larch-picks.ts` reproduced 3/3 cases. Select A and B in No skill and file them under a skill. Only C remains. Select C and archive. The phone sends A, B and C to Archive, the Mac sends C. With no rows left, both No skill and filtered Sources still offer “Archive 2” on the phone. These are the actual selection and archive arguments in memory.
- The Mac intersects picks with rows in view and clears filing picks in `App.tsx:1437–1441,1743–1761`. The phone keeps picks across filing, then calculates the action from the entire library in `phone/PhoneApp.tsx:1117–1140,1278,1673`. The hidden-pick bug [F209] returns through filing.
- Restrict picks and bulk targets to the current list and filters. Preserve picks that stay visible [F1141] and restore the old selection if filing fails.

### [PARITY-02] Open in source ends Review and loses Later
**S2 · iPhone · Ship · Cedar + Maple**

- `review.ts source` reproduced 1/1. Put A Later, check B, open its passage, then go Back. The Mac returns to B with A still deferred. The phone ends the run, discards the Later undo step and closes the Reader on Back. The probe uses the real session and both shells’ handlers. No saved rating was lost.
- `Review.tsx:1286–1291` promises a return. The Mac pauses the mounted session in `App.tsx:2599–2605,2455–2457,944–950`. The phone calls `endReview` in `phone/PhoneApp.tsx:1194–1215` and only closes the source at `:1029–1038`. Unmount cleanup reaches `review-session.ts:335–352`.
- Pause the same Review under the Reader and resume it on Back, keeping the queue, answer and Later history [D192.3, D235.5].

### [PARITY-03] A skill created in Search skips Undo and can close immediately
**S2 · iPhone · Ship · Birch + Larch**

- `birch-created-skill.ts` and `larch-palette.ts` reproduced the history gap 2/2 and dismissal with a delayed refresh 1/1. In Search create a collection and its first skill. In the Atlas collection, the Mac opens Mapping and puts “Created skill Mapping” above the earlier edit. The phone leaves the earlier edit next to undo. With the old skill list still loaded, the new page also closes. The skill was saved.
- `Palette.tsx:434–441,519–520,559–560` reports the new skill. The Mac uses `skillMade` via `App.tsx:2666–2670,1806–1807` and `Skills.tsx:507–519`. The phone requests a refresh and opens an ID missing from the old list, which triggers its missing-skill guard in `phone/PhoneApp.tsx:1668,1279–1283`. The skipped step [F160] returns via Search.
- Reuse the Skills tab’s immediate insertion and creation history at `phone/PhoneApp.tsx:1453–1469` before opening the skill.

### [PARITY-04] Outdent turns a top-level checklist item into plain text
**S2 · iPhone · Ship · Pine only**

- `pine-notes.ts` reproduced 3/3 top-level cases in the editor. On a bullet, a numbered item or `- [x] Keep`, Mac Shift-Tab keeps the item intact. The phone toolbar returns just `Keep`, losing the check state too. A nested item moves up one level on both.
- `editor/notion.ts:351–361,379` guards the depth for the keyboard [F2272, #893]. The toolbar in `editor/KeyboardBar.tsx:22,117,156–171` calls the unguarded lift in `editor/kbbar.ts:14–19,38`. Reuse the same depth check for enabling and invoking Outdent.

### [PARITY-05] Edit exercises removes a draft without the promised confirmation
**S2 · iPhone · Ship · Maple only**

- `maple-delete-draft.ts` reproduced 1/1 draft. Choose the row action in Edit exercises. “Retire exercise” executes immediately. For the same draft, phone Review offers “Delete exercise” and asks before the write. The active-exercise control retires normally.
- Both platforms list drafts and use a generic retire action in `Exercises.tsx:39,67–74,95–98`. The Mac has a visible Undo, the phone suppresses it in `Toast.tsx:124–136` and requires confirmation for draft deletion [D398]. Use the draft branch from `Review.tsx:1045–1047` with `askFirst`, preserving the existing write and undo.

### [PARITY-06] Remove deletes a handwritten plan on the first tap
**S2 · iPhone · Ship · Cedar + Maple**

- `maple-remove.ts` and `cedar-skill.ts remove` reproduced 2/2 menu paths, also 1/1 in the isolated Tries view. For a plan typed without a source passage, Remove from a held row or its actions invokes removal immediately. The comparable phone question asks first.
- Both menus in `skill/TriesView.tsx:44,58,140,152` call `Forge.tsx:318–320` and `ore.ts:187–195`. The Mac shows Undo. The phone relies on gestures [D398], as implemented in `Toast.tsx:124–136`. Apply the confirmation from `Menu.tsx:336,419–426` to standalone plans in both paths, following `skill/QuestionsView.tsx:102`. Undo still exists.

### [PARITY-07] Reading search misses the text, highlights and notes of a skill’s sources
**S2 · iPhone · Ship · Birch + Larch**

- `larch-hits.ts` reproduced 3/3 queries. Search Reading in Botany for “mistletoe” in the body, “thrush” in a highlight or “parasites” in the source note. Both indexes find Field guide each time. The Mac lists it. The phone returns no rows and says no sources match.
- `App.tsx:1352,1379–1403,2203,2251` combines ranked metadata with scoped `--sources --within` hits. `phone/PhoneApp.tsx:1587–1599` only ranks metadata. Reuse the scoped lookup, snippet and passage landing [D203.3]. Wait for a successful read before showing the empty result.

### [PARITY-08] One heavily marked book pushes other sources out of Search
**S2 · iPhone · Ship · Birch + Larch**

- `search.ts limit`, `larch-hits.ts` and `birch-search-index.ts` reproduced 3/3 index fixtures. With a matching body and 499 matching passages in A, a real note match in B vanishes. In the larger fixture the Mac reports A × 501 and Z × 1. The phone reports only A × 500, even when Z is newer. This is the failure addressed on Mac [F1294, #955].
- `Palette.tsx:368,473–489` gives iPhone 500 raw hits before recency ordering and grouping. Mac groups before limiting in `packages/core/src/db.ts:361–396`. Count and group per source before limiting on the FTS4 path, retaining the phone’s last-touched order [D145.2] and access to individual matches.

### [PARITY-09] Search finds internal labels that the learner never wrote
**S2 · iPhone · Ship · Birch only**

- `search.ts labels` and `birch-search-index.ts` reproduced 3/3 label queries. Searching “card” adds Handbook with the snippet “Test yourself tomorrow.” Only another source’s note contains that word, and only that note appears on Mac. “keep” and “notes” likewise produce unrelated hits. A real word matches on both.
- `packages/core/src/db.ts:563,568` builds index titles for marks and notes. The own-text check at `:361–373` runs for the Mac’s folded or single-source query. `Palette.tsx:473–489` bypasses it on phone. Apply that check on the FTS4 path too, adapting the column restriction and second match in `phone/sqlite.ts:53–70`. Verify real passage matches still survive.

### [PARITY-10] A source-note match opens with Next and Close out of reach
**S2 · iPhone · Ship · Aspen + Pine**

- `aspen-note-find.ts` and `pine-find.ts` reproduced 2/2 structural probes. Choose a source-note hit for a word occurring twice. Both paths open the note and start note-only Find. The Mac keeps its controls active. On iPhone Previous, Next and Close sit in the inert, translated source pane. Returning to Source leaves a note-only Find without a visible note.
- `Palette.tsx:352–353,469`, `App.tsx:2446–2453` and `phone/PhoneApp.tsx:950,1237–1239,1662` deliver the landing. `Reader.tsx:1647–1652,4634–4636,4712–4732`, `Find.tsx:293–338` and `styles.css:3556–3559` determine which pane owns the controls. Mount note Find in the active phone note pane and clear it on leaving the note. The Collected exception [D219.2] is separate.

### [PARITY-11] A skill-note match opens the skill and forgets the words
**S2 · iPhone · Ship · Cedar + Maple, Birch + Larch, also Pine**

- `maple-skill-note.ts` reproduced 1/1. Search “pressure” and choose Physics’s note. Both handlers open Physics, only the Mac forwards “pressure” and starts Find. The phone leaves the learner to locate the sentence.
- `Palette.tsx:341–343,469` passes both arguments. `App.tsx:2647–2650,2518–2519` sends them to `skill/SkillDesk.tsx:215–223`. `phone/PhoneApp.tsx:1661,1560–1582` drops the query. `SkillPage.tsx:156,237` also looks for a nested `.skill-note` inside the section that already owns that class at `:286`.
- Forward the query with its skill ID, use the note element directly as both Find roots and clear the request on success.

### [PARITY-12] Start review in Search skips the skill choice
**S2 · iPhone · Ship · Maple only**

- `maple-search-review.ts` reproduced 1/1 with two skills due and today’s counts available. The Mac asks “What to review”. The phone starts all skills with no chance to use the day’s earlier selection. Both start immediately with one due skill.
- `App.tsx:1885,906–918` uses the choice rules in `ReviewPick.tsx:54–70,88–91`. `phone/PhoneApp.tsx:1646` hardcodes a null pick. Share Today’s existing picker path in `Home.tsx:216,537–543` with this command [D80, D145.2].

### [PARITY-13] Opening today’s plan can leave the skill note with no way to retry
**S2 · iPhone · Ship · Cedar + Maple**

- `maple-plan-load.ts` diverged in 2/2 states, pending and rejected. Open a named Try on Today. The Mac stays in Tries. The phone renders the note with the sheet controls blocked. Both open Tries once ready. `cedar-skill.ts try` confirmed the failure in the component, with “Your tries didn’t load” but no retry.
- `Home.tsx:752–755` supplies the plan. `phone/PhoneApp.tsx:1387–1392,1584` already marks the page covered, while `SkillPage.tsx:124,147,223–229` requires a non-null list that `Forge.tsx:208,225–231` leaves null on failure. Mac `skill/SkillDesk.tsx:61,373` mounts `skill/TriesView.tsx:52,68` immediately.
- Route on the requested subpage. Let the shared Tries view show its pending and retry states in `Forge.tsx:338–353`, then resolve the requested plan.

### [PARITY-14] Reading covers Edit exercises and the controls for selected sources
**S2 · iPhone · Ship · Larch only for blocked controls, Birch + Larch for missing Select**

- `larch-reading.ts` reproduced 3/3 structural cases. In a skill’s Reading sheet, hold an Up next source and choose Edit exercises. The correct source ID reaches the editor, but its parent is inert. Select on a Done or searched row puts the action bar in that same inert parent. Up next itself omits Select [D348, D396].
- Mac `App.tsx:1826,2690,2733` exposes the editor and selection bar. Phone `phone/PhoneApp.tsx:264,370,1182,1584,1642,1673` leaves Reading active. `SkillPage.tsx:124,324–331` keeps `phone/PhoneSheet.tsx:35–39,71` mounted, disabling the app root. Both `Exercises.tsx:109–112` and `PickBar.tsx:16–17` render inside it.
- Include the exercise editor in the states that cover Reading, as for Add. Reuse the normal row’s Select and pick handling on the shelf and render the existing pick bar in the active sheet during selection.

### [PARITY-15] Rename does nothing on an Up next source
**S2 · iPhone · Ship · Birch + Larch**

- `birch-rename.ts` and `larch-reading.ts` reproduced 2/2 checks. Hold an individual Up next source and choose Rename. No field opens. Mac rows and phone Done rows both enter editing.
- `App.tsx:1827,2053–2054,2523` binds the row editor. The default phone action in `phone/PhoneApp.tsx:1180` is empty. The regular row replaces it at `:264–271`, the shelf at `:370–377,1606` does not. Bind that action to the existing title field and `row.retitle` [D225].

### [PARITY-16] Contents jumps into a quotation instead of the chosen section
**S2 · iPhone · Ship · Cedar + Maple**

- `maple-contents.ts` reproduced 1/1 fixture rendered in the note editor. Make headings `## First`, `> ## Quoted heading`, `## **Second**`. Both have two note parts. Choose the second. Mac shows and lands on “Second”. Phone shows literal asterisks and lands on “Quoted heading”.
- `packages/core/src/note-parts.ts:57–76` excludes the quotation. Mac `skill/SkillDesk.tsx:154–173,300` matches depth and text. Phone `SkillPage.tsx:180–185,199–204,352–355` indexes all rendered headings. Use `headingsOf` and `plain` from `skill/Margin.tsx:15–25` for the phone’s tracking, jump and labels [#980].

### [PARITY-17] Explained stays one review behind on an open skill
**S2 · iPhone · Ship · Cedar only**

- `review.ts stats` reproduced 1/1 with the actual stats hook, store notifications and a simulated review reply. Change the saved count from 1 to 2 and close Review. The phone still displays 1 after one read. Applying the Mac close effect performs a second read and displays 2. The stale-skill problem [F1068] is visible again in the new progress count [#987].
- A rating invalidates reviews in `packages/cli/src/answers.ts:159` and `ore.ts:58–65`. `SkillPage.tsx:457–477` follows questions, tries and open-screen refreshes. `App.tsx:935–942` wakes those screens on exit. `phone/PhoneApp.tsx:1194–1198,1383,1553–1560` ticks Today while the skill stays mounted. Call the same wake function on actual Review exit.

### [PARITY-18] Dismissing Explained can open Reading underneath
**S2 · iPhone · Ship · Cedar + Maple**

- `cedar-shows.ts` reproduced 1/1 simulated outside tap. With Explained open, send a touch pointer down, up and click on Reading. Explained closes and Reading activates once. With Recall open, the same sequence closes it with zero activations. The next deliberate tap works. This reproduces the tap-through behavior [F2835, F3224] in the replacement control [#987].
- `Shown.tsx:23–27` uses a hint on Mac and an unguarded popover on phone. Apply the controlled dismissal from `skill/RecallMenu.tsx:46–47` and `Menu.tsx:101–114`. Restore the phone dismissal assertion removed from `apps/desktop/e2e/journeys/phone-worst.ts` in `9071656f7`, targeting the new count. Native event delivery was not measured.

### [PARITY-19] Add sends a feed address to an importer that refuses it
**S2 · iPhone · Ship · Larch only**

- `larch-rss.ts` reproduced 1/1 direct RSS fixture. Mac Add chooses Follow. Phone Search offers Follow and phone Follow sends the correct command. Ordinary phone Add queues the same address as a source. The importer rejects its RSS content type. This exercises the real dispatch and refusal branches with a supplied feed result.
- `Add.tsx:41–58,181–184,230,241–242` recognizes the exact feed URL. `phone/AddLink.tsx:140–165` only follows in explicit Follow mode. `packages/core/src/ingest/index.ts:572–574,853–878` rejects the source and `packages/core/src/inbox.ts:203–216` keeps the failed entry.
- Offer the existing Follow action for a single confirmed feed address [D107, D390]. Wire the existing callback in `phone/PhoneApp.tsx:994–999,1672–1675`. Keep ordinary articles and multi-link capture unchanged.

### [PARITY-20] Following the first publication can leave Feed looking empty
**S2 · iPhone · Ship · Birch + Larch**

- `larch-first-feed.ts` reproduced 1/1. Start with Later selected, no followed feeds and no saved posts. Follow a publication with one recent post. The Mac shows one in Recent. The phone refreshes Later and shows zero. This is the phone path of the Mac issue [F1500].
- `Feed.tsx:86–87,166` switches on the first follow. `phone/Feed.tsx:101–107,126–132,208–216`, `phone/AddLink.tsx:158` and `phone/PhoneApp.tsx:994–998` only refresh the data. On a successful first follow, return an unchanged empty Later view to Recent. Preserve the chosen view for subsequent follows.

### [PARITY-21] Settings keeps an old failure after a successful read
**S2 · iPhone · Ship · Birch + Larch**

- `larch-settings.ts` reproduced 1/1 failed read followed by success in the same panel. The phone displays “Read refused” beside the newly loaded 20-minute goal. It also lacks the Mac’s delayed loading notice and in-place retry [F1122].
- `Settings.tsx:118–133,400–405` clears stale errors, guards responses and offers retry. `phone/Settings.tsx:73–75,149–151` updates the fields alone on success when `phone/PhoneApp.tsx:684–689,1638` triggers a reload. Mirror the guarded read, delayed status and retry, clearing the prior error.

### [PARITY-22] Confirming composed text can submit or close Add
**S2 · iPhone · Ship · Larch only**

- `larch-add.ts` reproduced 3/4 simulated composition-key cases. WebKit’s final key with code 229 invokes Add on Enter and closes on Escape. Escape also closes while composition is active. Mac ignores all four. Normal Enter and Escape work on both. This tests key handling on delivery, without claiming a physical keyboard reproduction.
- The Mac protects both keys in `Add.tsx:283–304` [F694, F1340]. `phone/AddLink.tsx:244,283` checks only active composition on Enter and handles Escape unconditionally. Guard both handlers with the Mac’s composition and 229 checks, as `Trap.tsx:33` already does. The form is shared by Add and Follow.

### [PARITY-23] Holding a single archived source loses everyday actions
**S2 · iPhone · Ship · Birch + Larch**

- `larch-menus.ts` reproduced 1/1 archived web article with a skill. Mac and active iPhone rows have Review this source, Edit exercises, Rename, Skills, Importance and Open original. The archived iPhone row has Open and Restore, plus the row’s Select. Even visiting the original URL now requires opening the source first.
- `App.tsx:1823–1851,2017` retains single-source actions. `phone/PhoneApp.tsx:1174–1192,264` returns early for archived rows. Use the common actions for a single archived row, including its URL, preserving Restore and excluding pin, movement, Finder and Mac clipboard actions [D225]. Keep multi-selection’s Restore-only behavior [D84, D348]. This probe compares commands offered, without executing archived writes.

### [PARITY-24] Reader recovery messages direct the learner to unavailable commands
**S2 · iPhone · Ship · Aspen + Pine**

- `pine-reader.ts transcript` and `pine-reader.ts deck` reproduced 2/2 errors. A failed transcript recommends Reimport. An unreadable local PowerPoint deck without a URL says to open the original from ⋯. The named actions exist on the Mac and neither appears in the corresponding phone menu.
- Transcript text comes from `Reader.tsx:4901`, with Mac-only Reimport at `:4416`. A recorded failure is excluded from automatic filling in `packages/core/src/ingest/index.ts:1642–1649`. Deck text comes from `OriginalSlides.tsx:18–21,46` via `Reader.tsx:4460,5156–5158`. The original-file action at `:4407` is filtered on phone at `:5345`.
- Name the Mac and the exact recovery action for each unavailable command, following the PDF fallback in `OriginalPage.tsx:143–144` [F513, D227, D307]. Preserve usable URL actions.

### [PARITY-25] The normal phone hold misses the exercise menu
**S2 · iPhone · Ship · Maple only**

- `maple-held-exercise.ts` reproduced 1/1 simulated hold with one point of drift. The standard phone hold opens the control menu and never opens the exercise row menu. The Mac offers Retire on right-click. A completely still longer press may work through the fallback.
- `Exercises.tsx:95–98,137–144` exposes Retire through `WithMenu` but omits its `hold` prop. `Menu.tsx:126–146,164–173` therefore skips the touch handler. Radix cancels its fallback on pointer movement in `apps/desktop/node_modules/@radix-ui/react-context-menu/dist/index.mjs:101–115`. Opt the row into the existing hold handler [D396]. Verify normal taps still edit.

### [PARITY-26] Pin and Unpin disappear inside the Reader
**S3 · iPhone · Ship · Aspen + Pine**

- `pine-reader.ts pin` reproduced 2/2 active states. The Mac shows Pin to top or Unpin. Phone shows neither, though its source list can do both. Archived sources correctly omit both on each platform.
- `Reader.tsx:4235–4238,4391,4467,5345` drops pin alongside Finder actions. `App.tsx:2440` and `phone/PhoneApp.tsx:1183,1252` already supply the operation. Retain pin in the phone menu’s Source group [D225].

### [PARITY-27] Reading gives no clue which question a source could answer
**S3 · iPhone · Ship · Maple only**

- `maple-matches.ts` reproduced 1/1 source matching both an open and an answered question. The Mac emits the open question, shows it on the row and includes it in the accessible name. The phone drops the match collection entirely, so the learner must return to Questions to look it up.
- Mac `App.tsx:2509,2082–2086` uses `skill/SkillDesk.tsx:92–97`. `phone/PhoneApp.tsx:1560–1615` omits the callback, causing `SkillPage.tsx:169–174` to return early. Forward it and include the open question in the existing Reading row description and accessible label [D130], keeping the phone shelf [D438].

### [PARITY-28] A refused page loses its usable paste instructions
**S3 · iPhone · Ship · Birch + Larch**

- `birch-paste.ts` and `larch-add.ts` reproduced 2/2 probes of the bot-check refusal. The Mac explains that the text can be pasted. A local-only phone shows just the failure. Both probes verify that phone Add accepts the pasted text.
- `packages/core/src/ingest/check.ts:158` provides the next step. `Add.tsx:62–70` exposes it. `phone/AddLink.tsx:286,334–352,368` strips it together with the Mac browser instructions, although `:52–56,165–170` now accepts text [D350]. Keep removing browser-tab and terminal instructions, but retain a short copy-and-paste step where supported [D96].

### [PARITY-29] A known title and author disappear while a source opens
**S3 · iPhone · Ship · Pine only**

- `pine-opening.ts` reproduced 1/1 known row with the body read held pending. The Mac passes “Spaced practice” and “A. Writer”. The phone has the row but passes neither. `Reader.tsx:4484–4501` therefore lacks the header data it could display immediately [D299].
- Mirror the `known` prop from `App.tsx:2422` in `phone/PhoneApp.tsx:1230–1244` using the matching active or archived row. Keep the existing fallback for unknown IDs.

### [PARITY-30] Recording errors point below a bottom-mounted player
**S3 · iPhone · Ship · Pine only**

- `pine-audio.ts` reproduced 2/2 recording error messages against the dock rules. Both say the existing transcript is below. The Mac transcript is beneath the top player. The phone player sits below the text.
- `Reader.tsx:4844,4897` and `styles.css:1161,3674–3676` establish the positions. Change the two strings at `Video.tsx:594,599` to point above on phone, or simply say the transcript is available. Keep the pending-transcript and audiobook branches separate.

### [PARITY-31] A missing local file points to the old Add a link name
**S3 · iPhone · Ship · Pine only**

- `pine-relative.ts` reproduced 1/1 relative file link, `more%20examples.pdf`. The Mac message names its bound Open file shortcut. The phone message says “Add a link › Choose a file”. The + sheet is now “Add a source”.
- `Reader.tsx:3645–3682` uses the Mac binding in `keys.ts:13` and hardcodes the old phone name. Match `phone/PhoneApp.tsx:1348` and `phone/AddLink.tsx:244–248,294–296` with “Tap +, then Choose a file”. The earlier fix [F248] removed the Mac shortcut from this path.

### [PARITY-32] Search omits an exact collection name
**S3 · iPhone · Ship · Larch only**

- `larch-palette.ts` reproduced 1/1 collection. Search “Greenhouse”. Mac offers the collection and Rename collection Greenhouse. The phone produces neither, even though its Skills screen already supports those collections and renaming [D401].
- `Palette.tsx:499,597–600` requires a collection callback. `App.tsx:2662–2665` supplies it, `phone/PhoneApp.tsx:1643–1669` omits it. Route these results to the existing Skills group and rename flow at `:1092,1410–1439`.

### [PARITY-33] A course can say Continue for a lesson never opened
**S3 · iPhone · Ship · Larch only**

- `larch-menus.ts` reproduced 2/2 course states. A paused first lesson says Continue on Mac and Open on phone. After completing it, the unread second lesson says Open on Mac and Continue on phone. Both target the same lesson.
- `App.tsx:1726` checks the next lesson’s status. `phone/PhoneApp.tsx:1165` checks its position. Use the status test on both, retaining the phone’s narrower course menu [D228.2].

### [PARITY-34] Empty Feed says a highlight or note is the only way to save
**S3 · iPhone · Ship · Larch only**

- `larch-menus.ts` reproduced 1/1 empty message. Mac `Feed.tsx:120` gives examples. `phone/Feed.tsx:210` says “only” highlighted or annotated posts are saved. `Reader.tsx:1072–1085,4668–4673` also saves a whole post through Keep [D394].
- Mention Keep alongside highlighting and writing a note, so the learner knows how to save a post without marking an arbitrary passage. The earlier empty-state wording [F1151] predates Keep [F1161].

### [PARITY-35] An opening note diagram can look blank
**S3 · iPhone · Ship · Aspen only**

- `aspen-diagram.ts` reproduced 1/1 pending state with no cached preview. The probe holds the read pending past the status delay and evaluates the canvas branches. The Mac renders “Opening…” as a status. The phone stage has no content. The probe uses a simulated pending state.
- `editor/NoteEditor.tsx:841–849,1433–1445` can open the diagram before a preview exists. `Diagram.tsx:90–91,119,373–375` supplies delayed feedback in the Mac editor. The phone viewer at `:406–416,521–528` has no pending branch. Show the same delayed status until SVG or failure, preserving view-only behavior [D235.4].

## Leads

- **Share from Files** · Birch only. The activation rule accepts multiple providers, while `apps/phone/share/ShareViewController.swift:195–215,276–292,319–336` appears to save the first usable one. Verify two distinct PDFs in a single native share.
- **Episode page text** · Aspen only. `aspen-actions.ts episode` shows the missing Reader action [D215]. A cold phone scan lists `page.html` without loading it [`apps/phone/src-tauri/src/scan.rs:11`, `phone/fs.ts:467–486,838–846`]. Prove the file can be loaded and safely appended before exposing the command.
- **Link while editing code** · Pine only. `pine-notes.ts link` inserts literal `[[` in code with the chooser suppressed [`editor/kbbar.ts:33`, `editor/NoteEditor.tsx:1110`]. No equivalent Mac toolbar action was established.
- **Archive after reopening** · Birch only. `birch-archive.ts` gives B,A on Mac and A,B on iPhone from the same rows [`App.tsx:1308–1309`, `phone/PhoneApp.tsx:1311,1538–1545`]. Verify actual reload order before treating this as a regression or proposing an order change.
- **First skill while reading** · Aspen + Pine. Mac can create from the byline. Phone ⋯ can file under existing skills [`Reader.tsx:4423–4439,4810–4817`]. Check the complete return path from the phone’s separate new-skill entry [D228.3].

## What held

- The main Home and Today start paths share the review picker. A single due skill starts immediately on both. The scope gap is specific to Search.
- Later itself moves A behind B and C without a rating. The break is the transition into the Reader.
- Both in-memory indexes returned snippets for body, mark and note searches scoped to a source. The missing Reading results are a caller problem.
- Both editor paths lift a nested item by one level. Top-level keyboard Shift-Tab preserves all three list types.
- Mac and phone both identify the correct note and the two matches. Source-note Find loses access to its controls after the jump.
- Phone Done and searched rows have a working Rename binding. Ordinary phone list rows expose Select.
- An already loaded Try opens on both paths. The shared Tries view has a retry when it is mounted.
- The phone Recall popover consumed the dismissal tap. A separate deliberate tap activated the destination.
- Phone Follow and Search recognize feed addresses, and an ordinary local phone Add accepts pasted prose.
- Shared exercise comparison, No idea, confidence, draft handling, rehearsal, after-use questions and the memory line are present on both paths [#901, #936, #949, #975, #984, #986, #987].
- The shorter phone memory range [D479], manual feedback and full-screen Recall [D443], phone navigation and skill sheets [D430, D438] and Mac window layout [D460] are intentional.
- Excluded Mac AI and Tutor execution [D78.3], machine settings [D228.4], Finder and keyboard-only operations and destructive skill deletion [D225], and the reduced course menu [D228.2].
- Excluded the Collected filter [D219.2], diagram authoring [D235.4], side-by-side PDF checking [D315], phone storage choices [D435, D436], Today picks and child-list filters [D348], narrower feed management [D387] and gesture-based Undo [D398].
- Device-specific FTS ranking [D145.2] is expected. Findings concern which sources match and which disappear.
