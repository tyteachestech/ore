import { AGENTS, BRIDGE, failNext, hold, isHeld, journey, openSource, ore, release, TESTING, until } from "../harness";

journey("author: add one by hand from the title's menu or the empty byline field, it survives a reload, and ⌘Z takes it back", async (page) => {
  await openSource(page, TESTING);
  await page.locator(".doc-head h1").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Add author…" }).click();
  await page.getByLabel("Author").fill("Henry Roediger");
  await page.keyboard.press("Enter");
  const by = page.locator(".doc-head .by");
  await by.filter({ hasText: "Henry Roediger" }).waitFor();
  await page.keyboard.press("Meta+z");
  await until("⌘Z removes it", async () => (await by.count()) === 0);
  // With none, the byline holds a faint empty Author field (D210) that one click fills.
  const empty = page.locator(".doc-head .chips .by-add");
  await empty.waitFor();
  await empty.click();
  await page.getByLabel("Author").waitFor();
  await page.keyboard.press("Escape");
  await empty.waitFor();
  // The byline shows at once; reload only once the redo's write has reached the library (slow on CI).
  // Watched from the redo on, so the first add's write (still landing on CI) doesn't count.
  const posts: string[] = [];
  const watch = (r: import("playwright").Request) => r.method() === "POST" && posts.push(r.postData() ?? "");
  page.on("request", watch);
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && (r.request().postData() ?? "").includes("Henry Roediger") && posts.includes(r.request().postData() ?? ""));
  await page.keyboard.press("Meta+Shift+z");
  await by.filter({ hasText: "Henry Roediger" }).waitFor();
  await saved;
  page.off("request", watch);
  await page.reload();
  await openSource(page, TESTING);
  await by.click(); // the byline edits in place
  await page.getByLabel("Author").fill("Roediger & Karpicke");
  await page.keyboard.press("Enter");
  await by.filter({ hasText: "Roediger & Karpicke" }).waitFor();
});

journey("source title: one click renames it in place, Enter saves, Esc keeps the old one, ⌘Z takes it back", async (page) => {
  await openSource(page, AGENTS);
  await page.locator(".doc-head h1").click();
  const field = page.getByLabel("Title");
  await field.waitFor();
  await field.fill("Agents, renamed");
  await page.keyboard.press("Escape");
  await until("Esc keeps the old title", async () => (await page.locator(".doc-head h1").innerText()) === AGENTS);
  await page.locator(".doc-head h1").click();
  await page.getByLabel("Title").fill("Agents, renamed");
  await page.keyboard.press("Enter");
  await until("Enter saves it", async () => (await page.locator(".doc-head h1").innerText()) === "Agents, renamed");
  await until("focus goes to the text (the title is no control)", () => page.evaluate(() => !!document.activeElement?.matches(".reader-scroll")));
  await page.waitForTimeout(300); // the rename's write lands, then its step is on the history
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts the old title back", async () => (await page.locator(".doc-head h1").innerText()) === AGENTS);
});

