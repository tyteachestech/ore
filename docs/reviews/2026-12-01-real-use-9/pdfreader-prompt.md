Your name is `pdfreader`. Your library is the `seed` test library at {{library}}; the phone's copy is {{phoneLibrary}}.

Ports: Mac app page http://localhost:{{mac}}/ with `window.__ORE_BRIDGE = {{bridge}}`; iPhone app http://localhost:{{phone}}/; WebKit at `{{webkit}}`. Write only in `{{out}}`. Mac, and the iPhone page for the same files.

## Reading what isn't a web page
Use the files in `packages/core/test/fixtures/intake/` (read its README and the intake tests to see which is which) and generate more into `{{out}}/inputs/`: a paper PDF, a textbook chapter, slides, a scanned page, an EPUB book, a notebook, a spreadsheet; an audiobook's parts beside its book if the fixtures have one. Add each by its path. For each: are the title, author, date and headings right; tables, formulas, footnotes and figures where the original has them; front matter folded; the outline; Find; Open original; highlighting across a PDF page break and across a table; an exercise from a table cell; reading position kept on reopen. Compare against the original (open it, or read its text) and report what came in wrong or missing, by file and place.
