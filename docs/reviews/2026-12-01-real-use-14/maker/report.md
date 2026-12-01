# Maker — diagrams and conversations, real-use round 14

Used the supplied Mac release build in connected WebKit across **December 1–4, 2026**, moving forward with `page.clock.setSystemTime` before each next-day reload. Reviewed once each morning, read the retrieval-practice source, drew and revised a note diagram, linked it to Learning and linked Learning back to its source, used two windows, renamed, undid/redid, recovered a failed diagram save, asked real source and library questions, followed citations, stopped an unanswered request, deleted/undid a chat, and reopened saved conversations. **Two findings**, grouping the tutor’s two restart-loss paths under one cause; each path reproduced twice. The iPhone companion covered Home, Reader, Source note and Search at 390×844 with touch/dark mode. Its separate seed contains no drawings or chats, so reading the same Mac-created content there was blocked coverage, not a sync defect. Skipped native iOS, actual quit/OS termination (reload was the proxy), full daily goals/bonus laps, a missed calendar day, import/enrichment, exhaustive queue/new-limit checks, and stopping after actual partial AI text arrived. These were compressed visits with test inspection between actions, not four uninterrupted human study hours. No implementation files changed. [Friction log](log.md) · [All timings](felt-slow.md).

## Findings

### 1. Tutor work that has not reached the library disappears on restart

**S1 — data loss · Mac · failed-save conversations 2/2; unsent follow-ups 2/2.**

The everyday interruption first cost an unfinished question. The controlled disk-failure check then lost two complete answers and their citations. Both paths keep their only copy in the running app.

**Unsent question, from a fresh page:**

1. Open the tutor and a saved conversation through **Chats**.
2. Type a follow-up without sending. I used a 147-character question about practising agent workflows, then a separate 96-character question about the blue-notebook cue.
3. Close and reopen the tutor. The question is still present.
4. Reload the app, reopen the tutor, and reopen that saved conversation.

**Actual:** the composer is blank, including after reopening the chat. The first question disappeared between Days 2 and 3; the repeat disappeared during Day 3. **Expected:** recover the unfinished question, or offer it as a retained draft. D172 deliberately starts a new chat on relaunch; the issue is loss of the writing even when returning to the old chat, not which chat initially opens.

**Failed chat save, from a fresh page:**

1. Open the tutor on Home with a new chat.
2. Set the supplied test hook: `window.__ORE_FAIL = { chat: "Disk temporarily unavailable" }`.
3. Send **“Give me one practical way to check whether I really remember a paragraph. Use only my library.”** Wait for the complete real answer.
4. Observe the complete conversation and **Disk temporarily unavailable** toast. Reload without choosing to discard the conversation. Reload removes the injected hook.
5. Open **Chats**. Check `chats/*.json` in the assigned maker library.
6. Repeat with **“Remind me why spacing my retrieval attempts is useful. Keep it to one sentence from my saved material.”**

**Actual:** neither **Checking paragraph recall** nor **Why spacing helps recall** exists after reload, in Chats or the library. The answers took **15,162 ms** and **16,710 ms** at the bridge, respectively. The completed replies were visible before reload. No normal chat delete was involved. The error also failed to identify what had not saved; there was no retained recovery copy after relaunch.

**Expected:** keep the complete unsaved chat on the device, retain its question/reply/citations/provenance, and retry the library write after recovery. This follows the recovery already observed for an unsaved diagram and D172’s “a restart loses nothing” aim.

**Evidence:** [draft before](d2-unsent-draft.png), [draft lost](d3-draft-missing.png), [draft repeat before](d3-unsent-repeat-before.png), [draft repeat after](d3-unsent-repeat-after.png); [complete answer and save error](d3-chat-unsaved-before-reload.png), [missing chat](d3-unsaved-chat-missing.png), [second complete answer](d3-unsaved-chat-repeat-before.png), [second missing chat](d3-unsaved-chat-repeat-after.png), [second answer text](d3-failed-chat-repeat.txt), [final file audit](final-audit.json).

**Suspected code:** `apps/desktop/src/Tutor.tsx:121–124` holds turns and composer draft in React state; `:151–171` reports a failed write but retains only an in-memory unsaved marker. `:175–183` retries when switching chats, with no durable recovery on app restart. This is beside **F469/F496**, whose switch-chat paths were fixed; it is not a claim that those exact paths returned.

**Suggested fix:** persist the composer draft and an unsaved conversation snapshot on the device, clear them only after confirmed save or explicit discard, and restore/retry on relaunch. Say “Chat not saved” with a retry action while the library write is failing.

### 2. A completed diagram rename interrupts the label being typed

**S2 — everyday writing interruption · Mac · 2/2 controlled reproductions.**

Renaming the map and immediately continuing to label it looked safe. When the rename completed, the label stopped receiving keys and the rest of the word opened another drawing tool.

