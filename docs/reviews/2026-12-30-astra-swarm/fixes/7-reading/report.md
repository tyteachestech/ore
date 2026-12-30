# Reading, Skills and Search on iPhone

All nine findings reproduced on this worktree. All nine fixed. Nothing committed. The runner’s existing change in `apps/desktop/scripts/sweep.ts` is untouched. No changes to library data formats, sync, sign-in, scheduling, AI prompts, decisions or the findings ledger.

## How to read the evidence

Each entry links the original failing proof, the failing regression check and the passing check. For the eight journeys, red and green are **separate WebKit probes**, run from the repository root with `node codex-out/fix-reading/check.cjs light <mode>` or `dark`. I wrote the journeys before the fixes and did **not** run the e2e harness. The course menu also has an executed Bun regression test. I ran local copies of the checker scripts against the source before each repair. Some extract inline code by text, so the saved logs are the record for the old code. I isolated the collection and course parts of the two combined proofs after earlier repairs changed the other callbacks.

The iPhone page on port 2063 served the worktree through Vite. I connected to the existing WebKit on port 2060, injected the Tauri shim and a script marker in the served PhoneApp module, and checked the changed code on fresh pages. Screenshots are 390 × 844 at 2× with touch. Light uses normal motion, dark uses reduced motion. I inspected the saved screenshots. I used the seed and added test matches and courses through Ore in the mock phone library. I used only the existing browser and app servers. I did not run bench, a simulator or a device install. The Mac supplied the comparison in the checker probes. No Mac screen changed. Impeccable’s context download was blocked, so I used the local product, design, interaction and iPhone guidance.

All paths below start in `apps/desktop/`. “PhoneApp” means `src/phone/PhoneApp.tsx`. “Lists” and “Search” mean new journeys appended to `e2e/journeys/phone-lists.ts` and `e2e/journeys/phone-search.ts`. Existing tests are unchanged.

## Hidden sources joined Archive [PARITY-01] — fixed

- PhoneApp, `LibraryApp` list scope, `many`, `picked`, `row.pick`, `manyActions` and the skill search results. Picks and bulk targets now use the displayed list, including the selected part, No skill, Archive, course, skill and search. A filing keeps the original IDs for a possible rollback only while that same selection is current. I chose to follow a bulk status move to the destination part of Sources, so the same rows stay visible for immediate reversal [F1141].
- Lists, “phone: filing sources out of a filter takes them out of Archive's targets (PARITY-01)”. [Proof](PARITY-01-proof.txt) archived A, B and C with only C visible. [Red](PARITY-01-red.txt) showed 2 picked and Archive with zero rows. [Green](PARITY-01-green.txt) showed zero targets and no Archive, then 1 picked after Undo and one tap. A refused save restored both picks. Mark done and To read kept both rows selected. A [delayed rejection](stale-check.txt) kept just the newer pick. [List tests](lists.txt) passed 48/48.
- [Before](before-01.png) · [Light](light-01-file.png) · [Dark](dark-01-file.png) · [Refused](light-refuse-file.png)
- Least certain about rapid overlapping changes from another device. I exercised local delays, refusals and Undo only.

## Controls behind Reading [PARITY-14] — fixed

- PhoneApp, `RowActions.menu`, `SwipeRow`, `ShelfCard`, `LibraryApp`’s `row.menu`, `pickBar`, Reading children and `phone.covered`. `src/SkillPage.tsx`, `Props.phone` and `PhoneSkillPage`’s Reading dismissal. `src/styles.css`, sheet bar, bottom clearance and existing selection mark. Edit exercises temporarily covers Reading. Its dismissal returns to Reading. The selection bar renders once, inside the active sheet. Tapping a source toggles it, and closing Reading ends its pick. Course actions stay separate. The shared list menu binding is also used by Rename below.
- Lists, “phone: Reading hands focus to Edit exercises and keeps Select inside its sheet (PARITY-14)”. [Proof](PARITY-14-proof.txt) · [Red](PARITY-14-red.txt) had no Select on Up next, 1 inert editor and 1 inert bar. [Green](PARITY-14-green.txt) had 0 inert editors, 1 active bar, 0 inert bars, 350 × 56 pt. Checked dismissal, reopening, search, [filing](file-check.txt), Archive and Undo. [List tests](lists.txt) passed 48/48.
- [Editor before](before-14-open.png) · [Light](light-14-open-editor.png) · [Dark](dark-14-open-editor.png) · [Search before](before-14-search.png) · [Selection light](light-14-pick.png) · [Selection dark](dark-14-pick.png) · [Searched row](light-14-search-pick.png)
- Least certain about the native keyboard and safe area on a physical iPhone, especially with large text.

