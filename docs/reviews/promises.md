# What Ore promises, and what checks it

One row per promise a learner would notice broken, under the five in the [North Star](../design/north-star.md). It answers two questions: does a check stand behind this, and when did it last pass?

- **Check:** one or two tests that would fail first, by title. `findings.test.ts` fails if one named here leaves the suite. A command (`bun run …`) is run by hand.
- **Last passed:** `every merge` runs in CI. A date is the last run by hand, with where. `never` is a gap. `only Tyler can tell` is a judgement no check can make.
- A new feature adds its promise here only if a learner would notice it broken.

## I can trust it with my material

| Promise | Check | Last passed |
| --- | --- | --- |
| Every kind of source comes in whole, with its title, headings, pictures, tables and code. | `every content type has a cell for every hazard`, `every cell names one test that exists, or says n/a or gap: why` | every merge |
| Real sites still come in whole today. | `bun run intake:live` | 2026-12-26, 218 links: 174 whole, 35 refused with a next step, 9 judged by eye |
| What can't come in says why and what to do next. | `add: a link says what it will come in as before ↵, its title, author and length, or why its page can't be read` | every merge |
| A save cut off midway leaves the old version or the new one, never half. | `a crash midway through a note save keeps the last whole note and its retry in history` | every merge |
| Two saves at once both land. | `%s waits for the library's lock, then is saved`, `setNotes with a stale base merges instead of overwriting` | every merge |
| Mac and iPhone end with the same files, whatever requests are lost. | `every device ends with the same files, and a line only ever added on any device is in them, whatever requests were lost` | every merge; 240,000 random orders on 2026-12-26 |
| Edits to one note on both devices both survive, or the other is set aside where he can open it. | `an edit on each device to different lines of one note: both stand on both`, `a conflict keeps the other note accessible after restart, without saving its text in state` | every merge |
| A missing disk, a moved folder or iCloud never reads as "delete everything". | `an emptied library folder is never sent as deletes`, `a file iCloud took off the Mac's disk is still listed, and reading it waits for iCloud to bring it back` | every merge |
| A deleted or replaced file can be brought back. | `ore sync restore lists what a sync deleted or replaced and brings it back on both Macs` | every merge; never on the live server |
| The server can't read the library, and one person can't reach another's. | `two devices in step through the server, which holds no name or word`, `every Ore Sync route wants a session, and one person never reaches another's library` | every merge |
| Sync keeps working on his own Mac and iPhone. | `ore sync status` | 2026-12-27 on the Mac |
| A highlight stays on its words when the text changes. | `re-anchoring after doc.md edits: moved, fuzzy, orphaned; hash updated`, `re-anchors highlights that still match, removes the ones whose passage is gone, keeps the rest of the source` | every merge |
| Undo takes back exactly the last thing he did. | `highlight: it shows, survives a reload, and ⌘Z takes it back`, `undoing a rating drops only the latest review, and a first review puts the card back to draft` | every merge |
| What he was typing survives a failed save or a quit. | `review: a half-typed answer survives quitting the app, for a day`, `source rename: a save that fails keeps the title he typed, in the field, to try again` | every merge |
| A damaged file is named, and the rest of the library still opens. | `a card cut before its frontmatter ends leaves review and is named, and the rest of the library reads` | every merge |

## Ten minutes feels worthwhile

| Promise | Check | Last passed |
| --- | --- | --- |
| A rating is saved the moment he gives it, and the next exercise comes. | `review: rate a card, the session moves on, and Undo brings the card back` | every merge |
| Each exercise comes back when FSRS says, in any time zone and after any merge. | `replaying the log reproduces the logged FSRS state, in any input order`, `the log replays to the same schedule in any zone it is read in` | every merge |
| Weeks of sessions never lose, repeat or starve an exercise. | `ten weeks of sessions keep every rule of the schedule and the daily session` | every merge |
| A miss comes back in the same session, also past midnight. | `a miss just before midnight keeps its relearn pass in a session that runs past it, once` | every merge |
| A big backlog still opens on something he can likely recall, with one new exercise in five. | `over a backlog the session opens on the likeliest recall of its first ten (D176)`, `over a backlog of due cards, every fifth card is new, up to new_per_day (D144)` | every merge |
| Days away carry no penalty. | `Home: back after days away the mole offers two minutes; one tap starts a review with no questions asked (D365)` | every merge |
| Only he sets the rating. The AI suggests. | `a grade that lands after the rating is read with it: his rating and schedule stay, and Undo still takes it back` | every merge |
| The AI judges an answer rightly. | `bun run eval:grade` | 2026-12-25 on Opus: 23 of 23 golden cases twice, 87% of 143 outside answers |
| The AI writes exercises worth answering. | `bun run eval:questions` | 2026-12-25 on Opus: 93% and 90% pass |
| A failed AI call never costs him a source, an answer or the session. | `a vendor failure shows its reason, not a raw event line, and says what to do next`, `review: with no AI marks (the check failed), the screen reader counts the ones he sets` | every merge |
| Screens open fast on a big library. | `bun run bench` | every merge to master, in the cloud; 2026-12-15 on his Mac |

## I can tell what got better

| Promise | Check | Last passed |
| --- | --- | --- |
| What a session's end says matches what he did. | `a session's misses: each exercise first rated Again in it, once, with its answer; a second try is on its review`, `gem grades and depth (D197): a won-back gem is mended, one passed on a new case is polished, and a session says how much longer its memories now last` | every merge |
| Then and now compares answers to the same question. | `Then and now only pairs answers to the same question, including remixes` | every merge |
| The numbers survive a device that was offline. | `logs merged from a device that was offline keep the level his reviews earned, and what he missed waits to be won back (F565)` | every merge |
| Seeing his progress makes him want to come back. | — | only Tyler can tell |

