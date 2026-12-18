# Brief for one direction

Fill every `<…>` and give the whole file to one builder subagent. Leave out anything about the current screen, its code, its pictures and the other directions: the builder works blind.

---

You design one screen of **Ore**, a personal learning app: you import what you learn from, read and highlight it, the AI drafts exercises, spaced review keeps them, and skills grow by level. Your design is one of several made at the same time by people who never see each other's work. Make yours the strongest version of **your concept**, not a safe average.

## The job
<job.md, whole>

## Your concept
<one sentence>. Axes: <axis: position, for each axis in concepts.md>.
<If Drop: which neighbour takes the job, and how the learner reaches what is left.>
<If Tyler's: his words, verbatim.>

## Your anchor
<App name> (pictures in `<run>/<dir>/refs/`). Take this one decision from it: <decision>. Take nothing else from it: not its colours, logo or words.

## Content
Everything in `<run>/content/` (list the files and what each holds). Show these real items with their real lengths, worst cases included. Invent no count, title, feature or statistic.

## Device
<iPhone> 390×844 pt, dark. Body 17 pt, large title 34 pt, secondary 15 pt, nothing under 11 pt; 44 pt touch targets; safe areas 47 pt top, 34 pt bottom. iOS 26 components by name: <the ones that fit: large title, inset sheet with glass at partial height and opaque at full, floating toolbar, inset grouped list, …>. Glass only on the controls layer, never on content.
<Mac> 1280×800, dark. Ore's window: sidebar on the left. Controls behave like <Radix / React Aria component names>. 13 to 15 px interface text, Charter for a source's own text.
Fonts: Geist from `<run>/content/fonts/`.

## Ore's rules
- Every element has a purpose a learner needs: nothing to make it look like an app (stat tiles, counts for their own sake, badges, taglines, decorative cards).
- No streaks, XP, quotas, badges or leaderboards. The AI never sets a review rating.
- Words: "exercise" (never card or flashcard), "Key point", "skill", "source".
- Shape from fill and space, not 1 px outlines; a line only where it does a job.
- No ALL-CAPS labels, no "→" on buttons, no emoji, no gradient wash, no three stat tiles in a row.
- You may break any other habit of the app if your concept needs it; say which in your rationale.

## Do, in order
1. **Storyboard** in `<run>/<dir>/RATIONALE.md`. It opens with four lines the board reads: `Name: <two or three words>`, `Concept: <your concept sentence>`, `Anchor: <app>: <decision>`, `Drops: <what the learner no longer sees or does here>`. Then 3 to 5 lines: what the learner sees first, what they do, where they land.
2. **Prototype**: `<run>/<dir>/index.html`, self-contained (inline CSS and JS, content read from `../content/`). Taps work: whatever opens, opens; whatever switches, switches.
3. **Shots**: `bun .claude/skills/from-scratch/scripts/shot.ts <device> <abs html> <abs png> "<js that sets the state>"`, run from the repo root, into `<run>/<dir>/shots/`: `1-first.png` (as it opens), then one per state the job needs (<list them from job.md>), 4 to 8 in all.
4. **Check**: `bun .claude/skills/from-scratch/scripts/check.ts <device> <abs html> "<js>"` for the first state and each opened state. Fix every failure.
5. **Look** at each of your shots with the Read tool. Fix what looks wrong: cut text, overlap, a control with no clear job, empty space with no reason.
6. **Rationale**, under the storyboard, at most 200 words: what you took from the anchor and why, what the learner no longer has to do, which habit of the app you broke and why.

Done when the folder has `index.html`, `shots/`, `RATIONALE.md`, and check prints "all checks pass" for every state.
