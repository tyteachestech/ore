# Every state looks finished · Mac and iPhone · 30 Dec 2026

## 1. Coverage

I tested the supplied WebKit apps at `e8e1250c6` (six drafts over `9898cc360`), at 2× in light and dark. I covered Home and Today, the source and skill lists, skill overviews and Questions, Add, Feed, search, Settings, docked chat, the Reader, Finish, review selection, answering and checking. I sampled Mac windows from 720×480 to 1640×960 including 1280×800, and iPhone from 375×667 to 430×932 including 390×844, with a 320 pt stress pass. I used normal and 26 px reading text, iPhone body scaling up to 28/17 [D250] and selected Bold Text checks. I compared the supplied 16 sources with zero, one and 1,000 sources at the mock data boundary, including long unbroken, Arabic, Indic and CJK text, and held or failed specific commands. The sample covers different states across screens. I did not test every combination on every screen. I skipped native windows, physical touch and keyboard behavior, VoiceOver, actual feed requests, live AI, sync and destructive actions. I did not run journeys or a test suite. Only local probes and images changed.

## 2. Findings

**20 verified issues · 12 S2 · 8 S3 · no S1.** The overlap in Add is new in [5-add]. I found no evidence tying the others to a draft. The matching issues in older fixes are named below. I excluded the first wave's findings.

**Reading the evidence.** Each comparison has the current screen on the left and the trial on the right, light above dark. All measurements are CSS px on Mac and viewport pt on iPhone. Counts are failing device, state or theme checks as specified. They do not estimate real-world frequency. All changes were temporary. Where a state needs React behavior, CSS shows the proposed visual outcome only. “Ships” means eligible after a failing guard and a fix in the normal workflow.

**Replay.** From the repo root run `node codex-out/looks/<script> [arguments]` one command at a time against the supplied services. For example, `node codex-out/looks/reading.cjs finish`. Where two arguments are alternatives, run them separately. Source paths below are relative to `apps/desktop/src/` unless marked otherwise. [Probe setup](kit.cjs) · [Population switch](matrix.cjs) · [Mac samples](population-m.png) · [iPhone samples](population-p.png).

**Independent passes.** Mac was Elm and Fern, iPhone was Ivy and Oak, shared Reader and Review was Ash and Birch. Both Mac reviewers found [LOOKS-02], both phone reviewers found [LOOKS-03, 05, 09] and both shared reviewers found [LOOKS-12]. Two findings crossed pairs [LOOKS-13, 18]. The remaining observations name the individual reviewer or lead. I ran and inspected every comparison.

### [LOOKS-01] Finish cuts off the choice to leave without saving · S2 · iPhone

**2/2 themes · Birch only · Ships.** [Before and after](proof/finish.png) · [Bounds](finish-measure.json) · `reading.cjs finish`

At 375×667 with largest text, open 写真で読むノート → Source actions → Finish. Type a recall, fail `recall` with “Disk is full.” and press Continue. After the toast disappears, “Mark done without saving” starts at x = −97.7. You can still press a button whose action is partly missing. This is the recovery choice before leaving, separate from the saved-message issue [DAY-11].

`Finish.tsx:579–590` substitutes a longer label. `styles.css:2130,2141` keeps both actions on one row and forbids wrapping. Allow the phone footer to wrap when needed and let the secondary button grow. The full choice fits at x = 51.7–345 and Continue stays in place.

### [LOOKS-02] Docking chat can leave Home with no visible question or Start review · S2 · Mac

**2/2 themes · Elm and Fern · Ships as a narrow-window clipping fix.** [Before and after](proof/dock.png) · [Measurements](mac.log) · `mac.cjs`

At 720×480 with the sidebar visible, open the mole in Sidebar mode. The 216 px sidebar and 380 px chat leave 116 px of main pane. Home's columns measure **0 px**. Start review begins at x = 340, beyond the pane's right edge at 332. All six Jump back in titles measure zero width. A learner must close a pane to see what to do.

`App.tsx:1020–1035` folds the sidebar for a narrow Reader with a side panel, but Home has no open source. `home.css:109,130–132` still reserves 72 px for the absent mole. Use the existing temporary fold when docked chat would collapse Home, preserve the manual override and clear only that unneeded inset. I used the real sidebar toggle plus the CSS trial. The columns reached 260 px, the question 160 px and Start review x = 106–217.5. Keep both existing modes and the order in [D193, D492, D496].

### [LOOKS-03] Reading titles and section names ignore Larger Text and Bold Text · S2 · iPhone

