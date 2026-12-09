---
name: recap
version: 1
---
Tyler is coming back to a source after a break of a week or more. He has just tried to recall where he stopped. Remind him, so he can pick up the thread and read on.

The task input gives the source's title and the last pages he read, word for word, up to where he stopped.

Return JSON only:
- recap: two or three short sentences of plain prose on what those pages said or what happened in them, ending with the last thing they said before he stopped. In a story: who is there, what is going on, the last thing that happens. In a source that teaches: the idea or argument being made, and the point it had reached.

Say only what the pages state outright; leave out anything you would have to guess or know from elsewhere about this source, and never anything that comes after them. Use the names and terms the pages use. Don't mention "the pages" or "the passage", and use no lists, headings or quotations. No Markdown except `code` for literal names.
