# Dresser — appearance and layout across four days

## Coverage

Used the supplied WebKit release pages, Mac first and iPhone second, with one context and one page at a time. Mac dates advanced from November 30 through December 3, 2026, at 08:00 Pacific, with two ratings each day plus reading, notes and layout changes. Day 1 used Light, 26 px text and narrow reading width; Day 2 used 900×600; Day 3 used 1728×1117 with a wide note panel and docked/floating tutor; Day 4 narrowed and hid the sidebar. Visited every Settings tab, Home, Reader, Review, All sources, empty Feed and Learning. Phone used 390×844 touch, every Aa choice, maximum text, then 844×390 landscape in the same page. These were compressed daily journeys, not four full 10–60 minute habits. No imports, full daily-limit exhaustion, missed calendar day, bonus lap, native keyboard, native simulator or system integrations were tested. Provider/per-job changes were disabled by the supplied ORE_AI override; nonexistent providers/models could not be selected. Error hooks tested presentation only. This is not an exhaustive pass of every menu or every AI surface.

## Findings

No new, twice-reproduced defect was established within the supported Mac layouts or native iPhone portrait layout. One issue reproduced in the explicitly requested browser landscape test; it is outside the native phone's supported orientations. The most noticeable recurring cost within normal use was waiting for real AI, with visible progress rather than unexplained inactivity.

### S2 — Rotating the phone browser collapses Review and hides its ending

**Platform:** iPhone web test, portrait → landscape. **Reproduced:** 2/2 review endings in the same persistent phone page. Returning to portrait restored the layout.

1. Open a fresh phone page at 390×844 with the supplied phone init script and seed.
2. Start Review from Today. Answer and rate an exercise.
3. Change the viewport to 844×390 without reloading, representing rotation. Complete another rating, or leave the review after at least one rating.
4. Wait at least 2.5 seconds for the ending to settle.
5. Return to 390×844 as a control.

**Expected:** In the requested landscape test, the ending remains readable and its controls reachable through normal scrolling.

**Actual:** Only a clipped Done button is apparent. The ending's explanation and minutes are above the visible area; Keep going is outside it. The page has no open software keyboard: innerHeight and visualViewport.height both equal 390, but --keyboard remains 454px (844−390). Review has computed height 0 and its body only 40px. Waiting does not resolve it. Rotating back restores the ending. This is a geometry failure, not visual taste or a screenshot during a slide.

**Evidence:** [first occurrence](phone-landscape-end.png), [repeat after settling](phone-landscape-end-repeat.png), [portrait control](phone-portrait-end-control.png), [measured bounds](phone-landscape-metrics.json).

**Suspected cause:** `apps/desktop/src/phone/PhoneApp.tsx:772–779` retains the maximum prior window height to infer keyboard height. `apps/desktop/src/styles.css:3316` applies that false keyboard height to Review's bottom edge.

**Scope matters:** `apps/phone/src-tauri/Info.ios.plist:3–13` explicitly restricts the installed iPhone app to portrait. The keyboard code also documents that assumption. This is reproducible in the supplied browser rotation test, not an established native iPhone bug. No decision to support native landscape is implied. It is not a recurrence of F465's portrait scroll/autofocus problem.

## Known rows observed in the supplied builds

**F-new-end-under-a-minute, now fixed #649:** the Mac Day 1 ending showed 0 min after 45,218 ms of saved review, and the phone portrait ending showed 0 min after 43,449 ms that day. Home represented the Mac amount as <1. This matches the existing row, so do not create a duplicate. Evidence: [Mac](d1-end.png), [phone](phone-portrait-end-control.png), [Mac records](final-audit.json), [phone records](phone-audit.json). Current source has the under-a-minute branch in `Lap.tsx`; the supplied built pages still exhibited the old behavior. A post-fix rebuild regression was not established.

No other known row was confirmed to have returned. A finished source briefly remained in Continue reading on Day 4, but a second identical finish → Home sequence did not reproduce it (1/2); excluded from findings. Several early screenshots catch entrance animations and are not evidence of lasting clipping.

## What passed

