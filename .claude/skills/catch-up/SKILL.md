---
name: catch-up
description: Decide whether old work still belongs before reviving it, then bring it up to date or close it. Use when picking up an old PR, branch or thread, when asked to rebase or "catch up" on one, or before a coordinator restarts parked work.
---

# Catch up

A clean rebase doesn't prove old work still belongs. Decide first, then act, then tell Tyler in 15 seconds. Adapted from Theo Browne's `catch-up` and `modernize` (tstack, MIT, `.claude/skills-licenses/`).

## 1. Is it still needed?

Fetch `origin` and check against live GitHub and `master`:
- Is the PR already merged or closed?
- Is the problem still there on `master`, or was it fixed, removed or replaced? Read the merges since the branch left master, `docs/DECISIONS.md` and `docs/reviews/findings.md` for its D and F numbers.
- Did the APIs, file format or screens it touches change, move or get deleted? Would landing it bring back old behaviour or make two ways to do one thing?
- Is it still worth Tyler's attention?

## 2. Pick one

- **Update:** the goal and its shape still fit. Rebase onto the fetched master in a worktree, keep the newer invariants where they conflict, read `git range-diff` and the final diff, run the checks for the area, push with `--force-with-lease` against the head you started from.
- **Rework:** the goal holds but the design no longer fits. Write the smallest rewrite and stop before pushing, unless Tyler asked for the rework.
- **Close:** fixed elsewhere, replaced or not worth it. Close only a PR of a thread's own, or with Tyler's yes, with a one-line reason; a draft he hasn't answered stays open and goes on his list with the evidence. Delete only what this work itself started (its branch, worktree, processes by their recorded id).

Pick Close only on clear evidence; a borderline call is Update.

## 3. Tell Tyler

Lead with the pick and why, then:
- **What this is:** one sentence on the problem, and why it still matters.
- **Where it is:** the PR link, what's built, the rebase and checks.
- **What's left:** 1 to 3 lines.
- **Next step:** one action or one decision, recommendation first.
