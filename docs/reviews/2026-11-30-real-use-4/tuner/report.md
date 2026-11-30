# Tuner — four-day Mac curation run

I used the supplied big library in release-CSP WebKit at 1280×800, screenshots at 2×, across November 30–December 3, 2026 (Los Angeles time). Review preceded curation each morning. I edited questions and answers, used hints and second attempts, undid ratings, retired/deleted exercises and restored them, created exercises from a table, formula and selected passage, marked Key points, changed skill importance, renamed/deleted skills, edited skill notes, and crossed midnight. One new S2 reproduced twice. The four days were short curation sessions, not four full ten-minute review sessions; the complete action list was distributed across them. Variant/Fact-to-Explain requests did not produce a replacement. No independent retention control was found. iPhone, missed-day behavior, bonus laps, native reminders and exhaustive stats/history surfaces were not tested. I read the three earlier real-use rounds and known rows through F1013 before choosing these paths.

## Findings

### S2 — Deleting a skill with its edited note open blocks Undo from restoring the skill

**Platform:** Mac. **Reproduction:** 2/2, AI on day 1 and Teaching on day 2, without failure or delay hooks. A third control—Piano deleted from Home without an edited note open—restored normally.

1. Open a fresh Mac page against an untouched big seed using the supplied bridge and init scripts. Open **Teaching** from the sidebar.
2. In **Your note**, enter “Use exit tickets to decide what to teach next.” Leave the skill page and note open.
3. Open that skill's sidebar actions and choose **Delete skill…**.
4. Keep **Keep them** selected and confirm **Delete skill**. Wait for the skill to disappear and Home to open.
5. Press **⌘Z** to undo the deletion.

**Expected:** The skill and its source assignments return. Its note remains available. The deletion is the latest user action.

**Actual:** Undo targets **Edited the note**, then reports `Couldn’t undo “Edited the note”: unknown skill "teaching"`. The deleted skill stays absent. The corresponding AI reproduction reports `unknown skill "ai"`. This makes ordinary curation difficult to reverse and violates the agreement's undo-for-every-change rule. I found no loss of source or note bytes: both notes remain on disk. The observed loss is access to the promised deletion undo, not proven permanent data loss.

The deletion removed Teaching from 23 source assignments (20 live, 3 archived), and AI from 43 (38 live, 5 archived). These are the deletion response counts, not estimates. AI and Teaching remained deleted at the end of this scratch journey; I did not repair library files directly.

**Screenshots:** [Teaching before deletion](d2-before-delete.png), [Teaching failed undo](d2-skill-undo-repeat.png), [AI confirmation](d1-delete-skill.png), [AI failed undo](d1-delete-undo-failed.png), [Piano control restored](d3-delete-control-restored.png).

