# What Ore optimizes for

The requirements every design starts from and is judged by. Read it before designing or changing anything the learner sees, does or is rewarded for. The [North Star](north-star.md) says where Ore is going; this page says what a design has to do to get there. [Decisions](../DECISIONS.md) win where they differ.

Built from what Tyler has said since October, with the open points settled on 2026-12-28 (D471).

## In one sentence

Ore helps an ambitious adult get better at the things they care about **as fast as the science allows, and enjoy it enough to come back every day**. Better means they do something differently in their work or their life: a goal can be about anything they care about, and so can the examples and tries.

When two of these pull apart, the higher one wins:

1. **It changes what the learner can do.** Learning science decides how.
2. **They want to come back.** Motivation, game design and delight.
3. **It takes less effort than doing it alone.** Clear UX, and AI that removes the chores and leaves the thinking.

## The four fields a design draws on

Tyler built a [guidebook](../guidebooks/README.md) for each. Open the one your design leans on and read that chapter's "If you're designing a learning system" section.

| Field | What it decides | Start at |
| --- | --- | --- |
| **Learning science** | What the learner does with their mind, when things come back, how practice becomes skill | The [design reference](../guidebooks/learning-science/Learning-Science_Design_Reference.md): rules, anti-patterns, effect sizes |
| **Teaching** | How an explanation, example, hint or tutor answer is written | [Teaching](../guidebooks/teaching/Teaching.md) |
| **Gamification and motivation** | Goals, feedback, progress, rewards, what makes a habit | [Gamification](../guidebooks/gamification/Gamification.md) ch. 2 (motivation), 5 (progress), 11 (when to use a game element at all) |
| **UX and UI** | Hierarchy, controls, words, motion | [UX and UI Design](../guidebooks/ux-ui-design/UX%20and%20UI%20Design.md), then `apps/desktop/AGENTS.md` |

## The loop every design serves

Learning a skill is mostly trying it and reflecting, not only remembering it (D1, D127). A design names the step it helps and shows how the learner gets to the next one. These steps are also the most common things people do in Ore, so design around them first.

| Step | What the learner does | What a good design makes happen |
| --- | --- | --- |
| **Aim** | Says what they want to be able to do | One goal per skill, in their words, about doing (D102). Few things in focus at once |
| **Take in** | Reads, watches, listens; marks what matters; asks questions | Marking leads to a task: a question, a note, a try. An open question gives the next reading a reason |
| **Recall** | Answers from memory, in their own words | An attempt comes before the answer, then feedback and why. Produce, don't pick from options. It comes back days later, on a new case |
| **Connect** | Builds the skill note: own examples, links, diagrams | Their own thinking counts for more than copied text. The note grows from recall and use |
| **Try** | Plans one use: "When…, I'll…" | One try at a time, small enough for this week (D322) |
| **Use and reflect** | Does it for real, then says how it went | Saying "Not yet" is fine. Reflecting takes one or two short answers and ends in "Next time I'll…", which becomes the next try (D148) |
| **See it** | Notices what got better | Names one true thing: what they now remember, explain or do differently |

The step people skip is from knowing to doing. So every session comes back to the current try, one tap to skip. "Did you try it?" is still asked at most once a day and not just after a write-up (D456); the rest of the time the session shows the plan or the next try.

## Hooked in a good way

Tyler wants Ore to be addicting. The test for every pull: does the learner come back **because the time felt well spent**, or because they fear losing something? Only the first belongs in Ore (D62).

- **Competence is the engine.** The strongest reward is seeing yourself get better. Show it, and make it felt: motion and sound over a sentence to read (D352).
- **Reward what today's session did**: a memory kept, a hard one won back, a try made, a reflection written. The backlog never empties, so it is never a score or a debt.
- **Every session is winnable in ten minutes**, starts in one step, ends well, and counts even when cut short. A missed day costs nothing.
- **Give short-term and long-term progress each a place**: what changed today, and how far the skill has come since the start. Progress has two kinds (Tyler, 2026-12-28, D-new-progress). **Memory** is a line that builds up: each recall lifts it, its slope gets gentler, and what they've built stays drawn. Someone seeing it for the first time must be able to read it without a caption (Tyler, 2026-12-29: "Hops is hard to interpret"). **Use** is what they did with it: optional to report, never missed when it isn't, and a gem means "I used this for real" and nothing else. A skill says what they have shown: Explained, Applied, Used, Part of how I work. Keep the big moment for a first real use, keep an ordinary recall quiet, and never show one total for memory, which can fall while they learn.
- **Curiosity pulls forward.** An open question, a try waiting to be used, a next reading with a reason.
- **Effort is respected.** When it is hard, say why hard helps. A miss is part of learning.
- **Plan for week eight.** Novelty fades; growth in the skill is what stays fresh.

Ore has no streaks, XP, quotas, badges, leaderboards, random rewards or guilt (D23, D62).

## How it feels

- **A calm productivity app on the surface, with the game in its structure.** Goals, a visible next step, feedback and progress do the work a game does. The look stays with Linear, Raycast and T3 Code. This is how Tyler's "more like a game but in a subtle, classy" way and "push more towards productivity app" fit together.
- **Quiet all day, with a few hero moments.** Everyday feedback is small. Rare milestones earn animation and sound, and they feel like gaining, never like a countdown or a caption ([key moments](brand.md)).
- **Show before tell.** A picture, icon or glyph over words; one short line at rest and the detail on hover or click. Too much text is the most common reason a design was sent back.
- **Everything on screen has a job** in learning (the purpose rule, root `AGENTS.md`).
- **Mature and subtle.** Playful in a grown-up way; never loud, childish or like a slot machine.

## Judge a design

Answer each in one line, with what on the screen proves it. A "no" on 1 to 4 goes back to the drawing board.

1. Which step of the loop does this serve, and what can the learner do better because of it?
2. Does the learner do the thinking (recall, explain, decide, try) while the app does the chores?
3. Is there one obvious next step, and does it lead toward using the skill for real?
4. Would it still pull them back with a huge backlog, after a missed week, and in week eight, with no fear of loss?
5. What does the learner feel they gained here, and can they tell without reading a sentence?
6. Which evidence backs it (a guidebook chapter or research brief), and which part is a guess?
7. Does it work in ten minutes, on a bad day, with one hand on the iPhone?
8. What did you remove? Cut whatever fails the purpose rule or adds a second goal to the screen.
9. Is it built from what the skill needs rather than from the screen that exists? For a new screen, compare far-apart directions before polishing one.

For a proposal, also finish the sentence in [How to choose future work](north-star.md#how-to-choose-future-work).

## Where the detail lives

- The person and a day's session: [`daily-session.md`](daily-session.md). Voice, colour, motion and key moments: [`brand.md`](brand.md).
- What the motivation evidence says about Ore today, and its weak spots: [`2026-12-22-motivation-assessment.md`](../research/2026-12-22-motivation-assessment.md).

When Tyler has to repeat a requirement that should be here, add it here in that PR.
