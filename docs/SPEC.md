# Ore spec

Read `docs/DECISIONS.md` first. Evidence and option research live in `docs/research/`. This file is the build contract for v0 and v1.

## 1. Loop

capture → (AI: prequestions, skills, topics) → read + highlight (one highlight, optional note and any combination of Key point, Question and Try it; D118, D127) + a source note in his own words (section lines, chapter and finish recall) → (AI: draft cards and prompts from key points at once; a planned few from his highlights the day after a sitting while he is still reading, D180, and after the finish; plus the source note and, after the finish, the prequestions; D118) → review (confidence → answer → AI grade proposal → your rating → FSRS) → skill-level stats.

## 2. Library layout (`~/Ore`, override with `ORE_LIBRARY`)

```
AGENTS.md                      # rules for agents editing this folder (CLAUDE.md symlinks to it). The history check below updates these rules, saving a changed copy to `.ore/AGENTS-before-…md` first (F814).
skills.yaml                    # Tyler's skills: id, name, priority (P1 Focus|P2 Normal|P3 Light, D173), hook; optional archived (D173); optional earned_peak (D63, saved before exercises leave a skill; a floor for peak/level, never current strength); optional goal (D102), icon (mc:<name>, a pixel skill icon, D157; an emoji or ph:<name> from before it draws nothing), color, collection (D36); optional `review: {goal_minutes, weekdays_only, new_per_day, remix, plan, reminder}` (D60, D66, D67; defaults 10, false, 10, true, "", ""; reminder is local "HH:MM")
topics/<slug>.md               # frontmatter: id, name, status (active|wanted), skills[], aliases[]; body: AI summary
items/<yyyy>/<slug>-<id>/
  doc.md                       # canonical text + frontmatter (below)
  thumbnail.<ext>              # picture for lists and the reader (D77), 480 px; absent for pasted text and snippets
  source.<ext>                 # original file, never modified (absent for snippets)
  annotations.<device>.jsonl   # one annotation per line, append-only; edits append a new line with same id and higher `rev`; one file per device (D78), read together with an older `annotations.jsonl`
  notes.md                     # Source note (D31): plain Markdown, no frontmatter, Tyler's writing only; absent until first write; outside doc.md, so never changes text_sha256
  map.excalidraw               # planned (D35): Tyler's map, Excalidraw JSON; absent until first drawn
  assets/<hash>.<ext>          # images the source shows (D96): downloaded or unpacked at add, named by content hash, linked from doc.md by relative path
  images/<slug>.<ext>          # images in the source note (D38), copied by `ore notes --attach`, linked by relative path
  diagrams/<name>.excalidraw   # D40, D103: drawings in the source note, Excalidraw's JSON format one element per line, drawn in the app's own editor, linked as ![Diagram](diagrams/<name>.excalidraw); written only through `ore diagram`
feeds.yaml                     # feeds he follows (D107), in his order: url, title, site, skills, mute (words whose posts are left out, D383)
feeds/read.<device>.jsonl      # which Feed posts he has read (D107), latest mark per post wins
feeds/later.<device>.jsonl     # Feed posts he kept for Later (D385): each mark holds the post itself; latest mark per post wins
skills/<skill-id>/notes.md     # skill note (D41): his writing only, like the source note; images/ beside it
skills/<skill-id>/digs.json    # the skill's digs (D325), oldest first: id, at, goal, text, ideas[{id (key point), item, source, text, state own|nudge|missed}], asks[{idea, q, answer}], done_at, ai
skills/<skill-id>/.skill        # the skill's id, written once Ore writes into the folder or lists the skills: a folder renamed in Finder is still that skill's (F1080)
cards/<id>.md                  # one review item per file (kind card|prompt)
cards/<id>.variants.jsonl      # remixed versions of that card (D66), append-only with `rev` like annotations.jsonl
reviews/<yyyy>-<mm>.<device>.jsonl    # append-only review log, one per device (D78); source of truth for scheduling
sessions/<yyyy>-<mm>.<device>.jsonl   # session start/end receipts (habit metric)
reading/places.<device>.jsonl  # where he stopped in his last 100 sources on that device (D468): {id, at, pos 0 to 1, place, stopped and read (offsets in the text)}; the latest move of a source wins across devices
chats/<id>.json                # Tutor (D172) and Review Ask chats (D61): {id, title, created, updated, carry, turns}, the turns as the app shows them; Review adds the exercise id and saves the AI session with its reply. Written only through `ore chat`
inbox/                         # dropped watcher (D95): a file added from here with `ore add` is removed after ingest; `<id>.link.json` is a link added on the iPhone, waiting for the Mac (D223)
.index/feeds.json              # fetched Feed posts (D107), rebuilt by `ore feed --refresh`
.index/feed-teach.json         # the AI's line per Feed post on what it would teach him (D384), by post link; disposable, rewritten by `ore feed teach`
.index/library.sqlite          # FTS5 index, materialized card states and one `sources` row per source folder (its list row and queue columns, one generation); gitignored; `ore reindex` rebuilds
.ore/                          # lock, open-session marker, last-snapshot marker, background enrich logs (gitignored)
```

History (D5) stays in the library’s local git repo. After a successful command, Ore updates the agent rules and takes a snapshot if the last one is over ten minutes old. `ore excerpt`, reads with `--cached` and `ore sync` subcommands skip both steps. Plain `ore sync` runs both. `ore session end` and `ore snapshot` request a snapshot even within ten minutes. Ore never pushes history, and a failed snapshot never fails a command. One snapshot runs at a time. History waits while a restore is unfinished, files are in conflict or the library is checked out at an old snapshot. `ore doctor` says why. The library’s AGENTS.md and the `/ore` skill describe how to get something back.

IDs: ULID (26 chars). Slugs: kebab-case title, max 60 chars. Timestamps: ISO 8601 UTC.

References stay valid (maps, D35, and anything else that points at library objects): core never renames or deletes item folders, `cards/<id>.md` or topic files; edits keep IDs. When topic merging (D25) is built, the merged-away slug goes into the survivor's `aliases[]` and every lookup by slug resolves aliases.