journey("click away saves what he typed: the author, a source's title, a skill's goal; Esc throws it away", async (page) => {
  await openSource(page, TESTING);
  const away = () => page.locator(".doc p").first().click(); // a click in the text, as he does
  // From no author, whatever a journey before it left there (the byline journey ends with one set).
  if (await page.locator(".doc-head .by").count()) {
    await page.locator(".doc-head .by").click();
    await page.getByLabel("Author").fill("");
    await page.keyboard.press("Enter");
  }
  await page.locator(".doc-head .by-add").click();
  await page.getByLabel("Author").fill("Jeffrey Karpicke");
  await away();
  await page.locator(".doc-head .by").filter({ hasText: "Jeffrey Karpicke" }).waitFor();
  await page.locator(".doc-head .by").click();
  await page.getByLabel("Author").fill("Not this one");
  await page.keyboard.press("Escape");
  await page.locator(".doc-head .by").filter({ hasText: "Jeffrey Karpicke" }).waitFor();
  await page.keyboard.press("Meta+z"); // the click-away save is one step, as Enter's is
  await page.locator(".doc-head .by-add").waitFor();
  await page.locator(".doc-head h1").click();
  await page.getByLabel("Title").fill(`${TESTING} (clicked away)`);
  await away();
  await page.locator(".doc-head h1").filter({ hasText: "(clicked away)" }).waitFor();
  await page.keyboard.press("Meta+z");
  await page.locator(".doc-head h1").filter({ hasText: TESTING }).filter({ hasNotText: "(clicked away)" }).waitFor();
  await page.locator(".sidebar .side-item:not(.side-main)").first().click();
  await page.locator(".skill-goal[role=button]").click();
  const goal = page.locator("textarea.skill-goal");
  await goal.fill("Explain it to a friend, from memory");
  await page.mouse.click(640, 10); // a click on nothing in particular: the title bar
  await page.locator(".skill-goal[role=button]").filter({ hasText: "Explain it to a friend, from memory" }).waitFor();
  // Esc in a list row, whose list takes focus back at once: that blur must not save it.
  await page.getByRole("button", { name: /^All sources/ }).click();
  const row = page.locator(".row").filter({ hasText: AGENTS }).first();
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  await page.locator(".row input[aria-label=Title]").fill("Esc throws this away");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  if (await page.locator(".row").filter({ hasText: "Esc throws this away" }).count()) throw new Error("Esc saved the row's rename");
});

journey("author: a save that fails keeps the name he typed, in the field", async (page) => {
  await openSource(page, AGENTS);
  await page.locator(".doc-head .chips .source").filter({ hasText: "anthropic.com" }).waitFor(); // where it's from ends the byline (D210)
  await page.locator(".doc-head button.by").click();
  const field = page.getByLabel("Author");
  await field.fill("A corrected author");
  await failNext(page, "edit", "The library is read-only.");
  await field.press("Enter");
  await page.locator(".toast[role=alert]").filter({ hasText: "The library is read-only." }).waitFor();
  await failNext(page, "edit", null);
  if (!(await field.count()) || (await field.inputValue()) !== "A corrected author") throw new Error("the failed save lost the author he typed");
  await page.keyboard.press("Escape");
});

journey("author: a paper's long list of authors fills its line before it is cut", async (page) => {
  await openSource(page, AGENTS);
  await page.locator(".doc-head button.by").click();
  await page.getByLabel("Author").fill("Yusuke Murata, Masaki Nishida, Atsushi Ichinose, Shutaro Suyama, Sumi Youn, Kohei Shioda, Henry Roediger, Jeffrey Karpicke");
  await page.keyboard.press("Enter");
  const by = page.locator(".doc-head button.by").filter({ hasText: "Kohei Shioda" });
  await by.waitFor();
  // With the date after them on the same line (F2816).
  const [names, line] = await by.evaluate((el) => [el.closest(".who")!.querySelector(".when")!.getBoundingClientRect().right - el.getBoundingClientRect().left, el.closest(".chips")!.getBoundingClientRect().width]);
  if (names! < line! - 8) throw new Error(`the authors and the date take ${Math.round(names!)} of their line's ${Math.round(line!)} px`);
});

