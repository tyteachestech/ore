# Ore on iPhone, one hand · December 30, 2026

## Coverage

I walked five simulated days from December 30 to January 3 on the supplied 390 × 844 touch WebKit page at `e8e1250c6`, once in light and once in dark. The clock advanced 5, 5, 4, 6 and 4 minutes within the sessions. I followed Today through Review, added text and an intercepted link, read, highlighted, wrote notes, searched, used skills and Recall and changed Settings. I interrupted answers, reloaded, navigated back from nested screens, scrolled under delayed reads, simulated a 330–336 pt keyboard and tried the app’s largest text scale (1.647). I used the iOS checklist and compared selection with Books, returning to an editor with Notes and quick entry and list restoration with Reminders. Those are behavioral comparisons. I did not run the Apple apps. The viewport turn was a stress test since the shell specifies portrait only (`apps/phone/src-tauri/Info.ios.plist:8–14`). Hardware keyboard and touch delivery, native keyboard panning, VoiceOver, process eviction, the share extension, sync, real sites, AI and Mac behavior remain unverified. I reviewed the recent changes, earlier sweeps and first-wave reports and excluded their existing cases.

## Findings

**26 confirmed in WebKit** — 1 S1, 24 S2 and 1 S3. Start with the lost question [PHONE-01]. Four regressions trace to the **4-lists** draft (`7679f6b34`) [PHONE-02, 09, 10, 11] and one to **5-add** (`5122c4441`) [PHONE-03]. The late import is a recurrence [F1516]. “Ship” means a bounded fix with a failing test is eligible for checking. No app changes or layout pitches are included.

**Independent passes** — Alder and Elm covered Today, Review and Recall. Oak and Ash covered Reader, selection and adding sources. Maple and Pine covered skills, notes, Search and Settings. Each entry credits the people who independently flagged it. I ran and checked every reported case. Both helpers within at least one pair identified [PHONE-03, 08, 09, 10, 17, 24, 25], including the Questions case in [PHONE-08] and the daily cue in [PHONE-25]. The five reports of the hidden skill [PHONE-09] count once.

**Replay** — Run commands one at a time from the checkout root with the supplied phone fixture and existing WebKit connection. A failing assertion reproduces the problem. For positional themes, replace `light` with `dark`. For `maple-*.cjs`, prefix the command with `THEME=dark`. Counts are observed trials, including appearance variants, rather than estimates of field frequency. Coordinates are WebKit CSS pixels at the phone scale. Trials change the test page only. Source references below are relative to `apps/desktop/src/`.

### [PHONE-01] Saving one question can erase the next one · S1 · iPhone · Ship

**Proof** — `node codex-out/phone/ask-save.cjs light`, then `dark`. In Skills → Learning, use + by Questions and the sheet’s + if needed. Hold the reply to `snippet`, submit “Which prompts promote transfer?”, close, open a new question and type “How would I test transfer a week later?” Release the first reply without leaving the second field. **2/2** across appearances. [Before](pine-question-light-before.png) · [after](pine-question-light-after.png) · [dark](pine-question-dark-after.png). The [saved list and reopened field](ask-save.cjs-light.log) show only the first question. The second field vanishes, with zero matching rows and an empty field on reopening. The first save should refresh the list while leaving the newer words and focus alone.

**Cause and fix** — `Questions.tsx:520–527` checks the local draft identity but still calls the old completion handler. `skill/QuestionsView.tsx:97` calls `onAsking(false)` on the parent that survived the sheet. Separate list refresh from closing the editor. Only the current request in the same mounted editor should close it. Apply the same guard to the history callback. This is composing a **new question**, distinct from saving a piece of an answer [STATE-08]. Pine only.

### [PHONE-02] Review accepts a rating against an answer you just replaced · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/alder-pause.cjs edit light`, then `edit dark`. **2/2**. Today → Start review → No idea → Open in source → Source actions → Edit exercises. Change the answer to the open exercise, save, close and go Back. The stored answer now starts “Correction from the passage.” [Back in Review](alder-edit-light-after-back.png) that text is missing. [A rating](alder-pause.cjs-edit-dark.log) still advances this same exercise’s history from 1 to 2. Show the correction before accepting a rating, or ask the changed exercise afresh.