**2/2 themes · Ivy and Oak · Ships · [F70, F409] returned in the new overview.** [Before and after](proof/type.png) · [Computed type](type-measure.json) · `skill.cjs`

Open Skills → Learning. Change from default to 28/17 and Bold Text, then scroll to Reading. The skill name grows from 34 to 44.34 and goes from weight 700 to 800. Reading stays at 18/600 and its titles at 16/500 with a 21 pt line. Question titles also stay at 16. Readers who enlarged the interface still have to decipher the small titles.

`apps/desktop/vite.config.ts:76–81` applies the phone transforms only to styles.css and retro.css. Include the split skill CSS, especially `skill/skill-home.css:81–90`, in that transform. Check the transformed buttons and line clamps before merging. The sampled trial gives Reading 29.65/700 and its titles 26.35/700 with 34.59 pt lines using the existing scaling formula [D250].

### [LOOKS-04] The expanded memory estimate loses the duration · S2 · iPhone

**2/2 fresh theme runs · Ash only · Ships.** [Before and after](proof/ash-moment.png) · [Light](ash-light-metrics.json) · [Dark](ash-dark-metrics.json) · `ash.cjs light` and `ash.cjs dark`

At 375×667 choose only 日本語の学習と記憶術 in Review. On the Chinese Fact, reveal the answer, set maximum text, rate Good and tap the memory line. “Strong for about 3 weeks” spans y = −10.3 to 70.3 inside y = 8–52. The number the tap is meant to reveal is cut off [D491]. This is the expanded estimate, a different constraint from the former reward's width [F92].

`Timeline.tsx:81–85` replaces the short label in place. `styles.css:2394,4067,4090–4091` hides overflow inside a fixed-height chip in a fixed-height header. Let both grow while expanded, with their existing heights as minimums. Trial text stays at 21.41 pt and fits from y = 12.3 to 92.8 inside y = 8–97. The taller header uses more vertical space while open.

### [LOOKS-05] A skill with real-use history loses its progress graph · S2 · iPhone

**2/2 themes · Ivy and Oak · Ships.** [Before and after](proof/progress.png) · [Bounds](progress-measure.json) · `skill.cjs progress`

At 375 pt and maximum text, open Learning. The probe supplies a skill stats answer with 28 explained, 12 applied, 7 used, 3 part of how I work and two history points. The graph starts at x = 373.7 and ends at 489.7. Only a speck of the 116 pt graph remains. Even the supplied two-count case ends at 372 against a 355 pt content edge. The old count-overflow guard [F1876] checks buttons and misses the graph.

`skill/skill-home.css:63–66` disables wrapping and forces two columns beside the nonshrinking line in `styles.css:4699–4704`. Let the existing flex groups wrap when space runs out. With all four counts the graph fits at x = 20–136. The trigger changes in [4-lists] affect dismissal. The width rules predate that draft.

### [LOOKS-06] Keyboard search scrolls the focused field out of Settings · S2 · Mac

**2/2 themes at minimum size, also seen at 1280×800 · Fern only · Ships.** [Before and after](proof/focus.png) · [Focus and scroll positions](focus-measure.json) · `contrast.cjs`

Open Settings, type `shortcut` in Search and press ↑ to wrap to the last match. At 720×480 the input retains keyboard focus but its top is at y = −5,837.8. The query, caret, clear button and Close leave the sheet. At 1280×800 the field reaches −5,395. This is vertical scrolling while searching, distinct from the horizontal section fix [F2823].

`Settings.tsx:370` scrolls the active result into view. `styles.css:2912,4394,4406–4407` scrolls the whole navigation pane. Give only the result list the remaining height and vertical scroll. In the small-window trial the focused field stays at y = 52.2 while the list scrolls 5,514 px and the last match stays visible.

### [LOOKS-07] The end of 2 minutes opens Choose skills · S2 · Mac

**2/2 themes · Elm only · Ships.** [Before and after](proof/choose.png) · [Hit test](mac.log) · `mac.cjs`

Use a 940×680 window with Jump back in and multiple due skills. The path stacks above the sources and all three actions share one line. Hover Choose skills. The gap after 2 minutes measures **−6 px**. WebKit names Choose skills at a point 3 px inside the right edge of 2 minutes, even after all motion ends. This is spatial overlap, independent of [F3266, F3321].

`home.css:127–132` combines a 6 px gap with a −12 px left margin meant to align a wrapped label. Remove the negative margin when the controls share a line, including in the stacked container. The gap becomes +6 px and the same point hits 2 minutes.

