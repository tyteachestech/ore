# Astra · Add, Feed, Settings and opening a source

**8 fixed, 0 skipped** on the seed library. All eight original proofs failed before their fixes. The patch is uncommitted. The only edit to an existing test is the requested empty Feed assertion [PARITY-34]. I left the runner’s port, findings and decisions alone.

## Verification

- [`bun run typecheck`](typecheck.txt) passed. [`bun run lint`](lint.txt) passed. `git diff --check` passed.
- [`bun test --parallel=2`](tests.txt) **was interrupted**. All 17 new suite tests passed. The log contains 4,150 pass lines and 6 failures before termination. Bun did not print a final total. The separate Feed copy check also passed.
- The command runner ended the session with `Network access to "www.youtube.com" was blocked: domain is not on the allowlist for the current sandbox mode.` This message came from the runner outside Bun’s log. I did not bypass the block or rerun the suite.

| Failures outside this batch | Evidence in the [partial suite log](tests.txt) |
| --- | --- |
| Cloudflare runtime setup (2) | Lines 2788–2801 and 4689–4702. Wrangler requires Node ≥22.19.0 and found 22.15.0. Both setup probes timed out. |
| Screenshot recognition (2) | Lines 3648–3694. One test was missing `ocr.first`. The macOS helper in the next reported `sysctlbyname for kern.hv_vmm_present failed with status -1`. |
| Sync watcher (2) | Lines 5258–5260 and 5313–5315. Both timed out after 30 seconds. The log does not establish why. |

I used the supplied WebKit connection and seeded apps with [phone scripts](visual.cjs) and [Mac scripts](mac.cjs). The served modules reflected the edits. I injected failures, delays and responses in the page to reach the states below. I reviewed light, dark and reduced motion at 390 × 844 on iPhone and 1280 × 800 on Mac, both at 2×. Screenshot links are local. I found no horizontal overflow. [Before](before.log) · [Add and Reader](add-reader.log) · [After](after.log) · [Final phone checks](rechecked.log) · [Mac checks](mac.log)

I ran no journey, bench, simulator or live subscription. I connected to the existing browser and servers. I briefly ran the audio proof while the Feed tests were still finishing after the command yielded [PARITY-34, PARITY-30]. That was a slip on the one-process instruction. The final three checks ran sequentially.

An additional run with the files sharing a DOM failed in the existing Mac test `a skill made in the box and ↵ again at once`. The skill picker input was null. I reproduced the same failure in a separate copy of the five existing files and source at [9898cc360], without this patch or any new tests. The isolated 10-file group passed. [Shared run, 59 pass and 1 fail](PARITY-19-shared-dom.txt) · [Baseline, 54 pass and 1 fail](PARITY-19-baseline-dom.txt) · [Isolated, 85 pass](PARITY-19-green.txt)

The following paths start at `apps/desktop/` unless stated otherwise. Pass counts include nearby tests, with each file named in its green log. The Reader and audio tests execute expressions from the components, so moving the JSX may require updating the test selectors.

## Direct RSS in Add [PARITY-19] · Fixed

[Proof](PARITY-19-proof.txt) sent the exact feed URL to the inbox once and followed it zero times. The importer refuses RSS. Add now shows Follow for a single confirmed direct feed. Go shares an in-flight lookup. An article advertising a different feed, a failed lookup and a list still take the original Add path. The existing followed callback handles refresh, duplicates and Undo. Filing and Redo carry the selected skill.

- `src/Add.tsx` — `useFeedOf`, `AddBox`. Reused the Mac preview and existing `singleFlight`.
- `src/phone/AddLink.tsx` — `AddLink`, its preview, submit action and `add`.
- `src/phone/PhoneApp.tsx` — `LibraryApp`, `followed` and the ordinary Add sheet.
- `test/phone-add-link.test.tsx` — `phone Add routes … to … (PARITY-19)` covers five cases. `Go joins a pending feed preview and follows the exact link once (PARITY-19)` holds discovery open.
- [Red](PARITY-19-red.txt) showed Add instead of Follow and an inbox write on early submit, 2 failed and 3 passed. The later timing test caught two finds before one follow. [Green](PARITY-19-green.txt) had 85 pass and 0 fail. One find, one follow, zero inbox writes for the pending case. A [preliminary typecheck](typecheck-preflight.txt) caught a potentially absent result. I narrowed the target before submitting.
- [Feed in Add light](after-add-light.png) · [dark](after-add-dark.png) · [reduced motion](after-add-reduce.png) · [Mac Add light](mac-add-light.png) · [dark](mac-add-dark.png) · [reduced motion](mac-add-reduce.png)