**Cause and fix** — Draft **4-lists** keeps the session live and enables the editor in `phone/PhoneApp.tsx:1253–1257,1299–1300`. The exercise load in `Review.tsx:344–388` depends on a change of turn. Resume at lines 395–410 only restores the clock and focus. On a successful exercise edit, invalidate its prefetched copy and reload a changed current exercise before enabling rating. Preserve Later and unchanged answers. This is a local edit within a single session, separate from outside edits [F173]. Alder only.

### [PHONE-03] A dismissed feed preview blocks opening a saved source · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/oak-add-lock.cjs light`, then `dark`. In Sources → +, paste a feed address, hold its intercepted network requests and close Add without submitting. Open the saved “Building Effective…” source. **2/2 pairs**. The phone starts **0** `show` commands before release and **1** after it. With the same site’s ordinary article preview held it starts **1** before release. [Feed held](oak-lock-feed-light.png) · [article held](oak-lock-article-light.png) · [dark](oak-lock-feed-dark.png). Local reading should work throughout. These are command counts, with no estimate of site speed.

**Cause and fix** — Draft **5-add** starts automatic discovery in `phone/AddLink.tsx:146–148` through `Add.tsx:43–54`. Only refresh qualifies for the feed exception in `phone/core.ts:372–379,399,415–416`. Treat the read-only `feed find` like `peek`, outside the exclusive queue and without assigning shared stdin. Keep Follow serialized. This is a new entry point before import, unlike inbox import [F1081] or Feed refresh [F1625]. Both Oak and Ash.

### [PHONE-04] A slow Ten minutes launch interrupts a new question and submits part of it · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/alder-ten.cjs light`, then `dark`. **2/2**. In Teaching, start the guided Ten minutes session while holding the recall history read. Open Questions, tap its + and type “How do I teach”. [Before](alder-ten-light-before.png) the input has focus. [After](alder-ten-light-after.png) both Questions and Ten minutes are modal, the saved list contains [four copies of the fragment](alder-ten.cjs-light.log) in this development build, and typing “ retrieval?” no longer reaches the field. Closing the top sheet leaves Questions mounted with the background enabled. Questions should stay in front. The earlier request should neither move focus nor submit text.

**Cause and fix** — `skill/recall-run.tsx:127–134` starts after awaiting history without checking whether the user moved on. `SkillPage.tsx:363–390` mounts the two sheets independently. Focus transfer in `phone/PhoneSheet.tsx:34–39` triggers save on blur in `Questions.tsx:541`. Invalidate pending starts when another destination opens and check that token before starting the session. This happens before a guided session exists, unlike [DAY-13]. Alder only.

### [PHONE-05] Reloading mid-answer forgets that you took a hint · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/elm-hint.cjs light`, then `dark`. **2/2 paired trials**. In the same Fact exercise, take Hint, type the correct answer, then Check. Repeat with a reload after typing. The exact question and answer survive. The cue disappears and the checked state records **0** cues with **Good** suggested, versus **1** and **Hard** uninterrupted. [Control](elm-hint-light-control.png) · [resumed](elm-hint-light-after.png) · [cue counts](elm-hint.cjs-light.log). A hinted answer should still suggest at most Hard [D358]. The learner chooses the rating.

**Cause and fix** — `review-drafts.ts:6,55–57` omits the hint count. `Review.tsx:369–380` restores words and confidence, while `review-checks.ts:94–96` relies on the missing count. Keep the cue level with the active draft when typing or using another hint, and restore it only for that same exercise version. No scheduling change. Elm only.

### [PHONE-06] Closing Recall during a save brings the completed answer back as an unfinished attempt · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/alder-recall.cjs dark`. In Teaching, create the Retrieval section, recall from memory and choose “I had them all”. A normal save reopens blank. Repeat with the `recall-part` reply delayed, [close during save](alder-recall-dark-saving.png), wait for success and [reopen](alder-recall-dark-reopened.png). **2/2** reopened with the saved answer visible before any fresh recall. Submitting it unchanged made two different records for the same words in the [dark run](alder-recall.cjs-dark.log). A completed comparison should start blank, while a genuinely unfinished answer should survive [D441, D443].

