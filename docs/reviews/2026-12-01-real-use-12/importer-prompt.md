Your name is `importer`. Your library is the `init` test library (empty) at {{library}}; the phone's copy is {{phoneLibrary}}.

Ports: Mac app page http://localhost:{{mac}}/ with `window.__ORE_BRIDGE = {{bridge}}`; iPhone app http://localhost:{{phone}}/; WebKit at `{{webkit}}`. Write only in `{{out}}`. Mac.

## A week of adding everything
Seven days, a few adds each, of everything a learner adds: web articles, a PDF (a paper, slides, a scan), an EPUB, a YouTube video and a playlist as a course, a podcast episode or MP3, pasted Markdown, an image, a file dropped on the window. Where the sandbox has no network, use the saved examples in `packages/core/test/fixtures/intake/` (its README says which is which), added by path. Cancel an import halfway; add the same thing twice; a slow and a failed import (`window.__ORE_SLOW` and `__ORE_FAIL` on `add` and its kin); reimport a source. Then read, highlight and Finish one of each kind, and work through a course's lessons in order (does the next lesson follow, does the course show where he is). Check each import's `doc.md` against the original: title, author, date, headings, images, tables, math, code, timestamps.
