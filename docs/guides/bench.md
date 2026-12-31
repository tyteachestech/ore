# Speed bench

Both CI jobs run a second pass only when the first returned complete timings above the limit (exit 75). A broken build, failed interaction, missing comparison file or empty set of limits fails the check. Supplying a new path to `--check` still prints the local numbers for inspection. The check stays red until it can compare them.

`bun run bench`: speed: the built app on a 950-source library (seed-big ×4), ms until each screen settles, `ore` calls and long tasks; put before/after in a speed PR (--only <step>, --calls, --compiled); CI's bench job (`.github/workflows/bench.yml`, app and core changes only) fails a step 1.5× over `apps/desktop/scripts/bench-baseline.json` on two passes running (times the runner's slowdown at fixed work, so a slow runner doesn't fail it), numbers from a CI run: a change that is slower on purpose, or a new step, updates it from that job's log (`--check` with no file prints them); the `runner: fixed work` figure always comes from the same run as the step times, or a slow runner gets the wrong amount of room (F121); a step that fails with no slowdown in the code has a baseline from one lucky run: take the middle of its recent CI runs on a runner as fast as the baseline's (F1351)

`bun run bench --stress`: the same steps and more on the stress library, the Mac build and the iPhone build in WebKit, each against a budget in `apps/desktop/scripts/bench-stress-budgets.json` (CI's two `stress` jobs in `bench.yml`, the Mac's steps and the iPhone's side by side: `--part mac`, `--part phone`). What it holds and why: `docs/guides/test-libraries.md`.

In the phone stress test, launch includes waiting until Home's Start review button can receive a tap. The test returns from the book to that same point before timing Review. The two taps, the skill picker and the first question all count toward Review. An absent loading message alone could mean the page had yet to appear [F1964].

A step that starts with a press (Start review, All sources, Sources) is timed in the page, from the press to the frame that shows what it asked for, and to the end of any frame over 100 ms right after it. The driver’s own look for a screen comes up to half a second late and hid gains of that size. A launch counts to the frame that shows Start review; the library is still being read behind it. The first launch and every later one (“open the app again”, with a saved index and Today’s last numbers) are separate steps.

## Time to usable content on a Mac

Run `bun run bench:ux --rounds 5` from a clean commit on an idle Mac with an unlocked display. It launches [Ore Nightly](nightly.md), the Tauri test build with the compiled CLI and the Mac's WebKit, in a fresh process per round. The nightly build cache uses the commit ID, so commit the change before comparing revisions. Keep the window visible and leave the controls alone. The default is three rounds.

A fresh Mac build checks both signed executables in a disposable library. The helper imports and finds a note. The main executable requests Today through the command bridge and must find that library’s skill. Local, Nightly and CI builds all run this check. Promotion checks the staged copy too. On a new bundle macOS can spend over a second before any code runs. Report both first executions separately from the first window. All five windows still start in new processes. An unchecked copy can incur the extra cost when first opened.

Each run builds a disposable library using the same 953 sources as the regular bench plus one fixed article. It fills the library to 10,000 exercises with the stress seed's pattern of reviews from weeks ago. It checks the total through `ore today` and prints the actual due count (about 9,500). Setup includes indexing and takes several minutes. Sync and enrichment are isolated, and each round records a real rating in that disposable library. The runner ignores `BENCH_LIB`.

| Goal | From | Until | Under |
| --- | --- | --- | ---: |
| launch | Starting a new app process | Home's Start review is available in the surviving window after any startup reload | 1,500 ms |
| skill | Clicking Learning in the sidebar | A source can be opened and the skill’s questions have arrived | 300 ms |
| feed | Clicking Feed | A previously fetched post can be opened while the test publication is offline | 500 ms |
| feedback | Clicking Start review on Home | The first skill in What to review is visible | 100 ms |
| article | Clicking the pinned article in All sources | The first paragraph is on screen | 250 ms |
| start | Confirming Start review with all skills selected | The first question is visible | 500 ms |
| next | Rating Hard after No idea | A question with a different exercise ID is visible | 150 ms |

The report lists every sample, median and worst time in milliseconds. Any sample at or above a limit, a missing result or a failed step makes the run fail, with one exception: the first launch of a new build. macOS checks a new app the first time it opens (F1334), so on the Mac round 1's launch is reported on its own line, `firstLaunch`, against the same limit and never fails the run (D444). The launch row holds the later rounds, so it needs at least two. The phone report keeps its first launch as a sample. Keep the main window visible during each click. Covering it can pause drawing, so the check stops and reports the interruption. These absolute targets have no runner adjustment. The existing browser and stress checks in CI still measure settling and use their own budgets.

Each launch prints when the driver was ready, when the surviving document began, and when Home became usable, all from the start of the process. The first two overlap. Keep the first launch after a build in the results and show it separately from subsequent launches. The skill and Feed targets come from the reliability proposal. The Feed fixture serves a local publication over loopback during setup and shuts it down before opening Ore. The check measures access to its cached listing. It makes no claim about downloading articles offline.

Launch includes WebDriver startup and polling, and the OS file cache may be warm. For clicks, the webview times a scripted click through the first frame with the requested visible content and the task immediately after it. The centre of the visible area must receive a pointer hit on the target or one of its children. A covered or inert control keeps the clock running. These approximate display times exclude hardware input and screen scanout. Feedback samples one common click. A physical check of other controls needs separate observations.

### Check the phone offline

Run `bun run bench:ux --phone --rounds 5` on an idle machine with Playwright WebKit installed. This builds the phone app from the checkout, mounts a generated library through the stress test’s file service and taps the screens at 390 × 844 points. Keep the first launch in the results. The benchmark opens Feed once with the test publication available, then cuts off all feed requests and reloads the page for each timed round. Only the device’s saved copy can supply the post.

The same limits apply to both screens. A round must show the skill’s sources and questions, the saved Feed row, the first paragraph, the review picker, an exercise and a different exercise after a rating. Each timing starts at the tap’s click event, except for launch, which starts at navigation. The test includes WebKit layout and file reads on the host. Physical phone hardware, iCloud and the native share sheet need separate checks.

### Locate slow commands

`bun run bench:ux --cli --rounds 5` runs the compiled commands on the same size fixture without opening a window. It reports command times including launching the process and parsing its JSON. The combined start time includes `session start`, then one request for the compact queue, the day’s starting progress and the first exercise (`due --review --start --with-today --with-first --json`). If the exercise is absent or does not match, the diagnostic times the separate read too (`card show <id> --review --json`). Background AI work is disabled. These timings help isolate a wait, and cannot establish that a screen met its target.