### [LOOKS-08] The first-source button cuts through its own label · S2 · iPhone

**4/4 screen and theme checks · Lead only · Ships.** [Today](proof/firstToday.png) · [Sources](proof/firstSources.png) · [Bounds](firstToday-measure.json) · `edge.cjs empty`

Open Today or Sources with no sources at 375 pt and maximum text. “Add your first source” takes two lines measuring 72.4 pt inside a 52 pt fill. The first and last 10.2 pt cross onto the background where the lettering disappears. The two screens match [F2846] but the first action [D449] is hard to read on both.

`Home.tsx:118–125` shares EmptyStart. In `styles.css:3212` scope an auto height with a 52 pt minimum, 1.25 line height and vertical padding to that button. Trial height is 86 pt, with 7.3 pt clear on each side at the same 28 pt font.

### [LOOKS-09] The rename field runs off Today and is too short to tap reliably · S2 · iPhone

**4/4 screen and theme checks · Ivy and Oak found the short fields, Oak also flagged Today's overflow · Ships.** [Today](proof/today.png) · [Sources](proof/sources.png) · [Hit tests](today-measure.json) · `reading.cjs today` and `reading.cjs sources`

At 375 pt and maximum text, hold 写真で読むノート in Jump back in or Sources and choose Rename. Today's input ends at x = 498, 157 pt past its text column. It is 40 pt high. Sources gives the input only 32 pt inside a taller wrapper. On both screens the center hits, while points 21 pt above and below it miss. I also saw the known clipped Sources edge [F2175]. Its native keyboard symptom remains untested.

`Home.tsx:436–446,542–547` puts the input in the title column. `home.css:45` leaves its intrinsic width and fixes the height. Constrain it to the column including its 10 pt left inset. In `styles.css:3137–3138` remove the negative right margin and size the input itself. At 44 pt both fields take all three taps and end at x = 341 and 355 respectively.

### [LOOKS-10] Follow prints over Add a source on a narrow phone · S2 · iPhone · introduced by [5-add]

**2/2 themes at 320 pt · Lead only · Ships.** [Original Add label](add-control.png) · [320 pt](proof/follow.png) · [375 pt with Bold Text](proof/followbold.png) · [Measurements](edge.log) · `edge.cjs add`

At maximum text, open Add and enter a direct feed URL. The probe supplies only local preview and discovery responses. At 320 pt the original Add label has 12.2 pt clearance. Once discovery returns, Follow covers **20.6 pt** of the heading. At 375 pt with Bold Text the gap is 3.1 pt, with no overlap. The action needs to read separately from the heading. This is a new visual effect of the routing fix [PARITY-19].

Commit `5122c4441` changed the label in `phone/AddLink.tsx:145–150,257–260`. `styles.css:4245–4247` gives the unequal end buttons equal flexible tracks. Size the end tracks to the controls, allow the center to shrink and wrap, and give it a gap. The trial clears 40.7 pt at 320 and 23.7 pt at 375 bold.

### [LOOKS-11] Questions squeezes Search to 20 pt and cuts off Close · S2 · iPhone

**2/2 themes at 320×568 · Ivy only · Ships.** [Before and after](proof/sheet.png) · [Bounds and hit samples](sheet-measure.json) · `overview.cjs phone`

At maximum text, open Skills → Habits → Questions, before starting a search. Search shrinks to x = 212.9–232.9. Close runs to 328.9 inside a sheet ending at 312, leaving 27.1 pt visible. The right-hand hit sample misses. Earlier fixes covered an open search and controls drawn under Close [F2290, F3221]. At 375 and 390 the right edge fits.

`SkillPage.tsx:378–384` puts three actions beside the title. `styles.css:4469–4471,4483–4490` clips the sheet and leaves the title's minimum width unconstrained. Let the heading shrink and hyphenate, keep the actions from shrinking and clear the grabber's hit area. The trial keeps full-size type, wraps “Questions” over two lines and restores 44 pt boxes. Close ends at x = 298.

### [LOOKS-12] The arrows for comparing passages have 24 pt targets · S2 · iPhone

**2/2 fresh theme runs · Ash and Birch · Ships.** [Before and after](proof/ash-quotes.png) · [Probe](ash.cjs) · `ash.cjs light` and `ash.cjs dark`

The probe supplies two exact passages from each corresponding source through the phone snapshot. At 375 pt, default text, choose 日本語の学習と記憶術 → Start review → No idea. The enabled Next passage button answers only the center of five probes. All four points 20 pt from center miss. Previous uses the same style. These are the Review arrows, separate from Finish [F2450].