**Cause and fix** — `PartRecall.tsx:84–89,134–136` returns when unmounted before clearing the successful draft. On success, retire only the submitted draft revision before testing whether the sheet is still mounted. Keep the live check for UI updates and retain newer or failed drafts. Alder only.

### [PHONE-07] A keyboard shortcut writes to a hidden skill note while you read · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/maple-covered.cjs`. Learning → first Reading cover. With the Reader’s Back button focused, Shift+Tab reaches the skill underneath. Focus Back again, press N and type “Hidden editor check”. **2/2**. The same source ID remains open, **23** background buttons are exposed to role queries, and the [underlying note saved the typed words](maple-covered.cjs-dark.log) while the [Reader was still in front](covered-dark.png). Only the foreground page should accept input. This verifies WebKit keyboard focus and editor content. VoiceOver traversal needs a device.

**Cause and fix** — `phone/PhoneApp.tsx:1609,1621,1641` reports coverage to the skill’s sheet logic while leaving its Screen active and passing `blocked={false}`. `SkillPage.tsx:139–150` handles N globally. Make the covered Screen inert and suppress its shortcuts using the same foreground condition. Maple only.

### [PHONE-08] A long answer leaves Compare and That’s my answer behind the keyboard · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/elm-recall.cjs keyboard light`, then `keyboard dark` and `keyboard-normal light`. At maximum supported text, scrolling all the way down still leaves Compare at y=610–654 with a simulated keyboard beginning at 514. The answer extends to 588. **2/2**. At regular size Compare ends at 482 and fits. [Light](elm-keyboard-light-before.png) · [trial](elm-keyboard-light-trial.png) · [dark](elm-keyboard-dark-before.png) · [trial](elm-keyboard-dark-trial.png).

**Same cause in Questions** — `node codex-out/phone/q-key.cjs --largest --shots`. At maximum scroll, That’s my answer is at y=630–674 with only 508 pt visible, **1/1** [measurement](q-key.cjs---largest---shots.log). [Light](maple-keyboard-light-before.png) · [trial](maple-keyboard-light-after.png) · [dark](maple-keyboard-dark-before.png) · [trial](maple-keyboard-dark-after.png). A full sheet should scroll the field and its actions above the keyboard, like Notes.

**Cause and fix** — The full-height sheet at `styles.css:4465–4476,4491` ends at the physical bottom. Inset it by the existing `--keyboard` from `phone/PhoneApp.tsx:894–923`. In-page trials brought the lower button edges to 416 and 338 respectively, with the fields still focused. Verify native keyboard panning on hardware. Elm found Recall. Both Maple and Pine identified the sheet issue in Questions.

### [PHONE-09] A note link from a review passage puts the skill behind the exercise · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/alder-pause.cjs skill light`, then `skill dark`. From a checked answer tap Open in source → Note, insert a Learning link via `[[Learn` and tap it. **2/2**. [Link](alder-skill-light-note-link.png) · [what opens](alder-skill-light-linked.png) · [after leaving Review](alder-skill-dark-after-leave.png). A hit test finds Review in front with Learning underneath. You must leave the session to see the skill. Learning should open directly and Back should return through the note to the paused exercise.

**Cause and fix** — Draft **4-lists**. `phone/PhoneApp.tsx:1045–1052` clears the source ID to open a skill. Line 1241 then unpauses Review, drawn after the skill at lines 1609 and 1698. Keep the pause and render the linked skill above the inert session until Back restores the note. The session survives here, unlike [PARITY-02]. Alder and Elm both found this, as did Oak and Ash. Pine also flagged it.

### [PHONE-10] Reloading a review passage reverses the way back · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/alder-pause.cjs reload light`, then `reload dark`. Start review from Today, choose No idea, Open in source, then reload. **2/2**. [Before](alder-reload-light-opened.png) · [returned](alder-reload-light-returned.png) · [leaving Review](alder-reload-dark-after-leave.png). The exercise returns first. Leaving it brings up the article instead of Today. Restore the passage first, then the checked exercise on Back, then Today. This proves the web view reload path. iOS process eviction needs a device.

