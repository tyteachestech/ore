# A year with Ore

**Experience proposal · December 14, 2026**

The [North Star](north-star.md) is settled. This story imagines how someone might get there. The dates give the story a pace. They are neither deadlines for the learner nor a release plan.

> On day one, I change a sentence. A year later, I can see the problem in someone else’s script and teach them how to fix it.

Imagine you make short videos about technology. You know the tools cold. Viewers still ask, “Why would I use this?” You want to get better at making every step of a demo feel necessary. Your next script is due Thursday.

## The first ten minutes · “I can use this today.”

You open Ore on your Mac with a half-written script and one article about storytelling. You paste the article. The example you came for is intact, right under its heading. While the questions are still being prepared, you read a line about cause and effect. You select it.

You want to remember the principle **and** use it on Thursday. In this version of the story you choose **Try it** and write, “Before I show a feature, give the viewer a reason to want it.” Then you switch back to your script.

| When you opened Ore | Ten minutes later |
| --- | --- |
| “This app records your screen, transcribes videos and lets you edit text.” | “I just recorded a perfect take and said the client’s name wrong. Can I fix it without recording the whole thing again?” |

You close Ore because you want to write the next line. That counts as an exceptional first session. You have a better opening, a reason for the edit and a passage you can find again. You can leave the rest of the article unfinished.

You also want to remember why this works. Turn on **Key point** beside **Try it**. Add **Question** and write “How early should I show the mistake?” Your plan stays put. On Thursday, if no review or other prompt needs your attention, the line under your goal can reopen that plan in Forge. You can also find it through the skill.

## The next morning · “I thought I understood that.”

You have three minutes on your phone. Yesterday you also marked a Key point about consequences. Suppose its exercise is ready. It asks, “What makes one step lead to the next?” You confidently answer, “Show the steps in order.”

Reading the passage again, you see the gap. Chronology tells the viewer what happened next. Cause and effect tells them why. You choose **Again**. The train arrives. That answer is already saved.

If you saved only the plan, the morning can be quieter. Seeing what you meant to try and getting back to the exact paragraph would be enough. The experience fails if you have to wonder whether Ore lost your work.

## Thursday · “I caught myself doing it.”

The new opening works. Twenty seconds in, you start touring the toolbar again. You stop recording and ask, “What does the viewer need right now?” They need to locate the wrong name. You show search and cut the rest of the tour.

Back in Forge you write, “The hook worked. I lost the thread after the first cut.” Your next plan is sharper. **“Before recording, cover every feature name. Can I still tell what problem each scene solves?”**

The useful reward here is hearing how much better the second take sounds. Ore can help you remember why. It has no basis to declare that the video succeeded.

## A month in · “That used to trip me up.”

Most days you have ten minutes. Some days it is an hour. You start easily, get a mix of older ideas and something recent, and stop with plenty left. A short session still has a satisfying ending.

On a rare **Then and now** milestone, you choose **Compare answers**. There is your old line about showing steps in order. Today you wrote, “By the time I show search, the viewer should already be wondering where the bad take is.”

That contrast earns the warm celebration. On an ordinary Tuesday, the next question arriving without a pause is the better reward. The two answers show a change in your explanation. Thursday’s cut is separate evidence that you used it.

## After ten days away · “I know where to pick up.”

You have been on a shoot. Your library grew while you were gone. On iPhone, with exercises due, you take the two-minute review. There is no interview about the plan you left unfinished. You finish a question, put your phone away and get on with the day.

That night, you reopen a long, half-read article on Mac. You try to recall where you stopped, then use **Remind me** to recover the thread. You recognize your last note and continue. The best possible outcome is that the gap feels ordinary.

## Three months · “I know when to break the rule.”

A colleague asks for a ten-second clip showing where to turn off a setting. You start inventing a story, laugh and delete it. The viewer already has a problem. You show the switch.

Later you do a **Dig**, explaining the whole skill from memory. Your rule has changed from “Always open with a problem” to “Find out what question the viewer already has.” You can explain why two good demos need opposite openings. A useful practice question now gives you a case where your favorite technique would get in the way.

## Six months · “My library helps me make a decision.”

You are teaching a live workshop. You remember an example from a podcast, a diagram in a PDF and the mistake you made in that first demo. You can get back to the minute, the page and your own words. The sources disagree about how much context beginners need.

You decide to show a failed result, ask the room what they would try, then demonstrate the fix. When the room guesses correctly, you skip a section. Your judgment has traveled from a scripted video to a live audience.

## One year · “I can teach this now.”

A new creator sends you a rough cut. You watch it once, without opening Ore. At 0:18 you pause.

> “You’re explaining search here. Move the clip where you say the wrong name ahead of it. Now I want to know how you’ll find that moment.”

They try it. Together you watch both cuts. They spot a second place to make the same change without your help.

Later, you open Ore to look up the original passage. Your first plan is still there. This time you are curious about a different skill, how to give feedback that lets someone discover the next edit themselves.

**That is the year-one test.** Can you recognize the problem in unfamiliar work, make a better choice, explain when the technique would fail and help someone else see it? Doing that unaided is a success for Ore. Returning with a harder question is a reason to keep it.

## What the current app can support