**Limit.** I restricted discovery to feed-like addresses or a feed refusal from preview. The phone serializes discovery with writes. This keeps ordinary pastes from waiting on an extra lookup. An opaque URL without a refusal, or a redirect to a different feed URL, can still go to the inbox. Discovery and follow were stubbed.

## Composition in Add and Follow [PARITY-22] · Fixed

[Proof](PARITY-22-proof.txt) fired an action for 3 of 4 composition events on the iPhone and 0 of 4 on Mac. The two handlers now leave the keys to the input method during composition and on WebKit’s final key code 229.

- `src/phone/AddLink.tsx` — `AddLink`, the form’s Escape handler and the field’s Enter handler.
- `test/phone-add-link.test.tsx` — `phone Add leaves Enter and Escape to composition (PARITY-22)` and the corresponding `phone Follow` case.
- [Red](PARITY-22-red.txt) had 2 failures, with a key consumed. [Green](PARITY-22-green.txt) had 26 pass and 0 fail. Both forms left all four events and Shift-Return alone. Plain Enter submitted once. Escape closed the sheet and reopening restored the draft in WebKit.
- [Reopened draft light](after-draft-light.png) · [dark](after-draft-dark.png) · [reduced motion](after-draft-reduce.png)

**Limit.** I dispatched synthetic composition events. A physical iPhone keyboard and input method remain unverified.

## Transcript and slide recovery [PARITY-24] · Fixed

[Both proofs](PARITY-24-proof.txt) pointed at unavailable phone commands. A failed transcript keeps its cause and names the Mac’s ⋯ → Reimport only for eligible sources. Failed slides keep the menu guidance where Open original is available. A file-only iPhone deck directs the learner to the Mac.

- `src/Reader.tsx` — `ReaderView`, empty transcript message and the `Slides` call.
- `src/OriginalSlides.tsx` — `OriginalSlides` passes availability to the failure branch in `Deck`.
- `test/reader-recovery.test.ts` — `a failed transcript names Reimport only where it is available (PARITY-24)` and `a failed slide points to the Mac only for a file-only iPhone source (PARITY-24)`.
- [Red](PARITY-24-red.txt) had 2 failures with “Reimport tries again” and “Open the original from ⋯”. [Green](PARITY-24-green.txt) had 45 pass and 0 fail. Both missing phone actions now have device-specific guidance.
- [Transcript before](before-transcript-light.png) · [Transcript light](after-transcript-light.png) · [dark](after-transcript-dark.png) · [reduced motion](after-transcript-reduce.png)
- [File-only deck before](before-deck-light.png) · [File light](after-deck-light.png) · [dark](after-deck-dark.png) · [reduced motion](after-deck-reduce.png) · [URL light](after-webdeck-light.png) · [dark](after-webdeck-dark.png) · [reduced motion](after-webdeck-reduce.png) · [Mac Reader light](mac-reader-light.png) · [dark](mac-reader-dark.png) · [reduced motion](mac-reader-reduce.png)

**Limit.** I injected source data and failures into the seeded Reader. A local-only source would have to be available on the Mac for those actions. The text promises no automatic retry.

## Recovering Settings [PARITY-21] · Fixed

[Proof](PARITY-21-proof.txt) showed a stale refusal next to a freshly loaded 20-minute goal. The existing error row now retries the read. A slow initial load shows the shared waiting indicator. Reads queue behind goal saves and ignore a result superseded by another read or an edit.

- `src/phone/Settings.tsx` — `PhoneSettings`, read effect and error/loading row inside the library-switch lock.
- `test/phone-settings.test.tsx` — `phone Settings clears a failed read on reload (PARITY-21)`, its `Try again` case and `a late phone Settings read cannot replace a newer goal edit (PARITY-21)`.
- [Red](PARITY-21-red.txt) had 3 failures. The stale message stayed, retry was absent and a late read changed 20 back to 10. [Green](PARITY-21-green.txt) had 33 pass and 0 fail. The edit stayed at 20. In WebKit, retry removed the error and restored the seed’s 10-minute goal. The retry target measured 222.4 × 54 CSS pixels.
- [Before](before-settings-light.png) · [Retry light](after-settings-light.png) · [dark](after-settings-dark.png) · [reduced motion](after-settings-reduce.png) · [Loading light](after-loading-light.png) · [dark](after-loading-dark.png) · [reduced motion](after-loading-reduce.png) · [Recovered light](after-recovered-light.png) · [dark](after-recovered-dark.png) · [reduced motion](after-recovered-reduce.png)

**Limit.** The WebKit read delay of 1,800 ms was injected. The race test controlled the order of replies. I did not run a live library switch or sync.

## Showing the source during opening [PARITY-29] · Fixed

[Proof](PARITY-29-proof.txt) received both the known title and author on Mac and neither on iPhone. The phone now supplies the matching active or archived row to the Reader’s existing read-only opening state. Previews and unknown IDs retain the fallback.

