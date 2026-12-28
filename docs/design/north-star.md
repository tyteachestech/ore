# Ore’s North Star

**“I’m becoming significantly better at the things I care about.”**

Tyler confirmed this order of priorities on December 14, 2026 ([decision log](../DECISIONS.md#purpose)).

| Role | What the learner should be able to say |
| --- | --- |
| The outcome | “I can do something better in my work or my life, and I can show you what changed.” |
| Why I return | “I enjoy learning this way. I want to come back.” |
| What I remember | “I can explain the idea in my own words when I need it.” |
| Where I learn | “Everything I need to learn and improve is in one place.” |

**When two ideas compete, ask what the learner will be able to do better.** For example, if someone recalls a principle but misses every chance to use it, help them recognize the right moment. More questions on the same wording would reward something they can already do.

Tyler is the first learner. Design for someone like him working toward a specific skill, with 10 minutes to an hour, an endless backlog and frequent interruptions. Some days they have time for one question. Some weeks the chance to use an idea never comes. Both are normal.

[What Ore optimizes for](what-ore-optimizes-for.md) turns this into requirements for a design. The [daily session](daily-session.md) describes how a day fits together. The [settled decisions](../DECISIONS.md) govern the app, especially D1, D122 and D144. The example, evaluation plan and development priorities below illustrate the direction and remain open for discussion.

## What progress looks like

[A year with Ore](first-year.md) follows the example below through the first ten minutes, a missed week, a new setting and a year of practice. It separates the experience we want from what the app can already do.

A creator wants to teach a technical idea in a short video. Their first outline lists three features in a row. In the Reader they mark a passage from *The Story Spine* about cause and effect. They choose **Try it** and plan to use it while outlining their next video.

Days later, with the passage closed, they explain why the order matters. Given an unfamiliar demo, they can pick the moment that should come next and say why. Then comes the part a quiz cannot tell us.

| First draft | What changed in the next script |
| --- | --- |
| “This app records your screen, transcribes it and edits clips.” | “I recorded a five-minute demo and got the name wrong. I found the mistake in the transcript, cut that sentence, and watched the gap close in the video.” |

The creator can point to the edit and explain the choice. On a different project, they try it again without a prompt. That second use is particularly convincing. Whether the video got more views is a separate question.

This is an example to test. Ore’s [generated library](../../apps/desktop/scripts/mock/seed.ts) already includes that reading and a plan to outline a video.

## What Ore has to get right

| Promise | How to tell |
| --- | --- |
| **I can trust it with my material.** | The source arrives whole or gives a clear next step. A slow import leaves the rest usable. After an interruption or conflicting edits, the learner can find their work and recover either version. |
| **Ten minutes feels worthwhile.** | Start easily, get a useful question tied to a goal, save each answer immediately and leave at any point. A growing backlog and a missed day carry no penalty. The learner owns their notes and final rating. |
| **I can tell what got better.** | The learner can name what they remembered, corrected or did differently. Everyday feedback stays quiet. Rare milestones earn a spotlight. Answer comparisons stay optional. No incentive to inflate a rating. |
| **Practice reaches my work.** | The learner spots a situation where the idea fits, chooses a move, tries it and adjusts. The app lets them say “Not yet” and move on. |
| **It feels at home on both devices.** | Keyboard, focus and undo behave predictably on Mac. Touch, gestures, text size, VoiceOver and haptics work on iPhone. The page stays calm while content loads. Every control serves a learning task. |

The check behind each promise, and when it last passed: [what Ore promises](../reviews/promises.md).

## Proposed way to judge progress

**Ask once a week outside the app, “What did you do differently this week because of something you learned in Ore?”** Start with the learner’s own words before opening any history. Pick the skill in advance so we also see weeks where nothing happened.

| Evidence | What it supports | What remains unknown |
| --- | --- | --- |
| A later explanation without hints, checked against the source | The idea stuck | Can they recognize where to use it? |
| A good decision on a fresh example, with a reason | They can adapt it in practice | Will they use it unprompted? |
| A specific account of a real attempt, including what changed | Reported use, even if the attempt failed | Did their work improve? |
| A before and after example judged against the skill goal, then another attempt | A visible change in the work and a chance to see whether it lasts | How much credit belongs to Ore? |

Track satisfaction separately. Ask what felt worth coming back for, then observe whether the learner chooses another session. A gem estimates memory strength. A rehearsal prepares a plan. A saved “I did it” entry records a report. Keep those distinctions when describing progress.

## Proposed next steps

**First, follow one skill through two real opportunities to use it.** Start with the video example if it fits Tyler’s upcoming work. Otherwise choose a skill with two upcoming opportunities. Allow about two weeks and extend if work moves. This is a proposed product trial, with no new tracking or screens.

1. Keep the first draft privately. Set a concrete goal such as “Make each step of a demo follow from a problem the viewer just saw.” Pick a relevant source and use Ore as usual. Observe whether the learner discovers Try it without coaching.
2. On a later day, ask for the principle from memory and give a different case. See what Review and Forge contributed. Leave room for the learner to skip rehearsal.
3. After each opportunity, ask what changed before showing the plan. Compare the work against the goal. For each transition, ask “What problem made the next step necessary?” Note where Ore helped, got in the way or was forgotten.
4. Write one short record per opportunity. Keep any work samples private. A missed opportunity and a lack of opportunity have different explanations.

| Goal and opportunity | What came back unaided? | What changed in the work? | What felt worth repeating? | First point of friction |
| --- | --- | --- | --- | --- |
| First opportunity | | | | |
| Different situation | | | | |

**How to read the result.** Look for a specific change the learner can explain from memory and use again in a different situation. One such example warrants a second trial with someone else. If the same obstacle gets in the way twice, prototype a fix for that obstacle. If there was no chance to apply the idea, choose a better task. Two attempts can guide a design choice. They cannot establish that Ore caused an improvement.

**In parallel, protect trust.** Use a generated library shared between two isolated test devices. Edit one note offline on both, interrupt a save, reconnect and recover both edits. Check that a rating survives exactly once. Record build and device. Use the [existing checklist](../reviews/2026-12-12-ore-improvement.md) for hardware checks and [speed targets](../guides/bench.md). A browser result cannot settle how the phone feels.

**Then pick one change from the first break.**

| If we see this | Next move |
| --- | --- |
| Lost work, a broken source or a blocked session | Reproduce it on generated data and fix it first. |
| They remember the wording but miss a new case | Inspect the exercise and its rubric. Add that case to the [question evaluation](../guides/question-eval.md) before changing the prompt. |
| They know what to do but forget at the moment of work | Compare the existing check-in with a cue tied to their actual plan. Show different designs to Tyler before building. |
| They use the idea but leave unsure what improved | Compare a quiet reflection with an optional look back at an earlier attempt. Check that each helps them name the change. |
| They learn, enjoy it and use it again | Repeat with another professional and a different skill before generalizing. |

## How to choose future work

For a proposal, finish this sentence. **“When ___, the learner struggles to ___. We saw ___. We’ll know this helped when ___.”** If the problem is still a guess, try observing it first. Choose the smallest change that addresses it. For meaningful interface choices, show alternatives and their trade-offs.

Preserve the free learning experience and file ownership. Hosted import and AI can remove a real barrier for someone without an awake Mac or an AI plan (D355). Revisit their priority when that barrier blocks the intended learner. Defer new reward systems, dashboards and broad redesigns until we know which moment needs help.

### Where to check the current behavior

- [Learning system](learning-system.md) describes the original proposal. D322, D324 and D412 and the current [Forge](../../apps/desktop/src/Forge.tsx), [Rehearse](../../apps/desktop/src/Rehearsal.tsx) and [Review](../../apps/desktop/src/Review.tsx) show what shipped since.
- [Then and now](../../packages/core/src/sessions.ts) compares answers to the same question. [Practice variants](../../packages/core/src/ai/prompts/variant.md) ask about a fresh case. These answer different questions about learning.
