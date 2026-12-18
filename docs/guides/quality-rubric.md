# Ore's quality rubric (proposal)

**Status: a proposal for Tyler's review, not adopted.** It becomes Ore's official assessment only with his yes, as a D-number.

This rubric grades one screen (a surface on one device) on four axes, each out of 10. The target is **8 or more on every axis**. The difference from earlier score loops: the number is not an AI's gut feeling. Each axis is a list of concrete checks. Each check is graded 0, 1 or 2 against written anchors. Every grade must come with a receipt. The axis score is computed from the checks. A grader that says "7" has to say which check fell short and show where.

## Why it is built this way

The skill page redesign (December 2026) used one reviewer per axis, fixed what they found and ran fresh reviewers each round. Scores rose from 5–6 to about 8 by round 9. Then they stalled: rounds 13 to 16 sat within half a point, and reviewers began to contradict each other ("the X is too small", then "too big"). The research done afterwards explains why (`/mnt/project-files/ai-design-research/reports/Best AI design workflows.md`):

- AI judges give "almost everything between 6 and 8". Gaps of 0.25 to 0.36 points on a 10-point scale are noise, and about 11 repeats are needed to settle a single verdict.
- Judges are near chance on two close versions and accurate on far-apart ones. Comparing A against B beats scoring each alone.
- A reviewer who sees the brief, the round number or a past score drifts toward them.
- Juries from different AI families agree with people better than one judge does.
- Usability is the weakest area for AI judges, and feel (gestures, motion, haptics) cannot be seen in a screenshot at all.

So the rubric keeps the loop's good parts (one axis per reviewer, fresh eyes each round, fix and re-check) and changes where the number comes from: checks with anchors and receipts, graders from three AI families, medians, blind pairwise comparisons for "did this get better", and real use for what screens cannot show.

## The four axes

Each axis draws on one of Tyler's guidebooks (`docs/guidebooks/`) and the decisions that apply it.

| Axis | The question | Built on |
| --- | --- | --- |
| **L. Learning science** | Does this screen make him better at the skill? | Learning Science and Teaching guidebooks, `Learning-Science_Design_Reference.md`, the North Star |
| **G. Motivation and rewards** (gamification) | Does it make him want to come back, without pressure or tricks? | Gamification guidebook, D23, D62 |
| **X. Satisfying UX** | Does it do what he means, quickly, safely and in the way his device works? | UX and UI Design guidebook (ch. 2–4, 9–11, 14–15), `apps/desktop/CLAUDE.md`, the interaction and iPhone checks |
| **V. Beautiful, modern UI** | Does it look calm, current and Ore's own, in every state? | UX and UI Design guidebook (ch. 5–8, 12–13), `DESIGN.md`, D368, D409, D410, D439 |

**Gate before any score: trust.** A source that comes in broken (D122) or a change that can be lost is reported above the scores, as a bug in `docs/reviews/findings.md`. It is never traded against a high score elsewhere.

## How a score is computed

- Each check gets **2** (meets the anchor), **1** (partly) or **0** (fails). A check that does not apply to the screen is **n/a** and leaves the count.
- **Axis score = 10 × points ÷ (2 × applicable checks)**, rounded to the nearest 0.5.
- **Any check below 1 caps the axis at 7** (a median of 0.5 counts as a fail). An 8 therefore means nothing fails and most checks fully meet.
- **A blocker caps the axis at 4.** Each axis lists its blockers below.
- **10 means every applicable check meets.** When a screen holds 10 on an axis twice and Tyler still sees a gap, his gap becomes a new check. That is how the bar rises.

What the levels mean in words:

| Score | Meaning |
| --- | --- |
| 10 | Every check meets its anchor. |
| 8–9.5 | Nothing fails; a few checks only partly meet. **The target.** |
| 5–7 | At least one check fails. |
| ≤ 4 | A blocker. Fix before anything else. |

### Kinds of evidence

Every check says what can prove it. This is also where screenshots stop.

