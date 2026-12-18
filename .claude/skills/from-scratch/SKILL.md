---
name: from-scratch
description: Make wild designs for Ore from scratch, whole learning loops first (designed and trialled as hypotheses), then screens inside the loop Tyler picks, from the screen's job, one dropping or merging it. Use before redesigning a screen, when quality-review's baseline challenge needs directions, or when a screen has plateaued or feels wrong. PROPOSAL until Tyler adopts it.
---

# From scratch

**Proposal, not adopted.** Until Tyler says yes (a D-number), use it only when asked.

Polishing a screen finds the best version of that screen, a local maximum. A screen can also be the best version of the wrong loop. So this skill works in two stages: **loops first**, then **screens inside the loop Tyler picks**. It only makes designs; `quality-review` grades them, blind. Why each rule is here: `docs/research/brief-from-scratch-design.md`; the loop parts and their evidence: `docs/research/brief-learning-loop-parts.md`.

A run lives in `/mnt/project-files/from-scratch/<name>-<yyyy-mm-dd>/` (pictures never go in git). A loop run holds `loops.md`, `task.md`, `content/`, one folder per loop and `trial.md`; a screen run holds `job.md`, `content/`, `concepts.md`, one folder per direction (`a/`, `b/`, …), `board.html`, `board.png`.

**Which stage.** If no loop is picked for the work this screen serves (none saved in project memory, or Tyler asks to rethink it), run the loop stage first. Screen runs happen only inside a picked loop, and Home and feeds come after the loop's own screens, since what they point to depends on it. A screen run started before a loop is picked says so in its report.

## Rules

