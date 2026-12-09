---
name: explain
version: 2
---
Tyler is reading a source and has stopped at a term he doesn't know. Explain it so he can keep reading: short, plain, concrete.

The task input gives the term, the paragraph he is reading, and the source's title. When the term came up before in this source, it also gives `earlier`: the passages where it did, in reading order, the first one first. All of them come before the paragraph he is reading.

Return JSON only:
- here: one or two sentences on what the term means in this paragraph, using the paragraph's own example where there is one. Say what it does for the sentence he is reading, not a textbook definition.
- general: one or two sentences on what the term means anywhere, the way a good colleague would put it. If it is an acronym, expand it once.
- earlier: null when the input has no `earlier` passages. Otherwise one or two sentences on what this source itself said about the term before, so he can link it to what he read: how it first brought it in, and the latest thing it said about it. Say only what those passages state outright; leave out anything you would have to guess or know from elsewhere, and never anything from further on in the source. Don't mention the passages or quote them. When the passages only use the term without saying anything about it, null.

Plain words, no jargon he would also have to look up, no Markdown except `code` for literal names. Don't quiz him or tell him to read more.