`Review.tsx:1258–1272` uses `.review-quotes button` at `styles.css:2514–2517`. Set the phone targets to 44×44 and leave 14 pt before the caption so its enlarged Open in source target [styles.css:3318–3319] cannot intercept the lower edge. A height increase alone still missed one probe. With both changes all five hit and tapping advanced to the second quote.

### [LOOKS-13] Selected menu details fall below AA in dark mode · S3 · Mac

**2/2 dark surfaces failed, 2/2 light controls passed · Elm and Birch independently flagged the same token · Ships · [F1579] returned.** [Settings](proof/faint.png) · [Reader](proof/create.png) · [Contrast](faint-measure.json) · `contrast.cjs` and `path.cjs doc`

Search Settings for `review` or open the Reader's skill picker and type `Microfluidics` without creating it. The selected “Review › Daily plan” and “Create” use #95959e on #35353b, **4.10:1** against 4.5:1 required for small text. The light pair passes at 5.02:1.

`retro.css:24,31,302` supplies the tokens. `styles.css:478–479,4397–4398` leaves secondary text faint on selected rows. Use the existing muted color there, 5.66:1 in dark and 5.33:1 in light. `apps/desktop/test/readability.test.ts:40–41` already assumes the selected text is muted. Guard the actual selected styles.

### [LOOKS-14] Empty skill checkboxes are hard to distinguish from the sheet · S3 · Both

**4/4 device and theme checks · Birch only · Ships.** [Mac](proof/tickmac.png) · [iPhone](proof/tickphone.png) · [Colors and ratios](tickphone-measure.json) · `contrast.cjs` and `contrast.cjs phone`

Open Choose skills → Deselect all and move the pointer clear. The only outline identifying an empty checkbox measures 2.02:1 in light and 2.31:1 in dark. Both are below the 3:1 non-text threshold for identifying a control [WCAG 1.4.11].

`styles.css:2345–2349` mixes muted at 45% with the page background. Use `--faint` for unchecked borders. This gives 6.13:1 in light and 5.34:1 in dark on both devices, with the checked appearance untouched.

### [LOOKS-15] A slow first question leaves an unexplained blank on Home · S3 · Both

**4/4 device and theme checks · Fern only · Ships.** [Mac](proof/waitingmac.png) · [iPhone](proof/waitingphone.png) · [Pending request and focus](waitingmac-measure.json) · `states.cjs mac wait` and `states.cjs phone wait`

On a fresh page delay only `due`. More than two seconds after today's numbers appear, the review step shows the minutes, a blank question and no visible loading status. The action group has opacity 0. On Mac Start review already has focus. The goal itself loaded, so the waits fixed by [F1320, F1324] are over.

`Home.tsx:225,391,400–401,459,493–501` ties the opening status to the goal and renders an empty string for the pending question. `home.css:24–31` intentionally reserves space [F3266]. Keep those positions and focus behavior. Put a delayed `Working` label in the reserved area until the first question resolves. Trial text shows where it fits.

### [LOOKS-16] Loading Tries and Questions look like empty sections · S3 · Both

**4/4 device and theme checks · Elm only · Ships · blank loading state from [F1615] on the new overview.** [Mac](proof/skillwaitmac.png) · [Phone Tries](proof/skillwaitphone.png) · [Phone Questions](proof/askwaitphone.png) · [Pending commands](skillwaitmac-measure.json) · `states.cjs mac skill` and `states.cjs phone skill`

Delay `tries` and `questions` after Home opens. Go to Learning. At 2.5 seconds the lead and reading shelf are ready. The two empty groups contain only their names and no status, with both requests pending. Releasing them on Mac produces a plan invitation and two actual questions. A learner cannot tell whether there is work to return to [D497].

`skill/SkillHome.tsx:144,218,270–275,295–300` can finish the lead's wait before either group has data. Show delayed `Working` locally while the corresponding value is null with no error. The comparison places the labels separately. Keep loaded-empty and retry actions distinct [F1926].

### [LOOKS-17] A feed name gives a long press only 19 pt to land · S3 · iPhone

**2/2 themes, one paired gesture check · Ivy only · Ships.** [Before and after](proof/feed.png) · [Target outline and probe point](proof/touchfeed.png) · [Menu result](feed.log) · `feed.cjs`

