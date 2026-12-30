# Ore · Layouts worth pitching

**Keep two changes for Tyler.** Let a learner compare a partial answer on iPhone, and let them start a first plan the moment they ask to. Two missing indicators in Sources can be restored under existing decisions. **[Compare the screens in light and dark](compare.html)** · 30 December 2026

## 1. Coverage

I walked Home, the skill list and overview, Reading, Note, Tries, Questions, Add, Feed, Sources, Search, Reader, highlighting, Collected, Finish, Review, Exercises and Settings in the supplied WebKit libraries, plus Mac tutor and phone session end. Six independent readers worked in pairs on navigation and skills, reading and capture, and practice and settings. I checked the results against the latest eight days, prior sweeps, decisions, findings and first-wave reports, then reproduced the retained items myself [e8e1250c6]. None began in the six draft batches. Trials moved existing controls or content in the page at 1280×800 and 390×844, both at 2×. No app code changed. No native shell, software keyboard, VoiceOver, largest text, live AI grading, sync or long-term behavior was tested. I used the supplied examples, Ore’s own comparison screens and its documented product references. No live Mobbin access or external sharing.

## 2. Findings

Commands below run from the repo root, one at a time, with the supplied WebKit and app endpoints. Set `L=codex-out/layouts`. The short guards test the current app and intentionally exit red on the defects. The other scripts capture trials. A trial demonstrates a layout and selected interactions, not a working patch.

**Counting method.** P counts activations, including a shortcut as one and a hold as one. Text entry is separate. J estimates shifts between task targets, starting on the first named target. W counts words in the specific labels or prompt on that path, excluding the learner’s own typing and unrelated text. S counts required scrolls to put the target in reach, starting at the top unless stated. J and which labels someone reads are estimates. There was no eye tracking. Coordinates, wrapping, button counts and recorded commands came from WebKit. The tasks are representative of the documented daily loop, with no claim about Tyler’s personal frequency.

### [LAYOUTS-01] Keep my attempt beside the answer after No idea

**S2 · iPhone · Pitch A · 9/10 · Both practice reviewers, Onyx and Granite**