- Settings tabs were reachable; reading font, size, line spacing, page color and width changed the reader and survived reopening/reload.
- General tag display, diagram-label preference, sound switches and the available review settings accepted changes; native sound output and OS reminder delivery were not independently verified.
- The AI tab explained that ORE_AI=codex controlled the provider; a supported model change to GPT-6.2-Sol was saved and appeared in real grading attribution.
- Light reading at 26 px and narrow width kept the source menu, review-return control and note editing usable.
- At 900×600, Settings scrolled, source and list menus were reachable, and docked/floating tutor controls remained usable.
- At 1728×1117, widening the source side panel and switching tutor placement preserved the note and conversation.
- Changing appearance while a tutor reply ran did not discard the question or answer; the real replies addressed the learning question.
- An injected Explain grading failure retained the answer and exposed manual rating/retry; an injected tutor failure retained the message and a real retry succeeded.
- The narrow and hidden Mac sidebar setups still allowed opening Home, Review and sources.
- The Day 4 highlight note “Use coffee as the reliable cue.” saved with its Key point; the source note and prequestion also saved.
- Mac source notes reopened with the saved text on later days.
- Phone Aa choices fit in portrait and landscape; 26 px, Loose, Wide margins, Charter and Light survived a page reload.
- Phone source note and Finish recall reopened after reload; no AI was required to save them.
- Phone review offered manual comparison/rating without AI; Finish explained that three quiz questions wait on the Mac.
- Phone Sources filters, empty Feed, Learning importance sheet and Light reader Sections sheet were reachable in the tested states.
- Eight Mac ratings and three phone ratings were present in their respective stores, with no duplicate rated events or lost saved answer found.

## Saved-data reconciliation

Only this tester's scratch library was read. Mac changes were made through the app/bridge. `audit.cjs` compares review/session logs with the initial baseline; `final-audit.json` contains only this run's deltas. Phone writes live in IndexedDB, not in the seed folder: `phone-audit.js` read its file store without mutation. The phone seed directory was not treated as proof of saved phone writes.

| Day | Rated exercises | Saved active review | End record: kept / rescued / depth days | Next due dates after these ratings |
|---|---:|---:|---|---|
| Nov 30 | 2: Again, Hard | 45,218 ms | 1 / 1 / 12 | Dec 1 08:02:23; Dec 11 08:02:34 |
| Dec 1 | 2: Good, Good | 61,895 ms | 2 / 2 / 24 | Dec 7 08:01:07; Dec 17 08:01:38 |
| Dec 2 | 2: Good, Again | 15,028 ms | 1 / 0 / 3 | Dec 5 08:00:20; Dec 3 08:00:29 |
| Dec 3 | 2: Good, Again | 15,973 ms | 1 / 0 / 9 | Dec 11 08:00:31; Dec 4 08:00:32 |
| Phone Dec 3 | 3: Good, Good, Again | 43,449 ms | Two rated sessions: 2 kept, then 0 kept | See phone-audit.json for saved scheduling states |

All times in this table are Pacific. The missed testing-effect exercise was not due at the start of Day 2 (08:00 versus its 08:02 due time) and returned on Day 3. The new story exercise on Day 3 was not yet due when the Day 4 session started; the next new exercise is not evidence that it was lost. One new exercise on each of Days 3 and 4 stayed below the configured five-per-day allowance; exhaustion was not tested. The daily timestamps advanced correctly, not on the machine's unchanged date.

Review minutes are the sum of rated `elapsed_ms`, capped at three minutes per exercise (`packages/core/src/study.ts:142–145`); these reviews were all below the cap. The four Mac totals add to 138,114 ms. Home's <1 / 1 / <1 / <1 whole-minute presentation matched these amounts. The known end-ring discrepancy is described above. End-record kept/depth counts also matched the visible completed endings where captured; the Day 3 screenshot was early in the animation, so its final pixels are not claimed as verified. No goal completion or bonus-lap claim is made.

## Where the minutes went

Review time below is recorded learner time, not total wall time of automation. Reading, configuration and investigative dwell were not separately timed, so honest per-day totals cannot be reconstructed. Waiting overlaps review or reading and must not be added to these as independent buckets.

