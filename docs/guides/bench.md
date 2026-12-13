# Speed bench

`bun run bench`: speed: the built app on a 950-source library (seed-big ×4), ms until each screen settles, `ore` calls and long tasks; put before/after in a speed PR (--only <step>, --calls, --compiled); CI's bench job (`.github/workflows/bench.yml`, app and core changes only) fails a step 1.5× over `apps/desktop/scripts/bench-baseline.json` on two passes running (times the runner's slowdown at fixed work, so a slow runner doesn't fail it), numbers from a CI run: a change that is slower on purpose, or a new step, updates it from that job's log (`--check` with no file prints them); the `runner: fixed work` figure always comes from the same run as the step times, or a slow runner gets the wrong amount of room (F121)

`bun run bench --stress`: the same steps and more on the stress library, the Mac build and the iPhone build in WebKit, each against a budget in `apps/desktop/scripts/bench-stress-budgets.json` (CI's `stress` job in `bench.yml`). What it holds and why: `docs/guides/test-libraries.md`.

## Time to usable content on a Mac

Run `bun run bench:ux --rounds 5` from a clean commit on an idle Mac with an unlocked display. It launches [Ore Nightly](nightly.md), the Tauri test build with the compiled CLI and the Mac's WebKit, in a fresh process per round. The nightly build cache uses the commit ID, so commit the change before comparing revisions. Keep the window visible and leave the controls alone. The default is three rounds.

Each run builds a disposable library using the same 953 sources as the regular bench plus one fixed article. It fills the library to 10,000 exercises with the stress seed's pattern of reviews from weeks ago. It checks the total through `ore today` and prints the actual due count (about 9,500). Setup includes indexing and takes several minutes. Sync and enrichment are isolated, and each round records a real rating in that disposable library. The runner ignores `BENCH_LIB`.

| Goal | From | Until | Under |
| --- | --- | --- | ---: |
| launch | Starting a new app process | Home's Start review is available in the surviving window after any startup reload | 1,500 ms |
| feedback | Clicking Start review on Home | The first skill in What to review is visible | 100 ms |
| article | Clicking the pinned article in All sources | The first paragraph is on screen | 250 ms |
| start | Confirming Start review with all skills selected | The first question is visible | 500 ms |
| next | Rating Hard after No idea | A question with a different exercise ID is visible | 150 ms |

The report lists every sample, median and worst time in milliseconds. Any sample at or above a limit, a missing result or a failed step makes the run fail. Keep the main window visible during each click. Covering it can pause drawing, so the check stops and reports the interruption. These absolute targets have no runner adjustment. The existing browser and stress checks in CI still measure settling and use their own budgets.

Launch includes WebDriver startup and polling, and the OS file cache may be warm. For clicks, the webview times a scripted click through the first frame with the requested visible content and the task immediately after it. The centre of the visible area must receive a pointer hit on the target or one of its children. A covered or inert control keeps the clock running. These approximate display times exclude hardware input and screen scanout. Feedback samples one common click. A physical check of other controls needs separate observations.

### Locate slow commands

`bun run bench:ux --cli --rounds 5` runs the compiled commands on the same size fixture without opening a window. It reports command times including launching the process and parsing its JSON. The combined start time runs through the first exercise payload, with Today running alongside the queue as it does in Review. Background AI work is disabled. These timings help isolate a wait, and cannot establish that a screen met its target.