journey("reader toolbar at a narrow window: it never covers the sidebar toggle or Back, and what it holds stays on screen", async (page) => {
  await openSource(page, TESTING);
  await page.locator(".reader-tools .collected").waitFor();
  for (const width of [700, 800, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    const clash = () => page.evaluate(() => {
      const tools = document.querySelector(".reader-tools")!.getBoundingClientRect();
      for (const sel of [".side-toggle", ".nav-arrows button"]) {
        const r = document.querySelector(sel)!.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!hit?.closest(sel)) return `${sel} is covered by ${hit?.className}`;
      }
      return tools.left < 0 ? `the toolbar starts at x=${tools.left}` : null;
    });
    // It fits itself to the new width on the next frame, which a busy machine draws late: read 200 ms on, it was
    // once still the wide window's toolbar.
    let seen: string | null = null;
    await until("the toolbar fits", async () => !(seen = await clash())).catch(() => {
      throw new Error(`at ${width}px: ${seen}`);
    });
  }
  // F1550: Collected's search button still leaves one line for both tabs at 280px.
  await page.getByRole("tab", { name: "Collected" }).press("Enter");
  await page.getByRole("button", { name: "Filter collected" }).waitFor();
  const edge = (await page.getByRole("separator", { name: "Resize the side panel" }).boundingBox())!;
  await page.mouse.move(edge.x + edge.width / 2, edge.y + 200);
  await page.mouse.down();
  await page.mouse.move(edge.x + 120, edge.y + 200, { steps: 6 });
  await page.mouse.up();
  await until("the panel reaches its minimum width", async () => (await page.locator(".mynotes").boundingBox())?.width === 280);
  for (const name of ["Source note", "Collected"]) {
    const fits = await page.getByRole("tab", { name, exact: true }).evaluate((el) => {
      const icon = el.querySelector(".card-icon")?.getBoundingClientRect();
      return icon && icon.width > 0 && el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth;
    });
    if (!fits) throw new Error(`${name} and its icon don't fit on one line in a 280px panel`);
  }
});

