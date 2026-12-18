---
name: from-scratch
description: Make wild designs for an Ore screen from its job, never from the current screen, one of them dropping or merging the screen. Use before redesigning a screen, when quality-review's baseline challenge needs directions, or when a screen has plateaued or feels wrong. PROPOSAL until Tyler adopts it.
---

# From scratch

**Proposal, not adopted.** Until Tyler says yes (a D-number), use it only when asked.

Polishing a screen finds the best version of that screen, a local maximum. This skill looks for a different screen. It only makes directions; `quality-review` grades them, blind. Why each rule is here: `docs/research/brief-from-scratch-design.md`.

A run lives in `/mnt/project-files/from-scratch/<surface>-<yyyy-mm-dd>/` (pictures never go in git): `job.md`, `content/`, `concepts.md`, one folder per direction (`a/`, `b/`, …), `board.html`, `board.png`.

## Rules

- **Job before screen.** Whoever writes the job and every builder work blind: they never open the current screen, its shots, its component code or the decisions about its layout. Only the board and the spread check put the current screen beside the directions.
- **Two axes apart.** Every direction differs from every other on at least two axes in `concepts.md`. Colour, type and spacing are never axes.
- **Slots.** Every run has: **Drop** (the job is done elsewhere: the screen goes, or merges into another), **Far** (anchored to an app from outside learning and productivity), **Native** (anchored to the platform's own app for this kind of job), and **Tyler's** when he has an idea (built from his words by the same brief). 4 to 6 directions in all, never more.
- **One anchor each.** One real app per direction, no app used twice, with the one decision taken from it. Several references in one direction average out.
- **Same content.** Every direction shows the same real items, worst cases included. A builder never invents a count, a title or a feature.
- **Binding rules.** A direction may bend a style or layout decision (rules are defaults) if its rationale names the decision and why. It keeps the purpose rule, the core promise (D122), D21 to D23 and the words in `apps/desktop/test/names.test.ts`.

## Steps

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

Open with the board and one line per direction (its sentence, its anchor). Then what each drops or bends, and what waits on Tyler.
