# Tutor — four days of questions, round 11

Used the supplied release-CSP Mac app in connected WebKit at 1280×800, screenshots at 2×, over **December 1–4, 2026**, advancing only with `page.clock.setSystemTime`. Covered source tutoring without selection and with a real selected paragraph; hint → worked answer; a conversational quiz; math, code and tables; keeping and later reviewing a tutor exercise; Home and ⌘K library questions; source, highlight and skill notes; an explicitly unread section; timestamped transcript citations; yesterday’s and three-day-old chats; deletion/Undo; and failed/slow replies with retry. **One confirmed S2 finding**, below. The phone check used 390×844, touch and dark mode: Home, Search, Reader and a skill have no tutor/chat-history route, and its independent seed has none of these new chats. Renaming is intentionally absent under F321/D172. Skipped native iOS/sync, playable-media seeking, diagrams (none encountered), full review goals/bonus laps, a missed calendar day, and a transport failure after partial reply text had appeared. The seed’s generic test prose was unsuitable for judging AI accuracy; added an original 247-word lesson and a short original VTT through the app. These were compressed learning visits with test orchestration between them, not four uninterrupted human-length sessions. Product files were unchanged. [Friction log](log.md) is the primary record.

## Findings

### T1. Undo pressed while a chat deletion finishes is silently lost

**S2 · Mac · 2/2 controlled repetitions after a natural sighting.**

I deleted yesterday’s notes conversation, changed my mind, and pressed Esc then ⌘Z. The conversation remained deleted. This is especially confusing because the row disappears immediately, giving the impression that the deletion is already ready to undo.

1. Open a fresh Mac page with the supplied bridge/init scripts. Have a completed saved chat available; this run retains **Precision and recall** and **Search recall**.
2. Open the tutor, then its **Chats** dropdown. Wait for the saved rows and hover the target row so its trash button appears.
3. For the controlled reproduction, set `window.__ORE_SLOW = { chat: 1500 }` **after the list has loaded**. This delays the deletion’s acknowledgment.
4. Click the target’s trash button, press Esc to close the list, then press ⌘Z before acknowledgment arrives. Focus is on the **Chats button**, not a text field.
5. Wait for **Chat deleted**. Inspect the list or its canonical `chats/<id>.json` file: the chat is still absent.
6. Clear `__ORE_SLOW`, and press ⌘Z again after deletion has finished. This later Undo restores the chat. Open it to verify the original reply and citations.

**Actual:** Early Undo is discarded. The tested chat files were absent after the delayed delete settled. Undo was sent **58 ms** after the delete press for `mx7qr01q-1` and **56 ms** for `mx7qv25p-9`; both used fresh reloads and a 1,500 ms delay. A later Undo restored each. The restored Search recall chat reopened with its original question, answer and two citations. The earlier Day 3 violet-envelope conversation also remained deleted after immediate Undo; that less-controlled sighting is supporting context, not part of the 2/2 claim. It remains deleted in the scratch library after the subsequent reload.

**Expected:** Remember Undo while the delete is pending and apply it after the write completes, as other app changes do. No additional Undo press should be necessary.

**Evidence:** [first early Undo](screenshots/d4-delete-fast-undo.png), [independent repeat](screenshots/d4-delete-fast-undo-repeat.png), [later Undo](screenshots/d4-delete-late-undo.png), [restored conversation](screenshots/d4-restored-timestamp-chat.png). The [reproduction script](delete-check.cjs) logs elapsed time, actual focused element and file existence. The Day 4 log records both failures and recovery. Final [audit](audit.json) contains both restored chats.

**Suspected cause:** `apps/desktop/src/Tutor.tsx:417` awaits the serialized delete before registering its undo at lines 418–422. The deletion is not wrapped in `whileOut`, and `serial` at line 146 does not register it with the shared pending-write tracker. `Toast.tsx:187` therefore sees no undo step or pending change on a fresh page. This is the existing general pending-write problem in a chat-delete path; no prior row specifically covering this path was found.

