---
name: quality-review
description: Grade an Ore screen on learning science, motivation, UX and UI with three AI families, receipts and a deterministic score. Use when asked to assess, score or review a screen's quality, or to grade designs side by side. It only grades; new designs come from the from-scratch skill. PROPOSAL until Tyler adopts it.
---

# Quality review

**Proposal, not adopted.** Until Tyler says yes (a D-number), use it only when asked.

The rubric, its anchors and the reasons are in `docs/guides/quality-rubric.md`. Read it first. This file is the procedure. The check ids live in `checks.json`; `score.ts` turns a run's files into scores with no AI, so a run can be re-scored and always gives the same answer.

## Rules that make it trustworthy

- **No number without a receipt.** Every verdict names a file and a place in it (where, a quote, or a step). `score.ts` throws away a vote without one.
- **Three families, fresh sessions, one axis each:** Opus (Claude, a subagent), Astra (`codex exec -m gpt-6.3-astra --sandbox read-only`), Neon (`agy --model gemini-4-neon-high --sandbox`). Astra and Neon run on Tyler's Mac through Remote Control in `~/tmp`, as in the skill page loop (memory: `iphone-skill-page-redesign`).
- **Blind.** Reviewers never see which version is newer, round numbers, earlier scores or adjectives about intent. Files are `screen-01.png`, … They list what they see before reading the screen's one-line job.
- **The builder never grades** its own change.
- **Code before opinion.** A check a tool can measure (contrast, target size, text size, overflow, `tokens.test.ts`, `names.test.ts`, the bench) is graded by the tool.
- **Feel and identity (T checks) are Tyler's,** on the device; real use (U) comes from his logs and his weekly answer. The AI grades neither.
- **"Better" means a pairwise win,** never a higher score: two of three families prefer the new version in both orders.

## Steps

1. **Scope.** Surfaces, devices (Mac 1280, iPhone 390) and each surface's states (empty, one, many, a 200-character title, loading, failure, dark, largest text).
2. **Grading designs from the from-scratch skill:** treat each design and the current screen as a surface of its own, with the same packet shape and the same checks, then add the blind pairwise round-robin between them (step 7). Report the results back to that skill; the pick is Tyler's.
3. **Capture.** One agent that will not grade builds `<run>/packet/`: screenshots at 2× (crops at 4×) on a seeded mock library (`apps/desktop/scripts/mock/seed.ts`; iPhone in the Simulator, `apps/phone/scripts/sim.ts`), a step log or recording for each F check, the words and prompts for each C check, and `job.txt` (one factual line). Keep pictures in `/mnt/project-files/quality-rubric/runs/<date>-<surface>/`, never in git.
4. **Code checks** into `<run>/code.json`: `[{"check": "V4", "level": 0, "receipt": {"tool": "axe", "output": "2.8:1 on the Done row"}}]`.
5. **Grade.** For each family and each axis, one fresh session with the prompt from `bun .claude/skills/quality-review/prompt.ts <axis>` (the outline below). Save its answer as `<run>/verdicts/<family>-<axis>-<n>.json`:
   `{"family": "astra", "run": 1, "axis": "L", "verdicts": [{"check": "L1", "level": 1, "receipt": {"file": "screen-04.png", "where": "under the answer box", "quote": "Show answer"}, "why": "…"}]}`
   Levels are 0, 1, 2, `"na"` or `"cant"` (can't tell from this packet).
6. **Score:** `bun .claude/skills/quality-review/score.ts <run>`. For each disputed check (one family 0, another 2), run all three again on that check only (`-2.json`); if still split, a fresh reviewer sees only the opposing receipts and the anchors, and its decision goes in `adjudication.json`; if that is unclear, it goes on Tyler's list. An axis whose families differ by more than 2 stays "unsettled".
7. **Compare** (when there is a previous version or anchors): each family judges old against new per axis, once in each order, into `pairs.json` (`{"family","axis","order":"old-first"|"new-first","prefers":"old"|"new"|"tie"}`); and the screen against the axis anchors into `brackets.json`. Re-run `score.ts`.
8. **Report** to Tyler: the table `score.ts` prints, every check below 1 with its receipt, the T checks waiting on him, and the fix list. Bugs go into `docs/reviews/findings.md` (`triage-report`).
9. **Improve:** one fix per round, a written fix history, fresh reviewers, keep the best version. Wait until every family has finished the round before editing anything, then check each finding against the screen or the code; a finding that doesn't hold there is dropped. Never chase a score: a fix that raises a number without a pairwise win is reverted, and nothing is added only to clear a nit. If the fixes grow past the round's one fix, stop and ask Tyler. (These guards are from Theo Browne's council, tstack, MIT.) After three rounds with no pairwise win, hand the screen to the from-scratch skill (`.claude/skills/from-scratch/`).

## Loop mode (grading whole loops before screens)

Use it when the from-scratch skill hands over a loop run: `<run>/task.md` (one full task, such as "read a chapter of a book and add it to your skill") and 2 to 4 loops, each `<run>/<loop>/frames/*.html`, `shots/` and `RATIONALE.md`, one of them Ore's current loop. Loops are graded before any single screen.

1. **Packet per loop.** Copy each loop's shots, in task order, into its own run folder under a neutral name (`loop-1`, `loop-2`…); keep the key outside the packet. `job.txt` is the task from `task.md`, and the frames' order is the step log.
2. **Grade L and G** on the whole storyboard: every L and G check, judged across the task, not on one frame. X and V are graded only for one question, "can he get through the task": X2, X3, X4, X5 and V7; every other X and V check is "na" in this mode. Same families, fresh sessions, same JSON, then `score.ts` per loop folder.
3. **Blind pairwise between loops**, each pair in both orders, per axis L and G (and X for "gets through"), into `pairs.json` of a folder for that pair: the loop listed first in the folder name is "old", the other "new". Better = 2 of 3 families in both orders, as for screens.
4. **Report** back to the from-scratch skill: each loop's L and G table and the pairwise wins. AI grades can't say which loop he learns more from, so that skill hands Tyler a week-each real-use trial (`TRIAL.md`); a loop's U checks fill in from that trial's logs.

## Reviewer prompt (one axis)

```
You grade one screen of Ore, a learning app, on one axis: <axis name>.
1. Look at every picture first. List what you see, screen by screen, before reading anything else in this packet.
2. Then read job.txt and the checks below, each with its anchors for 2, 1 and 0, and the anchor pictures.
3. Grade each check 0, 1 or 2, "na" if it does not apply, or "cant" if this packet cannot show it.
   Every grade needs a receipt: the file, and where in it, a quote of its words, or the step in the log.
   A grade without a receipt is discarded. Judge only what the files show; do not guess how it might work.
4. Answer with JSON only: {"family": "<you>", "run": <n>, "axis": "<axis>", "verdicts": [...]}.
<the axis's table from docs/guides/quality-rubric.md>
```

## Keeping it honest

- After about 30 of Tyler's own A/B picks, measure each family's agreement with him as Cohen's kappa; a family near chance on an axis stops voting on it.
- Name each model's version in the report; re-check a new version against the anchors first.
- A check added or changed goes in `checks.json` and the guide together; `apps/desktop/test/quality-review.test.ts` fails if they differ.