The scenes and sample answers are fictional. These are the mechanics behind them. The [decision log](../DECISIONS.md) governs exact behavior.

| Moment | Exists today | What we still need to observe |
| --- | --- | --- |
| First visit | [Home](../../apps/desktop/src/Home.tsx) invites a first import. [Highlight handling](../../packages/core/src/ai/enrich.ts) distinguishes Key point and Try it. | Can someone make one useful change with a single source and find their intention again before any review is due? |
| First use | [Forge](../../apps/desktop/src/Forge.tsx) holds a plan, rehearsal and reflections. [Review](../../apps/desktop/src/Review.tsx) can ask about an earlier active plan in a full session (D324, D412). | Does the idea occur to them while doing the work? Did rehearsal help? |
| First month | [Then and now](../../packages/core/src/sessions.ts) pairs a successful written answer with a miss or guess on the same question from at least 21 days ago. It appears at most once in 28 days (D248). | Does the comparison reveal something specific? Can an ordinary session feel worthwhile without it? |
| Coming back | [Home](../../apps/desktop/src/Home.tsx) can offer a short review after missed days. [Reader](../../apps/desktop/src/Reader.tsx) can help resume eligible unfinished reading on Mac (D365, D408). | Can someone leave mid-task and return on their own terms, even with a large backlog? |
| Growing judgment | [Dig](../../apps/desktop/src/Dig.tsx) invites a whole explanation. [Practice variants](../../packages/core/src/ai/prompts/variant.md) can change the case (D325, D66). | Can someone act in a different setting and recognize when the idea does **not** fit? |
| A year | Sources, notes, previous attempts and reflections can give the learner material to look back on. | A private comparison of two pieces of work can show a change. It cannot tell us how much credit belongs to Ore. |

## The first decision this story gives us

**Can a single passage make it from the Reader into the learner’s next piece of work?** Start here because a learner can have a valuable idea before they have a review habit.

Try the [two-opportunity pilot](north-star.md#proposed-next-steps) with one change. Start with a short, unfinished source in an empty test library. Give the learner the task, “Use one idea from this to improve your next demo.” Leave the controls unexplained. Record which mark they choose and what they expect to happen next.

At the next work session, let them start normally before asking about Ore. Afterwards ask what changed, then ask them to find the passage or plan. Separate spontaneous use from finding it after a prompt. Repeat with a different work opportunity.

| What happens | What it tells us to explore |
| --- | --- |
| The work improves and they can explain why, even if they never reopen Forge | Preserve that light touch. Learn what made the idea stick. |
| They expect practice and get only a plan, or expect a plan and get practice | Compare ways to explain the choices at the moment of highlighting. |
| They chose the right mark but cannot find the plan again | Compare a route from the source with a route from the skill. |
| They find the plan and recite the rule but cannot change the work | Try a more realistic example or a contrasting case in rehearsal. |
| The opportunity never came up | Pick a task with a real occasion to use the idea before drawing conclusions. |

These are hypotheses for design review. There is no commitment here to a new screen, a new reminder or a change to the review schedule.

### First desktop walkthrough · December 14, 2026

I used the desktop UI in Chromium with the real CLI, a new empty test library, simulated desktop services and AI off. This checks the path through the app. It cannot tell us how a first-time learner would interpret it.

1. I pasted a short article, chose Storytelling & Writing and left the article unfinished. I marked “Give the viewer a reason to want the next step” as Try it and typed a plan for Thursday’s video.
2. The confirmation said “Highlight note saved”. I opened Home and reloaded. With nothing due, it said “All caught up. Read something new.” The source and skill were both visible.
3. I found the exact plan on the skill page under Trying now, in Forge and in the source’s Collected tab under To try. A second source added without a skill still saved its plan. A route through a particular skill assumes the source has one.

## What we chose after the walkthrough

Tyler chose **D and C** on December 14, 2026. The first lets you keep several intentions on the same words. The second makes a plan easy to find when nothing is due. The walkthrough above records the earlier behavior.

| If you… | What follows |
| --- | --- |
| Turn on all three marks | One passage appears in three places in Collected. The ordinary note, question and plan can each say something different. Search returns one highlight. |
| Answer the question | The plan stays active. Writing down the plan alone adds no use and starts no review. |
| Turn a mark off | Its text and history stay with the passage. Search and Ask stop using the hidden field. Turn it on to recover it. Removing the whole highlight hides every mark together. |
| Write a reflection after an exercise exists | Forge keeps the reflection. The exercise retains its wording and schedule. A passage already covered as part of a grouped exercise also counts. |
| Choose a plan on a source without a skill | Find it in Collected under To try. Filing the source under a skill gives it a route through Forge. Only one plan per skill is active. |
| Hide the Home suggestion | Show plan brings it back on this device. The skill, Forge and the existing review check-in still work. |
| Work across devices | Update both apps before editing the same passage. Older versions see one mark. Newer versions can recover added fields from the log after an older save. Simultaneous offline edits still use the winning revision, so one edit can supersede another. |

**Next observation.** Give someone the unfinished demo again after a break. Let them work without mentioning Forge. Can they find the plan, use the technique and explain why they changed the opening? Watch whether a second mark helps, whether the plan on Home is the right one and whether an earlier exercise already covers what they learned. A successful click alone cannot answer those questions.