**Cause and fix** — Draft **4-lists** introduced a paused Reader above Review. `phone/PhoneApp.tsx:239–240,621,705` saves and restores the review selection without the pause or its previous source. At lines 1241–1270 the unpaused Review wins. Persist an optional pause with its original destination in the device’s saved place and restore it for an available source. Both Alder and Elm. Alder supplied the reproduction.

### [PHONE-11] A skill’s Contents closes without jumping to an underlined or highlighted heading · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/pine-contents.cjs light`, then `dark`. **4/4 missed jumps across both themes, 2/2 successful jumps to the bold heading**. In a long Learning note, open Contents and tap each formatted heading. “Delayed tests” stays at y=1,607 and “Retrieval cues” at y=3,135, both below the 844 pt screen. The bold control moves from y=4,662 to 116. [Contents](pine-contents-light-row-0.png) · [miss](pine-contents-light-jump-0.png) · [control](pine-contents-light-jump-2.png). Labels should show the heading words and each tap should land on its own heading.

**Cause and fix** — Draft **4-lists** changed `SkillPage.tsx:229–245` to use `skill/Margin.tsx:12,20`. The comparator strips Markdown but leaves the editor’s inline HTML marks on one side. Normalize the supported inline marks to their visible text for both labels and matching. Keep the quote and folded-section exclusions [PARITY-16]. Pine only.

### [PHONE-12] That’s my answer skips the skill note if it is still opening · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/maple-answer.cjs control`, then without `control`. In Learning open an unanswered question and finish it. With the note loaded, the answer appears in the empty note and reads “In your note”. Hold only the `notes` reply through submission. The answer is saved, but the action says “Add to your note” and the note stays empty even after release. **2/2 [held](answer-held-light.png), 2/2 [controls](answer-control-dark.png)**. The same action should add the line in either order [D472]. The loaded empty-note fix [F3291] holds.

**Cause and fix** — `skill/QuestionsView.tsx:145,158–167,173–176` treats `noteText === null` as permission to skip appending. Have final submission wait for the note read and show a recoverable error if it fails. Keep Add as a piece independent and preserve the single Undo step. Maple only.

### [PHONE-13] A skill left open overnight still offers reading when review is due · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/elm-nextday.cjs light`, then `dark`. **2/2**. Clear Teaching’s due exercises on December 30 in the mock, open the skill and advance to December 31. Send visibility and focus events. The [queue](elm-nextday.cjs-light.log) grows from **0 to 6**. The [open page](elm-nextday-light-open.png) still says Keep reading. [Reopening](elm-nextday-light-reopened.png) shows the due question with Start review and 2 minutes. Review should lead as soon as it becomes due [D497].

**Cause and fix** — `skill/SkillHome.tsx:35–51` keys the opening by skill, library changes and writes. Include the local date from `useDay()` in `util.ts:453` in that key. Leave the covered-screen guard in place. Elm only.

### [PHONE-14] The Added message takes taps meant for Key point · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/mark.cjs light toast`, then append `trial`. Repeat in dark. **2/2 blocked, 2/2 successful trials**. Paste text with the title Better examples. Select the first words as the Reader opens. A tap at (149, 744), the center of Key point, hits “Added ‘Better examples’” and makes no Key point. With the in-page inset the same tap opens Key point. [Light](light-mark-toast.png) · [trial](light-mark-toast-trial.png) · [dark](dark-mark-toast.png) · [trial](dark-mark-toast-trial.png). Selecting text should make the actions usable immediately, as in Books.

**Cause and fix** — `styles.css:3171,3492–3501` reserves space for the reading tools and audio but omits the selection bar. While that bar is visible, keep the bottom of the toast stack clear of its top, respecting any larger existing inset. Keep import feedback [D398]. Lead, first seen in Ash’s regular-size screenshot.