### doc.md frontmatter
```yaml
id: 01J...
type: article | pdf | youtube | markdown | snippet | epub
title: ...
url: https://...            # optional
author: ...                 # optional
published: 2026-09-30       # optional: the content's own date
captured_at: 2026-10-09T...
source_app: Safari          # snippets only
text_sha256: ...            # of the body; anchoring checks this
status: inbox | reading | done
finished_at: ...            # optional; archived_at (hidden from lists and search, files and exercises kept), pinned_at (listed first, under Pinned) and opened_at (last opened in the reader, D110) likewise
preview: ...                # optional timestamp for a Feed post opened and not kept yet (D107). Hidden from source lists and Search. Close keeps a learner’s edits and drops an untouched preview unless Redo still needs it.
chat: claude                # optional: an AI chat brought in from its shared page (D339); nothing is asked before it
structure: [tables]         # optional: a PDF's tables or formulas that read as lines of text until the page reader reads them (D125)
owed: [transcript]          # optional: what a device with no tools couldn't bring in (D227); a device that has them fills it; owed_error says why that failed
page_added: ...             # optional: an episode's own page text added below its transcript (D215)
skills: [ai, learning]      # AI-assigned (only obvious fits, may be empty), user-editable
priority:                   # optional P1|P2|P3: how much this source matters, set by him; unset, its exercises take the highest of its skills' (P2 with none)
suggested_skill:            # optional: AI-proposed skill when none fits; accept or dismiss (D25)
  name: Web Development
  hook: ...
topics: [slug, slug]        # AI-assigned
video:                      # optional: a page that plays a video (D92): its YouTube link; transcript.vtt beside source.html
course:                     # optional: a lesson of a course (D79); lessons share id, listed by part
  id: 01J...
  title: AI Fluency: Framework and foundations
  part: 3                   # 1-based place in the course
  url: https://academy.claude.com/courses/...   # the course's link; adding it again adds only missing lessons
prequestions:               # AI-written, 2–4, broad; never regenerated once attempted
  - q: ...
    before: no idea         # optional: Tyler's attempt before reading (D18), unscored
    after: ...              # optional: his closed-book answer at finish
    asked_by: 01J...        # optional: another exercise already asks this idea (D147)
    asked_hash: ...         # digest of that exercise’s question, so editing it reopens the match
    asked_ai: { vendor: ..., model: ..., prompt_version: ... }
recall:                     # optional: finish step (D18)
  text: ...                 # free recall; a new text replaces it and drops feedback
  at: 2026-10-21T...
  feedback:                 # AI, after the attempt; never a score
    feedback: ...           # on the recall (or the after-answers as a whole)
    questions: [{ n: 1, feedback: ... }]   # per answered prequestion, n 1-based
    missed: [...]           # 0–3 central ideas he did not recall
    section_lines: ...      # one line on whether his section lines (D32) state main ideas in his own words; null when he wrote none
    ai: { vendor, model, prompt_version }
chapter_recalls:            # optional: EPUB closed-book recall per chapter (D18); n = the `<!-- chapter N -->` marker that starts it
  - n: 3
    text: ...               # a new text replaces it and drops feedback
    at: 2026-10-22T...
    feedback: { feedback, missed: [...], section_lines, ai }   # AI, after the attempt; that chapter only (section lines whose heading is in it)
reached: 18234              # optional: a finish partway (D100): the body offset he got to; leave_out: {text, ai} is what he asked the finish to leave out
planned: [id, id]           # optional: plain highlights the finish plan has weighed (D118), so it never weighs them again
question_matches:           # optional: [{question, quote?, start?}], where the source answers one of his open questions (D75)
notes_drafted: ...          # sha256 of notes.md text the last enrich drafted from; a different non-empty notes.md is pending
enriched_at: ...            # absent until AI enrichment ran
```
Body: Markdown. For YouTube, paragraphs carry `[mm:ss]` markers at the start. For PDFs, `<!-- page N -->` comments between pages. For EPUBs, `<!-- chapter N -->` comments between spine documents, and one `<!-- end of front matter -->` after the publisher's pages when the book starts with some (the Reader folds what is above it), and one `<!-- back matter -->` before the publisher's last pages when it ends on some (the Reader folds what is below it).

### annotations.jsonl (W3C-style)
```json
{"id":"01J...","rev":1,"item":"01J...","ts":"...","intent":"keep|card|question|apply",
 "exact":"selected text","prefix":"32 chars before","suffix":"32 chars after","start":1234,"end":1300,
 "note":"optional note","status":"open|done|deleted",
 "marks":["card","question","apply"],"questionText":"Why now?","plan":"Try this in the next demo",
 "questionStatus":"open","tryStatus":"open"}
```
With independent marks (D425), `marks` is authoritative. Its order is card, question, apply. An empty array means plain. The first mark (or keep) and its status supply the legacy fields. The question and plan have independent words and completion. An absent array denotes the old format, where a question or plan used the note and status. Read it in place and split it on edit. No bulk migration.

`deleted` hides a highlight: omitted from `ore show --annotations`, search, anchor checks and drafting. Cards already drafted from it stay.
Anchoring: TextQuoteSelector (exact, prefix, suffix) + TextPositionSelector (start, end) over the doc body. Re-anchor by position first, then exact match, then fuzzy (approx string match) when `text_sha256` changed.

### cards/<id>.md
```yaml
id: 01J...
kind: card | prompt
item: 01J...                 # source item
annotation: 01J...           # source highlight (absent for items drafted from the source note or a prequestion)
from: notes | prequestion | tutor    # optional: drafted from the source note, credited "from your notes", or from a prequestion after the finish (D19)
prequestion: 2               # with from: prequestion, its number (1-based)
skills: [ai]
topics: [slug]
content_type: definition | concept | procedure | fact   # drives interleaving (D24)
state: draft | live | retired
created: ...
```
Body for `card`: question, a line `---`, answer. A fill in the blank (D182) is a statement with its one hidden word written `____`, the answer being what it hides; Anki's `{{c1::text}}` is read and kept as `____`.
Body for `prompt`: question, `---`, model answer, then `## Rubric` with 2–4 bullets (prefixes `Optionally…` and `Avoids…` allowed).