| Day | Review | Reading / setup | Adding | Measured waiting | Lost |
|---|---:|---|---:|---|---|
| 1 | 0.754 min | Testing Effect, recall/quiz, note, all Settings tabs; not timed | 0 | Recall→key points ≤19.713 s, including inspection; quiz commands 6.923 and 7.644 s | No confirmed lost work; 0-min ending misleading |
| 2 | 1.032 min | Agents, tutor example, small-window menus; not timed | 0 | Fact grade UI 12.409 s; tutor command 16.882 s | No measured recovery loss; injected failure was deliberate |
| 3 | 0.250 min | Wide note panel, tutor dock/float, live appearance changes; not timed | 0 | Real tutor retry to complete reply 24.076 s | No lost work; deliberate injected failure excluded |
| 4 | 0.266 min | Habits, prequestion, highlight note, hidden sidebar; not timed | 0 | Next usable exercise 0.834 s | One unrepeated stale Home row; recovery duration unmeasured |
| Phone | 0.724 min | Testing Effect, note, recall, Aa and rotation; not timed | 0 | Exact Fact Check 0.051 s | Two landscape endings required returning to portrait; duration unmeasured |

## Felt slow

Measured action durations, slowest first. Progress was visible during the real AI waits. These timings do not establish a >100 ms silent press; first visual feedback was not instrumented for every interaction.

| Action | Day | Duration | Interpretation |
|---|---:|---:|---|
| Tutor retry → complete reply | 3 | 24,076 ms | Valid completion wait; progress shown |
| Finish recall → key points | 1 | 19,713 ms | Upper bound includes a short inspection interval; Finding the key points shown |
| Tutor example UI timer | 2 | 15,495 ms | INVALID completion measure: closed tutor hid Stop before reply completed; backend was 16,882 ms |
| Fact grade → rating | 2 | 12,409 ms | Valid UI wait; Reading your answer shown |
| Good → usable next exercise | 4 | 834 ms | Completion, not first-paint latency |
| Open Testing Effect | 1 | 363 ms | Source control available; not all note content ready |
| Good → next question | 2 | 326 ms | UI completion |
| Review picker action | 1 | 252 ms | Picker/loading transition, not fully usable first exercise |
| Good → next exercise | 3 | 230 ms | UI completion |
| Phone exact Fact Check | Phone | 51 ms | Immediate local checking |
| Mac exact Fact check | 3 | 50 ms | Immediate local checking |

Additional command durations above one second, captured after network instrumentation began, slowest first. These measure bridge responses, not necessarily blocking learner waits; do not add them to the UI table or infer missing progress from them.

| Command | Day | Duration | Context |
|---|---:|---:|---|
| enrich | 2 | 43,033 ms | Background exercise drafting from the prior Finish |
| tutor | 3 | 23,776 ms | Same reply as the 24,076 ms UI measurement |
| key-points | 4 | 20,723 ms | Background request; no independent foreground wait established |
| tutor | 2 | 16,882 ms | Reliable reply-command timing after UI timer became invalid |
| grade | 2 | 13,312 ms | Overlaps the Fact UI wait; separate boundaries |
| check | 1 | 7,644 ms | Reader quiz |
| check | 1 | 6,923 ms | Reader quiz |
| models | 3 | 1,914 ms | Settings model discovery |
| models | 2 | 1,133 ms | Settings model discovery |
| models | 2 | 1,061 ms | Settings model discovery |

Raw observations: [friction log](log.md), [action timings](timings.jsonl), [command timings](network.jsonl). The log's invalid tutor timing is explicitly corrected rather than presented as a measurement of a finished answer.

## Limits and handoff

The environment override prevented the requested genuine missing-provider and nonexistent-model tests, including per-job model changes. Injected failures covered Explain grading and tutor recovery only; they do not validate all provider-discovery or AI screens. No native APIs, actual software-keyboard behavior, populated Feed, import flow, full ten-minute session or every tooltip was covered. No repository code, findings registry or app installation was changed. All authored evidence is confined to codex-out/dresser; screenshots are at 2× scale. The supplied servers were left running.