[Partial attempt](p-fact-partial-attempt-light.png) → [current](p-fact-partial-before-light.png) → [A](p-fact-partial-A-light.png) · [dark before](p-fact-partial-before-dark.png) / [after](p-fact-partial-A-dark.png) · [blank before](p-fact-blank-before-light.png) / [after](p-fact-blank-A-light.png) · [compare all three](compare.html#p-fact-blank)

**Recall.** When a learner starts an answer and gets stuck, they struggle to see which part they had right. We saw “A record of what” replaced by “No idea.” We’ll know this helped when the actual attempt and correct answer are visible together, and a reveal alone never records a rating.

1. Open Today → Start review → first Fact. Type “A record of what” and tap No idea. Repeat blank. Run `node "$L/guard.cjs" p partial` and `node "$L/guard.cjs" p blank`. Both fail. Replace `p` with `m` for the passing Mac controls. [Phone partial](p-partial.log) · [blank](p-blank.log) · [Mac partial](m-partial.log) · [blank](m-blank.log).
2. Run `node "$L/fact.cjs" p partial`, then repeat with `blank` and `long`. The phone showed “No idea” for **3/3** inputs, including both nonempty ones. All four rating controls stayed available. The guards observed a source read and zero rating writes. Open in source worked after A in 3/3 trials.
3. On the blank path from No idea to the correct answer, **P 1 → 1, J 2 → 1, W 5 → 0 intervening words, S 0 → 0**. “Your answer / No idea / Answer” took 82 px. The answer moved from y=300 to 218, while ratings stayed at y=728. With a partial attempt the same two blocks and two shifts remain. Four real words replace two misleading ones. [Blank measurements](p-fact-blank.json) · [partial](p-fact-partial.json) · [longer example](p-fact-long-A-dark.png).

**Why and what goes.** The [feedback brief](../../docs/research/2026-12-14-trying-and-feedback.md) supports retrieval followed by a correction. The learning benefit of this placement is a guess. Remove only the vacant comparison and its headings. A follows the existing Mac answer. B’s left label column made the answer three lines instead of two. C put the attempt after the correction or a duplicate status in the header. A won in both themes and in the independent screenshot review.

**Smallest change.** [Review.tsx](../../apps/desktop/src/Review.tsx#L464) lines 464–468, 588, 948–951 and 1191–1199 couple the comparison to the Mac answer bar [#819]. Use the existing `skippedFact` and direct answer rules for full Fact reviews on both devices. Keep `answerBar` for the controls. Keep the actual submitted answer empty on No idea, the suggestion uncommitted, and Explain and quick quizzes unchanged. Port the two [Mac checks](../../apps/desktop/e2e/journeys/review-answer.ts#L87) to iPhone. The Mac fixes still hold [F1447, F1491, D426, D446].

**Likely objection.** Someone returning mid-review might read the dot as a rating already saved. Keep the question in place, all four labels and the existing suggestion. The rating still takes a separate press. Reconsider if people mistake a reveal for a saved rating [D426].

### [LAYOUTS-02] Let me type the first plan when I press Plan something to try

**S2 · Mac and iPhone · Pitch B · 9/10 · Both skills reviewers, Quartz and Basalt**

| Screen | After the first press | With the same draft | Dark draft |
| --- | --- | --- | --- |
| Mac | [Current](m-try-before-light.png) / [B](m-try-B-empty-light.png) | [Current](m-try-current-light.png) / [B](m-try-B-light.png) | [Current](m-try-current-dark.png) / [B](m-try-B-dark.png) |
| iPhone | [Current](p-try-before-light.png) / [B](p-try-B-empty-light.png) | [Current](p-try-current-light.png) / [B](p-try-B-light.png) | [Current](p-try-current-dark.png) / [B](p-try-B-dark.png) |

**Try.** When a learner has just decided to act, they struggle to turn that decision into one readable sentence. We saw a second invitation and a seven-word cue broken across five lines. We’ll know this helped when one press puts the cursor in “I’ll” and both halves of this plan stay together while editing.

1. Open Learning with no tries. Press **Plan something to try**, not the Tries heading. You get “What will you do differently next time?”, Plan a try and a separate add control. The Mac also offers a filled Write what you know. [Mac guard](m-tries-check.log) · [phone guard](p-tries-check.log). Run `node "$L/tries.cjs" m --check` and the same with `p`. **2/2 guards fail.**
2. Run without `--check` for the current path and three trials. Fill “explain the testing effect from memory” and “I teach the first lesson on Monday”. Both devices wrap the two fields into **2 + 5 lines → 1 + 1**. The cue goes from **77 to 558 px** on [Mac](m-tries.json) and **90 to 350 px** on [phone](p-tries.json). Both trials retained the draft after Esc and re-entry.
3. From the overview action to the first focused field, **P 2 → 1, J 2 → 1, W 7 → 4 action words, S 0 → 0**. The seven-word reflection prompt stays, along with both field labels. The trial routes the first press to the real form with a temporary script. No plan was submitted.

**Why and what goes.** [UX guide, chapter 11](../../docs/guidebooks/ux-ui-design/UX%20and%20UI%20Design.md#L2673) supports a single column with visible labels. More plans actually used is a hypothesis. B replaces the repeated invitation with the form directly under the question. A stacks the fields in the list but loses the labels after typing. C puts them on the overview, competing with Start review and pushing Reading down. B also won the independent screenshot review. [Compare Mac](compare.html#m-try) · [phone](compare.html#p-try).

**Smallest change.** [SkillHome.tsx](../../apps/desktop/src/skill/SkillHome.tsx#L128) lines 128 and 144 send the heading and the empty action to the same destination [#1007]. Pass a first-plan intent through `skill/SkillDesk.tsx:379,406` and `SkillPage.tsx:272,331`, like the existing Ask path. In [TriesView.tsx](../../apps/desktop/src/skill/TriesView.tsx#L33) lines 33, 51–55 and 71–73 mount the existing `AddTry` once in the empty area. Reuse its field names as labels, give Add the primary treatment and keep Write what you know quiet during entry. `styles.css:1971` sets a grid, so `skill/skill.css:140` setting flex direction has no effect [#980]. Give this form one grid column. Leave the heading, existing tries, failure route and “Pick what to try next” alone [F3222, D497].

**Likely objection.** The overview was just rebuilt. Why put another form on it? B leaves the overview intact. Someone browsing can still press Tries. A longer plan may need a scroll. In `node "$L/edge.cjs" p`, with a deliberately shortened 480 px working area, [Add ended at y=520](p-try-long-light.png) and [40 px of scrolling brought it into reach](p-try-long-visible-light.png). Keep the page scrollable and the active field visible. Tab reached When and Esc returned to the prompt on both devices. Native keyboard clearance remains unverified.

### The ten starred checks

These checks cover the proposed changes. Exceptions for an individual exercise follow the existing full-screen session design [D59, D426, D476, D481].

| Must-have | Review A | First plan B |
| --- | --- | --- |
| Recall before answer | Pass. [Prompt only](p-fact-blank-attempt-light.png) until No idea. | N/a. Writing a plan. |
| Feedback with why | Pass for presentation. [Hint](p-hint-light.png) before reveal, correction and working source link after. The example’s explanation is generic. | N/a. No graded attempt. |
| Leads to doing | N/a within one rating. No direct try here. The session owns the plan prompt. Adding one mid-answer would interrupt recall. | Pass. First press opens the plan. |
| Returns for the right reason | Pass. Correction, no penalty or debt. | Pass. Self-chosen cue, optional plan. |
| Can tell without reading | N/a. No new progress display. Suggested dot unchanged. | N/a. No progress display. |
| Game element names its need | N/a. No new reward or game element. | N/a. No game element. |
| One obvious next step | Pass. One rating decision with four required choices, no competing filled action [D21, D364]. | Pass. First field focused. Add is the only primary action. |
| Every element has a job | Pass. No empty comparison. Attempt shown only when present. | Pass. One prompt, two labels and Add. No second invitation. |
| Their content leads | Pass. Actual words, then larger correction. | Pass. Both sentences remain legible. |
| Grouped and aligned | Pass. Attempt, correction and source share a left edge. | Pass. Both fields line up below the prompt. |

**Second look.** Review keeps production in the learner’s own words, due order, hints, optional confidence, source access and a deliberate rating. Planning keeps one action and its cue in the learner’s own words, with no new filing, reporting or reflection step. Neither trial changes cases, spacing of practice, note links, rewards, time goals, sound or motion. The phone form’s fields and button are at least 44 pt high. Both choices use Ore’s existing styles and names, with less repeated copy. The comparisons cover blank, filled and longer text. Loading and error handling stay on the current paths and were not exercised for the proposals.

**Interaction limits.** These are settled layouts. Live width changes in the mock triggered a ResizeObserver warning before the fields settled. After When, a second Tab left the form in this WebKit configuration. Enter remains wired to submit [`Forge.tsx:587–595`]. Verify Tab with full keyboard access and restore focus on dismissal, since the current return target [`Forge.tsx:576`] can be hidden during entry.

### Two missing states eligible to ship with tests

These restore already chosen marks in existing rows. No row moves, new action or screen redesign is proposed.

**[LAYOUTS-03] A source with no picture loses its reading position in the list · S3 · Mac · Ship · Mica only**

- Run `node "$L/sources.cjs" m --check` for the [red guard](m-sources-check.log), or omit `--check` for [measurements](m-sources.json) and [trials](compare.html#m-sources). Open three pictureless sources in All sources, scroll to different points, Esc. **3/3** saved positions, 88%, 64.9% and 23.9%, drew no line. The row only says author and kind. For a two-row comparison the list gives zero of two positions. Inspecting both by opening and returning costs four presses versus zero with A.
- `App.tsx:2087–2094,2109–2113` still builds the line. [retro.css:448](../../apps/desktop/src/retro.css#L448) hides it assuming words replace it [#990]. Restore the previous thin, flat track under bare icons only in Mac source lists [D326]. Keep the 2% threshold. All ten measured rows stayed 56 px. Beside type the lines start at different places, beside skills they shorten the title. Keep the phone out of this rule [F2844].
- [Light before](m-sources-before-light.png) / [A](m-sources-A-light.png) · [dark before](m-sources-before-dark.png) / [A](m-sources-A-dark.png). This tests whether a position is visible, not how accurately someone can read a short bar.

**[LAYOUTS-04] Sources gives no sign which titles are pinned · S3 · iPhone · Ship · Mica only**

- Run `node "$L/sources.cjs" p --check` for the [red guard](p-sources-check.log), or omit `--check` for [the nine menu results](p-sources.json) and [trials](compare.html#p-sources). In Sources → To read, seven menus say Unpin, the next two say Pin to top. **0/7** pinned rows have a named pin. Checking any given pinned row costs a hold and a dismissal instead of a glance. Today already shows the symbol.
- [PhoneApp.tsx:312–320](../../apps/desktop/src/phone/PhoneApp.tsx#L312) omits the mark although line 1217 knows the state. Reuse the named Pinned icon [D450, D454, D496] with the existing secondary text. In B all nine heights and title wraps stayed fixed. A beside skills added 21 px to Context windows. C crowded the type icon. This concerns the list only. The Reader menu stays as chosen [PARITY-26].
- [Light before](p-sources-before-light.png) / [B](p-sources-B-light.png) · [dark before](p-sources-before-dark.png) / [B](p-sources-B-dark.png). Test that an unpin removes the mark and long author names still leave it visible.

## 3. Leads and discarded trials

- **Questions, both skills reviewers.** Four prompts for [13 Mac rows](m-questions-counts.json) and [10 phone rows](p-questions-counts.json). A disambiguated with source or quote, but Mac lost two visible rows and the phone list grew from 44 to 108 words including clipped text. [Search by source](p-qsearch-light.png) finds one metacognition question. Check real repetition before adding text. [Trials](compare.html#p-questions).
- **Collected, Garnet only.** [Two identical questions](p-collected-before-light.png) point at different passages. [A](p-collected-A-light.png) distinguished them but made 44 pt rows 67 pt. The same artificial repetition makes the gain uncertain. The Mac already has quotes [F1449].
- **Search, both reading reviewers.** [Project at the end of a title](compare.html#m-search) was fully visible in 0/8 Mac results, then 8/8 with wrapping, widening or keeping the suffix. The distinguishing words were already at the start. No demonstrated wrong open or extra press.
- **Exercises, Onyx only.** [Close scrolls away](p-exercises-end-light.png). [Top](p-exercises-A-light.png), [foot](p-exercises-B-light.png) and [outside](p-exercises-C-light.png) each compete with a row or the parent screen. Esc and the untouched sheet’s backdrop already dismiss it.
- **One exercise at session end, Onyx only.** [The dot for tomorrow](p-recap-before-dark.png) is between Today and next week. [Label the dot](p-recap-A-dark.png), [shorten the axis](p-recap-B-dark.png) and [show the date alone](p-recap-C-dark.png) all lose the week reference. No evidence of a misread. Recheck spoken dates separately.

## 4. What held and what the main tasks cost

Each row starts on the named screen. Counts describe the shortest visible route exercised or traced to an enabled control. A slash separates Mac and iPhone when they differ. Paste, typing and selecting a passage are named separately. For destinations I stopped before a save or a live request, the count ends at that control. A jump is a change of target, not a count of every line read. Zero scroll means no user scroll was needed for the named example.

| Screen and task | P | J | W | S | What held or failed |
| --- | ---: | ---: | ---: | ---: | --- |
| [Home](m-home-light.png) / [Today](p-home-dark.png) → Start review | 1 | 0 | 2 | 0 | One primary, focused on Mac. The right path leaves returning sources one click away. Phone puts the path first [D489, D496]. |
| [Choose skills](m-choose-dark.png) → accept current selection | 1 | 0 | 2 | 0 | Start review stays visible under the list. No need to read every skill. |
| Sidebar / [Skills](p-skills-light.png) → Learning | 1 | 0 | 1 | 0 | Icon and name share the target. |
| [Skill overview](m-learn-light.png) → Start review, or open the goal editor | 1 | 0 | 2 or 7 | 0 | Due work leads, goal editable in place. No need to restore tabs [D497]. |
| [Reading](p-reading-light.png) → Context windows | 1 | 0 | 2 | 0 | First visible title opens directly. Hidden progress in Mac lists is separate [LAYOUTS-03]. |
| Skill overview → [Note](m-note-light.png) → editor | 2 | 1 | 3 | 0 / 1 | Note then Start writing, or [start writing on iPhone](p-note-light.png). N opens Note on Mac. |
| Tries → first field from overview | 2 | 2 | 7 | 0 | Repeated invitation fails one-step doing [LAYOUTS-02]. |
| [Questions](p-questions-before-light.png) → metacognition prompt, opening the first identical match then the right one | 2 / 3 | 3 / 4 | 10 | 0 | Two five-word questions alone do not identify the source. One press if guessed right. Phone requires Back after a miss. |
| [Add](m-add-light.png) / [phone](p-add-dark.png) from Home → focused paste field | 1 | 1 | 1 / 0 | 0 | Add or the plus icon. Paste then submit is one more activation. Input gets focus on both [D488]. |
| Empty [Feed](m-feed-light.png) / [phone](p-feed-dark.png) → begin following | 1 | 0 | 1 | 0 | Click link field on Mac or tap Follow on phone. No publication fetched. |
| Sources → notification hygiene | 1 | 0 | 2 | 0 | One title target. Pins and reading progress fail recognition [LAYOUTS-03, LAYOUTS-04]. |
| Search from Home → first result for project | 2 | 1 / 2 | 1 / 2 | 0 | Search shortcut or tab, type query, then activate first hit. W counts the query and the Search tab where present, before inspecting the title. |
| [Reader](m-reader-light.png) → mark a passage to try | 1 | 1 | 2 | 0 | After selection, [3 on Mac](m-mark-dark.png) or [Try it on phone](p-mark-dark.png). Phone’s three intent targets measured 44 pt high [D495]. |
| [Collected](m-collected-light.png) → first question | 2 | 1 | 4 / 5 | 0 | From Reader, count icon or Collected then “What’s the original study?” Phone distinction issue above. |
| [Tutor](m-tutor-dark.png) → type a question, Mac | 1 | 1 | 2 | 0 | Circle focuses Ask anything. Keep Notion’s familiar bottom right and optional side panel [D492, D494]. No live reply requested. |
| [Finish](m-finish-normal-before-light.png) / [phone](p-finish-light.png) → free recall field | 1 / 2 | 1 / 2 | 6 | 0 | Finish, then “What do you remember from” before the title. Phone goes through source actions. Blur caveat below. |
| [Fact](m-review-light.png) → typed answer, Check, rating | 2 / 3 | 3 | 2 | 0 | Mac starts focused. Phone adds a field tap. W counts Check and one rating label. Hint precedes reveal. No idea fails comparison [LAYOUTS-01]. |
| [Session end](m-end-light.png) / [phone](p-recap-before-light.png) → Done | 1 | 0 | 1 | 0 | Done leads. Keep going and missed work are quieter. |
| [Exercises](m-exercises-light.png) → edit first visible exercise | 1 | 0 | 2 | 0 | From sheet, “context windows” identifies topic, then read the actual question. Keep editing off the overview [D396]. |
| Settings → locate Minutes a day | 1 / 0 | 1 / 0 | 4 / 3 | 0 | [Review on Mac](m-settings-review-light.png), [first group on phone](p-settings-dark.png). No preference changed [D347]. |

**Finish needs a native look to judge concealment.** The supplied WebKit showed sharp source text even with the veil settled at 118% and blur at 8 px. A plain [unmasked control](m-finish-normal-control-light.png) outside Ore’s overlay also failed. This is the documented test-renderer limit [F914], not evidence that the native bug returned. [Filtering the text](m-finish-normal-A-light.png), [centering recall](m-finish-normal-B-light.png) and [splitting question and response](m-finish-normal-C-light.png) hid the text in this renderer. Keep the chosen spread [D361]. [Pixel check](finish-normal.json) · [reduced motion](finish-reduce.json) · [manual eye](finish-eye.json).
