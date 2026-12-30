# Astra swarm, 2026-12-30

Tyler, 2026-12-30: swarms of Astra 6.3 agents that find and make improvements, so Ore is faster, has fewer bugs and looks and moves better. Safe additions only: no major features. Layout changes come back as pitches, and only the ones we are highly confident in. Use as much Codex usage as possible.

## The shape

Three lead agents run at once, the Mac's limit (`docs/WORKFLOW.md`, "Mac load"). Each lead splits its area among helpers **inside its own process**, so the swarm is wide without more browsers or programs on the Mac.

1. **Hunt** (`hunt/`): ten areas on the Mac, and imports from fresh sites in the cloud (`hunt/imports-prompt.md`), because the testers there have no internet. In each, two helpers search the same ground without seeing each other's notes. What both find is likely real; how little they overlap says how much is left.
2. **Check** (`check/`): a fresh agent tries to prove each finding wrong. A finding survives only with something that fails today: a red script, a measured number, a pair of shots.
3. **Fix** (`fix/`): one agent per area, in a worktree of its own, writes the failing test, then the smallest fix. It can't commit.
4. **Judge** (Claude): reads every line, runs `/code-review`, ships small PRs by theme with `bun run ship --reviewed`, label `swarm:astra`.
5. **Again**: a merged fix is hunted by the next round.

**An area stops** when a round brings nothing the checker keeps above S3. Its place goes to the next area. **The run stops** when every area has stopped, or Codex's weekly usage reaches 92%: past the week's limit it may spend the account's credits, which Tyler hasn't offered.

**Between waves** nothing runs until the merged work is installed, or for 30 minutes: the installer waits while a tester runs.

## What may ship, and what may not

| Ships on proof | Comes back to Tyler as a pitch | Dropped |
| --- | --- | --- |
| A bug fix with a test that fails without it | A screen's layout or order changes | A new feature, screen, setting or kind of exercise |
| A speed-up with a before and after number | A new hero moment | Anything against the purpose rule or a decision (name the D-number) |
| Alignment, spacing, contrast, clipped words, a missing state | A decision that looks wrong, with the evidence | A change to FSRS, file formats, sync, sign-in or prompts |
| Motion on something that already changes, from the motion tokens | | |

A pitch needs all three: a real screen before and after, every must-have in `what-ore-optimizes-for.md` passed or explained, and the checker unable to name a learner it makes worse. At most three reach him.

## What the testers can reach

Their own worktree to write in, and this Mac's own ports, where the pages served for them are: no internet, none of Tyler's connected accounts, app tools, sign-ins or keys (`codexCommand` in `sweep.ts`). They can still read files on the Mac, so every report is read before it is pushed. A local service that fetches web pages, such as Firecrawl, would be a way out to the web; they are given only Ore's own test libraries to read, no strangers' pages.

## Running it

From a worktree of this branch on the Mac: `bun run sweep docs/reviews/2026-12-30-astra-swarm/hunt --only data,state,day`. Results are in `codex-out/<area>/report.md`.

A checker and a fixer get the library their findings were hunted on: `checker-big`, `fixer-intl` and so on.
