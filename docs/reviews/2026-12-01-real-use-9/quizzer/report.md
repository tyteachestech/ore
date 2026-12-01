# Quizzer — four-day review run

## Coverage

Used the supplied release build in shared WebKit at commit b59e412cdb3ee86d8b0d90843407136ed162b64b, moving forward through December 1–4, 2026, Pacific time. Covered a whole keyboard-only Mac session, Later and its return, one-line Facts, a meaningful one-word error, second tries, real Explain grading and manual key-point marks, Ask from an exercise, missed lists, interrupted sessions, next-day drafts, the quick-quiz page, no-due practice, Dig from an ending, Forge afterward, and the next-day check-in. Completed one phone review journey without AI. These were compressed visits with deliberate clock advances, not four full-length human learning days. No source imports, native app launch/global shortcut, real iPhone keyboard, sync, skipped calendar day, or independent FSRS mathematical replay was tested. Dig's resulting idea map was viewed; diagram editing was not exercised. All writes were through the supplied app into the assigned scratch libraries, or test artifacts in this folder; no repository source files were changed.

## Findings

### 1. A different musical interval is accepted as a typo — S2, Mac and iPhone

**Cost to the learner:** a wrong answer receives the default Good suggestion. Following it records successful recall and can postpone the next review for months. This was the only confirmed new bug; it appeared on Day 2 and again on the phone on Day 4.

**Reproduce from a fresh page using the supplied test setup:**

1. Start a review containing a Fact. Reveal it with No idea, then open **Edit exercise**.
2. Save the question “For a piano chord, what interval above the root spans four semitones?” and answer “Major third”. This is controlled scratch content, deliberately edited through the UI to test a short answer with a meaningful one-word error.
3. At the answer field, type **Minor third**, submit, and select a confidence level if requested.
4. Inspect the suggested rating. On Mac, press Enter to accept it, then inspect the saved review. Use Undo afterward to avoid leaving the false success in the scratch history.
5. Repeat after reopening the exercise. On phone, keep the same page open while leaving and restarting review so the edited IndexedDB content survives.

**Observed:** Good is highlighted, the correct answer is shown beside the wrong one, and there is no second try. Mac's first check completed in 11 ms; the semantic grader was bypassed. The phone gives the same Good suggestion without AI. In contrast, “Perfect fifth” correctly leads to a second try, and correcting it to “Major third” suggests Hard.

**Expected:** “Minor third” must not count as knowing “Major third”. A minor third spans three semitones. Ask for a second try or leave the rating to the learner without suggesting successful recall.

**Reproduced:** Mac 2/2, including a fresh-page repeat; phone 2/2 in its separate library. The edited Mac exercise is 01M8REP9PMDF8GVT1PZNHRH7HZ; the phone exercise is 01M8REP9PKA67J0C4E4MNZV2MY. Their source titles remain those of the synthetic seed; this is not a claim that AI generated an incorrectly sourced piano exercise.

**Saved consequence:** the Mac review at 2026-12-02T21:03:13.323Z records answer “Minor third”, rating 3, and due **2027-03-15T21:03:13.323Z** (103 days). Undo at 21:03:14.078Z reverses it. The later corrected second try records rating 2 and due 2027-02-21T21:05:47.650Z. The phone's wrong suggestions were overridden with Again rather than accepted.

**Evidence:** [Mac first](d2-minor-matches-major.png), [Mac repeat](d2-minor-matches-major-repeat.png), [phone first](phone-minor-matches-major.png), [phone repeat](phone-minor-matches-major-repeat.png), [working second try](d2-second-try.png), [corrected answer](d2-second-try-corrected.png). Rating and due checks are in [verification.json](verification.json); compact canonical history is in [audit.json](audit.json).

**Suspected cause:** apps/desktop/src/fact-check.ts:44–49 allows two character edits based on the length of the entire phrase. “minor third” and “major third” pass that threshold. apps/desktop/src/Review.tsx:434 calls the semantic grader only when this local match fails. This differs from the fixed formula/operator cases F1063 and F1073 and the paraphrase rejection in F1025.