journey("reader toolbar: Collected goes back to a chip per type when a type goes and they fit again", async (page) => {
  const title = "Four kinds of highlight";
  const lines = ["Spacing beats massing for long-term retention.", "Retrieval changes the memory it retrieves.", "Why does a delay make recall stronger?", "Quiz yourself before rereading tomorrow."];
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich"], stdin: `# ${title}\n\n${lines.join(" ")}` }) }).then((r) => r.json())) as { id: string };
  const kinds = ["keep", "card", "question"];
  for (const [i, k] of kinds.entries()) await ore("highlight", made.id, "--exact", lines[i]!, "--intent", k);
  const one = () => page.locator(".reader-tools .collected-chip.all").count().then((n) => n > 0);
  try {
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.locator(".list .row .title").filter({ hasText: title }).first().click();
    await page.locator(".reader-tools .collected-chip.question").waitFor();
    // The narrowest window where a chip per type still fits, three types in.
    let width = 1280;
    for (; width > 720; width -= 8) {
      await page.setViewportSize({ width: width - 8, height: 700 });
      // Read once the page has that width and has drawn it: after a fixed 80 ms, a busy machine read the width before
      // and stopped one step too narrow (F2396).
      await page.evaluate((w) => new Promise<void>((done) => {
        const drawn = () => requestAnimationFrame(() => (innerWidth === w ? requestAnimationFrame(() => done()) : drawn()));
        drawn();
      }), width - 8);
      if (await one()) break;
    }
    // A busy machine draws the one chip a step or two late, at a width where three never fit: so out again until they do.
    for (let back = false; !back && width <= 1280; width += back ? 0 : 8) {
      await page.setViewportSize({ width, height: 700 });
      back = await until("three chips at that width", async () => !(await one()), 1000).then(() => true, () => false);
    }
    if (await one()) throw new Error("three chips never came back as the window widened");
    await ore("highlight", made.id, "--exact", lines[3]!, "--intent", "apply");
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.locator(".list .row .title").filter({ hasText: title }).first().click();
    await until("four types don't fit: one chip", one);
    await page.locator(".reader-tools .collected-chip.all").click();
    // F1546: he can narrow and clear the list here, without resizing or changing a mark.
    const filter = page.getByRole("button", { name: "Filter by type" });
    await filter.press("Enter");
    const keys = page.getByRole("menuitem", { name: "Key points" });
    await keys.waitFor();
    if ((await page.getByRole("menuitem").count()) !== 4) throw new Error("the compact filter lost a type");
    await page.keyboard.press("Escape");
    await until("Escape returns to Filter", () => filter.evaluate((el) => el === document.activeElement));
    await filter.click();
    // The next frame comes before the filtered list is drawn, as on a slow runner: the row that takes focus is
    // still the filtered one (F2234).
    await page.evaluate(() => {
      const w = window as unknown as { __raf?: typeof requestAnimationFrame };
      w.__raf = window.requestAnimationFrame;
      window.requestAnimationFrame = (cb) => (queueMicrotask(() => cb(performance.now())), 0);
    });
    await keys.click();
    const clear = page.locator(".cp-tools").getByRole("button", { name: "Clear" });
    await clear.waitFor();
    await page.evaluate(() => void (window.requestAnimationFrame = (window as unknown as { __raf: typeof requestAnimationFrame }).__raf));
    const rows = page.locator(".cp-section .cp-row, .cp-section .qp-row");
    if ((await rows.count()) !== 1 || !(await rows.first().innerText()).includes(lines[1]!)) throw new Error("the compact filter didn't isolate the key point");
    await until("the matching row takes focus", () => rows.first().evaluate((el) => el === document.activeElement));
    await clear.click();
    await until("Clear brings all four types back at the same width", async () => (await one()) && (await rows.count()) === 4);
    await page.locator(".cp-line:has(.cp-symbol.apply)").filter({ hasText: "Quiz yourself before rereading" }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Type" }).hover();
    await page.getByRole("menuitemcheckbox", { name: "Highlight" }).dispatchEvent("click");
    await until("three types fit again: a chip per type", async () => !(await one()) && (await page.locator(".reader-tools .collected-chip.keep").count()) === 1);
    if (await filter.count()) throw new Error("the compact filter stayed beside the individual counts");
  } finally {
    await ore("archive", made.id);
  }
});

journey("byline: a suggested skill stands where the faint Skill would, and editing the author moves nothing after it (F507, F508)", async (page) => {
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--json"], stdin: "# Values guide\n\nWhat you give up says what you value." }) }).then((r) => r.json())) as { id: string };
  await ore("suggested-skill", made.id, "undo", JSON.stringify({ suggestion: { name: "Personal Development" } }));
  try {
    await page.reload();
    await openSource(page, "Values guide");
    const head = page.locator(".doc-head");
    const chip = head.locator(".chip.suggested");
    await chip.waitFor();
    // One thing in the skill's place: the suggestion, not a blank "Skill" beside it.
    if (await head.locator(".chips-blank").count()) throw new Error("the faint Skill shows beside a suggested skill");
    await head.locator(".by-add").click();
    await page.getByLabel("Author").fill("Mark Manson");
    await page.keyboard.press("Enter");
    const by = head.locator("button.by");
    await by.waitFor();
    const at = async () => ({ chip: (await chip.boundingBox())!.x, row: (await head.locator(".chips").boundingBox())!.height });
    const rest = await at();
    await by.click();
    await page.getByLabel("Author").waitFor();
    const editing = await at();
    if (Math.abs(editing.chip - rest.chip) > 1 || editing.row !== rest.row) throw new Error(`editing the author moved what follows it: ${JSON.stringify(rest)} → ${JSON.stringify(editing)}`);
    // The field grows with the name as he types.
    await page.getByLabel("Author").fill("Mark Manson and a second author");
    if ((await at()).chip - rest.chip < 40) throw new Error("the author field did not grow with a longer name");
    await page.keyboard.press("Escape");
    // Filed under a skill of that name another way (its course's, a drag), it is suggested no more (month rehearsal, maker M1).
    const named = (await ore("skills", "add", "personal development")) as { id: string };
    try {
      await ore("edit", made.id, "--skills", named.id);
      await page.reload();
      await openSource(page, "Values guide");
      await head.locator(".chip:not(.suggested)", { hasText: "personal development" }).waitFor();
      if (await chip.count()) throw new Error("the skill it is filed under is suggested beside it");
    } finally {
      await ore("edit", made.id, "--skills", "");
      await ore("skills", "rm", named.id);
    }
    await page.reload();
    await openSource(page, "Values guide");
    // Dismissed, the blank Skill is back, so a skill can still be picked.
    await chip.getByRole("button", { name: "Dismiss suggested skill Personal Development" }).click();
    await head.locator(".chips-blank").waitFor();
  } finally {
    await ore("archive", made.id);
  }
});

journey("reader: ⌘Z of a rename made before leaving and coming back shows the old title", async (page) => {
  await openSource(page, AGENTS);
  const title = () => page.locator(".doc-head h1").innerText();
  await page.locator(".doc-head h1").click();
  await page.getByLabel("Title").fill("Agents, for now");
  await page.keyboard.press("Enter");
  await until("renamed", async () => (await title()) === "Agents, for now");
  await openSource(page, "Agents, for now");
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Meta+z");
  await until("the reader shows the old title", async () => (await title()) === AGENTS);
});

journey("source rename: a save that fails keeps the title he typed, in the field, to try again", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const row = page.locator(".row", { hasText: AGENTS }).first();
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  const field = page.locator(".row-rename");
  await field.fill("Agents, carefully retitled");
  await failNext(page, "edit", "The library is read-only.");
  await field.press("Enter");
  await page.locator(".toast[role=alert]").filter({ hasText: "The library is read-only." }).waitFor();
  await failNext(page, "edit", null);
  await until("the field is back with his words", async () => (await field.count()) === 1 && (await field.inputValue()) === "Agents, carefully retitled");
  await page.keyboard.press("Escape");
});

