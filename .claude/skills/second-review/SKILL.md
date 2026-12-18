---
name: second-review
description: Have an AI from another company review a risky PR in rounds before a thread merges it. Use before self-merging a change to the library's file format, sync, sign-in, Ore Cloud or anything that can lose Tyler's data, or when asked for a second review.
---

# Second review

Self-merge has one reviewer, `/code-review`, and it is the same family as the builder. For a risky PR, a second family reviews it in rounds until it approves. Adapted from Theo Browne's `sol-loop` (tstack, MIT, `.claude/skills-licenses/`).

**Risky** means the PR changes the library's file format or frontmatter, sync or Ore Cloud, sign-in or accounts, a migration, or anything that deletes or rewrites files in a library. Anything else needs no second review.

## Reviewer

Astra: `codex exec -m gpt-6.3-astra -c model_reasoning_effort=high --sandbox read-only "<brief>"`, run in a worktree of the PR's head on Tyler's Mac through Remote Control (Codex runs only there; `docs/WORKFLOW.md`, "Mac load"). Set the effort: its default is low. One reviewer at a time; it never edits, comments or starts agents.

If no second family can run (the Mac is asleep or Codex is out of usage), don't self-merge: say so on the PR and to Tyler.

## Rounds

At most 3, or 5 for a change that can lose data. Stop early when a round has only nits.

1. **Before round 1:** `/code-review` is clean and the checks pass. Note the base (`git merge-base HEAD origin/master`) and `git diff --shortstat` against it.
2. **Brief** (round 1):
   ```
   Review only. Do not edit, commit, push, comment on PRs or start agents.
   Repo: <path>   Base: <sha> (git diff <sha>)
   Intent: <1-2 sentences, in Tyler's words>
   Out of scope: <what>
   Checks: <results>
   Find real bugs, broken callers, data Tyler could lose, mismatches with the intent. Skip style unless it hides a bug.
   Ask for a test only if you name the realistic bug it would catch and why the current checks miss it.
   Severity: blocker (the intent is broken), should (a bug he will hit), nit (everything else).
   Reply: VERDICT: APPROVE or CHANGES, then one line each: S1 [blocker|should|nit] <file>:<line> <issue>. Fix: <fix>
   ```
3. **Each finding:** check it against the code yourself. A rare edge case or a bare "add a test" is a nit, whatever its label.
   - Agree: the smallest fix (narrow or delete code before adding any), and its proof. A bug fix still starts with a failing test (CLAUDE.md).
   - Disagree: answer with evidence (`file:line`, a test, output).
   - Nit or out of scope: decline in one line.
4. **Next round** only while a blocker or should is open, or code changed since the last round: the same brief, what you fixed or disputed, the diff since then, and the old ids to mark `resolved` or `still open: <why>`.

**Scope:** if the review fixes grow the PR well past its size before round 1, stop and ask Tyler. Never add tests or helpers to clear a nit.

## Finish

- **Approved:** no open blocker or should on the current head. Add to the PR body: `Second review: <N> rounds with <model>. Verdict: approved.` Then merge as usual (`docs/WORKFLOW.md`).
- **Out of rounds or stuck:** not an approval. Leave the PR open, put both sides in 2-3 lines each on the PR and to Tyler, and let him decide.