**Suggested fix:** Register the pending deletion with the shared change/Undo mechanism before it starts, retaining the deleted chat for restoration. Guard a fresh-window delete followed by ⌘Z before the delayed response; it must restore that chat without another press or undoing an earlier action.

## UX misses

- **Several references combined as “source title +1.”** The math reply combined two supporting passages into one citation button. Following the second passage required opening **Sources** and choosing its separate row—one extra press and a scan of the source list. Let “+1” reveal the remaining references or open a small chooser for the group. All evidence remained reachable; this is a navigation cost, not broken citation data. [Reply](screenshots/d2-formatted-answer.png); `Tutor.tsx:1127` opens the group’s first citation.

Renaming and phone chat access are existing explicit product limits, not new UX findings. The log records the attempted workflows and the decisions that explain them.

## Known rows seen again

No exact recurrence of a previously fixed row was established. F321’s deliberately omitted rename remains omitted. The specified open exclusions were not promoted. F983’s cleared-selection path and F984’s send-during-chat-open race were not systematically re-tested; ordinary selected tutoring and reopening passed, which does not establish those races are absent. F320 math rendering, F1009/F1046 note retrieval, and F1064 source-note citation visibility worked in the observed paths. No F1102 typing stall was seen.

## Saved files and daily checks

Each morning began at 08:00 local; no clock was installed/frozen and no day moved backward. The original lesson is `01M8S5F519RHV39TZ632PWZ6KH`; the timed transcript is `01M8YA9QMR9J0YMBW6GVXYPQNE`. The source note, violet-envelope highlight note and AI skill note were read back from their canonical files. The selected quiz’s complete paragraph is saved in the chat’s `selected` field. The math request’s first scripted selection did **not** persist, so that response is counted as source-context coverage; the subsequent mouse-selected quiz is the verified selection case.

| Local day | Recorded action | Credited review time | Saved next due | Saved session receipt |
|---|---|---:|---|---|
| Dec 1 | Again on seeded agent-memory exercise | 15.812 s | Dec 2, 08:01:03 | 1 reviewed, 0 kept |
| Dec 2 | Again on seeded live-coding exercise | 10.551 s | Dec 3, 08:00:35 | 1 reviewed, 0 kept |
| Dec 3 | Again on another seeded exercise | 0.331 s | Dec 4, 08:00:11 | 1 reviewed, 0 kept |
| Dec 4 | Good on the exercise kept from Day 1’s tutor answer | 76.103 s | Dec 6, 08:01:34 | 1 reviewed, 1 kept, +2 days |

All four choices were manually submitted; no failed tutor turn produced a rating. The tutor exercise remained a draft until its first review, with `from: tutor`, two anchored evidence passages, and Codex/model/`tutor@22` provenance. Day 4’s real grade marked both key points and left the rating to me. The first three reviews are deliberately brief probes against synthetic material, not meaningful evidence about learning outcomes. The second morning’s 08:00 start precedes the first exercise’s 08:01 due time; not seeing it at that moment would be correct.

Home reset to zero on the new days and showed **1 of 10 min** after Day 4’s rating. The canonical session totals reconcile with the four rating rows. End screens were opened each day, but several screenshots were captured during their animation; the final animated receipt/ring was **not** fully validated. Counts in the table come from saved session records, not inferred from those early frames. Review credit uses `packages/core/src/study.ts:142–145` (three-minute cap per exercise); none of these ratings hit it. Chat/reading waits outside Review added no review credit. No exhaustive queue, new-limit saturation or FSRS recomputation claim is made. [Audit and receipts](audit.json) · [audit script](audit.cjs).

## Where the minutes went

Reading/composing and adding were not separately timed end-to-end. Exact human minutes cannot be reconstructed from automation gaps. Review credit includes time while the exercise was open, including test inspection and grading. AI wait sums exclude overlapping Check-to-controls and complete-grade observations.