## Practice reaches my work

| Promise | Check | Last passed |
| --- | --- | --- |
| A plan to use an idea keeps its place, its rounds and what he wrote. | `Next time I'll… closes the round and opens the try again with the new plan; one highlight per idea (D148)` | every merge |
| Ore asks once a day whether he tried it, and Not yet moves on. | `review: a day after he last touched what he is trying, a session starts by asking if he did it; Not yet goes on, it asks once a day` | every merge |
| The tutor answers from his sources and never invents a quote. | `a made-up quote or passage loses its marker and the rest keep their order; the reply stays, marked as not from his sources` | every merge |
| The tutor teaches well. | `bun run eval:tutor` | 2026-12-25: 43 of 46 cases |
| He did something differently at work because of Ore. | — | only Tyler can tell |

## It feels at home on both devices

| Promise | Check | Last passed |
| --- | --- | --- |
| Every screen works from the keyboard and reads out to VoiceOver. | `a11y: a row is one control with its actions beside it (axe nested-interactive), and the sidebar is one Tab stop` | every merge |
| Keys typed in one place never act in another. | `highlight popup open: typing writes the note, and no letter runs a shortcut (L, O, C, Q, N)` | every merge |
| On the iPhone the keyboard never covers what he types. | `phone: every field on every screen stays in sight when the keyboard comes up, also when focus moves with it up (Codex native scout)` | every merge, in WebKit |
| Large text, VoiceOver and an outside keyboard work on a real iPhone. | — | never |
| The iPhone app syncs, imports and shares on a real iPhone. | — | never as a full pass |
| It looks right and feels calm. | — | only Tyler can tell |

## Would these checks notice? (2026-12-27)

Bugs were planted on purpose in throwaway copies of `04b64fb85`, to see which ones the suite lets through. Nothing planted was committed. It found no bug in Ore, only gaps in its checks.

- **By hand:** 118 realistic bugs in saving, sync, highlights, scheduling and grading. 106 were caught, 11 were missed and 1 did no harm. Each of the 11 now fails a check: a half-written file sent to other devices, another library's sync history followed, saves that skip the library's lock (3), a lock taken from its owner, a finished source finished again, a highlight moved to a longer line, an old set of FSRS weights, a grade with a key point missing, a check landing on a changed answer.
- **By machine:** 3,156 small changes to the code (a condition flipped, a line left out) in 21 files, some files sampled. 2,314 were caught. The other 842 were read through by file, not all rerun: each had only 8 seconds of tests, so the full suite catches more of them. The ones that could lose work or show something wrong got a check. The rest change wording, speed, a threshold by a hair, or nothing.
- **Not covered:** the screens themselves, imports, the iPhone's Swift code and the Mac's Rust code.

To do it again after a big change to one of these files, plant by hand first: what it missed was the more serious. The machine's changes came from StrykerJS's instrumenter (Apache-2.0), which is not a dependency. It has no Bun runner, so a small script switched one change on at a time. An instrumented file runs up to 14 times slower, which fails tests that have a time limit.