### [PHONE-15] The end of Key point selects Question at the largest text size · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/mark.cjs light large`, then append `trial`. Repeat in dark. **2/2 wrong actions, 2/2 corrected in the trial**. This time wait for the message to clear. At 390 pt, the word ends at x=197.1 but its button ends at 194. Tapping (196, 744) on the label opens [Question](light-mark-large-tap.png). [Three icons have zero width](ash-highlight-bar.cjs-light.log). [Light](light-mark-large.png) · [trial](light-mark-large-trial.png) · [dark](dark-mark-large.png) · [trial](dark-mark-large-trial.png). A tap at the last letter in the trial stays in Key point.

**Cause and fix** — `styles.css:3171–3174` gives equal shares to unwrappable labels and shrinkable icons. Use available width, reduce inner gaps and padding, keep icons from shrinking and cap label growth at what the four controls hold. Preserve the 44 pt targets. This is the four actions **before** highlighting, separate from the three in the popup [F2837]. Ash only.

### [PHONE-16] The first tap on Ask a question immediately closes the new field · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/ask.cjs light`, then `dark`. In Learning tap + by Questions. **2/2**. The [focus trace](ask.cjs-light.log) shows “New question” gaining and losing focus, with zero entry fields left. [First tap](light-ask1.png) opens just the list. [Second tap](light-ask2.png) on + inside the sheet leaves one focused input. The overview’s dedicated + should let you type on the first tap, like adding a reminder. [Dark first](dark-ask1.png) · [second](dark-ask2.png).

**Cause and fix** — `SkillPage.tsx:183,331` requests a new question. `phone/PhoneSheet.tsx:34–39` forces focus onto the container after the input autofocuses, triggering cancel on empty blur in `Questions.tsx:534–541`. Focus the container only when the sheet does not already contain focus. Pine and lead, while isolating [PHONE-01].

### [PHONE-17] Back loses the skill note that linked to another skill · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/maple-back.cjs` and `node codex-out/phone/pine-skill-back.cjs`. Follow Teaching from a Piano or Learning note. [Starting note](pine-skill-back-light-before.png) → [Teaching](pine-skill-back-light-opened.png) → [Back](pine-skill-back-light-after.png). Back goes straight to Skills, **3/3** across the two scripts, including dark. With `node codex-out/phone/pine-skill-back.cjs missing` a [stale link](pine-skill-back.cjs-missing.log) drops the writer straight to Skills with no explanation, **2/2**. Keep the original note reachable as in Notes. A missing target should leave it open.

**Cause and fix** — `phone/PhoneApp.tsx:1035–1052,642–652` replaces the skill and retains only a source-note origin. An unknown skill is cleared at lines 1328–1330. Check the target before switching and retain the prior skill and its note for Back. The previously covered directions are skill to source [F1001] and source to skill [F1133]. Both Maple and Pine. Pine alone identified the missing target.

### [PHONE-18] A late text import opens over the Done list · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/oak-sources.cjs light`, then `dark`, second check. From To read add text, hold the following `ls` reply, let Add close, select Done and release. **2/2**. [Chosen list](oak-sources-moved-light.png) · [after release](oak-sources-landed-light.png). The new Reader takes over. The text should stay saved and Done should stay in front [D109]. This reproduces the earlier navigation failure [F1516] on a switch inside Sources.

**Cause and fix** — `phone/PhoneApp.tsx:982,1091–1097,1324,1537` guards the delayed open with a destination counter that ignores To read versus Done. Advance it when that choice changes. Oak only.

### [PHONE-19] Reloading Done restores the scroll offset in the wrong list · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/oak-sources.cjs light`, then `dark`, first check. Scroll Done to 1,080 pt and reload. **2/2**. [Before](oak-sources-before-light.png) the row at y=280 is Por vs para. [After](oak-sources-resumed-light.png) To read is selected, still at 1,080, showing a different source with the list switch offscreen. Restore the selected list along with its position, as with a list in Reminders.

**Cause and fix** — `phone/PhoneApp.tsx:221,240,705,1324,1529` restores scroll by tab, omits the selected list from the saved place and defaults to To read. Save and restore the list identity and scope its position to that list. Oak only.