**Suspected cause, not a fix:** [Skills.tsx:533](../../apps/desktop/src/Skills.tsx#L533) registers the deletion undo and then closes the skill page. [Notes.tsx:177](../../apps/desktop/src/Notes.tsx#L177) checkpoints the editor on unmount, adding **Edited the note** through [Notes.tsx:98](../../apps/desktop/src/Notes.tsx#L98) after the deletion. The note undo cannot write to a deleted skill. [history.ts:107](../../apps/desktop/src/history.ts#L107) puts ordinary failed undo steps back on the stack. The UI outcomes are confirmed; this ordering explanation comes from inspection.

## Known rows seen again

None confirmed. I did not re-report the listed open rows or a prior run's finding. The skill-note/deletion sequence is distinct from the previously documented note history, pending-write and collection undo cases. The day clock and cross-midnight review records behaved correctly in this run.

## What passed

- Question and answer edits persisted, appeared in the missed list, and could be edited again during source review; measured saves were 221 and 230 ms.
- A wrong Fact answer offered a second try; correcting it recorded `retried: true` and Hard.
- A missed exercise returned within the same session; the end screen still retained the first miss after its later correct answer.
- Retiring a live exercise and deleting a new table exercise were reversible; the UI explained that the restored exercise returns in a later review.
- The table-cell exercise saved the intended row/column question and “Past events” answer; creating it took 529 ms.
- Formula and passage exercises could be supplied through the tutor and saved; the saved chat reopened on day 4 and retained the unsaved exercise offer.
- Passage and formula gems persisted as Key points in the source's Collected view after reopening.
- Formula question/answer edits rendered math in review and the missed list, and edit undo restored the original formula wording.
- An injected `card set` write failure displayed “Disk temporarily unavailable” and kept the typed edit; clearing the hook allowed save. All hooks were cleared afterward.
- Learning's importance change moved its ready selection 43 → 33 → 43 and the total due queue 161 → 153 → 161. The first item changed from Learning at Focus to Creator Business at Light, then back.
- The first item of four captured day-3 queues matched `orderQueue`, `winFirst` and `pace` applied to the returned live candidate set. This checks ordering, not independent completeness of that candidate set.
- Importance changes wrote no review records. The 14 raw rating transitions each matched the scheduler's output for at least one configured retention target (.80, .88 or .92); no arithmetic mismatch was found. This is not an independent retention-assignment oracle for every exercise.
- Focus & Attention rename and undo restored the original name; the unopened Piano skill deletion control restored the skill and filing.
- The Explain grader completed with feedback and provenance. My Good rating (3), rather than its Easy estimate (4), was recorded with the hint flag, Codex model and prompt version.
- All 51 captured Today `active_ms` values matched the raw review logs after excluding applicable undo records and applying the per-answer cap. Four undo events left ten effective ratings.
- The 23:59:48.781 PST rating belonged to December 2; its 00:01:00.184 PST undo removed it. December 3 began at zero minutes and ended with 56,740 ms credited.
- Final Focus & Attention mature-strength fields agreed with canonical exercise/review replay: 9 solid, 4 growing, 2 ready, 1 ready today, 2 win-back, 4 mended, depth 763 and level 1. Home showed the due subset (1), so its smaller number was not a mismatch.

## Where the minutes went

Review below means **credited review time surviving Undo**, not elapsed session time. Reading, curation and debugging time were not continuously instrumented; “not measured” is intentional. The categories overlap (for example grading waits occur inside review), so this is not a wall-clock budget.

| Day | Review credited | Reading / curation | Adding | Waiting captured | Lost / blocked |
| --- | --- | --- | --- | --- | --- |
| 1 — Nov 30 | 19.596 s / 0.327 min; 1 rating | Source, highlights and skill note; not measured | None | Long AI intervals not captured | One blocked skill deletion undo; minutes not measured. Read code to find exercise creation routes. |
| 2 — Dec 1 | 103.969 s / 1.733 min; 5 ratings | Workshop prose, table and formula; not measured | Source ready 1.335 s; table exercise 0.529 s | Two tutor responses: 18.011 s total; first review Ask not fully timed | Second blocked skill undo; variant request did not produce an edit. |
| 3 — Dec 2 | 0.273 s / 0.005 min; 1 surviving rating | Formula review, importance and queue comparison; not measured | None | Ask response 15.372 s | Requested Explain rewrite did not produce an edit. Earlier review time removed by deliberate rating undo. |
| 4 — Dec 3 | 56.740 s / 0.946 min; 3 ratings | Reopened source/chat and stats; not measured | Passage exercise save acknowledged in 0.023 s; disk completion not separately measured | Explain grade 11.133 s | No new confirmed lost work; injected failure recovered. |

The app's counts are low because ratings were deliberately undone and several later answers were entered rapidly to exercise retry/queue behavior. They are not evidence that reading time should have counted toward the review goal.

## Felt slow

The four slowest measured completions were Ask (15.372 s), Explain grading (11.133 s), passage-exercise tutor reply (9.138 s), and formula-exercise tutor reply (8.873 s). Each had visible waiting feedback. No silent interval over one second or unacknowledged press over 100 ms was confirmed. Fast acknowledgement is reported separately from slow completion.

All 277 recorded intervals, slowest first. UI action intervals run from the automated press to the specified ready/acknowledged state using performance.now(). Bridge intervals run from request observation to response completion, also using performance.now(); they exclude any later rendering. Background and foreground intervals overlap, so do not sum this table into learner time. Backend instrumentation began during day 2.

The full table is also available separately as [felt-slow.md](felt-slow.md).

| Day | ms | Measurement | Action / command | Evidence |
| --- | ---: | --- | --- | --- |
| 3 | 15372 | Bridge response | ask 01M8S5KD1BKC3S5K0BYZB00DRE --message=Make this exercise clearer. Rewrite it to ask me to explain why increasing S slows forgetting, with an answer and key points. --stream=ask-7f8351fa-0ac8-4258-a802-72cd4194a347 --answer=exp(-1), approximately 0.368. | backend-times.jsonl:76 |
| 4 | 11133 | Bridge response | grade 01M8PJZH0A0JWXNWM9RXM2JPW8 --answer=Start with the unfinished edit and the pull it has on attention while checking analytics. Use this concrete example before giving the definition, so the viewer can see the problem the idea explains. | backend-times.jsonl:192 |
| 2 | 9138 | Bridge response | tutor Make an exercise from the highlighted sentence about agent memory. Use my wording. Question: What does agent memory preserve between tasks? Answer: Useful context. --item=01M8S5GNR8XNPH2YJY6EPGGXEF --read-to=942 --earlier=- --chat=mx4w06zp-1 --stream=mx4w0vnr-3 | backend-times.jsonl:43 |
| 2 | 8873 | Bridge response | tutor Make an exercise from this selected formula. My question: In the simplified model R(t)=exp(-t/S), what is R when t=S? My answer: exp(-1), approximately 0.368. Please offer it as an exercise I can add. --item=01M8S5GNR8XNPH2YJY6EPGGXEF --read-to=942 --selected=R(t)=e−t/SR(t)=e^{-t/S}R(t)=e−t/S --chat=mx4w06zp-1 --stream=mx4w06zp-1 | backend-times.jsonl:37 |
| 2 | 1335 | UI action | 6 Add workshop source | timings.jsonl:7 |
| 1 | 844 | UI action | 3 Confirm review selection | timings.jsonl:1 |
| 2 | 529 | UI action | 6 Make table cell exercise | timings.jsonl:9 |
| 3 | 526 | Bridge response | skills | backend-times.jsonl:50 |
| 2 | 522 | Bridge response | skills rm teaching | backend-times.jsonl:10 |
| 4 | 489 | Bridge response | review 01M8S5KD1BKC3S5K0BYZB00DRE --rating=2 --confidence=1 --elapsed-ms=10405 --session=01M8YAA0QCY5K46TDQKW55MK1A | backend-times.jsonl:242 |
| 3 | 460 | Bridge response | today | backend-times.jsonl:49 |
| 3 | 446 | Bridge response | session start | backend-times.jsonl:58 |
| 3 | 446 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:65 |
| 2 | 438 | Bridge response | status 01M8S5GNR8XNPH2YJY6EPGGXEF done | backend-times.jsonl:45 |
| 4 | 425 | Bridge response | session end 01M8XENB0RCE4KYGDH30M75E6M | backend-times.jsonl:165 |
| 3 | 407 | Bridge response | settings | backend-times.jsonl:63 |
| 3 | 395 | Bridge response | ls | backend-times.jsonl:48 |
| 2 | 393 | Bridge response | notes --skill=teaching | backend-times.jsonl:6 |
| 2 | 390 | Bridge response | stats --skill=teaching | backend-times.jsonl:5 |
| 3 | 387 | Bridge response | chat 01M8S5KD1BKC3S5K0BYZB00DRE --exercise | backend-times.jsonl:74 |
| 2 | 385 | Bridge response | add /Users/tylerpoelking/Developer/ore-wt/realuse/codex-out/tuner/curation-source.md | backend-times.jsonl:16 |
| 2 | 381 | Bridge response | skills | backend-times.jsonl:14 |
| 2 | 377 | Bridge response | today | backend-times.jsonl:13 |
| 3 | 371 | Bridge response | stats --skill=learning | backend-times.jsonl:99 |
| 2 | 369 | Bridge response | questions --skill=teaching | backend-times.jsonl:4 |
| 4 | 369 | Bridge response | session start | backend-times.jsonl:181 |
| 3 | 367 | Bridge response | ls --archived | backend-times.jsonl:47 |
| 2 | 365 | Bridge response | questions --skill=teaching | backend-times.jsonl:3 |
| 3 | 364 | Bridge response | today | backend-times.jsonl:69 |
| 3 | 358 | Bridge response | session end 01M8XENB0RCE4KYGDH30M75E6M | backend-times.jsonl:158 |
| 4 | 341 | Bridge response | stats --skill=focus-attention | backend-times.jsonl:209 |
| 3 | 330 | Bridge response | tries --now | backend-times.jsonl:149 |
| 4 | 329 | Bridge response | session end 01M8YAA0QCY5K46TDQKW55MK1A | backend-times.jsonl:255 |
| 2 | 326 | Bridge response | notes --skill=teaching --stdin | backend-times.jsonl:9 |
| 2 | 323 | Bridge response | tutor-card 01M8S5GNR8XNPH2YJY6EPGGXEF --card={"kind":"card","content_type":"fact","question":"In the simplified model R(t)=exp(-t/S), what is R when t=S?","answer":"exp(-1), approximately 0.368.","rubric":[]} --ai={"vendor":"codex","model":"gpt-6.2-sol","prompt_version":"tutor@22"} --citations=[] | backend-times.jsonl:40 |
| 4 | 323 | Bridge response | today | backend-times.jsonl:264 |
| 4 | 319 | Bridge response | card set 01M8S5KD1BKC3S5K0BYZB00DRE --question=In $$R(t)=e^{-t/S}$$, what is $$R(S)$$? | backend-times.jsonl:251 |
| 2 | 318 | Bridge response | backlinks --skill=teaching | backend-times.jsonl:1 |
| 2 | 318 | Bridge response | tries --skill=teaching | backend-times.jsonl:2 |
| 4 | 314 | Bridge response | session end 01M8YA523RD24SEZ264Y4QP78T | backend-times.jsonl:195 |
| 3 | 313 | Bridge response | chat --set --merge | backend-times.jsonl:77 |
| 3 | 312 | Bridge response | card show 01M8S5KD1BKC3S5K0BYZB00DRE --review | backend-times.jsonl:62 |
| 3 | 312 | Bridge response | session end 01M8VQVKESH2YR3F54CE2W8KRQ | backend-times.jsonl:109 |
| 4 | 312 | Bridge response | today | backend-times.jsonl:224 |
| 3 | 309 | Bridge response | questions --skill=learning | backend-times.jsonl:97 |
| 3 | 307 | Bridge response | session end 01M8VQQZ49M6SQE4YAMKJ4VM5T | backend-times.jsonl:79 |
| 3 | 303 | Bridge response | questions --skill=learning | backend-times.jsonl:96 |
| 3 | 303 | Bridge response | tries --now | backend-times.jsonl:132 |
| 4 | 302 | Bridge response | card show 01M8YA9JD6JCN0VA0KBT2EJWQM --review | backend-times.jsonl:244 |
| 3 | 301 | Bridge response | skills rm piano | backend-times.jsonl:142 |
| 3 | 292 | Bridge response | due --start --source=01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:60 |
| 2 | 291 | Bridge response | today | backend-times.jsonl:8 |
| 3 | 289 | Bridge response | opened 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:54 |
| 2 | 281 | Bridge response | ls | backend-times.jsonl:12 |
| 2 | 280 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:46 |
| 2 | 279 | Bridge response | chat --set --merge | backend-times.jsonl:42 |
| 3 | 275 | Bridge response | skills set learning --priority=P3 | backend-times.jsonl:101 |
| 3 | 274 | Bridge response | session end 01M8VQW2A5BCVJBG1HWXPY6WH7 | backend-times.jsonl:119 |
| 4 | 274 | Bridge response | review 01M8PJZH0A0JWXNWM9RXM2JPW8 --rating=3 --confidence=2 --answer=Start with the unfinished edit and the pull it has on attention while checking analytics. Use this concrete example before giving the definition, so the viewer can see the problem the idea explains. --ai-rating=4 --ai-by=codex gpt-6.2-sol grade@4 --elapsed-ms=35886 --cued=1 --session=01M8YA523RD24SEZ264Y4QP78T | backend-times.jsonl:193 |
| 4 | 271 | Bridge response | skills | backend-times.jsonl:216 |
| 4 | 269 | Bridge response | today | backend-times.jsonl:245 |
| 3 | 266 | Bridge response | session end 01M8VQX4BG1C55PJSHHYX98HD4 | backend-times.jsonl:138 |
| 4 | 266 | Bridge response | chat | backend-times.jsonl:228 |
| 4 | 265 | Bridge response | notes --skill=focus-attention | backend-times.jsonl:208 |
| 4 | 264 | Bridge response | tutor-card 01M8S5GNR8XNPH2YJY6EPGGXEF --card={"kind":"card","content_type":"fact","question":"What does agent memory preserve between tasks?","answer":"Useful context.","rubric":[]} --ai={"vendor":"codex","model":"gpt-6.2-sol","prompt_version":"tutor@22"} --citations=[] | backend-times.jsonl:231 |
| 4 | 264 | Bridge response | card show 01M8S5J9Y9CQGFK4RSA728AHHA --review | backend-times.jsonl:241 |
| 4 | 264 | Bridge response | review 01M8S5KD1BKC3S5K0BYZB00DRE --undo=2026-12-03T16:03:07.993Z | backend-times.jsonl:246 |
| 2 | 263 | Bridge response | ls --archived | backend-times.jsonl:11 |
| 3 | 263 | Bridge response | notes --skill=learning | backend-times.jsonl:95 |
| 4 | 263 | Bridge response | session start | backend-times.jsonl:234 |
| 3 | 261 | Bridge response | session start | backend-times.jsonl:150 |
| 3 | 260 | Bridge response | notes --skill=learning | backend-times.jsonl:128 |
| 3 | 259 | Bridge response | notes 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:52 |
| 3 | 257 | Bridge response | tries --now | backend-times.jsonl:103 |
| 4 | 256 | Bridge response | session reopen 01M8YAA0QCY5K46TDQKW55MK1A | backend-times.jsonl:247 |
| 3 | 254 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:73 |
| 2 | 252 | Bridge response | card cell 01M8S5GNR8XNPH2YJY6EPGGXEF --row=Episodic --column=What it preserves --answer=Past events | backend-times.jsonl:32 |
| 4 | 251 | Bridge response | questions --skill=focus-attention | backend-times.jsonl:207 |
| 4 | 250 | Bridge response | questions --skill=focus-attention | backend-times.jsonl:206 |
| 2 | 247 | Bridge response | chat --set --merge | backend-times.jsonl:38 |
| 3 | 247 | Bridge response | show 01M8Q7H13NE26F5BMJXHC4R7RC | backend-times.jsonl:156 |
| 3 | 244 | Bridge response | card show 01M8S5J9Y9CQGFK4RSA728AHHA --review | backend-times.jsonl:61 |
| 3 | 241 | Bridge response | skills restore {"skill":{"id":"piano","name":"Piano","priority":"P3","earned_peak":3,"icon":"mc:music","color":"gray","collection":"Life"},"yaml":"- id: piano\n  name: Piano\n  priority: P3\n  collection: Life\n  icon: mc:music\n  color: gray\n  earned_peak: 3\n","at":8,"items":[{"id":"01M8Q7H1AAZ0VXCZ1FDZSDSQ97","archived":false,"at":0},{"id":"01M8Q7H19ZX7P32C9NH1RRT0KN","archived":false,"at":0},{"id":"01M8Q7H1A064ZYQMFN75GSNC47","archived":false,"at":0},{"id":"01M8Q7H1A9DZCKTAPKCC333K7T","archived":false,"at":0},{"id":"01M8Q7H1A7KHGPBHX2C3F325CN","archived":false,"at":0},{"id":"01M8Q7H12N5JD36SS4JM9SDKSA","archived":false,"at":0},{"id":"01M8Q7H1A69SWP3ZQSJN8Q8DGB","archived":false,"at":0},{"id":"01M8Q7H1A1R3M3C89SP5F33C7Y","archived":false,"at":0},{"id":"01M8Q7H1ACV8A2BSZ6R28D5KVG","archived":false,"at":0}],"cards":[{"id":"01M8Q7H1BE4A07ZFCAGSYSSY5G","at":0},{"id":"01M8Q7H1C9RAWK891PW59REM74","at":0},{"id":"01M8Q7H1CAH4135S4JYK60N9X5","at":0},{"id":"01M8Q7H1CAH4135S4JYK60N9X6","at":0},{"id":"01M8Q7H1CAH4135S4JYK60N9X7","at":0},{"id":"01M8Q7H1CAH4135S4JYK60N9X8","at":0},{"id":"01M8Q7H1CAH4135S4JYK60N9X9","at":0},{"id":"01M8Q7H1CAH4135S4JYK60N9XA","at":0}],"topics":[]} | backend-times.jsonl:144 |
| 2 | 240 | Bridge response | highlight 01M8S5GNR8XNPH2YJY6EPGGXEF --exact=$$R(t)=e^{-t/S}$$ --intent keep --start 751 | backend-times.jsonl:33 |
| 3 | 239 | Bridge response | notes 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:93 |
| 3 | 239 | Bridge response | tries --now | backend-times.jsonl:113 |
| 3 | 238 | Bridge response | chat --set --merge | backend-times.jsonl:75 |
| 4 | 238 | Bridge response | tries --skill=focus-attention | backend-times.jsonl:205 |
| 3 | 237 | Bridge response | session start | backend-times.jsonl:133 |
| 3 | 235 | Bridge response | session start | backend-times.jsonl:114 |
| 4 | 234 | Bridge response | ls --archived | backend-times.jsonl:168 |
| 2 | 233 | Bridge response | opened 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:22 |
| 4 | 232 | Bridge response | show 01M8Q7H18MYJFMZPM972Z0HX1M --annotations | backend-times.jsonl:176 |
| 4 | 232 | Bridge response | notes 01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:201 |
| 2 | 231 | Bridge response | annotate 01M8S5HF2BEN6Y50QXGJGHT5F0 --intent card | backend-times.jsonl:30 |
| 3 | 231 | Bridge response | skills set learning --priority=P1 | backend-times.jsonl:130 |
| 3 | 230 | UI action | 3 Save formula edit | timings.jsonl:11 |
| 2 | 230 | Bridge response | annotate 01M8S5JJ5TH5XM0YJGSJAMRWDG --intent card | backend-times.jsonl:34 |
| 4 | 230 | Bridge response | opened 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:226 |
| 3 | 229 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:85 |
| 4 | 229 | Bridge response | review 01M8Q7H1BHJQRBP53XG1DRAREF --undo=2026-12-03T07:59:48.781Z | backend-times.jsonl:161 |
| 4 | 228 | Bridge response | skills | backend-times.jsonl:221 |
| 2 | 227 | Bridge response | chat --set --merge | backend-times.jsonl:36 |
| 3 | 226 | Bridge response | ls | backend-times.jsonl:91 |
| 3 | 226 | Bridge response | due --start | backend-times.jsonl:106 |
| 4 | 226 | Bridge response | show 01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:191 |
| 2 | 225 | Bridge response | chat --set --merge | backend-times.jsonl:39 |
| 4 | 225 | Bridge response | today | backend-times.jsonl:180 |
| 3 | 223 | Bridge response | review 01M8S5KD1BKC3S5K0BYZB00DRE --rating=3 --confidence=3 --answer=exp(-1), approximately 0.368. --elapsed-ms=51606 --session=01M8VQQZ49M6SQE4YAMKJ4VM5T | backend-times.jsonl:78 |
| 4 | 223 | Bridge response | skills set focus-attention --name=Focused practice | backend-times.jsonl:210 |
| 3 | 222 | Bridge response | stats --skill=learning | backend-times.jsonl:127 |
| 1 | 221 | UI action | 3 Save exercise question and answer | timings.jsonl:3 |
| 3 | 221 | Bridge response | due --start | backend-times.jsonl:152 |
| 4 | 221 | Bridge response | opened 01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:178 |
| 4 | 221 | Bridge response | show 01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:186 |
| 4 | 221 | Bridge response | card set 01M8S5KD1BKC3S5K0BYZB00DRE --question=What does episodic memory preserve? | backend-times.jsonl:240 |
| 2 | 220 | Bridge response | ls | backend-times.jsonl:25 |
| 4 | 219 | Bridge response | card set 01M8Q7H1C5WZ1SN95QF5SWS93T --question=What can happen when switching tasks before finishing? --answer=Attention can remain on the unfinished task. | backend-times.jsonl:187 |
| 4 | 219 | Bridge response | card show 01M8S5KD1BKC3S5K0BYZB00DRE --review | backend-times.jsonl:248 |
| 3 | 218 | Bridge response | card retire 01M8S5J9Y9CQGFK4RSA728AHHA | backend-times.jsonl:64 |
| 4 | 218 | Bridge response | skills | backend-times.jsonl:172 |
| 1 | 217 | UI action | 3 Rate Again | timings.jsonl:4 |
| 2 | 217 | Bridge response | ls | backend-times.jsonl:24 |
| 2 | 217 | Bridge response | questions --item=01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:35 |
| 4 | 216 | Bridge response | session end 01M8YAA0QCY5K46TDQKW55MK1A | backend-times.jsonl:243 |
| 4 | 216 | Bridge response | card show 01M8S5J9Y9CQGFK4RSA728AHHA --review | backend-times.jsonl:253 |
| 3 | 215 | Bridge response | today | backend-times.jsonl:68 |
| 3 | 214 | Bridge response | session start | backend-times.jsonl:104 |
| 4 | 214 | Bridge response | due --start --source=01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:183 |
| 3 | 213 | Bridge response | review 01M8S5KD1BKC3S5K0BYZB00DRE --undo=2026-12-02T16:01:18.462Z | backend-times.jsonl:81 |
| 3 | 213 | Bridge response | card show 01M8S5KD1BKC3S5K0BYZB00DRE --review | backend-times.jsonl:87 |
| 3 | 213 | Bridge response | tries --skill=learning | backend-times.jsonl:94 |
| 2 | 212 | Bridge response | ls --archived | backend-times.jsonl:18 |
| 3 | 212 | Bridge response | today | backend-times.jsonl:57 |
| 2 | 211 | Bridge response | ls | backend-times.jsonl:27 |
| 2 | 210 | Bridge response | highlight 01M8S5GNR8XNPH2YJY6EPGGXEF --exact=Agent memory preserves useful context between tasks. --intent keep --start 97 | backend-times.jsonl:29 |
| 3 | 210 | Bridge response | today | backend-times.jsonl:71 |
| 3 | 208 | Bridge response | ls --archived | backend-times.jsonl:112 |
| 3 | 208 | Bridge response | due --start | backend-times.jsonl:135 |
| 4 | 208 | Bridge response | backlinks --skill=focus-attention | backend-times.jsonl:204 |
| 4 | 208 | Bridge response | notes 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:260 |
| 2 | 207 | Bridge response | ls --ids 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:23 |
| 4 | 206 | Bridge response | stats --skill=focus-attention | backend-times.jsonl:220 |
| 2 | 204 | Bridge response | today | backend-times.jsonl:15 |
| 2 | 204 | Bridge response | questions --item=01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:31 |
| 4 | 204 | Bridge response | ls --ids 01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:179 |
| 3 | 203 | Bridge response | session reopen 01M8VQQZ49M6SQE4YAMKJ4VM5T | backend-times.jsonl:82 |
| 4 | 203 | Bridge response | today | backend-times.jsonl:256 |
| 2 | 201 | Bridge response | ls | backend-times.jsonl:26 |
| 2 | 200 | Bridge response | chat --set --merge | backend-times.jsonl:44 |
| 3 | 199 | Bridge response | inbox --import | backend-times.jsonl:56 |
| 3 | 199 | Bridge response | ls --archived | backend-times.jsonl:122 |
| 3 | 199 | Bridge response | ls --archived | backend-times.jsonl:141 |
| 4 | 199 | Bridge response | review 01M8Q7H1C5WZ1SN95QF5SWS93T --rating=1 --confidence=1 --elapsed-ms=20457 --session=01M8YA523RD24SEZ264Y4QP78T | backend-times.jsonl:189 |
| 4 | 199 | Bridge response | questions --item=01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:203 |
| 4 | 199 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:239 |
| 2 | 198 | Bridge response | ls | backend-times.jsonl:28 |
| 3 | 198 | Bridge response | ls --archived | backend-times.jsonl:90 |
| 3 | 197 | Bridge response | card show 01M8S5KD1BKC3S5K0BYZB00DRE --review | backend-times.jsonl:66 |
| 3 | 197 | Bridge response | today | backend-times.jsonl:116 |
| 4 | 197 | Bridge response | chat mx4w06zp-1 | backend-times.jsonl:229 |
| 4 | 197 | Bridge response | chat --set --merge | backend-times.jsonl:232 |
| 3 | 196 | Bridge response | card show 01M8S5KD1BKC3S5K0BYZB00DRE --review | backend-times.jsonl:83 |
| 3 | 196 | Bridge response | skills | backend-times.jsonl:148 |
| 4 | 196 | Bridge response | session reopen 01M8XENB0RCE4KYGDH30M75E6M | backend-times.jsonl:162 |
| 2 | 195 | Bridge response | notes --skill=teaching --stdin | backend-times.jsonl:7 |
| 4 | 195 | Bridge response | ls | backend-times.jsonl:199 |
| 4 | 195 | Bridge response | stats --skill=focus-attention | backend-times.jsonl:215 |
| 2 | 193 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF --annotations | backend-times.jsonl:20 |
| 3 | 193 | Bridge response | today | backend-times.jsonl:80 |
| 4 | 193 | Bridge response | card show 01M8S5J9Y9CQGFK4RSA728AHHA --review | backend-times.jsonl:249 |
| 3 | 191 | Bridge response | today | backend-times.jsonl:88 |
| 3 | 191 | Bridge response | card show 01M8Q7H1BMEZ0XX1AQ732PRNS2 --review | backend-times.jsonl:157 |
| 4 | 191 | Bridge response | card show 01M8PJZH0A0JWXNWM9RXM2JPW8 --review | backend-times.jsonl:185 |
| 4 | 191 | Bridge response | today | backend-times.jsonl:196 |
| 4 | 190 | Bridge response | ls | backend-times.jsonl:259 |
| 3 | 188 | Bridge response | questions --skill=learning | backend-times.jsonl:126 |
| 4 | 188 | Bridge response | card show 01M8Q7H1BJ9AJ2HH1ST5HKN17M --review | backend-times.jsonl:164 |
| 3 | 187 | Bridge response | questions --skill=learning | backend-times.jsonl:125 |
| 4 | 187 | Bridge response | due --start --source=01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:236 |
| 4 | 186 | Bridge response | card show 01M8Q7H1C5WZ1SN95QF5SWS93T --review | backend-times.jsonl:184 |
| 2 | 185 | Bridge response | chat --set --merge | backend-times.jsonl:41 |
| 3 | 184 | Bridge response | today | backend-times.jsonl:59 |
| 4 | 184 | Bridge response | inbox --import | backend-times.jsonl:173 |
| 4 | 182 | Bridge response | card show 01M8Q7H1BHJQRBP53XG1DRAREF --review | backend-times.jsonl:163 |
| 4 | 181 | Bridge response | settings | backend-times.jsonl:174 |
| 3 | 180 | Bridge response | card show 01M8Q7H1BJ9AJ2HH1ST5HKN17M --review | backend-times.jsonl:154 |
| 4 | 180 | Bridge response | today | backend-times.jsonl:233 |
| 3 | 179 | Bridge response | card show 01M8Q7H1BHJQRBP53XG1DRAREF --review | backend-times.jsonl:153 |
| 4 | 179 | Bridge response | chat --set --merge | backend-times.jsonl:230 |
| 3 | 177 | Bridge response | card show 01M8Q7H1B8R155WK1VPV1AZFQ2 --review | backend-times.jsonl:118 |
| 4 | 177 | Bridge response | today | backend-times.jsonl:171 |
| 3 | 176 | Bridge response | card show 01M8Q7H1B8R155WK1VPV1AZFQ2 --review | backend-times.jsonl:108 |
| 3 | 176 | Bridge response | tries --skill=learning | backend-times.jsonl:124 |
| 4 | 176 | Bridge response | opened 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:262 |
| 4 | 175 | Bridge response | card show 01M8PJZH0A0JWXNWM9RXM2JPW8 --review | backend-times.jsonl:188 |
| 4 | 175 | Bridge response | card show 01M8S5C7KZTTEC52FJSPSWTVYR --review | backend-times.jsonl:194 |
| 3 | 174 | Bridge response | questions --skill=learning | backend-times.jsonl:98 |
| 3 | 174 | Bridge response | dig --ready | backend-times.jsonl:160 |
| 4 | 174 | Bridge response | ls --archived | backend-times.jsonl:198 |
| 4 | 174 | Bridge response | questions --skill=focus-attention | backend-times.jsonl:214 |
| 4 | 174 | Bridge response | questions --item=01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:225 |
| 4 | 173 | Bridge response | card show 01M8PJZH0A0JWXNWM9RXM2JPW9 --review | backend-times.jsonl:190 |
| 4 | 171 | Bridge response | card show 01M8S5KD1BKC3S5K0BYZB00DRE --review | backend-times.jsonl:237 |
| 4 | 170 | Bridge response | card show 01M8S5J9Y9CQGFK4RSA728AHHA --review | backend-times.jsonl:238 |
| 4 | 170 | Bridge response | ls --archived | backend-times.jsonl:258 |
| 3 | 169 | Bridge response | card show 01M8Q7H1BHJQRBP53XG1DRAREF --review | backend-times.jsonl:136 |
| 3 | 169 | Bridge response | card show 01M8Q7H1BJ9AJ2HH1ST5HKN17M --review | backend-times.jsonl:137 |
| 3 | 169 | Bridge response | today | backend-times.jsonl:147 |
| 3 | 168 | Bridge response | card show 01M8Q7H1BSXYYYCFM0XQPJP66K --review | backend-times.jsonl:107 |
| 3 | 168 | Bridge response | backlinks --skill=learning | backend-times.jsonl:123 |
| 3 | 167 | Bridge response | backlinks --skill=learning | backend-times.jsonl:92 |
| 3 | 166 | Bridge response | today | backend-times.jsonl:105 |
| 4 | 166 | Bridge response | ls | backend-times.jsonl:166 |
| 3 | 165 | Bridge response | card show 01M8Q7H1BSXYYYCFM0XQPJP66K --review | backend-times.jsonl:117 |
| 3 | 164 | Bridge response | skills | backend-times.jsonl:102 |
| 3 | 163 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF --annotations | backend-times.jsonl:51 |
| 4 | 163 | Bridge response | ls | backend-times.jsonl:170 |
| 4 | 163 | Bridge response | ls --ids 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:263 |
| 4 | 162 | Bridge response | tries --skill=focus-attention | backend-times.jsonl:213 |
| 4 | 161 | Bridge response | today | backend-times.jsonl:167 |
| 4 | 161 | Bridge response | ls --ids 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:227 |
| 3 | 160 | Bridge response | today | backend-times.jsonl:100 |
| 3 | 160 | Bridge response | skills | backend-times.jsonl:131 |
| 3 | 159 | Bridge response | questions --item=01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:53 |
| 3 | 159 | Bridge response | today | backend-times.jsonl:151 |
| 4 | 158 | Bridge response | questions --item=01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:177 |
| 4 | 157 | Bridge response | tries --skill=focus-attention | backend-times.jsonl:219 |
| 4 | 156 | Bridge response | skills set focus-attention --name=Focus & Attention | backend-times.jsonl:212 |
| 4 | 155 | Bridge response | questions --skill=focus-attention | backend-times.jsonl:218 |
| 3 | 154 | Bridge response | card restore 01M8S5J9Y9CQGFK4RSA728AHHA --state=draft | backend-times.jsonl:67 |
| 3 | 154 | Bridge response | ls | backend-times.jsonl:110 |
| 4 | 153 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:250 |
| 3 | 152 | Bridge response | ls | backend-times.jsonl:146 |
| 3 | 151 | Bridge response | today | backend-times.jsonl:121 |
| 3 | 151 | Bridge response | today | backend-times.jsonl:134 |
| 4 | 151 | Bridge response | ls --archived | backend-times.jsonl:169 |
| 2 | 148 | Bridge response | ls | backend-times.jsonl:17 |
| 4 | 148 | Bridge response | backlinks --skill=focus-attention | backend-times.jsonl:211 |
| 4 | 147 | Bridge response | today | backend-times.jsonl:182 |
| 3 | 145 | Bridge response | today | backend-times.jsonl:70 |
| 3 | 145 | Bridge response | ls | backend-times.jsonl:120 |
| 3 | 143 | Bridge response | today | backend-times.jsonl:111 |
| 3 | 143 | Bridge response | ls | backend-times.jsonl:139 |
| 3 | 143 | Bridge response | today | backend-times.jsonl:143 |
| 3 | 142 | Bridge response | ls --archived | backend-times.jsonl:145 |
| 4 | 142 | Bridge response | questions --item=01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:261 |
| 3 | 140 | Bridge response | today | backend-times.jsonl:140 |
| 3 | 139 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF --annotations | backend-times.jsonl:89 |
| 3 | 136 | Bridge response | today | backend-times.jsonl:129 |
| 3 | 134 | Bridge response | session end 01M8VQQZ49M6SQE4YAMKJ4VM5T | backend-times.jsonl:86 |
| 4 | 132 | Bridge response | backlinks --skill=focus-attention | backend-times.jsonl:217 |
| 3 | 128 | Bridge response | today | backend-times.jsonl:159 |
| 2 | 127 | Bridge response | questions --item=01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:21 |
| 3 | 127 | Bridge response | due --start | backend-times.jsonl:115 |
| 4 | 126 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF --annotations | backend-times.jsonl:257 |
| 4 | 124 | Bridge response | show 01M8Q7H18MYJFMZPM972Z0HX1M --annotations | backend-times.jsonl:197 |
| 3 | 123 | Bridge response | card set 01M8S5KD1BKC3S5K0BYZB00DRE --question=In $$R(t)=e^{-t/S}$$, what is $$R(S)$$? --answer=$$e^{-1} \approx 0.368$$ | backend-times.jsonl:72 |
| 4 | 123 | Bridge response | today | backend-times.jsonl:235 |
| 3 | 121 | Bridge response | ls --ids 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:55 |
| 4 | 118 | Bridge response | show 01M8S5GNR8XNPH2YJY6EPGGXEF --annotations | backend-times.jsonl:223 |
| 2 | 117 | Bridge response | notes 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:19 |
| 4 | 117 | Bridge response | notes 01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:175 |
| 3 | 115 | Bridge response | review 01M8Q7H1BHJQRBP53XG1DRAREF --rating=1 --confidence=1 --elapsed-ms=381 --session=01M8XENB0RCE4KYGDH30M75E6M | backend-times.jsonl:155 |
| 4 | 114 | Bridge response | notes 01M8S5GNR8XNPH2YJY6EPGGXEF | backend-times.jsonl:222 |
| 4 | 113 | Bridge response | card show 01M8YA9JD6JCN0VA0KBT2EJWQM --review | backend-times.jsonl:254 |
| 4 | 112 | Bridge response | review 01M8S5KD1BKC3S5K0BYZB00DRE --rating=2 --confidence=1 --elapsed-ms=397 --session=01M8YAA0QCY5K46TDQKW55MK1A | backend-times.jsonl:252 |
| 3 | 109 | Bridge response | review 01M8S5KD1BKC3S5K0BYZB00DRE --rating=1 --confidence=1 --elapsed-ms=273 --session=01M8VQQZ49M6SQE4YAMKJ4VM5T | backend-times.jsonl:84 |
| 4 | 107 | Bridge response | opened 01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:200 |
| 4 | 94 | Bridge response | ls --ids 01M8Q7H18MYJFMZPM972Z0HX1M | backend-times.jsonl:202 |
| 1 | 92 | UI action | 6 Open AI skill | timings.jsonl:5 |
| 2 | 77 | UI action | 6 Mark passage as Key point | timings.jsonl:8 |
| 1 | 53 | UI action | 6 Change importance to Light | timings.jsonl:6 |
| 4 | 44 | UI action | 3 Explain Check acknowledged | timings.jsonl:12 |
| 1 | 35 | UI action | 3 Hint | timings.jsonl:2 |
| 4 | 23 | UI action | 6 Save highlight exercise from reopened chat | timings.jsonl:13 |
| 2 | 21 | UI action | 6 Request formula exercise (send acknowledged) | timings.jsonl:10 |

## Coverage limits and evidence

- The variant/Fact-to-Explain task remains incomplete: two real Ask requests returned guidance with `proposal: null`, not a replacement. This is logged friction, not a twice-proven product defect or a claim that the Codex text was plainly wrong.
- Importance was the available retention path (Focus/Normal/Light map to .92/.88/.80). I did not find or exercise an independent target editor.
- I inspected Home, skill pages/popovers and session endings, but did not independently reconcile every historical stats surface on all four days. The final Focus new-exercise field showed 9 while a later canonical inventory yielded 12; asynchronous draft creation and the snapshot timing prevent calling this a discrepancy. The raw mismatch is preserved in the audit.
- Daily reset and new labels were observed, but the new-exercise limit was not exhausted. These were four consecutive days, not a skipped-day test. No bonus-lap conclusion is supported.
- Reader selection used DOM ranges and mouseup to expose the same selection controls; table creation used its covered-cell context menu. Selection gesture ergonomics were not tested.
- Screenshots taken before settling and harness locator errors are not treated as product failures. No taste-only finding is included.
- Evidence: [friction log](log.md), [audit results](audit.json), [audit script](audit.ts), [foreground timings](timings.jsonl), [backend timings](backend-times.jsonl), [bridge responses](bridge.jsonl), daily `*-files.json` snapshots, and [final Home](d4-final-home-settled.png).
- The supplied services were left running. My one browser context was closed. I wrote test artifacts only under `codex-out/tuner/`; library changes were made through the app. No product files were changed and no fixes or commits were made.
