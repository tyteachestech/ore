# Test libraries

Every test, sweep and speed run uses one of these generated libraries, by name, never Tyler's own (`~/Ore`). Each is
built by a script in `apps/desktop/scripts/mock/` from a fixed seed, so the same name gives the same library on every
run and nothing big is checked in. All text is generated (nothing copyrighted), and every seed ends with Finder's junk
(`mess.ts`).

| Name | Script | What it is | Use it for |
| --- | --- | --- | --- |
| `init` | `ore init` | an empty library | the first run: nothing to review, the first add |
| `seed` | `seed.ts` | a dozen sources over a few skills, highlights, exercises, some due | the e2e journeys, screenshots, a sweep of one screen |
| `intl` | `seed-intl.ts` | the seed, plus what someone who learns in more than English keeps: sources, skills, notes, highlights and exercises in Arabic and Hebrew (right to left), Chinese, Japanese and Thai (no spaces), Hindi, emoji, and words wider than any column; a podcast episode and a photographed page | the journeys in `e2e/journeys/intl.ts` and `phone-intl.ts`, which open every screen with those on it and run `layout` (`e2e/harness.ts`); a sweep of how names and text in other scripts are drawn |
| `big` | `seed-big.ts` (`ORE_SEED_SCALE=4` in the bench) | a year of use: ~240 sources (×4: ~950 and a 1.5 MB book), months of reviews | lists and stats at scale, the speed bench (`bun run bench`) |
| `stress` | `seed-stress.ts` | Ore at its limits: `big` ×8 (~1,900 sources) plus a 6 MB book with 1,500 highlights, a 20,000-word note and a 2,000-shape diagram beside it, a 1,000-page textbook with tables, formulas and code, a 6-hour transcript, and 3,000 exercises overdue at once | the stress bench (`bun run bench --stress`), a sweep that hunts what is slow or breaks at size |
| demo | `seed-demo.ts` | the library the product video is filmed on | filming only |

A sweep names one in `sweep.json` (`"seed": "init" | "seed" | "intl" | "big" | "stress"`); the stress library runs alone.
The sizes in `seed-stress.ts` (`LIMITS`) are several times the biggest Tyler has: raise one when his library or a bug
passes it.

`intl` is a library of its own, not more rows in `seed` (2026-12-14): hundreds of journeys count the seed's rows and
the nightly pictures compare its screens, so a dozen new sources there would have moved them all. Its two files of
journeys start from it (`seedOf` in `e2e/harness.ts`); `ORE_E2E_SEED=intl` gives it to every file, for a survey of the
every-control sweep with those names in every list (`ORE_E2E_SURVEY=<file>`; journeys that count rows fail there by
design, so not in CI). `ORE_E2E_SHOTS=<folder>` saves a picture at each `layout` check. Its first run found Arabic and
Hebrew set left to right everywhere outside a source's text (F1411, F1412); nothing spilled or
scrolled sideways.

Add a library only when a bug shows a shape none of these cover (a test of its own shape is cheaper when one source
will do: a fixture in `packages/core/test/fixtures/`). Why a kept set: no sweep caught the iPhone note lagging beside
his 638 KB book (F922), because every sweep ran on small libraries on the Mac and checked whether things worked, not
how fast they felt.

## Fast local checks

Run `bun run check:focus list` in the repository root to see the available groups and file counts.

| During work on | Run | Covers |
| --- | --- | --- |
| Review | `bun run check:focus review` | Typed and drawn answers, drafts, dates, grading, rating and Undo |
| Tutor | `bun run check:focus tutor` | Queued questions, attachments, saved chats and replies from test doubles |
| Rewards | `bun run check:focus rewards` | Session progress, gems, memory estimates and simulated reviews across time zones |
| Sync | `bun run check:focus sync` | Merging edits, lost folders, interrupted renames, note recovery, phone storage and the service |

Combine the areas you touched in one command, such as `bun run check:focus review rewards`.
Each file runs once, including files the groups share. A misspelled area stops the command before any test starts.
A successful run removes its own temporary files. If a check fails, the command prints the folder it kept for inspection.

Each group runs whole headless test files. New tests in [matching filename families](../../packages/core/scripts/check-focus.ts)
join automatically. For example, `review-history.test.tsx` runs with Review. These groups leave out browser journeys,
native integration and longer checks such as Mac transfer, folder migration and live sync reconnects. Run the usual
full tests, type checks and journeys before shipping. CI is unchanged.

For a small browser check, list the actual registered journeys, including generated titles,
then run the ones you just listed. A missing title or file stops the run before a browser launches.
Some journeys depend on earlier steps in their file. Use `ORE_E2E_FILE` alone for the full sequence.
Clear `ORE_E2E_SHARD` for local checks if that shard has no matches. Set `ORE_E2E_REPEAT` to a positive
whole number to run each match that many times. The list still shows each journey once.

```bash
(
  names=$(mktemp) || exit 1
  trap 'rm -f "$names"' EXIT
  ORE_E2E_FILE=tutor-queue bun run e2e -- --list 'background read' > "$names" &&
    ORE_E2E_NAMES="$names" bun run e2e
)
```

## The stress bench

`bun run bench --stress` seeds the stress library once (about 4 minutes, kept in `$TMPDIR/ore-stress`; delete it to
reseed) and times the same steps as the bench plus the ones only size shows, on the Mac build in Chromium and the
iPhone build in WebKit at 390×844 with touch. Each step has a budget in `apps/desktop/scripts/bench-stress-budgets.json`:
the most he should wait, in ms (per key for typing), not a baseline. A step over its budget fails the run; a runner
slower than the bench baseline's at fixed work gets that much more room, as in the bench. CI runs it in `bench.yml`.
Opening a long book is timed three times: until its text is on screen where he left it (the open step), until his
highlights in what is drawn are tinted (F948), and until the whole book is drawn behind it, when a highlight he
made meanwhile is saved (F930: the reader draws his place first).
A step is judged by its fastest round, and CI fails one only when it is over on two passes in a row (`--over`): a
shared runner's slow minute lands on a different step each time, a real regression on the same one. Reopen if a
real slowdown gets through: a step that sits over its budget on most passes without ever being over twice.
