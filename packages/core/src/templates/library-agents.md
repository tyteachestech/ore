# Ore library — rules for agents

This folder is Tyler's Ore library: captured material, highlights, review items and the review log. Files here are canonical. `.index/` is a disposable cache (`ore reindex` rebuilds it).

## The one rule

**Use `ore` for every write that has invariants**: creating items, highlights and annotation edits, review logging, sessions, enrichment, card state changes. Run `ore --help` for commands; every command accepts `--json`. Never hand-edit `*.jsonl` files or the `id`, `item`, `annotation`, `state`, `created`, `text_sha256` fields.

Never edit a library file by hand: `ore` checks what it writes and keeps the lock, the review history and the index right. Card wording goes through `ore card set <id> --question … --answer … --point … --ai <stamp JSON or null>`, a source's title, author and skills through `ore edit`, its status through `ore status`, skills through `ore skills`. When no command does what Tyler asks, say so instead of editing the file.

For AI-written replacement exercise wording, `--ai` is its actual author's `{vendor, model, prompt_version}` JSON. `ore ask` returns the rewrite as `proposal` with its `ai` stamp; use them together when your own model and prompt version are unknown. Never reuse the previous author's stamp. For Tyler's own wording, use `--ai null`.

**`notes.md` (the source note, and each skill note in `skills/<id>/notes.md`) is Tyler's own writing.** Use `ore notes` for Tyler’s words and `ore recall` for recall. For an approved recovery use the preview and restore steps below. Never write AI text into it: no summaries, suggestions, corrections, links or "cleaned up" versions. Read it freely for questions about his library. A link in a note is `[text](ore:item/<id>)` or `[text](ore:skill/<id>)`; `ore backlinks <item>` (or `--skill <id>`) lists the notes that link somewhere.

## Getting something back

Use local Git history to preview one text file at a time (D5, D-new-note-recovery). Only Markdown notes can be restored this way. A successful `ore snapshot` alone cannot prove the current draft is safe to replace.

1. In the library folder set `FILE` to the exact relative path Tyler named. Find the requested version with `git --literal-pathspecs log --format='%H %ad %s' --date=local -- "$FILE"`. Set `REV` to that commit ID.
2. Run `ore snapshot preview --json -- "$REV" "$FILE"`. **Show Tyler the earlier text first**, then the current draft, or say the file is missing. Ask whether he wants this version put back. A request to look at an older note is enough to preview it.
3. **Wait for Tyler to explicitly ask to restore this preview.** Set `TOKEN` to its `preview` value. Only then run `ore snapshot restore --json --preview="$TOKEN" -- "$REV" "$FILE"`. Ore checks the draft against its saved bytes before replacement.
4. On `changed` or `blocked`, show both versions and the reason. Stop. A new preview needs fresh approval. If the note already matches, say so. On success tell him which file and version came back. Keep the returned `previous` commit ID to undo the replacement through the same preview steps. When there’s a `copy`, give him that local path too. An editor left open on the old draft may have saved more words there. Run `ore doctor --json` to check the library.

Never reset, stash or check out a path or folder to recover a note. A source can include exercises, reviews and highlights with newer edits. If recovery needs more than one file, identify each one first.

Changes from the last ten minutes may be in no snapshot yet; a cut's removed text is in `.ore/cuts/` (`ore cut --undo`), not in the history.

## Layout

```
AGENTS.md                      this file (CLAUDE.md links here)
skills.yaml                    Tyler's skills: id, name, priority P1 Focus|P2 Normal|P3 Light (new skills start P3), hook; optional archived: true (its cards wait out of review); optional goal (what he could show he can do; each dig at it is `## Dig, <date>` in the skill note and a record in skills/<id>/digs.json, `ore dig <skill>`), icon, color, collection
topics/<slug>.md               frontmatter: id, name, status (active; older research topics are wanted), skills[], aliases[]; body: summary
items/<yyyy>/<slug>-<id>/
  thumbnail.<ext>              picture shown in lists and the reader (absent for pasted text)
  doc.md                       canonical text + frontmatter (id, type, title, url, status, skills, topics, prequestions with before/after attempts and the quiz's key points and check, recall, text_sha256, ...)
  source.<ext>                 original file, never modified (absent for snippets)
  annotations[.<device>].jsonl highlights, append-only, one file per device; an edit appends the same id with a higher `rev`
  notes.md                     Source note: Tyler's own Markdown about this source (absent until he writes); enrich drafts from it
  images/                      images in the source note, linked by relative path
  diagrams/<name>.excalidraw   his drawings in the source note (Excalidraw's JSON format), linked as ![Diagram](diagrams/<name>.excalidraw); write only through `ore diagram`
skills/<id>/notes.md           skill note: Tyler's own Markdown about one skill, across sources (absent until he writes)
skills/<id>/.skill             the skill's id, so the folder is found after a rename; leave it
cards/<id>.md                  one review item per file; kind card (Q --- A) or prompt (Q --- model answer + ## Rubric)
cards/<id>.variants.jsonl      remixed versions of that card, append-only; write only through `ore`
reviews/<yyyy>-<mm>[.<device>].jsonl   append-only review log, one file per device; the source of truth for scheduling
sessions/<yyyy>-<mm>[.<device>].jsonl  review session start/end receipts
chats/<id>.json                his tutor chats as the app shows them (title, @ context, turns); written only through `ore chat`
inbox/                         links added on the iPhone (`<id>.link.json`), waiting for the Mac to import them (`ore inbox --import`)
.index/library.sqlite          search index and cached card states (gitignored)
.ore/                          lock, open-session marker, background logs (gitignored)
```

Highlight intents: keep (a plain highlight), card (a ★ key point), question (older `research` highlights read as questions), apply (a Try it: a technique to try, D127). Key points are drafted at once; enrich plans a few cards from an item's plain highlights (grouped into ideas, `also` on the card) once it is done, or while it is still being read once its highlights are six hours old (D180, the daily catch-up); once it is done it also drafts its source note and prequestions (D19, D118); cards drafted from the source note carry `from: notes`, from a prequestion `from: prequestion` and `prequestion: <n>`.

## Learning rules
- Tyler's rating is what gets logged. An AI grade is only a proposal.
- No streaks, XP, quotas or trend arrows.
- Skill priority sets desired retention only; it never changes FSRS math.

## Saving a Dig

`ore dig <skill> --text` saves the Dig record; it does not append to the skill note. As in the app, save Tyler's words to both places. First read `ore dig <skill> --json` and confirm the skill has a goal. Once he gives his memory response, put those exact words in `ANS` by the shell-quoting rule (each `'` as `'\''`, inside the recipe's one pair of single quotes). Replace `<skill>` with its ID and `<YYYY-MM-DD>` with today's local date:

```bash
ANS='<shell-escaped text>'
ore notes --skill <skill> --append="$ANS" --heading "Dig, <YYYY-MM-DD>" --json &&
ore dig <skill> --text="$ANS" --json
```

Verify both with `ore notes --skill <skill> --json` and `ore dig <skill> --json`. Stop on an error; if the note was saved but the Dig failed, the words are already safe in the note, so do not append them again when resuming. Never put AI feedback in the note. `ore dig <skill> --drop <dig>` removes only the Dig record; it does not undo the note append.
