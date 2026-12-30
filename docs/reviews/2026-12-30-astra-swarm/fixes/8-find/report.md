# What iPhone searches find

I reproduced and fixed all four findings on the big library or the checker's scripts. The changes are uncommitted. The two global Search fixes belong together. Turning on grouping alone lost the real note on the iPhone index.

## Global Search keeps other sources [PARITY-08] · Fixed

The phone spent all 500 results on individual places before grouping. It now asks for one match per source, with a count of distinct places. It sends the existing last-touched order, excludes titles already listed and applies the 500 limit to groups. Skill notes follow dated sources. The initial query makes at most one snippet per group. Expanding a group or returning to an expanded group fetches that source's places.

- `apps/desktop/src/Palette.tsx` — `Palette`'s search effect, `recentIds`, `inText` and `fold` for expansion and Back.
- `packages/core/src/db.ts` — `LibraryIndex.hits` handles the ordered list with grouping, counts distinct places before taking one per source and bounds the snippets to those groups.
- `apps/desktop/test/phone-search.test.ts` — both `FTS5 counts distinct places before limiting sources in last-touched order` and `FTS4 counts distinct places before limiting sources in last-touched order`. The shared database setup also serves [PARITY-09].
- `apps/desktop/test/native-interaction.test.ts` and `apps/desktop/test/fixtures/native-interaction.tsx` — `iPhone Search folds in recent order and restores expanded places on Back` runs `searchBack()`.

[Red](PARITY-08-red.txt) — FTS5 counted 1 instead of 501 distinct places, FTS4 returned `[]`, and the phone failed “Search must group before its limit”. [Green](PARITY-08-green.txt) — `3 pass`, `0 fail`, `11 expect() calls`. The same test checks a duplicate, archive, preview, skill note, snippets and the first match on expansion.

| Measured proof | Before | After |
| --- | --- | --- |
| One source with 500 matching highlights and one more recent note | [Only A](search.ts-limit.log) | [B × 1, A × 500](search-limit-after.log) |
| 18 sources with 28 places each plus the note | [18 of 19 sources](search.ts-spread.log) | [19 of 19, B first](search-spread-after.log) |

On the big phone library, [the command trace](search-after.log) shows the ordered search and the single-source request when expanded. [Results](search-after-light-delay.png) · [expanded](search-after-light-more.png) · [expanded in dark mode with reduced motion](search-after-dark-reduce-more.png).

**Least certain** — The phone library supplied 213 source IDs. The high-volume cases and a smaller limit exercised the cutoff in tests. I didn't measure response time on a device with over 500 matching sources.

## Global Search ignores generated labels [PARITY-09] · Fixed

The phone searched generated highlight and note titles. The Mac's folded search already required a term in the annotation or note itself, but its column-set query was specific to FTS5. Both engines now use the same single-column checks on body and character text, and the phone translates prefixes in every MATCH argument. Exact title parameters keep their literal quotes and stars. No schema or stored index changed.

- `packages/core/src/db.ts` — `LibraryIndex.hits` builds and binds the own-text checks for groups and individual places.
- `apps/desktop/src/phone/sqlite.ts` — `matchParams` translates each search expression.
- `apps/desktop/src/Palette.tsx` — the same `Palette` search request as [PARITY-08] selects the folded path.
- `apps/desktop/test/phone-search.test.ts` — `FTS5 folded and expanded matches keep real words and exclude generated labels` and `FTS4 folded and expanded matches keep real words and exclude generated labels`.

[Red](PARITY-09-red.txt) — FTS5 passed, FTS4 returned no match for `card` where the note beginning “Cardamom” should match. [Green](PARITY-09-green.txt) — `2 pass`, `0 fail`, `44 expect() calls`. Both paths check a real prefix, mixed title and text terms, accented and hyphenated words, Japanese, small digits, an exercise question and a literal title. Terms found only in generated labels or the borrowed source title stay out.

[Before](search.ts-labels.log), the phone returned A and B. Grouping alone returned neither. [After](search-labels-after.log), both databases returned only the genuine match B. See also the [initial index probe](birch-search-index.ts.log). In WebKit, `card` fell from [100 text rows](search-before-light-card.png) to [zero](search-after-light-card.png) on the big library. [Dark mode with reduced motion](search-after-dark-reduce-card.png).

**Least certain** — The word tests cover representative scripts. The existing handling of scripts without spaces remains in place. I haven't tested every mixed-script query against hand-edited files.

## Reading searches the selected skill's contents [PARITY-07] · Fixed

Reading filtered only metadata. I moved the Mac list's existing search into the shared source list module. Both lists keep metadata first and search only the remaining source IDs via `--sources --within`. The phone shows the matching passage in the row's existing secondary line and passes the location to Reader. A pending or failed lookup has its own status. A late reply cannot replace the newer search.

- `apps/desktop/src/source-rows.ts` — `useSourceSearch` and `WantsLine` share the list ranking, lookup, snippet loading and landing information.
- `apps/desktop/src/App.tsx` — `App` consumes the moved logic, retaining its paste handling and tab-specific behavior.
- `apps/desktop/src/phone/PhoneApp.tsx` — `LibraryApp` uses the selected skill, including Done and individual lessons. `Rows` and `SwipeRow` use the existing snippet rendering and row controls.
- `apps/desktop/test/native-interaction.test.ts` and `apps/desktop/test/fixtures/native-interaction.tsx` — `iPhone Reading searches the skill after titles, handles stale and failed reads and opens at the passage` runs `readingSearch()`.