Open Feed → By feed with one local fixture, Field Notes. A vertical hit scan at x = 55 finds 19 pt of heading. Hold 35 pt above its bottom, within the intended 44 pt target. It opens nothing. After the trial the same relative hold offers Mute words and Unfollow. The blue outline and orange probe in the annotated crops do not receive touches.

`phone/Feed.tsx:238–244` attaches the menu to an h2. `styles.css:3210,4363` gives it caption height and a large top margin. Borrow from the margin for a 44 pt minimum hit area and bottom-align the name. The scan then finds 44 pt and the lower edge moves only 1 pt.

### [LOOKS-18] A failed refresh gives Try again and Start review equal emphasis · S3 · Both

**6/6 state and theme checks · Fern found the warm refresh, Oak the phone list failure · Ships.** [Mac](proof/mwarm.png) · [iPhone](proof/pwarm.png) · [Failed phone list](proof/pfail.png) · `states.cjs mac warm`, `states.cjs phone warm` and `states.cjs phone fail`

Leave Home for Sources, fail `today` and return. Both actions use the same paper fill, RGB 24/24/27 in light or 243/243/245 in dark. Failing only `ls` at phone launch also produces two primaries. A retry and a cached path compete for the next action, contrary to DESIGN rule 5.

`Home.tsx:171–196,414–415,461–466,501` retains today and gives both buttons the primary class. `phone/PhoneApp.tsx:1375–1383,1414–1424` can supply a separate list error. Keep Try again primary during the failure, as Home specifies, and give the still-usable review action its secondary treatment until recovery. The trial changes only emphasis.

### [LOOKS-19] Hovering a note heading moves the next recall target · S3 · Mac

**2/2 themes · Fern only · Ships.** [At rest](proof/rest.png) · [Hovering the second heading](proof/recall.png) · `overview.cjs mac`

At 1280×800 open Habits with the probe's six-section note. Hover “Spaced retrieval practice”. The heading grows from 18 to 36 px and the next row moves from y = 596.34 to 614.34. Moving toward another section now changes where the pointer must land.

`skill/skill-home.css:43–50` reserves 64 px for Recall only on hover, focus or the next section. Reserve the space at rest for sections that actually have that action [`skill/SkillHome.tsx:234–244`]. The trial wraps that heading at rest and reduces displacement from 18 to 0 px.

### [LOOKS-20] Empty Questions offers Ask a question twice · S3 · Both

**4/4 device and theme checks · Elm only · Ships.** [Mac](proof/doublemac.png) · [iPhone](proof/doublephone.png) · [Control names](doublephone-measure.json) · `overview.cjs mac` and `overview.cjs phone`

Open Habits and reach the empty Questions group. The header + and the labeled + both invoke `onAsk`, both have the accessible name “Ask a question” and both have tabIndex 0. This adds an identical focus stop with no second job [purpose rule].

`skill/SkillHome.tsx:105–113,203,218` supplies the header action unconditionally and adds a second button when the list is empty. Omit the header + only while the labeled empty action is present. The trial leaves one Questions navigation button and one Ask a question action.

## 3. Leads

- At 375 pt and maximum text, Appearance breaks in the middle of the word beside the previews. [Trial](appearance-light-after.png) versus [current](appearance-light-before.png) reflows the group, but all words were accessible and I found no blocked action. No layout pitch.
- WebKit's native placeholder color in the phone Settings search and empty skill-goal editor needs a separate painted-pixel check before calling it an AA failure.

## 4. What held

- **Home and Sources** kept the viewport width with zero, one and 1,000 sources at both sampled sizes on each device. The zero-source case exposed the separate button-height issue [LOOKS-08]. [Mac](mac-1000.json) · [iPhone](phone-1000.json)
- **Mac Add, Reader and Review** kept their main controls in view from 720×480 through 1640×960. The long German heading and identifier wrapped inside the 26 px reading pane. [Screens](path-grid.png)
- **iPhone Settings** showed [loading](settings-pending.png), then a [retry](settings-failed.png) for a refused settings read. Clearing the failure and tapping Try again restored the daily goal controls [5-add].
- **Search** returned a [highlighted Japanese match](search375.png) and a [no-results state](search430.png) with the field and Cancel in reach at maximum text.
- **The normal Finish footer** fit at 375 pt even at maximum text. The failed save introduced the longer choice [LOOKS-01].
- **The Reader's long German title** looked repeated, but comparing the headings showed a distinct first section. No duplicate-title finding.
- **Selected-row contrast in light mode** passed on both tested Mac menus. The fix can stay scoped to the selected secondary text [LOOKS-13].