### reviews/<yyyy>-<mm>.<device>.jsonl
```json
{"ts":"...","card":"01J...","session":"01J...","confidence":1|2|3,"answer":"what I typed","ai_rating":3,
 "ai":{"vendor":"claude","model":"…","prompt_version":"grade@5"},
 "rating":1|2|3|4,"elapsed_ms":12000,"state_before":{...fsrs},"state_after":{...fsrs},"finishing":true,"tz":-480}
```
Each device appends to its own file (`<device>` is `ORE_DEVICE` or the computer's name, slugified; `iphone` on the phone); readers take every file of the month, including older files with no device part and a synced folder's conflicted copies, and count each review line once (a copy of the same line once; two devices' ratings in the same millisecond both). A new review never takes a time its card already has a review at, so an undo, which names its review by card and ts, takes back that one. Taking a review back appends `{"ts":"...","card":"01J...","undo":"<ts of the review>"}` instead of rewriting the log. The AI's grade of an answer he rated before it landed appends `{"ts":"...","card":"01J...","grade":"<the review line's hash>","ai_rating":2,"ai":{…}}`, read as part of that review; his rating and the schedule stay. `finishing: true` marks the first encounter of a draft (D20); the card file keeps `state: draft`, and a draft with a review counts as live (the index and `ore cards` read it from the log), so finishing never rewrites the card. `variant: <id>` marks a review of a remixed version (D66); `in_head: true` an Explain card answered in his head and self-marked (D68). `tz` is his clock at the review in minutes ahead of UTC: the days since the card's last review are counted on it (D419), and a line without it counts them by UTC's date. Card FSRS state is derived by replaying the log in order; `.index` caches it.

### cards/<id>.variants.jsonl (D66)
```json
{"id":"01J...","rev":1,"card":"01J...","type":"new-case|predict|diagnose|choose|name-it","setting":"planning a YouTube explainer",
 "question":"...","answer":"...","rubric":["..."],"maps":[0,1],"status":"ready|rejected","reason":"why rejected",
 "created":"...","ai":{...},"check_ai":{...}}
```
`maps[i]` is the original key point (its answer, for a card with no rubric) that `rubric[i]` tests. Uses are counted from the review log.

## 3. Scheduling
- ts-fsrs, FSRS-6 defaults. Days between reviews are counted on his clock (the review's `tz`, D419), not by UTC's date. Desired retention per card = max over its skills' priority (P1 0.92, P2 0.88, P3 0.80; D65).
- Due queue: all cards due by the end of today, on his clock (an exercise is due from the start of its day, not from the minute he last rated it, and never on the day he rated it), plus drafts never seen, except cards filed only under archived skills (D173). Drafts take every fifth place while due cards last (D144). Order of the due cards: interleave topics round-robin; within a topic, sort by `priority_weight × (1 − retrievability)`; place `concept` items that share a topic adjacent, three at a time before another topic's turn (D464); keep `definition` items from one source together. A session's first fetch (`--start`) opens on the likeliest recall among the first ten, with its block after it (D176). Never more than two likely misses (recall chance under 0.5) in a row: the next likely recall is brought forward between them; a block is never split or moved (D360). A draft first comes up the day after it was written; new drafts enter only while the daily goal has room after the due cards, up to `review.new_per_day` (D65).
- A rating of 1 schedules one relearn pass later in the same session, or the next one that day if the session ends first (the goal closing, D65).
- Remixing (D66) changes how a card is asked, never when: one FSRS state per card. Variants start after two Good or Easy reviews of the original since the last miss and rotate variant, variant, original; a miss returns to the original; each variant is shown at most twice, never twice in a row.
- Never compress intervals to catch up. Never alter stability/difficulty for priority.
- Optimizer: `ore optimize` runs the ts-fsrs binding over the review log when ≥1,000 reviews exist; writes `skills.yaml`-adjacent `fsrs-params.json`; the daily catch-up runs it when the last fit is a month old (D95).

## 4. CLI `ore` (v0)
All commands accept `--json`. Exit non-zero with a one-line error on failure. Never hand-edit JSONL from the UI; go through core.

```
ore init [path]                       create library skeleton, AGENTS.md, skills.yaml, git init
ore add <url|path> | --stdin [--html] | --tab [--skill s] [--type t] [--for <q>] [--no-enrich]   ingest → items/, status inbox → {id, title, type, path, enrich: started|skipped}; --stdin pasted text as Markdown (--html: the paste's HTML, its headings, tables, math, code and images kept, images saved beside it), --tab the frontmost Safari or Chrome page (D96), --for links it to a question (D75); triggers `enrich` in background unless --no-enrich
ore inbox [--add <url> | --add-file <path> [--name n]] [--skill s] [--remove <id>] [--import [--owe]]   links added on the iPhone (D223): --add queues one, --import (the Mac, on opening and coming back to the front) adds each as `add` does (enrichment, a PDF's tables) and keeps a failure's reason in its file, trying it again next time (--owe, the iPhone app: an episode comes in at once with its transcript owed, and the app fills it after, D227), --remove drops one; with none, lists them. --skill must name a skill; --import returns `errors` for every failed attempt, including unchanged retries (`failed` is only newly changed errors, for the app's notices), and exits non-zero when every link failed for a new reason (a retry failing as before exits 0, so the Mac doesn't say it again each time it comes to the front; read `errors`)
ore snippet --text|--stdin [--url] [--app] [--intent] [--note] [--skill s] [--no-enrich]   capture a selection as a snippet item + annotation
ore ls [--status s] [--skill s] [--topic t] [--archived | --all [--cached] | --ids id,id]   list active sources or, with --archived, only archived sources. --ids reads just the named sources, including archived ones, and omits missing ones. --all returns both lists as {items, unavailable}, with warnings for sources Ore could not read. --all --cached reads the last saved list without scanning folders and returns null if no usable list exists. JSON rows include dir, source_file (the original kept at capture, if any), thumbnail (thumbnail.* beside doc.md, D77) and has_notes (the source note has text), and undrafted (why a finished source's exercises weren't drafted, while some are missing). Paths are absolute.
ore excerpt <path>… [--near <line>]   opening passage for each of the first eight source paths from ls, in order. JSON gives [{id, text}]. Reads at most 32 KiB per source and skips unavailable files, previews and archived sources. Leaves history alone. --near: a line `ore search` gave for the source, for the paragraph it is from (this reads the whole source).
ore backfill [item]   fill in missing thumbnails and PDF authors on sources added before D77 (all sources without an item)
ore show <item>                       frontmatter + body (or --annotations); JSON adds path, body, annotations (with anchor status), prequestions ([] when none), enrich_error (why background enrich failed, while never enriched), dir and source_file like ls, and for YouTube `transcript: {video, words: [[seconds, word]…]}` from source.vtt (D49), and for kept audio `audio: {file, words}` (D167)
ore highlight <item> --exact "<text>" --intent keep|card|question|apply [--note] [--start N]
ore highlight <item> --at N --note "<his line>" [--intent card|question]   # Card here (D99): a line anchored at the sentence around offset N
ore annotate <annotation> --mark card|question|apply --enabled true|false   update one mark, keep the others. --marks=card,apply replaces the set. --marks= clears it
ore annotate <annotation> --field keep|question|apply --note "..." [--note-was "..."]   edit the note, question or plan. --field question|apply --status open|done edits just that state
ore annotate <annotation> --note|--intent|--status open|done|deleted | --exact "<text>" [--start N]   appends a new rev; --exact moves its passage
ore scope <item> [--reached N] [--leave-out "text"] [--no-ai]   a partway finish (D100): leaves out prequestions answered only past body offset N, and (AI) those his note rules out; --no-ai saves the note without asking
ore questions [--skill s | --item i] [--with-status]  his questions (D47, D75), open first → [{...annotation, item_title, typed, answers, matches, here?}]. typed = the question is its own snippet, status done = answered. --with-status returns {questions, warning}, with a warning if a source is unavailable
ore answer <q> [--text t [--item i] [--quote q]] [--done|--card] [--remove ts | --edit ts --text t]   add to his answer, or rewrite or remove one piece; --card also drafts a card in the background (D75)
ore tries [--now] [--skill s] [--with-status]   techniques he plans to try (Apply highlights, D127), to try first → [{...annotation, item_title}]; note = his plan, reflection = how it went, uses = earlier rounds (D148), each with the `when` it was done under and the mole's `line`; --now: only the one he is trying in each skill (D324). With --now, repeat --skill to select several. A shared plan appears once in pick order, and the No skill row (-) adds no plan. --with-status returns {tries, warning} with any available techniques and a warning when some sources are unavailable, otherwise null.
ore tried <t> [--text "how it went"] [--next "plan"] [--undo]   check a try off; --text also drafts one Explain card in the background (D127); --next keeps the round in `uses` and opens the try again with that plan (D148), refused if --if-plan (the plan he saw) is no longer the one it replaces; --undo steps back; `ore tried <t> --line` (AI, prompt `try-line`) writes the mole's one line on the last written-up use, and on the plan he set for next time, and returns it (D324)
ore try <t> [--plan "I'll…"] [--when "When…"] [--if "what might get in the way, then…"] [--if-fields <json>] [--pick | --undo-pick <undoPick>] | --skill s --plan "…" [--when "…"]   a try's plan, or --pick it as the one he is trying now in its skill (`ore tries --skill` marks it `active`; before any pick, the first he marked). For an edit, --if-fields supplies the previous values of exactly the lines being changed (plan, when, obstacle) as a JSON object, with empty strings for cleared lines. It can also include the previous `status`, so a rehearsal left open cannot change a try completed on another device. Save, Undo and Redo check these under the write lock. Pass the returned `undoPick` to `--undo-pick` on the same plan to reverse only that choice. --skill adds a try with no passage, its own snippet (D322). `ore tried --again` closes a round and keeps the plan; done means it is his
ore dig <skill> [--text "…" | --ask | --answer "…"… | --done | --drop <dig>] | --ready [--skill s]…   the Dig (D325): alone → {skill, goal, ideas, ready, last}; --text keeps a dig with the skill's key points as they stand (newest 40; under 2, it is done as written); the caller first saves his words to the skill note with `ore notes --skill <skill> --append <text> --heading "Dig, <date>"` (the app and agent guides do both writes); --ask (AI, prompt `dig`) marks ideas that came and asks at most two questions; --answer (AI) marks which came with that nudge, the rest missed; --done ends it unanswered; --ready → the one skill a session may offer, or null. Ready again after 7, 14, 30, 60, then 90 days; never due
ore match <source> <q> [--drop]       a source that may answer a question, or "not answered here" (D75)
ore prequestion <item> <n> --before "<text>" | --after "<text>" [--confidence 1-3]   record a prequestion attempt (n 1-based; confidence only with --after) → {item, n, q, before?, after?, confidence?}
ore notes <item>                      Source note → {item, text, path, dir} (text "" when absent; path relative to the library; dir its folder, absolute)
ore notes --skill <s> [...]           the same for a skill note (D41) → {skill, text, path, dir}; every option below works on it too
ore notes <item> --attach <image> | --attach - --ext <ext>   (base64 on stdin) copy an image into images/ beside the note (unique slug name) → {..., attached: "images/<name>"}; text unchanged
ore notes <item> --set "<text>" [--base "<text>"]   replace notes.md as given ("" empties it, file kept) → same shape + merged; with --base (the text the edit started from), a file changed since is merged line by line instead of overwritten (both versions kept where they collide, his first)
ore notes <item> --append "<text>" --heading "<h>"   append rule below → same shape
ore diagram <item> <name> [--set]    diagrams/<name>.excalidraw → {item, name, path, scene} (scene null when absent); --set reads an Excalidraw scene from stdin (checked, atomic); --rename <new> renames the file (the note's link is the caller's to change); `--skill <s> <name>` does the same beside a skill note; --link / --follow-link manage the note's link to it
ore diagram <item> --new             first free name `diagram-N` (no file, no link in notes.md); writes nothing
ore status <item> inbox|reading|done [--at <iso>]   set reading status; done records finished_at (orders unseen drafts within each origin, freshest source first, D176); --at puts back the one it had (Undo of a move out of Done)
ore archive <item> [--undo]           sets archived_at: hidden from lists, questions and search; files kept, its cards keep reviewing
ore reimport <item> [--undo [--step <step>]]   fetches a linked source's original again and updates it in place (D93); --undo --step puts back what that reimport replaced, again redoes; --undo alone undoes the newest not undone yet. A stash is kept a day
ore audiobook <item> <file or folder>... | <item> --remove | <item> --restore   attaches a recording of the source read aloud (an audiobook of its EPUB; one m4b, m4a or mp3, or a book in parts as its folder or files, in the order of their names): heard on the Mac (macOS 26), checked against the text, kept as `audiobook.<ext>` with what was heard as `audiobook.vtt` (in parts: `audiobook-01.<ext>`, `audiobook-01.vtt`, …); `ore show` then gives `audio` with the book's own words timed, and for parts each part's file and start on that one timeline (docs/design/audiobook-sync.md); → {id, title, matched, heard, parts}; --remove takes it away (kept under `.ore/audiobooks/<id>/` until the next one is), --restore puts that one back
ore tables <item> | --install | --remove | --status   reads a PDF's pages with PaddleOCR-VL: its headings marked, its tables and display formulas put into its text, the words and highlights kept (D125, D346); `ore show` gives `tables: reading|read` or `tables_error`; --install downloads the reader (about 4 GB, optional), --remove deletes it
ore cut <item> --from N --to M [--section]   removes junk from a source's text (D111): the blocks the body offsets touch, or the section under the heading at N; highlights after it shift exactly, ones inside it go (cards and questions stay); `--undo <cut-id>` puts it back, `--redo <cut-id>` takes it out again. Not inside a video transcript
ore page-text <item>   adds an episode's own page text below its transcript (D215), read from the page kept beside it (`page.html`): headings, links, images, speaker names; no highlight moves; `--undo <cut-id>` takes it out again, `--redo <cut-id>` puts it back
ore pin <item> [--at <iso>] [--undo]   sets pinned_at (--at sets its place): listed first, in the order pinned, in every source list it is in
ore add <url> --course [--skill s]     a Claude Academy course (or lesson), or a YouTube or TED playlist: one source per lesson, in order (D79); again: only missing lessons, and page text for lessons added as bare videos (D92)
ore course preview <url> | set <course> [--title t] [--skills a,b] | archive <course> [--undo] | lessons <course>
ore peek <url>   what a link will come in as before it is added (the Add box): its title, author and words, or why `ore add` would refuse it; saves nothing
ore feed [--refresh | --cached] | find <url> | restore <json> --at N | follow <url> [--skill s] | unfollow <feed> | arrange '["<feed url>",…]' | set <feed> [--name n] [--skill s] [--mute word] | teach | read|unread <post url>… | open <post url> | close <item> | keep|unkeep <item> [--if-doc <previewVersion>]   the Feed (D107) includes posts of the last 14 days and the five newest of a feed followed in that time. --refresh checks the sites first. --cached uses downloaded posts and the saved source list without scanning source folders, returning null if that list is unavailable. Open reads a post as a preview, hidden from source lists and Search. Close saves a preview with edits, a highlight or a source note and ordinarily drops an untouched preview. Keep saves it as a source. Undo passes the previewVersion from keep or add to unkeep --if-doc before undoing the import’s filing. Only that Undo leaves a hidden preview available after close for Redo (keep --if-doc), until ordinary cleanup after 24 hours. A local receipt in .ore/feed-undo follows automatic opening and enrichment only while the entire document matches. Undo leaves a changed source or a post no longer listed in Feed or Later saved. Even without a receipt, close and cleanup preserve edits to the text by checking it against text_sha256.
ore edit <item> [--title t] [--author a] [--priority P1|P2|P3|""] [--skills a,b]   rename a source, set its author ("" clears it), set its own importance (`priority` in its frontmatter: it wins over its skills' for the source's exercises; "" follows its skills again), or file it under exactly these skills ("" for none); its cards follow, its topics gain new ones
ore edit <item> --filing <json> [--undo]   replay one filing from add, or take it back with --undo.
  Use the source result or one entry in the course’s filings array. Pass its id as <item>. Only these fields belong in the JSON.
  filed        Skill IDs added to the source. Required, even for a move alone ([]).
  preserved    Copy the whole map of exercises seen and the skills left untouched on each. Keep empty lists and {}. Undo and Redo leave exercises outside this map alone.
  topicSkills  Copy the map of topic IDs to skills added by this import. Pass {} if absent so Redo leaves topics added later alone.
  move         If returned, copy the course ID and the lesson’s original and new positions (from and to, starting at 1).
  For the next Undo or Redo, use the filed, preserved and topicSkills returned by the last edit. They name only the changes it made. Keep the original move only when moved is true.
  Replays leave skill archives alone. Use the import’s revived IDs to restore skills separately. The archive and skills archive commands return changed in JSON. Only reverse a change when changed was true.
  Substitute the IDs from your own result in these examples.
  ore edit "$item" --filing '{"filed":["learning"],"preserved":{"exercise-id":["learning"]},"topicSkills":{"topic-id":["learning"]}}' --undo
  ore edit "$lesson" --filing '{"filed":[],"topicSkills":{},"move":{"course":"course-id","from":2,"to":1}}'
ore skills                            list skills (id, name, priority, hook, goal, icon, color, collection)
ore skills set <skill> [--name n] [--priority P1|P2|P3] [--icon mc:name] [--color gray|red|orange|yellow|green|teal|blue|purple|pink] [--collection c] [--hook "why"] [--goal "what I could show"]   --name renames it (the ID stays, so links hold); "" clears any other field; hook is his one line on why (≤140 chars, D63), goal what he could show he can do (≤140 chars, D102); edits skills.yaml in place, keeping comments
ore skills add <name> [--collection c]   new skill, Light (P3, D173) (the sidebar's + on a section header); refuses a name that matches an existing skill
ore skills archive <skill> [--undo]   archive a skill (D173): out of the sidebar's list, the due queue (cards filed only under archived skills), Home and enrich; --undo brings it back. Filing a source under it brings it back too
ore skills arrange '<layout json>'   the sidebar in one write: [{"collection":"Work","skills":["ai",...]},{"collection":"","skills":[...]}], every skill exactly once; sorts skills.yaml into that order (a collection sits where its first skill is) and sets or clears each collection. Drag, Move to, renaming, reordering or deleting a collection, and their Undo all use it
ore skills restore '<json from rm>'   Undo of rm
ore skills rm <skill> [--archive]      delete a skill: drops it from skills.yaml and untags its sources, cards and topics (cards keep reviewing, the skill note stays on disk); --archive also archives sources filed only under it
ore suggested-skill <item> accept|dismiss|undo <json>   accept creates the suggested skill (Light, P3, D173) if new and files the item, its cards and topics under it; undo takes back an accept (its `undo` record) or a dismiss
ore enrich [item...|--all-pending]    runs AI (several items one after another): prequestions, skills, topics, card/prompt drafts from Card highlights, changed the source note and, once the item is done, its prequestions
ore research <question>               AI finds 3–5 sources for one of his questions and prints them; writes nothing (D95); `ore add <url> --for <q>` any
ore explain <item> --exact "<term>" [--start N]   AI explains a term in its paragraph and in general (Explain, D97); writes nothing
ore catch-up                          the daily catch-up (D95): enrich pending sources (not ones added in the last hour), refit FSRS when a month old with ≥1,000 reviews; `ore today`, `inbox --import` (the Mac app opening or coming back), `session start` and `remind` start it in the background at most once in 20 hours
ore key-points <item>                 AI: 2–4 key points per prequestion with the passages that support them (D56); skips prequestions that have them
ore check <item> <n> [--covered 1,0,1]   AI marks which key points his closed-book answer covers (D56) and drops one the question never asked for; --covered then replaces the AI's marks with his own (it needs that check first)
ore cards [--state] [--item] [--skill]
ore card show|edit|set|retire|restore <id> [--review] [--variant v] [--question] [--answer] [--point]... [--ai <stamp JSON or null>] [--state draft|live]   set replaces the question, answer or key points (--point per point, in order: an Explain card's whole rubric, one line each, at least one), meta kept (D59), or the variant's with --variant (its points one for one); --ai records the replacement author's {vendor, model, prompt_version}, or null for his own wording (omitting it preserves the existing stamp); restore undoes a retire; show --review returns the version to review now: a variant in its turn, as kind prompt with its question, answer and rubric plus `variant` and `original` (D66); for the original, `in_head_ok` (D68)
ore card figure <source> --src <image> --box x,y,w,h --answer <label>   a Fact card that hides one part of a figure (D166)
ore card cell <source> --row <row> --column <heading> --answer <cell>   a Fact card that asks one cell of a table (D200)
ore due [--limit N] [--skill s]... [--source id] [--all] [--start] [--review [--with-today [--with-first [--open-on <id>]]]]    --review with --json sends just id, state, skills, due, retrievability and relearn for a session. Same ordered queue as above, with room for a source he just finished (D279); --source keeps one source's cards, every unseen draft of it included (Review this source), --all every unseen draft past the day's new-card limits; unseen drafts written before today take every fifth place while due cards last, up to `review.new_per_day` a day (D60, D65, D144), his own work first and then the freshest source (D176); --start (a session's first fetch) puts the likeliest recall of the first ten first (D176); --skill keeps cards of those skills (D58), `--skill -` the ones filed under no skill (D204)
ore due --review --with-today --json   → {today, queue}. The queue keeps the same filters, order and limit. Starting progress covers the whole day, even for one source or skill. It contains active_ms, goal_ms, goal_minutes, counts, met, new_per_day, new_waiting, exercises, due and skills [{skill, solid, peak, level}]. If only the progress calculation fails, today is null and the queue is still usable. Incomplete review history fails the command.
ore due --review --with-today --with-first --json   → {today, queue, first?}. Only the first exercise in that selection is included, in the same form as `ore card show <id> --review --json`. An empty selection (including --limit 0), an unreadable question or a different ID at the time of reading leaves `first` out. Review can still open the selected entry with `card show` and report a read error.
ore due --review --with-today --with-first --open-on <id> --json   → the same, with that exercise first while it is still in the queue and not missed today: Home keeps the question it opened on.
ore review <card> --rating 1-4 [--confidence 1-3 (left out when he didn't say, D463)] [--answer] [--ai-rating N --ai-by "vendor model prompt@n" (both or neither, D21)] [--elapsed-ms] [--finishing] [--session id] [--variant v] [--in-head] [--retried (a typed Fact right or wrong on its second try, D372)]   → {card, ts, rating, due_next, state_after, finishing, session?}; then writes variants ahead in the background when the card needs them (D66)
ore review <card> --undo <ts>         takes back the card's latest review (ts from its output) by appending an undo line
ore review <card> --grade <ts> --ai-rating N --ai-by "…"   adds the AI's rating to a review logged before it landed, by appending a line
ore remix [<card>...] [--pending]     write variants ahead (D66): two ready per remixable card; also run in the background at session start (one --pending run at a time)
ore variant reject|restore <card> <variant> [--reason]   B in review drops a variant, the reason kept for the writer; restore is its Undo
ore grade <card> --answer "<text>" [--variant v]   AI grades against rubric (the variant's with --variant) → proposed rating, gaps, feedback, covered (one per rubric point) (does not log)
ore ask <card> --message "<text>" [--answer "<his>"] [--session id] [--variant v]   Ask about this (D61): one chat turn on his plan → reply, proposal (a better card or null; apply with card set), session (pass back to continue)
ore ask-library "<question>" [--earlier <json>]   Ask your library: retrieves passages through the FTS5 index (no embeddings), the AI answers only from them → {found, answer with [n] markers, citations[{n, item, title, heading, quote, start, end}]}; found false says the library doesn't cover it (no AI call when no source has the words)
ore tutor "<message>" [--item <source>] [--source <source>]… [--skill <skill>]… [--earlier <json>] [--chat <id>] [--files <json>] [--stream <id>]   The tutor (D128): one chat turn (with --chat, a turn of that saved chat's session, D338) over the open source's and the @-mentioned sources' passages first, then the library's (only the @-mentioned skills' sources when any), then the library's → {reply with [n] markers, citations[{n, item, title, heading, quote, start, end} or, from a web search when his sources don't hold it (D137), {n, url, title, site, quote}], general, searched}; general true marks a reply from the AI's own knowledge, hint true a reply that holds back the answer (the app offers Show me), card a card worth keeping or null; practice gets hints, not answers; --stream <id> writes {"progress": {stream: id, reply}} lines on stderr as the reply is written, and {stream: id, searching: true} when a web search starts (D138; Codex sends the search alone, its reply comes whole, D297)
ore chat [<id> [--set [--merge] [--keep-time] | --delete]] | <exercise-id> --exercise | --attach <file> | --attach - --name <name>   saved chats (D61, D172): list Tutor chats (last changed first), print one, replace one with the chat JSON on stdin, or delete one (prints it, for Undo); --exercise opens the chat belonging to that exercise
ore tutor-card <source> --card <json> --ai <json> [--citations <json>]   keep the card a tutor reply proposed: a draft (from: tutor) on that source, with its skills, first topic, anchored passages and the reply's ai stamp
ore recall <item> --text "<text>"     store free recall (clears old feedback), append to the source note under "Recall" → {item, recall: {text, at}, notes}
ore recall <item> --feedback          AI feedback on recall + after-answers + section lines, stored in recall.feedback → {item, feedback, questions: [{n, feedback}], missed, section_lines}
ore recall <item> --chapter N --text "<text>" [--heading "<title>"]   upsert chapter_recalls[N] (drops its feedback), append to the source note under "Chapter N recall" → {item, chapter, recall: {text, at}, notes}
ore recall <item> --chapter N --feedback        AI feedback on that chapter's recall (and its section lines) only, stored in chapter_recalls[N].feedback → {item, chapter, feedback, missed, section_lines}
ore stats [--skill]                   with --skill adds strength {solid, growing, new, win_back, mended, polished, depth (D197), peak, level, next_level_at, explain[{id, question}]} (D63) and growth: solid memories at each of the last 12 week ends (D62); per-skill and total: items read, items live, reviews, retention (Anki-adapted), retention_own_words / retention_no_note (+ _n), session starts; JSON without --skill adds remix {variant, original: {reviews, pass_rate}} for watching variant drift (D66) and calibration {sure_n, sure_right} (D69), and two numbers for us to watch, never shown: ai_agreement {n, same, share, his_higher, his_lower} (his rating against the AI's suggestion on typed answers, D21) and explain {typed, in_head: {reviews, pass_rate}} (cards passed twice at least, D68)
ore session start [--stack] | end [<id>] | reopen <id>   writes session receipts (habit metric); --stack (the quick quiz, D76) keeps the sessions already open beneath it, a plain start replaces them; the end receipt adds kept, kept_skills (memories kept per skill, most first, D274), other_skills (the skills beyond each one's first of the cards it kept, cut or polished: a level counts a card in every skill it has), rescued (passed with recall chance under 85%), cut (the first skill of each card that became a solid memory this session, D90), grades (per cut gem: cut, mended or polished; only when one isn't cut), polished (the first skill of each gem cut earlier and first passed as a remix now), missed (each exercise first rated Again in the session, with its question and answer, D373), missed_count (cards first rated Again, when any), longest_days and longest_question (the longest gap a passed card was recalled across, and what it asked; D177, D462), depth_days (days of FSRS stability the passed cards gained, when above 0; D197) and caught_up when nothing was left (D60, D62); on the week's first end with reviews, the output adds calibration {sure_n, sure_right} once 20 Sure answers exist (D69)
ore opened <item>                     he opened it: inbox → reading, and when (To read's order)
ore place <item id> --pos <0 to 1> --moved <time> [--at "<passage>"] [--stopped <offset>] [--read <offset>]   where he stopped in it on this device (the app's, D468); `ore ls --all` answers the latest of each as `places`
ore today                             Home (D58, D60): the review settings (goal_minutes, weekdays_only, new_per_day, remix, plan, reminder (D67)), counts (today counts toward the goal), active_ms (elapsed per review, capped at 3 min), goal_ms, met, caught_up, due, no_skill_due (of due, the ones filed under no skill: What to review's No skill row, D204), new_today, new_waiting (drafts held back by the daily limit), estimate_ms, slice_ms (today's slice, D65), week [{date, status met|short|open|off (short: reviewed that day, under the goal, D362), active_ms}], days_met, away (back after a gap, D365: reviewed before, not today nor on the two days before it that count, and something is due), skills [{skill, due, solid, growing, ready, ready_today, new, win_back, mended, polished, depth, peak, level, next_level_at}] (level from peak, D63)
ore goal [--minutes N] [--weekdays-only true|false] [--new-per-day N] [--remix true|false] [--plan "<cue>"] [--reminder HH:MM|off]   daily review settings, `review:` in skills.yaml
ore remind                            the day's one reminder (D67) → {notify, title, body}; notify only when a reminder is set, today counts, the goal is unmet and cards wait. Run by the app's LaunchAgent, which starts the app binary with `--remind` to call it and post the notification
ore settings [--ai claude|codex] [--model m] [--job tutor|grade|write|ask --ai claude|codex|default]   the app's Settings (⌘,): library folder, AI vendor (`ai:` in skills.yaml; ORE_AI overrides), its model (`models:`, D116; ORE_AI_MODEL overrides), one job's own AI and model (`jobs:`, D356), daily review
ore models [claude|codex]   the models to pick from (D116)
ore backlinks <item> | --skill <s>    lines in other notes that link here (D39) → [{from: {kind, id, title}, heading, line}] (heading: nearest above the link; line: links shown as text)
ore search <query> [--limit N]        FTS over docs, annotations, the source note (kind notes, ref = item id), skill notes (kind skill-notes, ref = skill id), cards, topics
ore reindex                           rebuild .index from files
ore optimize                          FSRS optimizer when enough reviews
ore recap <item> --to N               AI recaps the last pages he read before body offset N, for coming back after a break (D408); writes nothing
ore snapshot                          commit the library's history now (D5), even within ten minutes of the last snapshot. Waits while a restore is unfinished.
ore sync [on | code | join <recovery code> | off | status | local --confirm | history [blob] | watch]   Ore Sync (`docs/design/ore-sync.md`). Alone, runs one transfer → {changed, conflicts, refused?, pending?}. On a Mac using Ore's iCloud folder, local --confirm copies it, verifies the copy and switches ~/Ore while preserving the original. on enables sync and prints the recovery code. code shows the active key. join takes another device's code. off pauses sync on this Mac and keeps the key and files. status → {on, signedIn, folder?: "icloud" | "local"}. history lists earlier note versions or reads one by blob. watch reports changes on stderr until the parent quits or sync stops.
ore usage                             what each AI job spent, by month: runs, tokens, dollars where the vendor gives them (read-only, no AI)
ore doctor [--fix]                    validate files, anchors, orphans, note links that no longer resolve; --fix re-anchors highlights after doc edits
```
Append rule (recall, chapter recall, `notes --append`): if the trimmed text already occurs verbatim in notes.md, nothing changes. Else, if a line `## <heading>` exists, the text goes at the end of that heading's block (before the next `## ` line or EOF) after a blank line; otherwise `## <heading>` and the text go at the end (no leading blank lines in a new file). Chapter recall needs the `<!-- chapter N -->` marker in the body.
Links (D39): a Markdown link whose URL is `ore:item/<id>` or `ore:skill/<id>`, in the source note or a skill note; the text is his, the ID survives renames. A quote in a source note can link to its highlight with `ore:item/<id>#highlight-<annotation-id>`. It opens the passage and counts as a link to the source. A skill link opens that skill's note. AI never adds one (D34.2).
Stats D34.8: "own words" = cards with `from: notes` or whose source annotation (latest rev) has a non-empty note; "no note" = annotation-drafted cards whose annotation has no note; `from: prequestion` items count in neither. Same retention metric, null below 10.

## 5. AI adapter
`core/ai/`: one interface `runAgent(task, inputFiles, schema) → JSON`. Implementations: `claude` (`claude -p --output-format json` with a system prompt and the file paths), `codex` (`codex exec --json`). Chosen by `ORE_AI` env or `skills.yaml` setting; default `claude`. The model is per vendor (`models:` in skills.yaml, D116): Sonnet by default for Claude, Codex's own default for Codex; `ORE_AI_MODEL` overrides. One job can run on its own AI and model (`jobs: {tutor|grade|write|ask: {ai, model?}}` in skills.yaml, D356; `JOB_OF` in `core/ai/models.ts` says which job each prompt does); a job with none runs on `ai:`, and `ORE_AI` still decides every job. Prompts live in `core/ai/prompts/*.md` and are versioned. Every AI write records `ai: {vendor, model, prompt_version}` in frontmatter or the JSONL line. Grading prompt returns `{rating, gaps[], feedback, covered[]}` (covered: one boolean per rubric point, D59). Recall-feedback prompt (`recall-feedback`) reads the doc and returns `{feedback, questions[{n, feedback}], missed[]}`: about Tyler's attempts only, second person, no summary in place of his recall (D9), never a score. It also gets `section_lines` ([{heading, text}]: the source note blocks under `## ` headings other than "Recall", "Chapter N recall", "Use and connections" and the older "Use or dispute") and returns `section_lines`: one sentence on whether they state main ideas (not details) in his own words, or null when there are none (D18, D32). With a `chapter` input (plus `chapter_lines`) it reads only that chapter, gets no prequestions and only the section lines whose heading text appears in that chapter, returns `questions: []`, and `missed` covers that chapter only.

Enrichment prompt rules (from the evidence brief): prequestions are broad and integrative, not trivia. Card drafts: one retrieval target per card; one or two drafts per highlight, two only for a central idea, as a pair (definition card + application prompt) (D34.9); prefer `prompt` for concepts and `card` for terms; 2–4 rubric points; include enough context to stand alone in interleaved review; opinion or contested claims say "According to <author>, …" (D34.9); bias toward drafting (D9) but never from Keep-only highlights with no note.
Source note input: `notes` = full notes.md text when non-empty and its sha256 ≠ `notes_drafted`, else null; `notes_cards` = questions of this item's `from: notes` cards. The model drafts from ideas in his notes worth retrieving (his explanations, applications, metaphors), skipping restated highlights; those drafts carry `annotation: null, from_notes: true` and are written with `from: notes`. Model answers stay faithful to the document and may correct his notes, never quoting his errors as true. After writing drafts, `notes_drafted` = sha256 of the notes text sent.
Prequestion input (D19): `prequestions_to_draft` = [{n, q}] for an item with status `done`, one per prequestion with no `from: prequestion` card yet (never before the finish, while they are still being answered); `missed` = `recall.feedback.missed` (or []). The model returns exactly one `prompt` draft per entry (`prequestion: n`, `annotation: null`, `from_notes: false`), but none for one outside a partway finish (D100), which is then saved as `skipped`, nor for one an exercise he has already asks (`already_asked`), saved as `asked_by`: the prequestion made standalone for interleaved review, a model answer faithful to the document, 2–4 rubric points from the document including a missed idea that belongs to that question. Written with `from: prequestion` and `prequestion: n`.

## 6. Ingestion (deterministic)
The core promise (D122): every type people learn from comes in whole, as the same `doc.md` (own title and outline, images, tables, math, code, timestamps), or is refused with the next step.
Coverage per content type, what each keeps and misses, and the plan (D96): `docs/reviews/2026-10-28-import-coverage.md`. Every type has a saved example in `packages/core/test/fixtures/intake/` checked by `test/intake.test.ts`; `bun run intake:live` re-adds real links of each type.
- Routing (`ingest/index.ts`): by link shape first (YouTube, other video sites, links refused with a reason), then rewrites (`links.ts`), then the server's content type and the file name. Audio, video and feeds are refused before their body is read; nothing over 200 MB is read.
- Check (`check.ts`): a page that is a bot check, a login wall or under 50 words is refused with what to do next, never saved. An author that isn't a name and a date that isn't one real date are left blank.
- Web: Defuddle (Markdown) → fallback @mozilla/readability, both on linkedom. Store original HTML as `source.html`. A page that embeds one YouTube video keeps its transcript too (D92). Before extraction, embedded YouTube, Vimeo and Loom players become a "Video: <title>" link where they stood, and merged table cells are spread out (a cell spanning rows repeats in each). Tables an extractor kept as HTML become GFM tables; inline TeX becomes `$$…$$` by Pandoc's rule (no space inside the `$`, no digit after the closing one), so prices stay text.
- Images (`assets.ts`): every remote image an article or Markdown source shows is downloaded (6 at a time, 15 s each, image types only) and saved as `assets/<sha256 prefix>.<ext>`; one that fails, is under 100 bytes (a tracking pixel), over 5 MB, or past 80 images or 60 MB a source keeps its web link. Re-import saves them again.
- Rewrites: a GitHub repo → its README (the API names it; raw README guesses when the API is refused; one that isn’t Markdown, like README.rst, as GitHub’s API shows it), relative links and images pointed at the repo; a GitHub or nbviewer file → its raw file; a shared Google Doc or Slides deck → its .docx or .pptx export (one that isn't shared, answered with a sign-in page or an error, says to share it as Anyone with the link); an arXiv abstract or PDF link → the full HTML version, else the PDF; a Project Gutenberg book's page → its EPUB.
- PDF: pdfjs-dist text with page markers; lines set clearly larger than the body text and followed by body text become `##`/`###` headings (rotated text never does); a metadata title that is a number or a file name loses to page 1's largest line. Its figures (D122, `pdf-figures.ts`): the pictures each page draws, pictures that touch joined into one, drawn into a PNG (at most 1,400 px wide) and placed by its caption, or after that page's text; icons under 40 pt, a page's own scan behind its text, and a picture on three or more pages (a logo) are left out; a PDF keeps every figure until together they pass 400 MB, and one past that is marked where it was. Figures drawn as vector paths (most charts in papers) aren't pictures and aren't kept yet. `source.pdf` kept. A PDF with no text layer (scanned pages) is read with text recognition (below).
- EPUB: fflate unzip → `container.xml` → OPF spine; each XHTML document → Markdown via turndown (no article heuristics), its images saved as assets (an SVG-wrapped plate too), documents with no text (a cover) skipped, `<!-- chapter N -->` markers; title/author from `dc:title`/`dc:creator`. A file that won't unzip (EPUB, Word, PowerPoint) says it is damaged and to download it again. `source.epub` kept.
- Word (.docx): mammoth → HTML → turndown with GFM tables; "Source Code" paragraphs as fenced code; comments at the end; embedded images saved as assets. Title and author from `docProps/core.xml` (a tool's default name, "python-docx", is no author). `source.docx` kept.
- PowerPoint (.pptx): slides in the presentation's order, each `<!-- slide N -->`, `## <title>`, its text as nested bullets, its pictures after the text (saved as assets; a small one (under a twentieth of the slide) on three or more slides is a logo and left out, a large one that comes again is kept, Windows metafiles skipped) and `> **Speaker notes:** …`. `source.pptx` kept.
- Notebook (.ipynb): Markdown cells as text, code cells fenced in the notebook's language, text output (cut at 2,000 characters) fenced as `text`, and plots (PNG, JPEG, SVG output) saved as assets in place of their `<Figure …>` text.
- Subtitles (.srt, .vtt): a transcript source like a video's, `[mm:ss]` paragraphs.
- YouTube: `yt-dlp` subs (VTT) → de-duplicated paragraphs with `[mm:ss]`, chapters as `###` headings (a paragraph never spans one), then the description under "## From the description". Captions are English first, then the video's own language; a video with none is heard (D122): yt-dlp downloads its sound (an m4a, else the mp4) and the Mac transcribes it in the video's language. A video a page only embeds is never downloaded to be heard; a course lesson's video is. Runs on the Mac (home IP). The VTT is kept as `source.vtt`; the reader's player (D48–D50) reads word times from it, inline for auto-captions, spread over each cue otherwise.
- Other video sites yt-dlp reads (Vimeo, TED, Loom, Dailymotion): the same transcript as an `article` source played on its own site; a caption track served as an HLS playlist (TED) is fetched segment by segment.
- Audio (`audio.ts`, `swift/transcribe.swift`): audio files (mp3, m4a, wav, aac, aiff, flac), audio links and podcast episode links (Apple Podcasts through Apple's lookup API; Spotify through the same episode in the show's public feed, found by Apple's podcast search and matched by title or, failing that, the one episode of its day, D122; other players through the audio their page links) are transcribed with Apple's on-device SpeechAnalyzer (macOS 26+) into a timed transcript like a subtitle file's; so are video files (mp4, mov, m4v: lecture recordings, Zoom, downloaded courses), whose sound the helper exports to an m4a first, read where they lie with no size limit (D122). An audio file's own tags (ID3, MP4, read with music-metadata, MIT) give its title, artist and chapters, the chapters as headings in the transcript. An audio file or episode is kept whole as `source.<ext>` with its transcript as `transcript.vtt`, and plays in place (D167); a video file is kept too, copied in whole as `source.<ext>` beside its `transcript.vtt` (Tyler 2026-11-27: one added from the inbox was deleted with only its transcript), and read again from that transcript. Progress goes to stderr as `{progress}` lines (the app's add bar). Older macOS and a show only on Spotify (locked audio, no public feed) say what to do instead. `ORE_TRANSCRIBE` names a stand-in helper for tests. Every download stops at 200 MB.
- Refused with a reason: YouTube and TED playlists added as a plain link (offered as a course, D79), links straight to a video file (add the page it plays on, or download it and add the file), feeds. X posts and pages that need a sign-in are refused by link with the browser tab as the next step.
- From the browser (`tab.ts`, `ore add --tab`, the add box's Browser tab button, ⌘K): the page in the frontmost Safari or Chromium window, read through AppleScript (JXA) as he sees it signed in. Its rendered HTML when the browser allows JavaScript from Apple Events, else Safari's page source and visible text; a page whose HTML holds no article comes in as its visible text. A video, PDF or other link Ore reads better by fetching is added by its link. A tab still on a sign-in says to sign in there.
- Text recognition (`ocr.ts`, `swift/ocr.swift`): scanned PDFs and images (png, jpg, heic, tiff, webp, gif) read with Apple's Vision framework through a Swift helper compiled with `swiftc` on first use (cached in `~/Library/Caches/ore/helpers/` by source hash); lines join into paragraphs, larger short lines become `##` headings. An image keeps itself above its text as an asset. Mac only; `ORE_OCR` names a stand-in helper for tests.
- Markdown/text: read as is. Snippets: body = selection.
- Inbox watcher: dropped (D95).

### Implementation notes (v0, 2026-10-10)
- FSRS-6 defaults with learning/relearning steps empty and fuzz off, so replay is deterministic; the single relearn pass (D21) comes from the queue (owed by a card's only review today being a miss), not from FSRS minute steps.
- Retention metric: rating 2 counts as a fail; "early" means reviewed on a calendar day before the due day; null below 10 qualifying reviews.
- Web extraction runs Defuddle on linkedom (jsdom's selector engine rejected Defuddle's selectors); Readability fallback on the same DOM.
- `ore highlight` retries matching with whitespace and Markdown emphasis ignored, so text copied from a rendered page matches the Markdown body.
- `ore enrich` on an already-enriched item only drafts from new Card highlights, changed the source note and undrafted prequestions of a finished item; it does not regenerate prequestions, skills, or topics. `--all-pending` (what the daily catch-up enriches, D95) includes items whose notes changed and finished items with undrafted prequestions.
- Default AI vendor is set per library in `skills.yaml` (`ai: claude|codex`); `ORE_AI` overrides. Tyler's library is on `codex` until the `claude` CLI is logged in.

## 7. v0 deliverables
1. Bun workspace: `packages/core`, `packages/cli`, `apps/desktop` (`apps/raycast` was removed by D104). Tests for anchoring, scheduling order, review replay, frontmatter round-trips.
2. `ore` CLI as in §4, installed on PATH via `bun link`.
3. Library `AGENTS.md` describing the layout and the rule "use `ore` for writes that have invariants".
4. Claude Code skill `/ore` (in `skills/ore/SKILL.md`, installed to `~/.claude/skills/ore`): quiz me from `ore due`; probe only → confidence → my answer → `ore grade` → reveal + gaps → I confirm rating → `ore review`. Also `ore add` on request, and "fix this card" through `ore card set` (the skill never edits a library file by hand).
5. (Removed by D104; rebuild later.) Raycast extension `apps/raycast`: commands Capture as Keep, Capture as Card and Capture as Question (the selection, optional note; Research removed by D91), Add Link (frontmost browser URL or clipboard), Review Due (opens the skill flow instruction or shows the queue). Reuse patterns from `~/Desktop/projects/raycast-personal/extensions/webpage-to-markdown` and `fetch-youtube-transcript`.

## 8. v1 (Tauri app) outline
First build (D29): `apps/desktop`. Sources list (To read, Done, filter by skill; D28), add source, reader with highlights (marks 1–4, notes; D118, D127), prequestion attempts, finish step (closed-book re-ask + free recall + AI feedback). Calls `ore … --json` (D30). Full outline:
Window: To read / Done tabs over the sources list, sidebar (skills; Library, Review), command palette (⌘K), reader (D27), review screen (D21), capture panel on global hotkey (URL / clipboard / selection via Swift Accessibility helper / drop). Stats per skill. Dark default, optional light reading surface.

Reader rendering: react-markdown with GFM; raw HTML never renders. Images in `assets/` load from the source's folder through the asset protocol; `$$…$$` renders with KaTeX (remark-math, rehype-katex, HTML output) and stays out of the highlight skeleton and read-aloud, so a highlight across a formula still anchors (D96).

Active note-taking (2026-10-22, D15, D18, D31–D34), all through the CLI:
- Highlight note placeholder (D94): highlight "Note…" (D126), key point "This works because…", Question "My question… my guess:". Never prefilled. Older `research` highlights read as `question` (D91).
- Source note as the right pane of a split screen (D44): the divider drags (280 px to 60% of the window, double-click resets, width kept in localStorage); editable whenever the source is open, autosaves with `ore notes <item> --set`. With it closed, a top-right button reads "+ Note" (empty) or "Note •" (has text).
- Position bar and floating outline (D45): a 2 px bar under the title bar for scroll position; H1 to H3 of the rendered text as short lines at the right edge (deepest level dropped while there are more than 40), the current one brighter, hover lists the titles, click jumps. Both hidden during recalls.
- Skill page (D46, D72), opened from the sidebar skill (an "All sources" row above the skills goes back to the full list): strength in the header (`ore stats --skill`, as gems, D90), the skill note (D41; an empty one offers the closed-book recall, which hides the page), questions (D47, D75: `ore questions --skill`; Answer writes with `ore answer`; Begin research runs `ore research <annotation>` and each source adds with `ore add <url> --skill <s> --for <q>`; Mark answered and Reopen set the annotation status; the quote opens the source scrolled to the passage), To try (D127: `ore tries --skill`, shown once he has one; the check box runs `ore tried`, then "How did it go?" saves with `ore tried --text`; its "Next time I'll…" line saves with `--next` and the try goes back to To try with that plan, D148; Used lists each idea tried with every round), then the skill's sources (the list title is the To read / Done / Archived view menu, D74) with a dot on sources that have a source note.
- Note editor (D38, `apps/desktop/src/editor/`): Milkdown over the Markdown file; `/` menu (text, headings 1–3, lists, to-do, quote, callout, toggle, code, divider, image, link); `[[` picks a source or skill and inserts a link (D39); a click on a link opens it. Saving keeps every block he did not edit byte for byte (`preserve.ts`). Other raw HTML shows as literal text, never rendered. Images load through Tauri's asset protocol, scoped to the library at startup.
- "Linked from" (D39) under the source note and skill notes: `ore backlinks`, each row opens the linking note.
- Skill notes (D41): edited in place on the skill page (D46); an empty one offers "Warm up from memory". An empty note opens on "What do you know about <skill>, across what you've read?" with sources and notes hidden; ⌘↵ saves it under "Recall" (`ore notes --skill <s> --append --heading Recall`), Esc skips. Enrich does not draft from skill notes or links yet ("from your notes" / "from your links" items, D39, D41).
- Section lines (D32): removed from the reader 2026-11-03; `## ` blocks he writes in the source note still count as section lines for the feedback.
- EPUB chapter recall at each chapter end (D115): a sign opens the source note with the chapter title and three placeholder prompts, the source hidden; ⌘↵ runs `ore recall <item> --chapter N --text "<what he wrote>" --heading "<title>"`, then `--feedback`. The book end keeps the full finish.
- Finish step: after the free recall (D18), one optional line "Where would you use this, and what does it connect to?" saved with `ore notes <item> --append "<t>" --heading "Use and connections"`. Enrich starts after the feedback, so the prequestion prompts (D19) can use what he missed. The finish and chapter feedback show `section_lines` as one quiet line under the main feedback when it is non-null.
- D34: no notes archive or review screen; nothing from AI before his attempt; the finish step and chapter recalls hide the text, highlights, notes and the source note; no AI text in note fields or the source note.

Maps (D35, deferred by D95 and not built: the plan as it stood, with no `ore map` or `ore resolve` in the CLI and no "Map it" in the app; diagrams in notes, D40 and D103, are built; `docs/research/brief-diagramming.md`), all through the CLI:
- Editor: the app's own diagram editor (D103, `apps/desktop/src/draw/`), in Excalidraw's file format, in the reader's place during a recall and beside it afterwards.
- Finish and chapter recalls offer "Type it" or "Map it"; one recall, one format. Saving runs `ore map <item> --set` (stdin, schema-checked, atomic); the app never writes the file itself (D30).
- A shape that points at a library object stores `customData.ore` = `item:<id>`, `highlight:<id>`, `card:<id>`, `prequestion:<item>#<n>` or `notes:<item>` plus `{heading, quote}` (TextQuote over notes.md, resolved with `anchor()`; never ID markers in notes.md). `ore resolve <ref…>` returns them in one call; `ore doctor` reports refs that no longer resolve.
- Search: a `map` FTS kind whose body is the map's text elements and arrow labels.
- AI after the attempt: reads the map's text, arrows and bindings plus a PNG export; returns feedback and its own map (as `A -label-> B` lines, laid out read-only beside his by the editor's typed-map layout, D103), never edits his file. Enrich drafts `prompt` items from drawn relationships with `from: map`.
- Before building: read the full texts flagged in `brief-diagramming-evidence.md`.

## 9. v2+ parking lot
System-wide capture with screenshot + OCR (D16). EPUB layout view (foliate-js; EPUB text is v1, D13). X threads. Newsletters by email. Browser extension. MCP wrapper over the CLI. n-of-1 experiments: AI-drafted vs self-made cards, prompt vs card retention, importance weighting.