**Suggested fix:** preserve the fast path for normalized exact matches, but send non-exact lexical changes to semantic checking on Mac. Without AI, use a conservative mismatch/manual-rating path instead of treating edit distance as evidence of correct knowledge; guard this with the major/minor pair as well as benign spelling variants.

## UX misses

### A skill with nothing due cannot be practised

**Where:** Mac, Piano → Review this skill, after clearing its due exercises on Day 2; repeated on Day 4. I wanted another short piano review. The dialog opens, then returns to Home with a toast explaining that nothing is due in the selected skills and other exercises wait elsewhere. There is no **Practise anyway**, though source review offers it and successfully accepted an early review on Day 4.

**Expected:** the same explicit option to practise upcoming exercises within this skill, without switching to another skill or hunting for a source. This is a feature gap, not an established regression or a silent failure. A closer trace found “Getting exercises” by 409 ms, dialog close by 716 ms, and the explanatory toast by 1,024 ms; the initial silent-close suspicion was excluded.

**Suggested change:** extend the existing early-practice choice to a single selected skill with future exercises. It should be an explicit action, with the same scheduling behavior as source practice. Code inspection was needed to establish the limitation: apps/desktop/src/review-session.ts:269 only loads the early queue when a source is selected.

**Evidence:** [empty skill](d4-empty-skill.png), [earlier repeat](d2-empty-skill-review-repeat.png), [source practice](d4-source-practise.png), [timed trace](empty-skill.json).

## Known rows seen again

No confirmed recurrence. The Fact issue above is a new lexical false positive, not a reproduction of the fixed operator/bracket or paraphrase cases. Draft restoration, Undo, scoped reviews, and the subminute ending did not show the earlier reported failures in these journeys.

Excluded candidates remain explicitly corrected in the log: ordinary Tab followed WebKit's native button-skipping behavior while Option-Tab reached the ending actions; a phone tap targeted a historical rating dot rather than the Hard button; an early empty-skill observation missed its toast; and one source-practice claim preceded the final remaining new exercise. None is counted as an app bug. Missed-list rows are static question/answer summaries on both platforms, consistent with D373; they open nothing. Back/Escape returns to the ending.

## What passed

- One Mac session was rated entirely by keyboard: Enter, confidence digit, Later, No idea, rating digits and Escape; Option-Tab reached end-screen actions. No app-level failed key was confirmed.
- Later made no review entry; the selected Piano exercise returned after six other exercises with the same id.
- An Again exercise returned after three intervening ratings in quick quiz, in the same morning.
- One-line Fact grading showed “Reading your answer”; a distinct wrong short answer allowed a second try and its correction suggested Hard.
- Quick quiz opened through the native window's page label/event path, retained an interrupted draft across close/reopen, and stopped at the goal. Native window behavior and frame-by-frame transient content were not verified.
- Same-day review resumed; quick quiz restored the prior morning's Fact draft; a source-specific review restored the prior day's unfinished Explain exactly.
- Explain's AI marks were editable, and my Hard rating was recorded even when the grader proposed Easy. With an injected grade failure, the visible manual-marking fallback saved my chosen Good.
- Ask opened from an exercise, showed Thinking/Stop, returned a real answer, and closed back to the exercise.
- Mac and phone missed lists showed the relevant question and answer; their return controls worked.
- Dig from the ending saved the explanation and follow-up answers; Forge saved an active try; next-day review saved the reflection in the try's annotation history.
- Source review offered Practise anyway after its due queue cleared; an early Hard rating persisted.
- All 29 captured Mac rating responses matched the corresponding canonical rating and due date, including the subsequently undone Good; 28 ratings remained effective.
- All 18 recorded Mac ending snapshots matched the effective review and first-attempt-kept counts at their timestamp, including the revised zero-review ending after Undo.
- Each day's final Mac active minutes and new-exercise count matched the review files. Day 1's subminute ending stayed below one minute; the quick-quiz goal and Day 2 total above ten minutes were consistent with recorded credit.
- The phone's five ratings and their due dates persisted in its page's IndexedDB; its ending recorded five reviews and three kept. The seed directory is not the phone's write store.

## Where the minutes went

