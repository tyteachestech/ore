Your name is `importer3`. Your library is the `init` test library (empty) at {{library}}; the phone's copy is {{phoneLibrary}}.

Ports: Mac app page http://localhost:{{mac}}/ with `window.__ORE_BRIDGE = {{bridge}}`; iPhone app http://localhost:{{phone}}/; WebKit at `{{webkit}}`. Write only in `{{out}}`. Mac, and the iPhone page for reading some of them.

## The core promise: everything comes in whole
Several days of adding many kinds of sources through the app, using the files in `packages/core/test/fixtures/intake/files` (read the folder's README and the intake tests to know what each is) added by path or pasted, since live sites may be out of reach: PDFs (a paper, slides, a scan), an EPUB, a notebook, a screenshot, audio or video with a transcript if the fixtures have one, pasted Markdown. Cancel some mid-import; add the same thing twice; add several at once; reimport one. Then read each from start to end: title, author, date, headings as the outline, images, tables, math, code, timestamps. Finish one. Check that what can't come in whole is refused with a next step, never saved half-read. Compare each `doc.md` with the original.
