# Audiobook with its EPUB

Tyler, 2026-11-29: "attach an audiobook and play it alongside an epub ... the same UI/UX as the podcast on YouTube ... text gets highlighted elegantly as it's being read." Built with Addy Osmani's spec → plan → build → test → review → ship workflow, inside Ore's own rules (D96 intake, `bun run ship`).

## Objective
An EPUB source can carry its audiobook. Opened, it plays like a recording does today (D48 to D50, D195): the player above the text, the spoken word lit and the rest dimmed (D49), the page following the voice, ⌥-click and Start from here seeking. Highlights, notes, quizzes and review are unchanged, since the text is the book's own.

Why, in the guidebook's terms: the modality effect is narration with *pictures*, and it vanishes when self-paced (Learning Science, "Dual Coding", Ginns 2005); narration over the same words is about zero (Teaching, redundancy, g = −0.04). So this is not sold as a learning gain. What it gives: the narrator sets the pace (system-paced), a human voice in place of Listen's (D85), and narration beside the book's diagrams, which is the case the modality effect covers.

## Assumptions
1. A book's audio is one file (m4b, m4a or mp3) or many (an mp3 a chapter, given as their folder or the files): the parts are kept as they came, in the order of their names, and play as one timeline. They are not joined into one file: that would re-encode or guess at mp3 frames, and D122 keeps the original.
2. The Mac hears it with Apple's on-device speech engine, as recordings are today (`transcribe.swift`, macOS 26). The iPhone plays what the Mac synced and never transcribes a book.
3. The book's words get their times from matching what was heard against the book's text; the book's text is never replaced by what was heard.
4. Matching runs when the source is shown (`ore show`), from two kept files, so a cut or edit of the text (D111) never leaves stale times, and a better matcher redoes old books without listening again. The match is kept in the disposable index (`.index/audiobooks/<id>.json`, keyed by the text, what was heard and the matcher's version): a 100,000-word book takes about a fifth of a second to match, and the Reader reads a source again after every change.

## Files (in the source's folder, beside `source.epub`)
- `audiobook.<ext>`: the recording, byte for byte (D122: the original is kept).
- `audiobook.vtt`: what the speech engine heard, with word times.
- A book in parts: `audiobook-01.<ext>`, `audiobook-01.vtt`, `audiobook-02.<ext>`, … Each part's words keep their own times; the one timeline is made when shown: a part starts where the one before stops speaking, two seconds on. The player holds the clock at a part's end while its closing music plays, then starts the next (`useAudio` in `Video.tsx`). Reopen this for the files' true lengths if the scrubber's total being short of the real one by the parts' music matters.

## How matching works (`packages/core/src/audiobook.ts`)
Patience-style anchors: words that occur once in a stretch of the book and once in the same stretch of what was heard pair up; the longest run that keeps both orders stands; the gaps between are matched the same way, recursively. Book words between two matched ones get times spread evenly when the gap was spoken at a talking pace, else the time of the word before (a stretch the narrator skipped, such as a table of contents, lights at once). A recording that matches too little of the book is refused with the next step (D96): it is likely another book or another edition.

## Commands
- `ore audiobook <id> <file>`: attaches, transcribes, checks the match, keeps both files. `--json` gives the share of the book matched.
- `ore audiobook <id> --remove` takes it away (it waits under `.ore/audiobooks/<id>/`, outside the library's own files, until the next one is taken away); `--restore` puts it back. In the Reader: Source ▸ Remove audiobook, with Undo.
- `ore show <id>`: `audio` now also comes for an EPUB with its audiobook.

## Success criteria
- A book read from start to end matches every word the narrator read in the unit test, with the narrator's intro and credits ignored and skipped front matter lit at once.
- Times never go backward.
- A different book's recording is refused.
- The Reader plays it and follows (journey on the mock library).
- `bun test`, typecheck, e2e green.
- On Tyler's Mac, a LibriVox recording with its Gutenberg EPUB: timed, and the 10 h estimate checked.

## Boundaries
- Always: test first; the library is written only through core or the CLI.
- Ask first: a new dependency (Storyteller's MIT aligner, its model weights' licence).
- Never: replace the book's text with what was heard.

## Tasks (in order, each one PR or part of one)
1. Matcher with unit tests (core).
2. `ore audiobook` and `audioOf` for an EPUB (core + CLI), intake grid row.
3. Mac Reader: Source ▸ Add audiobook…, with progress while it listens; plays with the follow highlight (journey).
4. iPhone: plays the synced audiobook; sound with the screen locked and lock-screen controls (native).
5. Speed: measure on his Mac; if too slow, chapters ready as they are heard, or Storyteller's aligner.

## Out of scope for now
- Audible's DRM files (can't be read). Transcribing on the iPhone. Sentence-level highlight (word-level is what D49 does). Undo of a Replace (the replaced recording can be put back with `ore audiobook <id> --restore` after removing the new one).