## Rename on Up next [PARITY-15] — fixed

- PhoneApp, `RowActions.menu`, `LibraryApp`’s `row.menu`, `SwipeRow` and `ShelfCard`. Both lists supply the inline rename callback to the source menu. The shelf uses the existing `TitleField` and `row.retitle`. Return and Escape put focus back on the source.
- Lists, “phone: Rename on Up next keeps a refused title and returns focus to the source (PARITY-15)”. [Proof](PARITY-15-proof.txt) · [Red](PARITY-15-red.txt) found 0 fields after Rename. [Green](PARITY-15-green.txt) found 1, kept “Why retrieval helps” after a refusal, cancelled with Escape, saved on Return without opening the reader and restored the original with one Undo. [Related tests](rename-tests.txt) passed 31/31.
- [Before](before-15.png) · [Light](light-15-rename.png) · [Dark](dark-15-rename.png)
- Least certain about the physical keyboard’s focus handoff after an interrupted save. Browser focus and hardware-style key events passed.

## Create a skill in Search [PARITY-03] — fixed

- PhoneApp, `LibraryApp.madeSkill`, `NewSkill.onDone` and `Palette.onCreated`. Both routes insert by ID before opening, register one `skillMade` history step and refresh. Undo closes only that skill. The missing-skill guard still handles a remote deletion.
- Search, “phone: a skill made in Search stays open through a slow refresh and owns Undo (PARITY-03)”. [Proof](PARITY-03-proof.txt) left the previous edit next to Undo. [Red](PARITY-03-red.txt) had 0 open pages and a null ID. [Green](PARITY-03-green.txt) kept Mapping open with Back focused during a 700 ms delay, then 0 matching skills after Undo and 1 after Redo. [Related tests](create-tests.txt) passed 42/42.
- [Before](before-03.png) · [Light](light-03-skill.png) · [Dark](dark-03-skill.png)
- Least certain about a concurrent deletion on another device during the delayed refresh.

## Skill-note search result [PARITY-11] — fixed

- PhoneApp, `LibraryApp.skillFind`, `skillBack`, `Palette.onSkillNote`, `SkillPage.findInNote`, `onSub` and `onFound`. `src/SkillPage.tsx`, `PhoneSkillPage`’s note request, Find roots and return focus. `src/styles.css`, the phone Find bar and touch sizes. The skill ID owns a single pending query. The note section itself is the root. Find stays in view during a scroll and closes on Back.
- Search, “phone: Search opens a matching skill note at the words and Back leaves Find (PARITY-11)”. [Proof](PARITY-11-proof.txt) lost “pressure”. [Red](PARITY-11-red.txt) opened the overview without Find. [Green](PARITY-11-green.txt) opened Habits at 1/14 for “morning walk” despite a saved scroll of 1200. At 10/14, the page had scrolled 497 px and the 44 pt Find bar still started at y = 52. Back returned to the overview. [Find](find-unit.txt) and [related tests](find-tests.txt) passed 7/7 and 33/33.
- [Before](before-11.png) · [Light](light-11-note.png) · [Dark](dark-11-note.png) · [After scrolling](dark-11-later.png)
- Least certain about very large notes with a late editor mount. The seed had 14 repeated passages.

## Start review in Search [PARITY-12] — fixed

- PhoneApp, `LibraryApp.askReview`, the pending Today read, `Palette.actions` and `ReviewPick` callbacks. Reused the existing picker, due-skill rules and saved selection. Known single-skill counts start directly. A fresh read updates the open picker, and leaving or starting cancels its effect. Today’s main button is unchanged.
- Search, “phone: Start review in Search asks which skills, remembers today's pick and can be cancelled (PARITY-12)”. [Proof](PARITY-12-proof.txt) started all with two skills due. [Red](PARITY-12-red.txt) skipped the picker with four due. [Green](PARITY-12-green.txt) preselected Learning alone, Cancel left 0 sessions even after a delayed reply, and Start opened exactly 1 session for Learning. With one due skill and a held refresh, the initial repair waited for the read. The [final check](single-slow-green.txt) had 1 session and 0 pickers while the read was held.
- [Before](before-12.png) · [Light](light-12-review.png) · [Dark](dark-12-review.png)
- Two existing tests in [the first Review run](review-tests.txt) extract the Review block up to the Sources comment. Moving that comment made the extracted stack empty. I restored the Sources block to its original position and kept the tests intact. [Review and related tests](review-tests-fixed.txt) passed 138/138.
- Least certain about a day rollover with the picker already open. I checked same-day choices, cancellation and one versus multiple due skills.