### [PHONE-20] Search hides an exact skill match without saying the skill list failed · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/maple-search.cjs` and `node codex-out/phone/maple-search.cjs slow`. **2/2 failures, 2/2 holds, 4/4 healthy controls**. Search for Self-Regulation & Motivation. The healthy first result goes to that skill. Fail only the skills read and [Search](search-failed-light.png) starts with a source about implementation intentions, without the failure or Try again. [Hold the read](search-waiting-dark.png) instead and the same substitution occurs until release, when the exact skill jumps to first. Preserve the usable results and disclose the partial search with a retry for failure.

**Cause and fix** — `phone/PhoneApp.tsx:731,1383,1713–1715` hides the page error during Search and passes only source-list status to the palette. Include skill loading and failure in the existing status and retry path. Source title failure has its own guard [F1918]. Maple only.

### [PHONE-21] Undo removes a Recall addition while the recap still says it is in the note · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/elm-recall.cjs undo light`, then `undo dark`. Recall Retrieval, compare, mark all remembered, tap Add my wording to the note and use Undo (⌘Z). **2/2**. The sentence disappears from the editor, but [Add stays disabled](elm-undo-dark-undone.png) and the [recap](elm-undo-dark-recap.png) says “Added your wording to Retrieval”. Enable adding again and show only what remains. This is the note addition, distinct from reporting a real use [DAY-16].

**Cause and fix** — `PartRecall.tsx:148–154,204–207,407` sets the disabled state and recap list only on initial success. The history write in `Notes.tsx:237–242` updates the file alone. Reflect successful Undo and Redo of that particular append in its run’s state, preserving other additions. Elm only.

### [PHONE-22] Undo restores the daily goal but Settings still shows the undone value · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/maple-undo.cjs`. **2/2**. Change 10 minutes to 5, leave Settings, reopen and Undo via ⌘Z. [Settings](settings-undo-light.png) still selects 5. Today says “0 of 10 min”, and reopening Settings shows 10. The open page should reflect the restored choice as soon as it acknowledges Undo [D275, D398]. The WebKit command exercises app history. Native shake and three-finger delivery remain untested.

**Cause and fix** — `phone/Settings.tsx:78–88,95–104` binds the history setter to the old page. The new page rereads only on reload or retry. Subscribe to settled goal changes while mounted, retaining the current stale-read guard. Home itself updates correctly [F274]. Maple only.

### [PHONE-23] The first Settings search can pull you away from the second · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/maple-settings.cjs`. **2/2**. Hold the settings read at largest text. Choose Minutes a day in Settings search, then search “shake” and choose Take a change back. Release the read. The new target moves from y=366 to y=1,957 and the [page scrolls from 602 to 0](settings-jump-dark.png). [Both rows get the found state](maple-settings.cjs-light.log). Only the last request should move the page.

**Cause and fix** — `phone/Settings.tsx:118–133` schedules up to 15 seconds of frame lookups for each result without invalidating an older one. Cancel the earlier lookup when another search or selection starts. Maple only.

### [PHONE-24] Dragging the start of a highlight can go Back · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/ash-grab.cjs` and then with `trial`. Repeat with `dark` and `dark trial`. At x=24 the knob owns the hit. Mirror a 185 pt drag through pointer capture and the shell’s touch handlers. **2/2** the [whole Reader slides](ash-grab-observed-light-during.png) and [closes](ash-grab-observed-light-after.png). Blocking the knob’s touch from bubbling kept the Reader open and shortened the passage from “Look at…” to “before finding…” **2/2**. [Light trial](ash-grab-trial-light-after.png) · [dark before](ash-grab-observed-dark-during.png) · [dark trial](ash-grab-trial-dark-after.png). As in Books, the handle should keep control of the drag. This proves the event conflict in WebKit. Native simultaneous touch and pointer delivery needs hardware.