journey("source rename: pending Undo takes back the rename, not the source added before it (F190)", async (page) => {
  const title = `Source to rename ${Date.now()}`;
  await page.reload();
  await page.locator(".side-item").first().waitFor(); // ⌘N before the app is up after a reload goes nowhere (F499, F827)
  await page.keyboard.press("Meta+n");
  await page.getByRole("textbox", { name: "Link, file path or text" }).fill(`# ${title}\n\nThis source must survive undoing its own rename.`);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
  await until("the import has settled", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
  const source = (await ore("ls") as { id: string; title: string }[]).find((i) => i.title === title)!;
  try {
    await page.locator(".doc-head h1.renamable").click();
    await page.locator(".doc-head .title-edit").fill(`${title} renamed`);
    await hold(page, "edit");
    await page.keyboard.press("Enter");
    await until("the rename is held", () => isHeld(page, "edit"));
    await page.keyboard.press("Meta+z");
    await release(page, "edit");
    await until("the rename and Undo have settled", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
    const archived = await ore("ls", "--archived") as { id: string }[];
    if (archived.some((i) => i.id === source.id)) throw new Error("Undo archived the source added before the pending rename");
    await until("Undo puts the old title back", async () => (await ore("show", source.id) as { title: string }).title === title);
    await page.keyboard.press("Meta+Shift+z");
    await until("Redo renames it again", async () => (await ore("show", source.id) as { title: string }).title === `${title} renamed`);
  } finally {
    await release(page, "edit");
    await ore("archive", source.id);
  }
});

journey("source rename: ⌘Z leaves a title set outside since, and says so (F175)", async (page) => {
  const title = `Source renamed twice ${Date.now()}`;
  await page.reload();
  await page.locator(".side-item").first().waitFor(); // ⌘N before the app is up after a reload goes nowhere (F499)
  await page.keyboard.press("Meta+n");
  await page.getByRole("textbox", { name: "Link, file path or text" }).fill(`# ${title}\n\nRenamed in the app, then outside it.`);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
  await until("the import has settled", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
  const source = (await ore("ls") as { id: string; title: string }[]).find((i) => i.title === title)!;
  const now = async () => (await ore("show", source.id) as { title: string }).title;
  try {
    await page.locator(".doc-head h1.renamable").click();
    await page.locator(".doc-head .title-edit").fill(`${title} in the app`);
    await page.keyboard.press("Enter");
    await until("the rename saved", async () => (await now()) === `${title} in the app`);
    await ore("edit", source.id, "--title", `${title} outside`);
    await page.locator(".doc-body, .doc").first().click();
    await page.keyboard.press("Meta+z");
    await page.locator(".toast").filter({ hasText: "renamed since" }).waitFor();
    if ((await now()) !== `${title} outside`) throw new Error(`Undo wrote over the outside title: ${await now()}`);
  } finally {
    await ore("archive", source.id);
  }
});

journey("side panel tabs: a click glides the pill to the new tab, a key moves it at once (D306)", async (page) => {
  await page.evaluate(() => localStorage.setItem("ore.notewidth", "280"));
  await openSource(page, AGENTS);
  const tabs = page.locator(".side-tabs");
  await tabs.waitFor();
  await page.getByRole("tab", { name: "Source note" }).click();
  await until("no ghost left from opening", async () => (await page.locator(".seg-ghost").count()) === 0);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.05 });
  try {
    await page.getByRole("tab", { name: "Collected" }).click();
    await until("a click glides a pill between the tabs", async () => (await page.locator(".side-tabs .seg-ghost").count()) === 1);
    if ((await tabs.locator(".card-icon:visible").count()) !== 2) throw new Error("the sliding pill hid both tabs' icons");
  } finally {
    await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 });
  }
  await until("the glide ends and leaves nothing", async () => (await page.locator(".seg-ghost").count()) === 0);
  await page.locator(".doc").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("n");
  await until("N moved the tab", async () => (await page.getByRole("tab", { name: "Source note" }).getAttribute("aria-selected")) === "true");
  if (await page.locator(".seg-ghost").count()) throw new Error("a key glided the pill: keys land at once");
}, "chromium"); // Chromium: the frame times are read over its DevTools session

