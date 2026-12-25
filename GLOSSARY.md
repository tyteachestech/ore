# Ore glossary

Names as the app says them (D43, D181). Settled decisions: `docs/DECISIONS.md`.

- **Source**: anything Tyler reads: an article, PDF, YouTube video (its transcript), Markdown file, EPUB book, or captured snippet. Stored as an *item* in `items/`; "source" is the UI word, "item" the file and CLI word.
- **Course**: an ordered set of lesson sources that share `course:` in their frontmatter (D79). A course has no file of its own.
- **Highlight**: a passage Tyler selected in a source, with an optional note and any combination of marks. One annotation holds the passage, even when it appears in multiple lists.
- **Marks** (D118, D127): a highlight is plain (`keep`) until he marks it a **Key point** (the gem, D229; `card`; always drafted into an exercise), a **Question** (something to find out) and/or **Try it** (a technique to use on his own work; `apply`). The older types Keep, Card and Research (D91) read as plain, Key point and Question.
- **Note**: Tyler's own words on a highlight. Never AI-written. The question and the plan each have their own field and can be hidden by turning off that mark.
- **Source note**: Tyler's own Markdown about one source (`notes.md`, was "My notes"). **Skill note**: the same for one skill, across sources.
- **Question**: a Question highlight (or one typed on a skill page). Answered in his own words where the answer turns up (D75); the answer enters the exercise planner when he picks Answered + exercise. A passage already covered by an exercise keeps it.
- **Prequestion**: a broad AI-written question shown before reading. Tyler's *attempt* before reading and his closed-book answer at *finish* are stored; neither is scored.
- **Finish**: the closing quiz for a source: text hidden, a *free recall*, prequestions re-asked and checked against their passages, then the closing card. Marks the source done.
- **Free recall**: what Tyler writes from memory at finish, in his own words.
- **Exercise** (D181): what review brings back. Two kinds: **Fact** (`card`, typed on one line and checked by code, D359) and **Explain** (`prompt`, typed and checked against 2 to 4 key points by AI). Either kind accepts an **answer** made of text, a drawing or both. The learner rates a drawn answer by comparing it with the example (D-new-review-drawing). A **variant** is a remixed version of a known exercise (D66). Files, the CLI and code say `card`.
- **Try**: a Try it highlight with his plan; checked off with how it went, it can come back with "Next time I'll…" (D148). The **Forge** is the page of every try (D322).
- **Dig**: a skill explained whole from memory and checked against its key points, on a widening gap (D325).
- **Skill**: one of Tyler's areas (AI, Learning, …) with a priority P1–P3, an optional icon, colour and **collection** (a sidebar group). Sources and exercises are tagged with skills.
- **Strength**: a skill's count of solid memories (live exercises with FSRS stability of 21 days or more), shown as **gems** (D63, D90).
- **Topic**: an AI-created grouping inside a skill. Exists in the files; not shown in the UI.