**Cause and fix** — `Grab.tsx:80–89` captures the pointer while `phone/PhoneApp.tsx:149–157` independently claims every touch starting at x≤24. Exclude the handle from the edge gesture [D117]. Its measured hit width is also 34 pt at the knob [`styles.css:3292,3300`]. Extend the hit region inward to reach 44 pt. Both Oak and Ash.

### [PHONE-25] Confirming composed text ends a skill rename, daily cue or highlight note early · S2 · iPhone · Ship

**Proof** — `node codex-out/phone/maple-compose.cjs` sends a composing Return (`isComposing=true`, code 229) to When you review and a skill name. Both prevent the key and leave editing. The [name is committed](maple-compose.cjs.log) as 音楽. `node codex-out/phone/ash-highlight-bar.cjs light` and `dark` [log `fieldStillOpen: 0`](ash-highlight-bar.cjs-dark.log) after a final Return with code 229 and composition just ended. The highlight script measures this before failing its separate label check. **2/2 per field** in WebKit. Choosing an input method candidate should leave the field editable. Actual keyboard event order on iOS needs a device.

**Cause and fix** — Check for composition or key code 229 before handling Enter or Escape in `Settings.tsx:1213–1226`, `Skills.tsx:355–363` and the highlight editor in `Reader.tsx:3403–3408`. Use the same guard as `Questions.tsx:544`. These are separate fields from Add and Follow [PARITY-22]. Both Maple and Pine flagged the daily cue, Maple the skill rename and Ash the highlight note.

### [PHONE-26] Holding one selected source opens actions for that row alone · S3 · iPhone · Ship

**Proof** — `node codex-out/phone/oak-select.cjs light`, then `dark`. Select two sources, send a stationary touch and matching pointer hold to one for 980 ms. **2/2**. [Light](oak-select-light.png) · [dark](oak-select-dark.png). “2 picked” remains visible under a single-row menu offering actions including Archive. In Select, a hold should do nothing and actions should apply to the selection [D348]. Native hold recognition still needs a phone.

**Cause and fix** — `phone/PhoneApp.tsx:278–288` disables the swipe hook while picking but leaves the separate context trigger in `Menu.tsx:180–185`. Pass an empty action array while picking so WithMenu returns its children without the trigger. Oak only.

## Leads

- Ash saw a programmatic click on Key point open zero fields where a tap opened one in [both](ash-highlight-bar.cjs-light.log) [appearances](ash-highlight-bar.cjs-dark.log). `Reader.tsx:4758` listens for pointer down. Check whether VoiceOver activation reaches that handler on a phone.

## What held

- `node codex-out/phone/days.cjs light` and `node codex-out/phone/days.cjs dark` completed the five days on one page per run. [Light log](days.cjs-light.log) · [Dark log](days.cjs-dark-dark.log).
- Day 1 — Today’s two-minute route kept the exact exercise and typed answer through the viewport turn and three simulated minutes hidden at largest text. [Check](light-d1-check.png) and Good advanced the session. [Dark](dark-d1-check.png).
- Day 2 — Pasted text opened in Reader. The first selection produced one ordinary highlight in [Collected](light-d2-collected.png), and I could open the source note, type, return to the passage and scroll. [Dark](dark-d2-collected.png).
- Day 3 — Searching for [Decision journal](light-d3-search.png) opened the prior day’s source and Back restored the exact query. [Dark](dark-d3-search.png).
- Day 4 — I added a Spacing section to Teaching, recalled it from memory and reached [comparison](light-d4-compare.png) and “I had them all”. [Dark](dark-d4-compare.png).
- Day 5 — [Minutes a day](light-d5-goal.png) changed from 10 to 5 and Today reflected it. The intercepted article link added [A practice log](dark-d5-link.png).
- `node codex-out/phone/scroll.cjs light`, then `dark` — I scrolled Sources while the skills read was held. The story spine row stayed within 0.25 pt of its initial screen position through release, opening the article and a simulated edge swipe back. [Light measurements](scroll.cjs-light.log) · [Dark measurements](scroll.cjs-dark.log).
- Ordinary article discovery left saved reading available, a bold heading jumped correctly, Recall at regular text kept Compare visible, and a completed Recall reopened blank if its save finished before closing.