| Mark | Evidence | Who can grade it |
| --- | --- | --- |
| **S** | Screenshot of a state, at 2× (crops at 4× for craft) | Any reviewer |
| **F** | Flow: the screen driven step by step (Playwright on the mock library, the iOS Simulator), with a short recording or a step log | A reviewer that drives the app, or one reading the step log |
| **C** | Content: the words on screen, the prompts in `packages/core/src/ai/prompts/`, what the AI actually wrote, queue rules | Any reviewer given the text |
| **U** | Real use: review logs, tries and reflections in the library, Tyler's weekly answer (North Star) | Measured from data, never from screens |
| **T** | Feel and identity: motion, press response, whether it looks like Ore | Tyler, on the device. Taste calls where AI judges are weakest stay with him |

A run reports two numbers per axis: **as built** (S, F, C and T checks) and **in use** (U checks, carried over with the date they were last measured). Most of what matters in learning science shows only in use, so the second number is not optional.

## L. Learning science

| # | Check | 2 meets | 1 partly | 0 fails | Proof |
| --- | --- | --- | --- | --- | --- |
| L1 | **Recall from his own memory** | He produces the answer (types, explains, draws) while the source and answer are hidden; the answer shows only after the attempt | Recall is asked, but a cue that gives it away is on screen, or "show answer" is the most prominent control | Recognition only: rereading, flipping without an attempt, picking from options | S F |
| L2 | **Produce, don't pick** | Exercises ask him to write, explain or apply (D182); Facts are typed and checked (D359); "rate your understanding" is never a learning prompt | Mostly produced; a few cue-heavy blanks on ideas that are not exact | Multiple choice, true/false or self-ratings are the main exercise | C S |
| L3 | **Help before giving up, feedback after every attempt** | A hint comes before "No idea" (D358); every attempt gets the right answer and why; the AI proposes, he owns the rating (D21) | Feedback without the why, or no hint step | No feedback after an attempt, or the AI sets the recorded rating | F C |
| L4 | **Spacing is the easy path** | What comes up is what is due; seeing the same item again today takes deliberate steps | Spaced, but a prominent "again now" path invites cramming | Massed practice is the default | F C |
| L5 | **A miss is part of learning** | A miss gets a calm explanation and one next step; the words never blame; at a moment of struggle the app says why difficulty helps; a session does not end on a miss (D177); a missed day costs nothing (D23, D362, D365) | Neutral but bare: "Incorrect" with nothing to do next | Shame, red-X drama, loss language or penalties | S F C |
| L6 | **Few goals in focus across his life** | One thing in focus at a time (one try per skill, D322); importance says which skills matter now (D173); the screen makes parking easy (Later, Light, archive) and never nudges him to add more goals | Many goals allowed with equal weight; parking is hard to find | The screen pushes adding skills or goals | S F |
| L7 | **Plan, try, reflect, adjust** | A try is a When… I'll… plan with what might get in the way; afterwards "How did it go?" and "Next time I'll…"; the reflection feeds the next exercise (D127, D148, D322, D324) | A try exists but is not reflected on, or the reflection goes nowhere | Nothing to carry an idea into his work | F C |
| L8 | **Explain and connect** | "Why" and "how" prompts, self-explanation, the whole skill recalled from memory (the Dig, D325), links between ideas | Explanations asked but only of single facts | Isolated facts only | C S |
| L9 | **Pictures and maps where they help** | Relational material can be drawn as a diagram or map beside the source or in a note, and figures become exercises (D166); never forced on vocabulary | Possible but hard to find | Nothing visual for relational material (n/a on screens without content) | S F |
| L10 | **Use in a new case** | Apply exercises set in his own work, a different case each time (D182) | The same wording comes back | Only verbatim recall | C |
| L11 | **Progress means learning** | What shows as progress is memory strength and skill (gems, levels), never accuracy in one session, time spent or backlog size | A mix | Activity counts shown as progress | S |
| L12 | **A session fits a real day** | Starts in one step; a two-minute version on a bad day; leave at any moment with every answer saved; nothing rewards past about an hour | One of these missing | Leaving loses work, or long sessions are rewarded | F |
| LU1 | **It stuck** (in use) | Recall after days holds near the retention target in his logs | Below target in one skill | Well below target | U |
| LU2 | **Tries happen** (in use) | Tries get done and reflected on in his library, week after week | Planned, rarely done | None | U |
| LU3 | **Something changed in his work** (in use) | The weekly question ("What did you do differently this week because of something you learned in Ore?") gets a specific answer | Vague answers | Nothing, in weeks that had a chance | U |

