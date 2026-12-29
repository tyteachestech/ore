# Ore — agent working agreement

Ore is a Mac-first, AI-first, local-files personal learning app. The loop: capture anything → read → highlight → AI-drafted exercises → FSRS review → skill stats. Owner: Tyler, the one user.

## Read first
- [What Ore optimizes for](docs/design/what-ore-optimizes-for.md): the requirements for anything the learner sees, does or is rewarded for (learning science, motivation, practice and reflection, feel), the guidebook behind each, and the must-haves every design is checked against. Read it before designing, mocking, pitching or reviewing a screen, an exercise, a reward or an AI prompt, and give it to every design agent you brief. [North Star](docs/design/north-star.md): the goal behind it, for weighing what to build next.
- `docs/DECISIONS.md`: settled decisions by D-number; grep the ones your change touches. `docs/SPEC.md`: data model, CLI, scheduling, AI adapter.
- `docs/design/daily-session.md`: the daily 10 min to 1 hour habit over a backlog that never empties. Check queue rules, Home and rewards against it.
- `docs/WORKFLOW.md`: merging, promotion, rollback, parallel threads, the Mac.

## Rules are defaults (Tyler, 2026-11-13)
Tyler makes many rules in the moment. When evidence says one is wrong for the case at hand, raise it with him (the rule, the evidence, what you'd do instead) rather than design around it or bend it yourself. A rule changes only with his yes. A new rule says why it exists and what would reopen it. A one-off fix is a test, not a rule (how decisions are written: the top of `docs/DECISIONS.md`).

## Talking to Tyler
- Name the thing in plain words: the screen, what it does now, what he does next. A number (finding, decision, PR) goes in brackets, never in place of the words.
- Before asking him, look and try it yourself: memory and `docs/`, `bun run phone:pull` for the iPhone's library, computer use for a click on his Mac, WebKit in the cloud (`docs/guides/e2e.md`). Ask him only what those can't show: how it looks to him, or a choice.
- Say which numbers you measured and which you guessed. A speed measured in the cloud says little about his 14-core Mac. Search a name exactly, and ask if it isn't found ("tstack" is not gstack).
- iPhone parity (Tyler 2026-11-22): the phone matches the Mac wherever it can. A parity gap is a fix to make, not a question for him.

## Purpose rule (Tyler, 2026-10-25)
Everything on screen has an explicit purpose: a thing Tyler needs to see or do to learn. Never add an element to make the app look like an app (stat pills, counts, taglines, decorative cards); name its purpose in one line first, or leave it out. When you touch a screen, remove what fails this test and list it in the PR.

## Core promise: everything you learn from comes in whole (Tyler, 2026-11-06, D122)
What someone learns from imports as fully as possible: web articles, video, podcasts, every kind of PDF (papers, textbooks, slides, scans, tables, formulas), EPUB, documents, notebooks, screenshots. Every type lands as the same `doc.md`: its own title, author and date, its headings as the outline, its images, tables, math and code intact, timestamps for anything that plays, and the original kept for a better reader. A broken import is a core bug, not polish. What can't come in is refused with the next step (D96), never saved half-read. Open gaps: `"gap:"` in `packages/core/test/intake-grid.test.ts`, ranked in `docs/reviews/2026-11-06-import-promise.md`.

## Rules
- **Smallest complete solution.** No speculative features or abstractions.
- **Build on what exists (Tyler, 2026-12-07).** Before a major build (a new screen or system, or over a day's work), look first: a library that does it, how one or two projects in `docs/references.md` built it (read their code), shipped apps on Mobbin, a skill for the process.
  The PR's `Built on:` line names what it took. Copy only permissive code. AGPL and GPL projects are ideas only, because the iPhone bundles the app's code. Why: threads kept rebuilding what proven projects had solved. Reopen it if `Built on:` turns into boilerplate or references pull designs off course.
- **The library's files are canonical; `.index` is disposable.** The UI and agents write to the library only through `packages/core` or the `ore` CLI.
- **One FSRS implementation (ts-fsrs).** Priority never alters FSRS math (D22). The AI never sets the recorded rating (D21). AI output records vendor, model and prompt version.
- **No streaks, XP, quotas, badges or leaderboards (D23).**
- **Licenses (D120).** Ore is AGPL-3.0-or-later.
  - A dependency, and its model weights, is MIT, BSD, ISC, Apache-2.0, MPL-2.0, LGPL, GPL-3.0 or AGPL-3.0: never GPL-2.0-only, proprietary, non-commercial or license-key (tldraw).
  - The iPhone bundles only permissive code; GPL tools run on the Mac and reach it through sync. Big tools (Python, ML models) are optional Mac downloads, never needed to add or open a source.
- **Keep `bun test` green and the repo buildable after every change.** Test anchoring, queue order, review replay and frontmatter round-trips. CI runs typecheck, tests, the build and the journeys (a docs-only PR skips the journeys, and so does master on the very code they passed on in its PR: Tyler, 2026-12-25). Never merge red.
  - A flaky test is a real race until shown otherwise. Give it a findings row and find the cause (`triage-report` step 3), never a rerun, a retry or a skip. (`ship` reruns once a check that died in setup.)
- **A bug fix starts with a test that fails without it.** Watch it fail, then fix.
  - The test goes where its kind would be caught next time (core test, intake case, journey). If none can reach it (a macOS-only API, pixels), say why in the PR.
  - Every bug found gets a row in `docs/reviews/findings.md` (read it before a sweep; the `triage-report` skill). Hunt none that `bun run claims <id or words>` lists. A new row is `F-new-<slug>`. The PR that fixes it sets the row to `fixed #PR` with its guard, and shows the test's red and green runs.
  - Never number a row or a decision yourself: `bun run ship` does it at merge.
- **Journeys come out as well as go in (Tyler, 2026-12-06, `docs/reviews/2026-12-06-e2e-audit.md`).** A journey stays only while it is the only test that fails on some planted bug, reaches a screen nothing else reaches, or checks what a unit test can't see (focus, a toast's words, VoiceOver, one screen reaching another). A refactor that moves a family of bugs into a module with headless tests plants them there and deletes the journeys it made redundant (`docs/guides/e2e.md`). Why: journeys are the slowest checks and were only ever added. Reopen it if a bug reaches Tyler that a deleted journey would have caught.
- **Intake (D96).** A new content type, or a fix to how one imports, lands with all of these:
  - a saved example in `packages/core/test/fixtures/intake/` we may share (openly licensed, written for Ore, or markup with its words rewritten by `rewrite-page.ts`);
  - a case in `test/intake.test.ts` (title, author, date, phrases start to end, headings, images, code);
  - its row in `test/intake-grid.test.ts` (each type × hazard: a test, n/a, or a named gap).

  `golden.test.ts` keeps each sample's whole doc.md, saved on purpose with `bun run golden:update`. `bun run intake:live` checks the real sites.
- **Stack.**
  - TypeScript strict, React for UI, Tauri 2 for the shell. Tiny Swift CLI helpers only where macOS APIs are unavoidable, compiled with `swiftc`.
  - One Bun everywhere: `.bun-version`, the Bun on Tyler's Mac (a download once broke only on his older one). A bump changes it, the cloud image's `FROM` and his Mac together.
- **Names (D43, D181).** What review brings back is an **exercise** (kinds Fact and Explain) in everything the app shows and in new docs, never a card or flashcard. A highlight marked with the gem (D229) is a Key point. Files, the CLI, key ids and code keep `card`. `apps/desktop/test/names.test.ts` checks the app's strings.
- **Commits** carry task work with clear messages, nothing unrelated. One thread writes to a branch: check its last committer before pushing to a PR you didn't open.
- **Review pictures stay out of git (they made the repo 1.1 GB).** Put them in the project's shared files and link them. A picture a test reads lives beside its test.
- **Ship by `docs/WORKFLOW.md`.**
  - Once `/code-review` is clean, `bun run ship --reviewed` merges on green, on the Mac and in the cloud.
  - The everyday Mac app changes only through `app:promote`, which a job runs by itself on a green master (D433). `app:build` and Nightly are for testing.
  - The same job puts green masters on his iPhone (D433). An iPhone install by hand happens only when he asks; his yes in the project chat counts.
  - `~/Developer/ore` stays on `master`, and branches live in worktrees. Git housekeeping is yours, never Tyler's.

## Agent skills (Tyler, 2026-11-26, D355)
- **Big builds** run through `/grill-with-docs`, `/to-spec`, `/to-tickets`, then `/implement` or `/implement-spec`, each slice test-first with `/tdd` (`/wayfinder` while foggy, `/ask-matt` for the next step).
- **Logins, payments, secrets and outside input** also run `/security-and-hardening`.
- **Ore's rules win** where they differ: `/code-review` and `bun run ship` to merge, `triage-report` and `findings.md` for bugs, `DECISIONS.md` for decisions.
- **Issues and domain docs:** `docs/agents/`.

## UI and iPhone work
Before any UI change (`apps/desktop`, iPhone screens in `src/phone`), read `apps/desktop/AGENTS.md`. Every iPhone change runs `.claude/skills/ios-check/SKILL.md` before it is done.

## Layout
```
packages/core    domain, storage, ingest, anchoring, scheduling, ai adapter
packages/cli     `ore` command-line tool (thin over core)
packages/cloud   Ore Cloud, the server for the iPhone's imports and AI
apps/desktop     Tauri 2 app; its iPhone screens in src/phone
apps/phone       the iPhone app's shell (Swift, share extension)
skills/ore       the /ore Claude Code skill
docs/            decisions, spec, research, guides
```

## Commands
```bash
bun install && bun run test # workspace deps; every test (--parallel=4: 2 min, not 6)
bun run typecheck           # tsc strict, whole workspace
bun run lint                # oxlint, React's rules of hooks (CI runs it)
bun run golden:update       # rewrite test/golden/*.md after an import change you mean; read the diff
bun run e2e                 # journeys in WebKit on a seeded mock library: docs/guides/e2e.md
bun run bench               # speed of the built app on 950 sources; --stress: the stress library (docs/guides/bench.md)
bun run release:check       # the built app (`bun run --cwd apps/desktop build` first) under the release CSP
ORE_LIBRARY=/tmp/lib ore init   # scratch library, never ~/Ore (PATH: `bun link` in packages/cli)
bun run app:promote <sha>   # deliberate Mac upgrade (--check to verify only); app:rollback <sha> undoes it
```
- **Evals** (`bun run eval:*`, each with its guide in `docs/guides/`) spend AI usage or read live sites: run them by hand, never in CI.
- **AI vendor and model:**
  - vendor: `ai:` in the library's `skills.yaml` (`claude` or `codex`); `ORE_AI` overrides;
  - model: `models:` there (Settings › AI › Model, D116); `ORE_AI_MODEL` overrides;
  - one job's own AI: `jobs:` there (D356). A new prompt gets its job in `JOB_OF` (`packages/core/src/ai/models.ts`).

  Background enrich logs: `<library>/.ore/logs/`.

## Where things are
- **`packages/core/src/ai/prompts/*.md`:** versioned prompts; bump `version` when you change one.
  - How an exercise is written (D182) lives in `enrich.md`, `variant.md` and `tutor.md`, with its evidence in `docs/research/brief-exercise-types.md`.
  - Check a change with `bun run eval:questions`, twice.
- **`packages/core/src/queue.ts`:** due-queue order (D22, D24). `scheduler.ts`: the ts-fsrs wrapper. `links.ts`: note links and backlinks (D39).
- **`packages/cli/src/answers.ts`:** what each command's `--json` answer holds, typed from the code that builds it. The app never declares an answer's shape itself.
- **Modules that own one job for every screen.** A change to that job goes through the module, never into one screen. Read `docs/agents/modules.md` before changing one.
  - `change.ts`: a change he can take back.
  - `list-actions.ts`: what the source and skill lists do, Mac and iPhone.
  - `review-session.ts`: one review session.
  - `slabs.ts`: a long text laid out near where he is.
  - `store.ts`: when a read may land after a write.
  - `highlights.ts`: one source's highlights.