## Open question on a Reading row [PARITY-27] — fixed

- PhoneApp, `LibraryApp`’s `onMatches` and `readingRow`, `RowActions.mayAnswer`, `SwipeRow` and `ShelfCard`. The keyed skill page supplies its existing open-question map. Only its Reading rows use it. The first question joins the existing detail and accessible name. Course grouping, progress and unavailable text stay in place.
- Lists, “phone: Reading names the open question a source may answer on its shelf and in search (PARITY-27)”. [Proof](PARITY-27-proof.txt) emitted 0 open matches on phone versus 1 on Mac. [Red](PARITY-27-red.txt) found 0 named rows after two test matches. [Green](PARITY-27-green.txt) found 2 in Reading, 1 after narrowing to Testing and none on the unrelated Sources list. The open/answered script returned only the open question. [Related tests](match-tests.txt) passed 41/41.
- [Before](before-27.png) · [Light](light-27-shelf.png) · [Dark](dark-27-shelf.png) · [Search light](light-27-found.png) · [Search dark](dark-27-found.png)
- Least certain about the amount of a long question visible after a long author name. The existing single line truncates on screen. The accessible name carries the words.

## Collection destinations [PARITY-32] — fixed

- PhoneApp, `LibraryApp`’s `Palette.onCollection`, using the existing Skills heading, `renamingCollection` field and `menuOf.renameCollection`. `src/Palette.tsx`, collection destination visibility only. The phone omits names with no visible heading, keeping archived members in the layout and the full list of names for creation checks. Search execution, ranking, caps and text matching are unchanged.
- Search, “phone: Search reveals the collection heading or edits its name in Skills (PARITY-32)”. [Proof](PARITY-32-proof.txt) · [Red](PARITY-32-red.txt) gave 0 rows for Ty Teaches Tech. [Green](PARITY-32-green.txt) gave 2, focused the heading or its field, renamed to Teaching projects and restored the name with one Undo. With the only member archived, Life initially still had 2 dead results. The final check returned 0. [Related tests](collection-tests.txt) passed 100/100.
- [Before](before-32.png) · [Results light](light-32-results.png) · [Results dark](dark-32-results.png) · [Heading](light-32-heading.png) · [Rename light](light-32-rename.png) · [Rename dark](dark-32-rename.png)
- Least certain about bringing a distant group above a physical keyboard. The seed groups fit within one screen. Reserved names, collisions and refused drafts still use the existing rename path.

## Course action [PARITY-33] — fixed

- PhoneApp, `LibraryApp`’s `row.courseMenu`. The next lesson’s status determines Open versus Continue, as on the Mac. No change to lesson targeting or the shorter menu.
- `test/phone-course-menu.test.ts`, “phone course action for <first> then <second> is <label> on lesson <target> (PARITY-33)”. [Proof](PARITY-33-proof.txt) · [Red](PARITY-33-red.txt) reversed both labels, while the completed-course fallback passed. [Green](PARITY-33-green.txt) passed 37/37 across four files. The paused first lesson says Continue, the unread second says Open, and a completed course opens lesson 1. Show lessons remains available.
- [Paused before](before-33-paused.png) · [Unread before](before-33-unread.png) · [Paused light](light-33-Paused.png) · [Paused dark](dark-33-Paused.png) · [Unread light](light-33-Unread.png) · [Unread dark](dark-33-Unread.png)
- Least certain about the completed course’s rendered menu. I checked its fallback headlessly and inspected the two mislabelled states in WebKit.

## Final checks

- [Typecheck](typecheck.txt) and [lint](lint.txt) both exited 0.
- `bun test --parallel=2` did **not** finish. The sandbox stopped the command with “Network access to "www.youtube.com" was blocked: domain is not on the allowlist for the current sandbox mode.” The [partial log](tests.txt) ends in the core course tests. It contains 4,201 pass lines and 6 failures. No failure was logged in `apps/desktop`. These are counts of recorded lines, not a completed suite total.
- Two Cloudflare runtime setups timed out waiting for Wrangler in `packages/cloud/test/library-worker.test.ts` and `worker.test.ts`. Two screenshot OCR tests failed in `packages/core/test/intake.test.ts` (missing `ocr.first` and a macOS `sysctlbyname` error). Two tests in `packages/core/test/sync-watch.test.ts` timed out at 30 seconds. None is in an edited file. I did not establish a baseline for those failures or change those tests. No retries, test skips or changes to the runner.
- `git diff --check` passed. The review handoff is the uncommitted worktree, including the new `apps/desktop/test/phone-course-menu.test.ts`.