Review credit below comes from saved elapsed_ms, capped at three minutes per rated exercise and excluding Undo. It includes time spent waiting or inspecting the page during an exercise, so **do not add the waiting column to review credit**. Clock advances and driver pauses make this an accounting check, not an estimate of human productivity. Reading, adding and recovery were not continuously timed; unknown values are left unknown.

| Day | Saved review credit | Reading | Adding / making | Measured waiting | Lost / corrective effort |
| --- | --- | --- | --- | --- | --- |
| Dec 1 | 1:24.533; 4 ratings, 0 new | No dedicated reading visit | No additions | Fact 12.375 s; Ask ≤21.756 s, including inspection | No confirmed app-caused loss; keyboard investigation excluded |
| Dec 2 | 12:01.994; 15 effective ratings, 4 new | None separately timed | Edited one controlled Fact; duration unmeasured | Fact 10.337 s; second-try check 7.376 s | Wrong Good accepted once, then Undo and corrected retry; recovery duration unmeasured. No-due skill attempted |
| Dec 3 | 2:03.057; 4 ratings, 2 new | One minute advanced while reading attention-residue source; wall time unmeasured | Learning goal, Dig and Forge try; no imported source | Explain 9.374 s; Dig completion 12.902 s. Initial Dig wait unmeasured | No confirmed lost work |
| Dec 4 Mac | 2:28.206; 5 ratings, 3 new | None separately timed | Forge reflection; duration unmeasured | Explain checks 11.399 s + 10.387 s; check-in 1.338 s | No-due skill attempted again; source practice supplied the working route |
| Dec 4 phone | 2:05.171; 5 ratings | None | Edited one controlled Fact | All timed interactions under 0.4 s | Wrong Good suggestion twice; deliberately overrode it. Driver's mis-targeted tap excluded |

Mac final “today” responses reported due counts 159, 155, 158 and 159 across the four days. These are snapshots, not a monotonic backlog: days advanced and background enrichment added exercises. Every saved rating's exact due date is retained in the audit files; I did not independently reimplement FSRS or claim to have validated every unrated backlog item. Dig and Forge data were read back from skills/learning/digs.json, skills/learning/notes.md and the created try's annotations.tys-mac.jsonl. No full library dumps were saved.

## Felt slow

The long waits were AI-dependent: checking a brief Fact took up to 12.375 seconds; Explain took 9.374–11.399 seconds; completing Dig took 12.902 seconds. Waiting indicators were visible during the Fact/Ask checks. Ask's 21.756 seconds is an upper bound contaminated by inspection and must not be compared as a precise service latency. These observations are friction, not separately confirmed missing-feedback bugs.

Every valid logged action duration is below, slowest first. Most measure the press through a usable result, not the first paint of feedback. Invalid selector waits are excluded; the initial Dig request was not successfully timed. The empty-skill trace is sampled, so its times are observation bounds. No comprehensive 100 ms first-feedback claim is made.