| Day | Review credit | Reading / conversation | Adding | Measured AI waiting | Lost / repeated effort |
|---|---:|---|---|---:|---|
| 1 | 0:15.812 | Arctic example, hint and worked steps; duration unmetered | Original lesson; 1 tutor exercise (24 ms to optimistic “added”, later file verified) | 28.555 s to Stop disappearing; excludes final typing | Searched for rename; existing intentional omission |
| 2 | 0:10.551 | Precision/recall, quiz, math/code/table, source and highlight notes | 2 notes; duration unmetered | 60.456 s successful replies, including 3 s injected delay; 0.134 s errors | Two deliberate timeouts and retries; extra Sources press to follow grouped evidence |
| 3 | 0:00.331 | Unread section, skill goal and timestamped transcript | 1 skill note and original VTT; duration unmetered | 62.823 s | Initial fast Undo failed; later audit found notes chat still absent |
| 4 | 1:16.103 | Returned to the oldest chat; phone continuation check | None | 24.981 s successful tutor replies; 2.598 s injected failure; grade ≤10.579 s including inspection gap | Two controlled fast-Undo failures; each needed a later Undo; phone continuation unavailable |

The phone launch took 1.097 s. No phone ratings or AI turns were submitted. Phone filesystem seed files were not treated as a record of IndexedDB changes.

## Felt slow

[Every measured action/wait, slowest first](felt-slow.md). Main reply waits:

| Day | Wait | Action |
|---|---:|---|
| 3 | 26.862 s | Skill goal and cited practice example |
| 3 | 20.784 s | Timestamp question |
| 2 | 19.840 s | Math, table and Python reply |
| 1 | 15.921 s | Show me; Stop gone, worked-step reveal still separate |
| 3 | 15.177 s | ⌘K question about unread section |
| 2 | 15.147 s | Home question about own notes |
| 2 | 14.737 s | Retry, including injected 3 s delay |
| 4 | 13.236 s | Resume three-day-old chat |
| 1 | 12.634 s | First hint; observation upper bound to Stop gone |
| 4 | 11.745 s | Retry after failure during pending reply |
| 2 | 10.732 s | Selected-passage quiz |

The AI waits exposed a working state; the injected failure after 2.5 s replaced it with a plain timeout and **Try again**, then the real retry succeeded. This was a failure while awaiting a reply, not after partial text streamed. The Day 2 errors used `__ORE_FAIL`; its retry used `__ORE_SLOW`. The pending-reply failure used a one-request bridge response interception because `__ORE_FAIL` is checked before a command begins. No model outputs were fabricated.

Short click measurements measure action completion, not a rigorous first-paint-under-100-ms test. No natural blank AI wait over one second was confirmed. Undo’s lost early press is the confirmed no-response case. Automation selector timeouts and the terminal’s long-line limit were excluded from app latency.

## What passed

- Hint-only request withheld the answer; Show me revealed three worked steps that survived reopening.
- A real selected paragraph appeared in the message and persisted in the saved chat; the quiz waited for my attempt.
- Math fractions rendered; the table remained readable; code could scroll horizontally and exposed Copy code.
- All **19 returned citation records** were followed: 17 in retained chats plus 2 in the subsequently deleted notes chat; passages and notes matched the destinations inspected.
- Source-note citations moved the floating tutor aside; highlight-note citations opened the populated popup; skill-note citation selected the correct goal.
- Timestamp citations reached the correct `[00:40]` text in the imported VTT; playable-media seeking was not tested.
- Ask from Home retrieved both own notes; Ask from ⌘K answered the explicitly requested unread section.
- Yesterday’s and three-day-old chats reopened with their turns; the older conversation accepted its follow-up in the same saved file.
- Keeping a tutor exercise saved citations and provenance; its later Explain review graded both points and recorded my Good rating.
- Two injected immediate failures and one failure during the wait preserved the question/answer attempt and recovered via retry.
- A later Undo restored both controlled chat deletions; restored conversations retained their original content.
- No plainly misleading real AI answer was observed in the original teaching material used for this run.
- Only this output directory was written directly; shared services, other testers and the personal library were untouched. Owned contexts were closed and the shared WebKit client disconnected.