- `src/phone/PhoneApp.tsx` — `LibraryApp`, the Reader’s `known` prop.
- `test/phone-reader-opening.test.ts` — `phone Reader opens with just the matching source’s title and author (PARITY-29)`.
- [Red](PARITY-29-red.txt) received `undefined` for a known row, 1 failure. [Green](PARITY-29-green.txt) had 52 pass and 0 fail. Both fields appeared for the active and archived cases. WebKit showed *Building Effective Agents* and its byline while opening.
- [Before](before-opening-light.png) · [Opening light](after-opening-light.png) · [dark](after-opening-dark.png) · [reduced motion](after-opening-reduce.png)

**Limit.** The WebKit hold on `show` was an injected 2,350 ms. The active case ran in WebKit. The archived, preview and absent cases ran headlessly.

## A next step after a bot check [PARITY-28] · Fixed

[Add proof](PARITY-28-proof.txt) and [filter proof](PARITY-28-birch-proof.txt) showed that pasted prose was accepted but the refusal lost all recovery advice. The phone now offers a paste step for page refusals with a copyable alternative. The existing `phoneReason` filter continues to strip desktop commands. Both displays use the original refusal to decide whether to add the phone step. Only shared libraries promise a Mac retry.

- `src/phone/AddLink.tsx` — `AddLink` preview, `retryMessage` and `WaitingLinks`. The comment on `phoneReason` reflects its narrower job.
- `test/phone-add-link.test.tsx` — `a refused page offers paste in both Add and Coming in, with Mac retry only when shared (PARITY-28)`.
- [Red](PARITY-28-red.txt) showed only the bot-check reason, 1 failure. [Green](PARITY-28-green.txt) had 16 pass and 0 fail. Both surfaces offered paste. A damaged PDF got no paste instruction.
- [Before](before-paste-light.png) · [Shared Add light](after-paste-light.png) · [dark](after-paste-dark.png) · [reduced motion](after-paste-reduce.png) · [Local Coming in light](after-waiting-light.png) · [dark](after-waiting-dark.png) · [reduced motion](after-waiting-reduce.png)

**Limit.** This relies on core’s current wording for page refusals. I used its bot-check fixture and a local-only Coming in response. A probe calling the filter alone still sees just the reason by design.

## What saves a Feed post [PARITY-34] · Fixed

[Proof](PARITY-34-proof.txt) found an exclusive claim beside a working Keep action. Empty Feed now explains the three ways to save a post. I left Later and the post actions unchanged. The checker’s other findings were outside this batch.

- `src/phone/Feed.tsx` — `PhoneFeed`, empty Feed paragraph.
- `e2e/journeys/phone-feed.ts:59` — **the one authorized existing-test edit**. In `phone Feed: Follow from the Feed's sheet lists the blog's posts, each a picture, its title, and its feed and day; a link that is no link is refused in the sheet (D387)`, I changed the literal expectation first to “To save a post, tap Keep, highlight a passage or write a note.”
- [Separate text check](feed-copy.ts) — `empty Feed names Keep, highlighting and writing a note (PARITY-34)`. [Red](PARITY-34-red.txt) found the old “only” sentence, 1 failure. [Green](PARITY-34-green.txt) had 85 pass and 0 fail including the literal check. I tapped Follow from the empty state in WebKit and saw its sheet.
- [Before](before-feed-light.png) · [Feed light](after-feed-light.png) · [dark](after-feed-dark.png) · [reduced motion](after-feed-reduce.png)

**Limit.** I did not run the journey, as requested. Its new assertion was checked against the JSX separately. The manual check stopped at the Follow sheet.

## Audio errors in the bottom player [PARITY-30] · Fixed

[Proof](PARITY-30-proof.txt) found “below” in both phone recording errors. The phone now says the transcript is available. Mac retains the existing direction. The pending transcript, audiobook and retry branches retain their behavior.

- `src/Video.tsx` — `VideoPlayer`, audio load timeout and playback error.
- `test/phone-audio-error.test.ts` — `phone recording load timeout never points below the player (PARITY-30)` and the corresponding `playback error` case.
- [Red](PARITY-30-red.txt) had 2 failures. [Green](PARITY-30-green.txt) had 23 pass and 0 fail. The phone now has 0 of 2 errors pointing below, while both Mac messages keep their direction.
- [Before](before-audio-light.png) · [Phone audio light](after-audio-light.png) · [dark](after-audio-dark.png) · [reduced motion](after-audio-reduce.png) · [Mac audio light](mac-audio-light.png) · [dark](mac-audio-dark.png) · [reduced motion](mac-audio-reduce.png)

**Limit.** I blocked the seeded lecture’s WAV in WebKit. The timeout branch ran in the headless test.