| Day | Measured time | Action to observed result |
| --- | ---: | --- |
| 1 | 21,756 ms | Review: Ask reply; upper bound including inspection, visible Thinking / Stop |
| 3 | 12,902 ms | Close: Dig completion to idea map |
| 1 | 12,375 ms | Review: Fact semantic check; visible Reading your answer |
| 4 | 11,399 ms | Review: day-four real Explain check |
| 4 | 10,387 ms | Review: second day-four Explain check |
| 2 | 10,337 ms | Review: quick Fact check |
| 3 | 9,374 ms | Review: real Explain check to editable marks |
| 2 | 7,376 ms | Review: short wrong answer to second try |
| 4 | 1,338 ms | Review: save Forge check-in to exercise |
| 2 | 1,177 ms | Review: empty Piano review returns to Home |
| 4 | 1,024 ms | Review: empty-Piano explanatory toast (Getting exercises was visible by 409 ms; dialog closed by 716 ms) |
| 1 | 831 ms | Open: same-day resume |
| 2 | 814 ms | Open: quick quiz to usable exercise |
| 1 | 789 ms | Close: Escape halfway to ending |
| 2 | 577 ms | Quick quiz: rating transition 01M8REP9PFEWWQE0F8PY54MHEA |
| 4 | 377 ms | Phone Review: minor/major repeat |
| 4 | 318 ms | Review: rating 2 on 01M8REP9PMDF8GVT1PZNHRH7HX |
| 2 | 281 ms | Review: rating 1 on 01M8REP9PR0V1X3X4NNK8S4FG0 |
| 2 | 265 ms | Quick quiz: rating transition 01M8REP9PGZ3E3393PERRV6YA4 |
| 3 | 259 ms | Review: rating 2 on 01M8S5CNBCF7APJ8REQWWW6R2R |
| 2 | 254 ms | Review: rating 2 on 01M8REP9PV650H7MZHVXPPWA80 |
| 3 | 252 ms | Review: rating 3 on 01M8REP9QBNFSC8086QXTTCSJP |
| 4 | 250 ms | Review: rating 2 on 01M8VQSM6Q9NZHPYWMJ291GD1T |
| 2 | 245 ms | Review: rating 3 on 01M8REP9QGF6Z6H35W14C39T6K |
| 2 | 212 ms | Review: rating 3 on 01M8REP9QGF6Z6H35W14C39T6N |
| 1 | 211 ms | Review: rating 3 on 01M8REP9PJ0NQ9NMMPRKCVGF93 |
| 2 | 209 ms | Review: rating 3 on 01M8REP9QFV4E6TT3X9DMSF4BV |
| 3 | 202 ms | Review: rating 3 on 01M8REP9PR0V1X3X4NNK8S4FFZ |
| 4 | 201 ms | Review: source practice with nothing due |
| 1 | 198 ms | Review: rating 3 on 01M8REP9PQNSE0ZCSEBJM9JA0N |
| 2 | 186 ms | Review: rating 3 on 01M8REP9QGF6Z6H35W14C39T6P |
| 4 | 156 ms | Phone Review: chooser to exercise |
| 2 | 133 ms | Review: rating 3 on 01M8REP9PXP8X1SXK7EJTS9RSM |
| 4 | 132 ms | Review: rating 2 on 01M8S5CNBCF7APJ8REQWWW6R2R |
| 2 | 128 ms | Review: rating 3 on 01M8REP9PGZ3E3393PERRV6YA3 |
| 1 | 126 ms | Review: rating 3 on 01M8REP9PQNSE0ZCSEBJM9JA0M |
| 2 | 125 ms | Review: rating 3 on 01M8REP9QFV4E6TT3X9DMSF4BT |
| 1 | 123 ms | Review: rating 1 on 01M8REP9PWJGJVQANGC35GXS3V |
| 2 | 121 ms | Review: rating 2 on 01M8REP9PR0V1X3X4NNK8S4FG0 |
| 2 | 120 ms | Review: rating 3 on 01M8REP9QFV4E6TT3X9DMSF4BS |
| 2 | 119 ms | Quick quiz: rating transition 01M8REP9PPZ0WB8DSNFTQYG528 |
| 4 | 84 ms | Phone Open: start review |
| 3 | 63 ms | Close: session ending to Dig |
| 3 | 48 ms | Review: Explain without AI to self marks |
| 4 | 48 ms | Phone Review: minor/major comparison |
| 1 | 42 ms | Open: Enter from Home |
| 3 | 36 ms | Read: open attention-residue source |
| 4 | 36 ms | Phone Review: wrong short answer to second try |
| 1 | 33 ms | Review: Later to next usable exercise |
| 3 | 33 ms | Review: change Explain key-point mark |
| 3 | 32 ms | Close: Dig answer to next step |
| 2 | 13 ms | Review: corrected second try |
| 2 | 11 ms | Review: wrong-by-one-word Fact check |
| 1 | 5 ms | Review: one-line Fact submit |

## Artifacts and limits

[Chronological friction log](log.md), [Mac saved review audit](audit.json), [bridge responses](bridge-audit.json), [phone IndexedDB audit](phone-audit.json), and [verification results](verification.json). Screenshot filenames containing “trap” or “hard-tap” document candidates later excluded, not additional findings. Only my owned pages/context were closed; the supplied servers and shared WebKit were left running. No repository changes or fixes were made.
