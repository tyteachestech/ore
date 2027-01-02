/** Whether a right-click there gets the Mac's own menu: text being typed (Cut, Copy, Paste, spelling),
 *  selected text, and the reader's text, whose menu has Look Up and Speak (D83). Everywhere else the
 *  webview's page menu (Reload, AutoFill, Camera) means nothing in an app, so right-click shows our
 *  menu for the thing under it, or nothing, as in Finder and Linear. A link opens through our click
 *  handler, so its native "Open Link" (which would load the page in the window) stays hidden. */
export function nativeMenu(target: EventTarget | null, selection: Selection | null): boolean {
  const el = target && "closest" in (target as object) ? (target as Element) : (target as Node | null)?.parentElement ?? null;
  if (!el) return false;
  // A diagram's preview in a note is an object with its own menu, though the note around it is text.
  if (el.closest(".note-diagram")) return false;
  // A covered cell of a table (D200) shows no text to look up: its menu is the cover's.
  if (el.closest(".doc td.covered")) return false;
  // A value cell of a source's table with no words selected: cover its column, make an exercise of it (D200).
  // On the iPhone a press on words is how he selects them to highlight, so a cell there keeps iOS's own press; its
  // exercise is offered once he has covered it (real-use round 16: the held menu came up empty).
  if (!el.closest(".phone") && el.closest(".doc table[data-cells] :is(th, td:not(:first-child))")?.textContent?.trim() && !el.closest("a[href]") && (!selection || selection.isCollapsed)) return false;
  // A cell of a note's table with no words selected: its row's and column's actions (Notion). Selected words keep the Mac's.
  if (el.closest(".note-editor .note-table :is(td, th)") && (!selection || selection.isCollapsed)) return false;
  // An equation or a link in a note, with no words selected: what it is for (open, edit, copy), which the Mac's menu lacks.
  if (el.closest(".note-editor .note-math") || (el.closest(".note-editor a[href]") && (!selection || selection.isCollapsed))) return false;
  if (el.closest("input, textarea, [contenteditable]:not([contenteditable=false])")) return true;
  if (selection && !selection.isCollapsed && selection.rangeCount && selection.getRangeAt(0).intersectsNode(el)) return true;
  return !!el.closest(".doc") && !el.closest("a[href]");
}

/** Hides the webview's page menu wherever `nativeMenu` says no and nothing of ours opened. Listens
 *  on the document, after React's handlers, so a menu of ours (which prevents the default) still opens. */
export function suppressPageMenu(doc: Document) {
  doc.addEventListener("contextmenu", (e) => {
    if (!e.defaultPrevented && !nativeMenu(e.target, doc.getSelection())) e.preventDefault();
  });
}