**Blockers:** L1 and L3 at 0 (recognition-only review; the AI setting the rating).

**Basis:** retrieval practice g = 0.51 and feedback g = 0.54 vs 0.37 (L1, L3); spacing d = 0.54 (L4); conceptual self-explanation g = 0.87 vs rating prompts g = 0.19 (L2, L8); performance in a session misleads about learning (L11); plan-monitor-reflect g = 0.63 and reflection after doing (L7, D127); competing goals weaken each other (L6, D322); concept maps roughly equal to testing (L9); explaining why difficulty helps (L5), all from `Learning-Science_Design_Reference.md`. Transfer to new cases from the Teaching guidebook and D182 (L10); session length and habit starts (L12) from ch. 7–8.

## G. Motivation and rewards

Ore has no streaks, XP, quotas, badges or leaderboards (D23), so this axis grades rewards that work inside that rule.

| # | Check | 2 meets | 1 partly | 0 fails | Proof |
| --- | --- | --- | --- | --- | --- |
| G1 | **Each game element names its need** | You can say whether each element serves competence, autonomy or relatedness, from what it shows | One element with no clear need | Decoration that only makes it look like a game | S |
| G2 | **Rewards inform, never control** | A reward tells him what he learned or kept; nothing pressures | Mostly informing, some pressure ("don't lose…") | Rewards used as pressure | S C |
| G3 | **Today's effort is what counts** | Rewards count today's session and learning behaviour (attempts, spaced sessions, tries), never backlog size or accuracy alone | Partly tied to outcomes he cannot control | Backlog or accuracy is the reward | S F |
| G4 | **No streaks, XP, quotas, badges or leaderboards** | None | — | Any one (blocker) | S |
| G5 | **Coming back is easy** | A missed day costs nothing; coming back offers a small start (D362, D365) | Neutral return | Guilt, a reset, a penalty or a "you missed" message | S F |
| G6 | **A clear goal and feedback in the moment** | Today's goal is visible; progress inside the session shows; difficulty is paced (D360) | Goal or progress hidden | No sense of where he is | S F |
| G7 | **Moments are sized** | Everyday feedback is quiet; rare milestones get a real moment (D185, sound D336) | Everything gets the same weight | Fanfare for every action, or nothing ever lands | F |
| G8 | **Week eight still works** | Something keeps it fresh once the novelty is gone: growth in the skill itself, rare surprises, variety | Relies partly on novelty | Only novelty | F U |
| G9 | **Real choices** | Which skill, Later, Not yet, his own rating: each is a real choice with no hidden cost | A choice with a hidden cost | No choice | F |
| G10 | **The guide encourages** | The mole's lines encourage and point to a next step, never guilt (D363) | Generic cheer | Guilt or nagging | S C |
| GU1 | **He chooses to come back** (in use) | Sessions he starts himself on most days in his logs, without reminders | Patchy | Stops | U |

**Blockers:** G4 and G5 at 0.

**Basis:** the Gamification guidebook: informational, not controlling rewards and the overjustification effect (G1, G2, ch. 2); clear goals and immediate feedback for flow (G6, ch. 3); what points, badges and leaderboards do (G4, ch. 4, with D23); progress and forgiving missed days (G3, G5, ch. 5); novelty decay and the week-eight test (G8, ch. 9); autonomy support (G9, ch. 2); manipulation line (G10, ch. 10). G7 and G10 also rest on D185, D336 and D363.

## X. Satisfying UX