journey("side panel tabs: after a click on a tab, Tab still lands on a tab with its ring, and an arrow opens the tab it moves to, the keys staying on the strip (F1574, F1578)", async (page) => {
  await openSource(page, AGENTS);
  await page.locator(".side-tabs").waitFor();
  await page.getByRole("tab", { name: "Source note" }).click();
  await page.getByRole("tab", { name: "Collected" }).click();
  const held = () => page.evaluate(() => `${document.activeElement?.getAttribute("role")}: ${document.activeElement?.textContent}`);
  // Tab from the text reaches the strip, which hands the focus to its open tab: the strip itself never keeps it.
  await page.evaluate(() => {
    const stops = [...document.querySelectorAll<HTMLElement>("button, a[href], input, [tabindex]")].filter((e) => e.tabIndex >= 0 && e.getClientRects().length && !e.closest("[inert]"));
    stops[stops.indexOf(document.querySelector<HTMLElement>(".side-tabs")!) - 1]!.focus();
  });
  await page.keyboard.press("Tab");
  await until(`the strip hands focus to the Collected tab (focus is on ${await held()})`, async () => (await held()) === "tab: Collected");
  // From the first control under the strip, ⇧Tab goes back to that tab.
  await page.locator(".mynotes-head button:not([role=tab])").first().focus();
  await page.keyboard.press("Shift+Tab");
  await until(`⇧Tab lands on the Collected tab (focus is on ${await held()})`, async () => (await held()) === "tab: Collected");
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).boxShadow);
  if (!/inset/.test(ring)) throw new Error(`the tab holding focus draws no ring: box-shadow ${ring}`);
  const open = async (name: string) => (await page.getByRole("tab", { name }).getAttribute("aria-selected")) === "true";
  await page.keyboard.press("ArrowLeft");
  await until(`← moves to the Source note tab (focus is on ${await held()})`, async () => (await held()) === "tab: Source note");
  await until("← opened Source note without Enter", () => open("Source note"));
  await page.locator(".side-note .ProseMirror, .mynotes-text").first().waitFor();
  await page.waitForTimeout(300);
  if ((await held()) !== "tab: Source note") throw new Error(`the note opening took the keys off the strip: focus is on ${await held()}`);
  await page.keyboard.press("ArrowRight");
  await until("→ opened Collected, the keys still on the strip", async () => (await open("Collected")) && (await held()) === "tab: Collected");
  await page.keyboard.press("n");
  await until("N from Collected puts the caret in the source note", () => page.evaluate(() =>
    !!document.activeElement?.closest(".note-editor [contenteditable=true]")));
});