[Red](PARITY-07-red.txt) — got only “Mistletoe” where “Mistletoe” followed by “Field guide” was expected. [Green](PARITY-07-green.txt) — `1 pass`, `0 fail`. The test checks the exact IDs sent, a late answer, a failure, a genuine empty answer and opening a source note.

The [initial script](reading-before.log) found all three hits in both indexes, with 3 Mac rows and 0 phone rows. On the big library under Learning → Reading, [before](reading-before-ui.log) and [after](reading-ui.log) measurements were as follows.

| Query | Before | After |
| --- | --- | --- |
| spaced | [4](reading-before-light-spaced.png) | [4](reading-after-light-spaced.png), 29 IDs left for the text lookup |
| delay | [0](reading-before-light-delay.png) | [30](reading-after-light-delay.png) |
| big idea | [0](reading-before-light-big.png) | [30](reading-after-light-big.png), Find opened at “idea” and Back kept the query and all 30 rows |

[Dark mode with reduced motion](reading-after-dark-reduce-big.png) · [forced read failure](reading-after-dark-reduce-error.png). The page stayed 390 CSS pixels wide.

**Least certain** — The real skill held 33 sources, so I couldn't inspect a row past the initial 60 snippets in this skill. The shared Mac list code requests later snippets as their rows come into view.

## Find stays with the active source note [PARITY-10] · Fixed

The note had two matches, but the controls were inside the inert source pane. Reader now puts the single existing Find bar in the note panel's bar slot on iPhone for a note search. Closing Find focuses the note. Leaving the note cancels the pending match lookup and clears the note search. Ordinary source Find, Mac joint search and the Collected filter keep their own scopes.

- `apps/desktop/src/Reader.tsx` — `ReaderView`'s note jump and pane transition effects, `closeFind`, and placement of `findBar` in the source pane or `SidePanel`.
- `apps/desktop/test/native-interaction.test.ts` and `apps/desktop/test/fixtures/native-interaction.tsx` — `iPhone note Find stays in the active pane, returns focus and clears on leaving` runs `noteFind()`.

[Red](PARITY-10-red.txt) — “Find must be in the active note”, actual `null`. [Green](PARITY-10-green.txt) — `1 pass`, `0 fail`. Includes leaving before the searched text becomes available. Both original probes failed ([aspen](aspen-note-find.log), [pine](pine-find.log)).

In the big library, “durability” in the source note for “Designing exercises, explained” had two matches. The bar's left edge moved from [−382 CSS px, inert](note-before.log) to [8 CSS px, active](note-final.log). Next and Previous changed 1/2 → 2/2 → 1/2. Close returned focus to the note. Back and a simulated edge swipe returned focus to the source, where Find reopened empty.

[Light before](note-before-light.png) · [light after](note-after-light.png) · [dark with reduced motion before](note-before-dark-reduce.png) · [dark with reduced motion after](note-after-dark-reduce.png).

**Least certain** — The swipe used DOM touch events in WebKit. Hardware gestures, the iOS keyboard and VoiceOver were outside this check.

## Verification

- I connected to the supplied WebKit and used the supplied big libraries. [Phone checks](ui.cjs) used 390 × 844, light mode and dark mode with reduced motion. I injected a search trace and tried the passage style and Find placement in the page. The served phone page picked up the edited code, verified by the search arguments, result counts and pane locations.
- [Mac checks](mac.cjs) used 1280 × 800 at 2× in both themes. [Log](mac.log) · [screenshots](desktop.png). I checked Search, Learning → Reading and Find in the note and across source and note on the supplied pre-change Mac build. The updated shared behavior was exercised by tests. I didn't rebuild the Mac app or run a simulator, journeys or benchmarks.
- [Search tests](search-tests.log) passed 228 across 13 files. [Reading tests](reading-tests.log) passed 177 across 18 files. [Reader and Search with file isolation](reader-search-isolated.log) passed 123 across 13 files. These sets overlap.
- A [combined run without isolation](reader-tests.log) had 77 passes and 30 failures in the existing note round-trip tests. The preceding `notes-hook.test.ts` sets the global `CustomEvent` to happy-dom's constructor. Bun's global `dispatchEvent` rejects that event in Milkdown. A [standalone probe](notes-isolation.log) reproduced the same error without app code. [Both files with isolation](notes-isolated-tests.log) passed all 47 tests. I left those files unchanged.
- `git diff --check`, [`bun run typecheck`](typecheck.log) and [`bun run lint`](lint.log) passed.
- [`bun test --parallel=2`](all-tests.log) **did not finish**. The command runner reported that sandbox policy blocked network access to `www.youtube.com`. The saved log stops before Bun's summary. I counted 4,205 pass lines, including all seven new cases, and six failure lines. These are partial counts. I didn't rerun the suite or edit any of the failing tests.

| Existing file | Failure recorded in the full run |
| --- | --- |
| `packages/cloud/test/library-worker.test.ts`, `packages/cloud/test/worker.test.ts` | Both setup hooks timed out. Wrangler reported a minimum of Node 22.19.0 and found 22.15.0. |
| `packages/core/test/intake.test.ts` | Two screenshot recognition cases failed. The first lacked the expected `ocr.first` file. The second reported `sysctlbyname for kern.hv_vmm_present failed with status -1` and macOS stopped reading. |
| `packages/core/test/sync-watch.test.ts` | The burst-of-writes and ignored-files cases each timed out after 30 seconds. I couldn't establish why from the log. |
