// The screens the nightly pass (nightly.ts, docs/guides/nightly.md) takes a picture of in the built Mac app, in order.
// Each `go` is JavaScript run inside the page, so the same steps run over WebDriver in the real app at night and in
// the journeys' browser on CI (e2e/journeys/app.ts, "nightly walk"): a renamed control fails a PR there, not a night
// later on his Mac. A step leans on the one before it; the first starts from wherever the app is.
// A new screen goes at the end, or before "the palette" if it needs the main window clear of sheets.

/** What every step can call. */
export const HELPERS = `
const until = async (what, f, ms = 15000) => {
  for (const end = Date.now() + ms; ; await new Promise((r) => setTimeout(r, 50))) {
    const v = f();
    if (v) return v;
    if (Date.now() > end) throw new Error("never saw " + what);
  }
};
const seen = (sel, text) => [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length && (!text || text.test(e.textContent ?? "")));
const click = async (sel, text) => (await until(sel + (text ? " " + text : ""), () => seen(sel, text))).click();
const key = (key, mods = {}) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods }));
const gone = (sel) => until("no " + sel, () => !seen(sel));
`;

export const MAC_WALK: { name: string; go: string }[] = [
  { name: "home", go: `await click(".sidebar .side-main", /^Home/); await until("Home", () => seen(".home-today"));` },
  { name: "all-sources", go: `await click(".sidebar .side-main", /^All sources/); await until("the list", () => seen("main .row"));` },
  // The app keeps the side panel and its tab between launches, and so between nights: each of these two sets both.
  {
    name: "source",
    go: `await click("main .row", /The Testing Effect/); await until("the source", () => seen(".doc-head"));
      const hide = seen('button[aria-label="Hide side panel"]'); if (hide) hide.click(); await gone("aside.mynotes");`,
  },
  {
    name: "source-side-panel",
    go: `await click('button[aria-label="Show side panel"]');
      // A Radix tab is chosen on mousedown, not click.
      (await until("the Collected tab", () => seen('[role="tab"]', /Collected/))).dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
      await until("the Collected panel", () => seen('aside.mynotes[aria-label="Collected"]'));`,
  },
  { name: "skill", go: `await click(".sidebar .side-main", /^Learning/); await until("the skill's page", () => seen(".desk-bar .skill-name"));` },
  {
    name: "review",
    go: `await click(".sidebar .side-main", /^Home/); await click(".home-today button", /^Choose skills/);
      const pick = await until("review", () => seen('[role="dialog"][aria-label="What to review"]') || seen(".review-q"));
      if (pick.matches('[role="dialog"]')) key("Enter");
      await until("an exercise", () => seen(".review-q"));`,
  },
  {
    name: "palette",
    go: `key("Escape"); await gone(".review-q"); key("k", { code: "KeyK", metaKey: true }); await until("the palette", () => seen("[cmdk-item]"));`,
  },
  {
    name: "settings",
    go: `key("Escape"); await gone("[cmdk-item]"); key(",", { code: "Comma", metaKey: true }); await until("Settings", () => seen(".settings-sheet"));`,
  },
];

/** One step as a function body: the helpers, then the step. Resolves when the screen is up. */
export const stepBody = (go: string) => `${HELPERS}\n${go}`;