| # | Check | 2 meets | 1 partly | 0 fails | Proof |
| --- | --- | --- | --- | --- | --- |
| X1 | **Everything has a purpose** | Every element passes the purpose rule; the report lists anything that does not | One element without a learning purpose | Several | S |
| X2 | **One obvious next step** | It is clear in one glance what to do now | Two things compete | No clear next step | S |
| X3 | **Few steps to value** | Home to the first useful action (review, read, add) in one or two steps, counted | Three or four | More | F |
| X4 | **Instant response** | Every press answers at once; a wait shows that it is working at once (`apps/desktop/CLAUDE.md`); within the bench budgets (`bun run bench`) | A slow spot with status shown | A press that seems to do nothing | F |
| X5 | **Nothing is lost** | Every change can be undone (⌘Z on the Mac, shake on the iPhone, D398); a delete asks or can be restored; an interrupted save survives | One change that can't be undone | Data loss (blocker) | F |
| X6 | **Works like his device** | Mac: keys, menus, right-click, drag (the `interaction-check` skill). iPhone: back swipe, 44 pt targets, sheets per D439 (the `ios-check` skill) | One convention missing | A control that breaks a platform habit | F |
| X7 | **Errors say what to do next** | Plain words, cause and next step (D96) | Cause without a next step | Raw errors or silence | S F |
| X8 | **Plain words** | Ore's names (exercise, source, skill note…; `names.test.ts`); no system language | One odd word | Jargon throughout | C |
| X9 | **Accessible** | VoiceOver labels, a visible focus in a sensible order, the largest text size still works, reduced motion respected | One gap | A screen that can't be used that way | F S |
| X10 | **Stable under his finger** | Nothing moves under a pointer or finger as content loads (the F865 kind of bug) | A small shift | A shift that causes a wrong press | F |
| X11 | **Feels good to press** | A press gets a response in proportion: motion, sound, haptics on the iPhone | Flat but correct | Laggy or jarring | T |
| X12 | **Same action, both devices** | The same thing does the same job on the Mac and the iPhone (`list-actions.ts`) | A small difference | The phone can't do it | F |

**Blockers:** X4 and X5 at 0 (a control that does nothing; data loss).

**Basis:** Nielsen's heuristics as the UX guidebook's self-audit (ch. 15: status, real-world words, control and undo, consistency, error recovery); targets (ch. 9); feedback timing (ch. 10); progressive disclosure and one next step (ch. 2–4); and Ore's own rules: the purpose rule, D96, D398, `apps/desktop/CLAUDE.md`, the `interaction-check` and `ios-check` skills.

## V. Beautiful, modern UI

| # | Check | 2 meets | 1 partly | 0 fails | Proof |
| --- | --- | --- | --- | --- | --- |
| V1 | **Content leads** | His content is louder than every label; one focal point | Labels compete with content | Chrome dominates | S |
| V2 | **One voice** | Type only from the D409 ramp; corners, sizes and shadows only from `DESIGN.md`'s steps (D410, `tokens.test.ts`) | One stray value | Mixed systems | S C |
| V3 | **Rhythm and alignment** | Spacing on the grid; edges line up | One misaligned group | Visibly ragged | S |
| V4 | **Colour with a job** | Skill colours and accents mean something; contrast passes AA (axe) | One decorative use | Contrast fails | S |
| V5 | **No AI tells** | No thin outline by default (D368), no card without a reason, no all-caps eyebrows, no decorative gradients or pills | One tell | Several | S |
| V6 | **Current and native** | iPhone: iOS 26 patterns (inset half sheets on glass D439, glass only on controls, 17 pt body, large titles). Mac: macOS patterns | One dated pattern | Looks like a web page | S |
| V7 | **Every state is designed** | Empty, one, many, a 200-character title, loading, failure, dark, largest text: each looks intended | One state rough | A state broken or clipped | S |
| V8 | **Craft up close** | At 4×: icons crisp and of one weight, no clipped text, optical alignment | One flaw | Several | S |
| V9 | **Motion with a job** | Motion explains a change and follows Glide (D185); reduced motion respected | One motion without a job | Motion that slows him down | T |
| V10 | **Consistent across screens** | The same thing looks the same everywhere | One mismatch | Several | S |
| V11 | **Ore's own** | Recognisably Ore (the dots, the mining, the mole) without hurting clarity | Generic but clean | Identity that hurts clarity | T |