- **Job before screen.** Whoever writes the job and every builder work blind: they never open the current screen, its shots, its component code or the decisions about its layout. Only the board and the spread check put the current screen beside the directions.
- **Two axes apart.** Every direction differs from every other on at least two axes in `concepts.md`. Colour, type and spacing are never axes.
- **Slots.** Every run has: **Drop** (the job is done elsewhere: the screen goes, or merges into another), **Far** (anchored to an app from outside learning and productivity), **Native** (anchored to the platform's own app for this kind of job), and **Tyler's** when he has an idea (built from his words by the same brief). 4 to 6 directions in all, never more.
- **One anchor each.** One real app per direction, no app used twice, with the one decision taken from it. Several references in one direction average out.
- **Same content.** Every direction shows the same real items, worst cases included. A builder never invents a count, a title or a feature.
- **Binding rules.** A direction may bend a style or layout decision (rules are defaults) if its rationale names the decision and why. It keeps the purpose rule, the core promise (D122), D21 to D23 and the words in `apps/desktop/test/names.test.ts`.

## Loop first

The learning loop (how a source becomes a skill he can use) is a hypothesis, not a given. Ore's current loop is one candidate.

- **L1. Loop parts.** Copy the table from `docs/research/brief-learning-loop-parts.md` into `loops.md`: each candidate part (sources side by side, synthesis away from the source, closed-book recall, notes while reading, highlighting, mapping, …) with the research for and against it. Add any part the task raises, with a source; check anything marked *to verify* (`docs/guidebooks/learning-science/` first, then Consensus or PubMed). Done when every part has evidence on both sides or says none was found.
- **L2. Task.** Write `task.md`: one full task in his words, start to finish, on real content ("read a chapter of a book and add it to your skill"), and the moment a week later when it pays off. Every loop is designed and graded on this task.
- **L3. Loops that disagree.** In `loops.md`, pick 2 to 4 loops that disagree on purpose: each takes a different stand on at least two contested parts (for example, A keeps sources side by side while he writes; B closes the source and has him write from memory, then checks against it). One is Ore's current loop as it stands, so the others are compared with it. Each loop gets one sentence, the parts it keeps and drops, and the bet it makes ("writing away from the source costs effort now and pays at a week").
- **L4. Build loops blind.** One subagent per loop, all in one message, with `LOOP-BRIEF.md` filled in. Each builds the task as a short storyboard of static screens (`frames/1.html`, …), one per step he takes, with the same content, plus shots and `RATIONALE.md`. Screens stay rough: the loop is under test, not the look. Done when each loop folder has its frames, shots and a clean `scripts/check.ts` on every frame.
- **L5. Grade on the task.** Hand the loop run to `quality-review`, which grades each loop on the whole task (its learning-science and motivation axes on the full storyboard, then blind pairwise between loops) before any single screen is graded. Done when the grades are in the run folder.
- **L6. Real-use trial.** AI grades rank how a loop reads, not what he remembers. Fill in `TRIAL.md` as `trial.md` for the two loops Tyler shortlists, and give it to him: about a week of real reading in each, then a closed-book check. Tyler picks the loop from the trial (and the grades); save the pick, the trial's numbers and why to project memory. Then screen runs start, inside that loop.

## Screens inside the picked loop

1. **Scope.** The surface, the device (iPhone 390×844, Mac 1280×800 or both), and why now. If Tyler gave his own idea, copy his words into `job.md` under "Tyler's idea" now, before anything else shapes them.
2. **Job.** A fresh subagent writes `job.md` from `docs/design/north-star.md`, `daily-session.md`, `learning-system.md` and the decisions about what the learner does there, never the UI code: who arrives, from where, at what moment of the day; the one thing they come to do; what else they come for, ranked; what they must see and reach; where they go next; what they can do better afterwards; and the neighbouring screens that already carry part of the job (Drop needs them). Done when it fits in 30 lines and names no current control, tab or layout.
3. **Content.** Export the real items into `content/` (JSON or Markdown, pictures, the Geist fonts from `apps/desktop/src/fonts/`) from the seeded mock library (`apps/desktop/scripts/mock/`) or a test library (`docs/guides/test-libraries.md`). Add the worst cases: the longest title, none, many. Done when no builder needs to invent data.
4. **Concepts.** In `concepts.md`, first a box of 4 to 6 axes with 3+ positions each. Start from these and add the job's own: where the job lives (its own screen, merged into a neighbour, a moment inside another flow, no screen); what organises it (the thing, time, the goal, the next step, a conversation); what comes first; how it moves (one long page, pages to swipe, a canvas, a chat, one thing at a time); who leads (the learner or the AI). Then list ten one-line concepts, each with how typical you think it is (a percentage); at least two under 10%. Pick 4 to 6 that fill the slots, each a different cell of the box, and write each as one sentence with its positions. Done when every pair differs on two axes.
5. **Anchors.** For each direction, find its app on Mobbin (`search_screens`, `search_flows`, `search_sections`, platform set), one screen per query, by the kind of app and what is on screen, never by "clean" or "modern". Far looks in fitness, music, maps, banking, cooking, travel or games; Native in Apple's own apps (Notes, Reminders, Health, Fitness, Books, Journal) or, on the Mac, the best-app list in `apps/desktop/CLAUDE.md`. Save 1 to 3 pictures from `image_url` into `<dir>/refs/` and write the decision taken ("from Things: the day's list is the whole screen"). Name the controls from a component kit: on iPhone the iOS 26 components by their HIG names (large title, inset sheet, toolbar, inset grouped list); on the Mac Radix (Ore's own), then React Aria and the shadcn registries (`shadcn` MCP in `.mcp.json`) for how a control behaves. Code may be copied only from the permissive sources in `docs/references.md`. Done when every direction has its own app, picture and decision.
6. **Build blind.** Launch one subagent per direction, all in one message, each with `BRIEF.md` filled in for its direction and nothing about the current screen or the other directions. Each writes a storyboard first, then a static prototype, shots and a rationale, and runs `scripts/check.ts` until it is clean. Done when every direction folder has `index.html`, `shots/`, `RATIONALE.md` and a clean check.
7. **Spread check.** A fresh subagent sees every direction's first shot, unlabelled and shuffled, and the current screen's, labelled, and answers: which two are most alike, and which is closest to the current screen. If a pair fails the two-axes rule, or a direction is the current screen in new clothes, rebuild that one with a sharper brief, once.
8. **Board.** `bun .claude/skills/from-scratch/scripts/board.ts <run>` builds `board.html` and `board.png`: the current screen first, then each direction with its sentence, anchor, what it drops and its shots in a row.
9. **Hand over.** `quality-review` takes the run folder for its "Challenge the baseline" steps 3 and 4: code checks and blind pairwise votes on the directions and the current screen. Then Tyler picks or remixes at full size; merging the best parts is allowed and often wins. Save his pick and why to project memory; the pick is the new baseline for any polish.

## Report

A loop run opens with the loops (one sentence and one bet each), their grades on the task, and the trial plan waiting on Tyler. A screen run opens with the board and one line per direction (its sentence, its anchor). Then what each drops or bends, and what waits on Tyler.
