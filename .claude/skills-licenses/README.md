Skills in `.claude/skills/` copied from outside, unchanged, under the MIT licence (D120 allows MIT):

- From mattpocock/skills at 6f7f783 (`mattpocock-skills.LICENSE`): codebase-design, diagnosing-bugs, domain-modeling, grill-with-docs, grill-me, grilling, handoff, implement, improve-codebase-architecture, pr, prototype, research, tdd, wizard.
- From addyosmani/agent-skills at e997ac5 (`addyosmani-agent-skills.LICENSE`): security-and-hardening.

Adapted for Ore

- From mattpocock/skills at 6f7f783 (`mattpocock-skills.LICENSE`), `ask-matt`, `implement-spec`, `to-spec`, `to-tickets` and `wayfinder` point to Ore’s existing skills and tracker instructions (D355).

- From t3dotgg/tstack at b4260d8 (`t3dotgg-tstack.LICENSE`, Theo Browne): `second-review` (from `sol-loop`), `catch-up` (from `catch-up` and `modernize`), and the Ore line at the top of `pr` (from `file-pr`). Rewritten for Ore's merge flow; picked by Tyler 2026-12-18. Left out: `full-send`, `babysit-pr` and `leaving-pr-comments` (`bun run ship` and the PR rules cover them), `takeover` (single user), `council` (quality-review already grades with three families).

Left out on purpose: Matt's `code-review` (it would shadow the `/code-review` that shipping relies on, so `implement` calls that one), `retro` and `writing-for-agents` (Ore has its own), `triage` (bugs go through `triage-report`) and `setup-matt-pocock-skills` (its answers are in `docs/agents/`). Picked by Tyler 2026-11-26 for the Ore Cloud build (D355).