**Blockers:** V4 and V7 at 0 (contrast below AA; a broken or clipped state).

**Basis:** the UX guidebook's hierarchy, spacing, type, colour, motion and grouping chapters (ch. 5–8, 12–13), WCAG AA, Apple's HIG and WWDC25 sheets (V6, D439), and Ore's design rules (D368, D409, D410, `DESIGN.md`).

## Anchors

Anchors make "partly" mean the same thing to every grader and every month.

- **Per check.** For every check graded from a picture (most of V, and X2, X11, G7, L5), a small set of crops showing a 2, a 1 and a 0, each with one line saying why. Sources: Ore's own history (the skill page's round 1 against its final version; the screens before and after the one-voice change, D409) and Apple's own apps from Mobbin for the 2s.
- **Per axis.** Four whole screens per axis at about 4, 6, 8 and 10, used for bracketing (below).
- **Tyler sets the levels.** He confirms each anchor's level once. Those picks are the rubric's calibration, and his later A/B picks keep it honest.
- Pictures live in the project's shared files (`/mnt/project-files/quality-rubric/anchors/<check>/`), not in git, per the review-pictures rule.

## An assessment run

1. **Scope.** Name the surfaces and devices: Home, Reader, Review, the skill page, Add, Search, Settings; Mac at 1280 and iPhone at 390. List each surface's states (empty, one, many, worst-case long, loading, failure, dark, largest text).
2. **Capture.** One agent, which never grades, builds a packet on a seeded mock library (`apps/desktop/scripts/mock/seed.ts`; on the iPhone, the Simulator via `apps/phone/scripts/sim.ts`): screenshots of every state, a step log or recording for each F check, the words and prompts for each C check. Files get neutral names (`screen-07.png`): no "new", "old", round numbers or adjectives about intent.
3. **Code checks first.** Contrast and target size (axe), text sizes, overflow, `tokens.test.ts`, `names.test.ts`, the bench budget. A failed code check is a 0 with the tool's output as its receipt; no AI vote on it.
4. **Three AI families, one axis each.** Opus (Claude), Astra (GPT-6.3, through `codex`) and Neon (Gemini 4, through `agy`) each grade every axis in a fresh session, one axis per session. Astra and Neon run on Tyler's Mac through Remote Control, as in the skill page loop. Each reviewer gets the axis's checks, its anchors and the packet. It first lists what it sees, then reads the screen's one-line job, then grades. It never sees the brief's adjectives, earlier scores or which version is newer.
5. **Receipts or it didn't happen.** Each verdict returns:
   ```json
   {"check": "L1", "level": 1,
    "receipt": {"file": "screen-04.png", "where": "under the answer box", "quote": "Show answer"},
    "why": "The answer is one tap away and the largest control before any attempt."}
   ```
   A verdict without a file and a place, a quote or a step is thrown away. "Can't tell from this packet" is a valid answer and moves the check to F or U.
6. **Median, then settle disputes.** `bun .claude/skills/quality-review/score.ts <run-folder>` does all of this, with no AI: the same files always give the same report (tests: `apps/desktop/test/quality-review.test.ts`). A code check, an adjudication, Tyler's grade (T) or a real-use measure (U) outranks AI votes; the AI never grades T or U checks. Each family's level for a check is the median of its runs; the check's level is the median of the families. A check where one reviewer says 0 and another says 2 is disputed: all three grade it a second time; if it still splits, a fresh reviewer sees only the opposing receipts and the anchors and decides; if that is not clear, it goes on Tyler's list. The report shows each family's own axis score beside the median, so the noise is visible. An axis whose families differ by more than 2 points is reported as unsettled, not as a number.
7. **Bracketing.** Each reviewer also compares the screen blind against the axis's anchors (is it better than the 8? than the 10?), in both orders. If the bracket and the computed score disagree by more than 1.5 points, the axis is flagged for Tyler.
8. **Compare with the last version** (when there is one). See the next section.
9. **Report.** One table per device, surface by axis: as built, in use, the range across families, the pairwise result. Under it, every 0 with its receipt, and the fix list. Bugs go into `docs/reviews/findings.md` (the `triage-report` skill).