1. From a fresh Mac page, open **The Testing Effect: Why Retrieval Beats Rereading**, its **Source note**, and the saved diagram. Its final name in this run is **recall-revision-two**.
2. Set `window.__ORE_SLOW = { diagram: 800 }` to make the disk operation overlap typing. The first reproduction used 1,200 ms; the second used 800 ms per diagram command.
3. Change **Diagram name** to an unused name and press Enter.
4. Before the rename finishes, choose **Text**, click an empty part of the drawing, and type `Second cue `.
5. Keep the label editor active until the filename settles. Then type `tomorrow`.

**Actual:** rename completion moves focus from the `draw-text` textarea to the `draw` canvas. The saved label ends at **Second cue**. The remaining characters run shortcuts: `m` opens **Type a map**, whose field receives **orrow**. The first repeat similarly left **Next attempt** incomplete. Both were reproduced across a fresh reload, with before/after screenshots. An initial natural observation of a label editor closing during rename led to the controlled checks; it is not counted as a third reproduction.

**Expected:** once I move into a label, completing the earlier rename must leave that label receiving keys. Pressing Enter on the name should return focus immediately or do so only if I have not moved it elsewhere.

**Evidence:** [first label active](d4-rename-typing-before.png), [first wrong tool opened](d4-rename-focus-loss-1.png), [repeat label active](d4-rename-repeat-before.png), [repeat wrong tool opened](d4-rename-focus-loss-2.png). The final `.excalidraw` still contains the incomplete Second cue label (Next attempt was subsequently edited), and its note correctly links the renamed file: [audit](final-audit.json).

**Suspected code:** `apps/desktop/src/Diagram.tsx:325`, `void rename(current).then(toCanvas)`, always focuses the canvas when the asynchronous rename completes. This is a neighboring problem introduced by the focus-return behavior for **F1109**, not recurrence of its original “keys stay on the page after rename” case.

**Suggested fix:** return focus when Enter is pressed and preserve any later focus choice, or condition the completion callback on focus still belonging to the name field. Guard rename → begin a label → rename completes → finish typing, with the completed label saved intact.

[Focused reproduction script](reproduce.cjs) provides `draft`, `chat`, and `rename` modes using only maker’s supplied ports. The observations above came from the interactive driver; the standalone script was syntax-checked, not run a third time.

## UX misses

- **A failed chat save says only “Disk temporarily unavailable.”** On Home beside a complete answer, this does not say whether the answer, chat history, or another operation failed. Expected “Chat not saved” and an in-place retry/recovery indicator. This is part of finding 1, not another finding.
- **Linking the map back to its material takes a source-level link.** The shape-link dialog accepts a URL or `ore:` link; the diagram preview exposes no obvious copy-link-to-this-map action. I used the source’s note as the destination, then opened the diagram there. A contextual target picker or Copy link on the diagram would reduce hunting if direct map references are intended. This was already noted in round 10; not a new bug.

## Known rows seen come back

**No exact recurrence confirmed.** Findings above name their neighboring earlier rows rather than assigning temporary F numbers.

Sampled fixed paths held: **F990** naming a new diagram before its first save; **F1014/F1039** failed saved-diagram edits recovered on reopen; **F1017** same-window close/reopen retained simple Undo/Redo; **F1019** slow Done displayed Saving; **F1107/F1118** both windows’ additions remained, and Undo/Redo in the second did not remove the first’s addition; **F1113** immediate Undo of chat deletion restored its file. These are sampled journeys, not exhaustive regression certification. Excluded known UX work, stale wait estimates, and pure taste were not promoted.

## Saved days and files

[Final compact audit](final-audit.json) records canonical reviews, sessions, diagram labels/links, chat metadata, and hashes/link checks of note excerpts. Intermediate audits record the daily checkpoints. The source note ends with a valid link to **recall-revision-two.excalidraw**, which contains **12 elements**; the Learning note links back to that source, and the Recall shape links to `ore:skill/learning`. Three saved chats remain with **five turns** total: four completed replies and one stopped turn. The two deliberately failed-save conversations are absent. The selected Day 4 turn retains all **214 selected characters**. Completed saved replies record Codex, `gpt-6.2-sol`, and `tutor@22`.

| Local day | Rating submitted | Recorded review time | Saved next due, Pacific | Saved end receipt / observed ending |
|---|---|---:|---|---|
| Dec 1 | Again — study’s one-week advantage | 12.377 s | Dec 2, 08:01:19.855 | 1 reviewed, 0 kept; screen **<1 min**, **1 missed** |
| Dec 2 | Good — hypercorrection | 31.053 s | Dec 8, 08:00:49.817 | 1 reviewed, 1 kept, 1 rescued, +5 depth-days; screen **<1 min**, **1 memory kept**, **+5 days** |
| Dec 3 | Again — study’s one-week advantage | 0.384 s | Dec 4, 08:00:42.755 | 1 reviewed, 0 kept; screen **<1 min**, **1 missed** |
| Dec 4 | Again — five workflow patterns | 6.740 s | Dec 5, 08:00:07.908 | 1 reviewed, 0 kept; screen **<1 min**; no full final spoken-message assertion |

