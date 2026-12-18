# Loop brief (fill in, one per loop)

You are building one learning loop for Ore, a Mac and iPhone app where one person reads his own sources and turns them into skills he can use. You build the loop, not a polished screen. Other builders are building other loops for the same task; you will not see theirs, and you will not see Ore's current screens.

## Fill-ins

- **Task:** <task.md, whole>
- **Your loop:** <one sentence>
- **Parts it keeps, and how:** <list>
- **Parts it drops:** <list>
- **Its bet:** <"X costs effort now and pays at a week because Y">
- **The evidence it leans on:** <rows from loops.md, for and against>
- **Content:** `../content/` (the real source, his skill note, his goal). Use only this; never invent a count, title or feature.
- **Device:** <iPhone 390×844 | Mac 1280×800>

## Ore's rules you keep

Purpose rule (every element names what he needs to see or do to learn; nothing to look like an app). Every source imports whole (D122). AI never sets a recorded rating, no streaks, XP, quotas or badges (D21 to D23). What review brings back is an "exercise", never a card.

## Steps

1. **Storyboard.** In `RATIONALE.md`, list the task's steps as he does them, start to finish, and the moment a week later. Mark where the active work happens (what he produces, from memory or with the source open) and where he gets feedback.
2. **Frames.** One static HTML page per step in `frames/` (`1.html`, `2.html`, …), using `../content/` and the Geist fonts. Rough is fine; every frame shows what he sees and the one thing he does next. No more than 8 frames.
3. **Shots.** From the repo root, `bun .claude/skills/from-scratch/scripts/shot.ts <device> <your folder>/frames/N.html <your folder>/shots/N.png` for each frame, then look at every shot.
4. **Check.** From the repo root, `bun .claude/skills/from-scratch/scripts/check.ts <device> <frame>` on every frame until it prints "all checks pass".
5. **Rationale.** `RATIONALE.md` opens with these lines, then the storyboard:
   ```
   Name: <two to four words>
   Concept: <your loop sentence>
   Anchor: <the evidence row it bets on most>
   Drops: <the parts it drops>
   ```
   End with what you could not show in static frames (timing, a week passing, feedback from AI).