## Should comparisons run inside every assessment run?

**Yes, as a second, separate output.** The score and the comparison answer different questions:

- **The score** says where the screen stands against the bar. It is good at "this check fails" and bad at small differences: a change from 7.5 to 8 is inside the noise.
- **The comparison** says whether a change made the screen better. Blind A against B is what AI judges do best, and it is the only thing that decides whether a change stays.

The rule: for each axis, every family judges old against new blind, in both orders. **A change counts as better only if at least two of the three families prefer it in both orders.** Anything else is a tie, and a tie that cost something is reverted. A score that rises without a pairwise win is not progress.

## Challenge the baseline before polishing it

A score says how close a screen is to the bar. It cannot say whether a different screen would be far better: polishing the current design finds the best version of that design, a local maximum. So before any refine loop, and whenever a surface first scores below 8 on any axis, the run challenges the baseline:

1. **Start from the job, not the screen.** Write who opens it, the one thing they do there, and what it must show, without looking at the current design. Ask first whether the screen should exist at all, or merge with another.
2. **Build three or four directions from scratch,** each by a separate agent that never sees the current screen or the others, with the same real content. Each is anchored to a different real app chosen for the job (named, with what to take from it) and differs on a named axis: structure, density or what comes first. One is a wildcard that removes or merges the screen.
3. **Grade them all the same way.** Every direction and the current screen get the rubric's code checks and a blind round-robin of pairwise comparisons per axis (three families, both orders). Far-apart designs are where AI judges are reliable, so this is where their votes count most.
4. **Tyler picks or remixes,** at full size on the device, with the rubric results beside each. The pick becomes the new baseline; only then does the refine loop start. If the current screen wins, it is kept, now with evidence that it is not just the first idea.
5. **Run it again on a schedule:** for each main surface, once every few months or when Tyler says a screen feels wrong though it scores well.

No process guarantees the best possible design. This one widens the search before narrowing it, which is the part the skill page loop skipped until its round 17.

## Using it to improve a screen

1. Fix the 0s first (blockers before anything), then the 1s by what they cost the learner.
2. **One fix per round,** with a written history of fixes so a reviewer cannot undo last round's change.
3. Fresh reviewers every round; keep the best version, not the latest.
4. **Stop after three rounds with no pairwise win** and challenge the baseline again (above). Never 16 rounds of polish again.
5. Feel is checked last, on the device, by Tyler: screenshots and AI cannot pass X11, V9 or the swipe half of X6.

## Keeping graders honest

- **Calibration.** After about 30 of Tyler's own A/B picks, measure each family's agreement with him as Cohen's kappa, not raw agreement. A family near chance on an axis stops voting on that axis.
- **Pinned versions.** The report names each model's version. A new version is re-checked against the anchors before its scores are compared with older ones.
- **No self-grading.** The agent that built a change never grades it.
- **Cost.** About 12 grading calls per surface and device (3 families × 4 axes), plus 12 for comparisons and a few for disputes. A full run of seven surfaces on two devices is a few hundred calls, so a full run happens monthly or before a release. A PR that changes one screen runs only that surface. Like every eval, this runs by hand, never in CI.

## Not settled by this proposal

- **Four axes or three.** Tyler named gamification and satisfying UX separately; they are kept apart because they fail differently (a reward can be well made and still be pressure). Merging G into X is the alternative.
- **"Limiting goals across life domains" (L6).** Read here as: few goals in focus at once across everything he is learning, with easy parking. If he meant a per-domain cap (work, health, …), L6 changes.
- **This is packaged as a skill,** `.claude/skills/quality-review/`, so any thread runs the same steps.
- **The anchor set** has to be gathered and ranked by Tyler before the first official run. A pilot on the iPhone skill page, whose rounds are already saved, would show whether three families land within a point of each other.