The four ratings total **50.554 s**. Day 2’s AI suggested Hard while I explicitly selected Good; the saved rating is Good. Each new morning showed zero review minutes. At Dec 2 08:00, the previous exercise was not due until 08:01:19; at Dec 4 08:00, it was not due until 08:00:42. The different exercise at each of those starts was therefore consistent with the saved due time. No new exercise was created or new-exercise limit exhausted. No missed-day behavior was tested.

Review credit uses active exercise time and a three-minute per-exercise cap (`review-session.ts:425–453`, `packages/core/src/study.ts:142–145`). No rating reached that cap. Diagram work and tutor waits outside Review added no ratings or review credit. The preexisting seed’s Dec 1 rating/session have no run elapsed-time value and are excluded above. Its timestamp is later that morning than this run’s instructed 08:00 start; it was not treated as a new test action. Brief reveal/rate probes, especially Day 3, are persistence checks rather than evidence of learning effectiveness.

## Where the minutes went

Reading/composing/drawing time was not continuously metered; automation gaps cannot honestly become human study minutes. Exact review credit and measured waits are below. Overlapping UI and bridge intervals are counted once; all individual intervals remain in the timing file.

| Day | Review | Reading / drawing / conversations | Adding | Waiting | Lost or repeated work |
|---|---:|---|---|---:|---|
| 1 | 0:12.377 | Retrieval source, first map, passage answer, citation, stop, reopen/delete/Undo; duration unmetered | One diagram; no source import | First reply 17.667 s in core log, not press-to-usable; stopped request 1.858 s at bridge | No confirmed loss; initial scripted selection did not reach tutor and was excluded |
| 2 | 0:31.053 | Two-window revision, links, Home and palette questions; duration unmetered | Skill note and two map annotations | Grade 10.908 s UI; library replies 15.018 + 12.367 s bridge | 147-character follow-up left for tomorrow later lost |
| 3 | 0:00.384 | Return to drafts, two real answers under failed saves, diagram recovery | Recovered diagram label; no import | Lost answers 15.162 + 16.710 = **31.872 s** bridge | Two complete conversations and both unfinished questions lost (243 typed characters across the draft checks) |
| 4 | 0:06.740 | Selected passage, saved chat/citation, renaming and continuing labels; phone companion | Map labels only | Selected answer 12.797 s bridge; slow Done 2.219 s including injected 1.5 s; phone launch 1.220 s | Two label interruptions, each needing Escape and reopening the label to finish; repair time not measured |

## Felt slow

[Every captured interval, slowest first](felt-slow.md). Largest measured answer intervals: **16.710 s** spacing answer, **15.655 s** Home answer through complete rendering (includes a controller gap), **15.162 s** paragraph-recall answer, **12.797 s** selected-passage answer, **12.367 s** missing serial-number answer, **10.908 s** answer check. Waiting feedback was visible. No repeated silent wait over one second was established. The first tutor answer’s **17.667 s** is a core log measurement, kept separate from browser timing. Bad locator timeouts, terminal-input truncation and early queries of loading UI were controller errors, not product latency.

## What passed

- Saved boxes, text, arrow, diagram name and note reference survived daily reloads.
- Two windows’ added labels were retained together; second-window Undo/Redo preserved the first window’s text.
- Simple diagram Undo/Redo survived closing/reopening within the same app session.
- A failed edit to an existing diagram recovered after reload and then saved.
- Delayed Done visibly changed to Saving and completed in 2.219 seconds with a 1.5-second injected delay.
- A shape’s Learning link opened Learning; its note linked back to the source and produced a backlink.
- Normal saved conversations reopened with their answers, selected words and citations.
- Stop during an unanswered request persisted a stopped turn with Try again.
- Delete chat followed by immediate Esc and Cmd+Z restored the saved chat file.
- Home library question cited the retrieval source; the unknown serial-number question cited the note and correctly said it contained no serial number.
- Four manual ratings, due dates and session totals reconciled with the assigned library.
- The phone opened the seed article and source note; its missing Mac-created drawings/chats were recorded as a coverage limitation.

## Limits and cleanup

Codex delivered the observed answers as whole results, followed by display typing. Stop was tested during the request wait, **not halfway through an actual streamed partial reply**. Phone drawing/chats viewing, pan/zoom, chat continuation and sync were not certified: the separate seed has zero `.excalidraw` files and zero chat files, and no chat UI was exposed. No phone rating or content write was submitted; its on-disk seed was not treated as an IndexedDB-change audit.

Only one browser context was open at a time, with two pages briefly for the diagram; the Mac context closed before the phone context opened. All owned pages, contexts and the bounded driver were closed. Shared servers and WebKit were left running. No live library, installed app, other tester’s ports/files, code, findings registry, Git commit or push was touched. Everything retained is under `codex-out/maker/`, below the requested 200 KB excluding screenshots.
