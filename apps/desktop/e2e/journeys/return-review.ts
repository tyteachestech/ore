import { journey, reveal, oreCalls, until, tap, phoneTab, phoneWith, PHONE_LIB } from "../harness";

journey("return: Home and What to review hide the backlog until the session ends", async (page) => {
  const log = oreCalls(page);
  await page.route(/\/ore$/, async (route) => {
    const args = (JSON.parse(route.request().postData() ?? "{}") as { args?: string[] }).args ?? [];
    if (args[0] !== "today" && !(args[0] === "session" && args[1] === "end")) return route.fallback();
    const response = await route.fetch();
    const json = await response.json();
    await route.fulfill({ response, json: args[0] === "today" ? { ...json, returning: true } : { ...json, return_recall: { recalled: 38, answered: 44 } } });
  });
  try {
    await page.reload();
    const start = page.getByRole("button", { name: "Start review", exact: true }).first();
    await start.hover();
    if (/\d+ due|\d+ min in all/.test(await page.locator("body").innerText())) throw new Error("Home exposed the backlog");
    await page.keyboard.press("Meta+KeyR");
    const picker = page.getByRole("dialog", { name: "What to review" });
    await picker.waitFor();
    if (/\d+ exercises? ready/.test(await picker.textContent() ?? "")) throw new Error("VoiceOver exposed the backlog");
    await picker.getByRole("button", { name: "Start review" }).click();
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("one answer saved", async () => log.rated.length === 1);
    await page.getByRole("button", { name: "Leave review" }).click();
    await page.getByText("Still there: 38 of 44", { exact: true }).waitFor();
  } finally {
    await page.unroute(/\/ore$/);
    await log.undoAll();
  }
});

journey("phone: a fortnight return hides the picker count and ends with remembered answers", async (page) => {
  await page.clock.setFixedTime(new Date(Date.now() + 20 * 864e5));
  await page.reload();
  await tap(page, page.getByRole("button", { name: "Choose skills", exact: true }).first());
  const picker = page.getByRole("dialog", { name: "What to review" });
  await picker.waitFor();
  if (/\d+ exercises? ready/.test(await picker.textContent() ?? "")) throw new Error("VoiceOver exposed the backlog");
  await tap(page, picker.getByRole("button", { name: "Start review" }));
  await tap(page, page.getByRole("button", { name: "No idea", exact: true }));
  await tap(page, page.getByRole("button", { name: "Again", exact: true }));
  await page.getByRole("button", { name: "No idea", exact: true }).waitFor();
  await tap(page, page.getByRole("button", { name: "Leave review" }));
  await page.getByText("Remembered 0 of 1", { exact: true }).waitFor();
}, "phone");

journey("phone: a skill compares his first and latest explanations after six months", async (page) => {
  const { addSnippet } = await import("../../../../packages/core/src/ingest/index");
  const { writeNewCard } = await import("../../../../packages/core/src/cards");
  const { recordReview } = await import("../../../../packages/core/src/study");
  await phoneWith(page, async () => {
    const lib = { root: PHONE_LIB };
    const { item } = await addSnippet(lib, { text: "Learning through retrieval." });
    const c = writeNewCard(lib, { item: item.meta.id, kind: "prompt", content_type: "concept", skills: ["learning"], topics: [], question: "How has your explanation changed?", answer: "Retrieval strengthens memory", rubric: [] });
    await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, answer: "My first explanation", now: new Date(Date.now() - 200 * 864e5) });
    await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, answer: "My latest explanation", now: new Date() });
    return item.dir;
  }, async () => {
    await phoneTab(page, "Skills");
    await tap(page, page.locator(".phone-skills button").filter({ hasText: /^Learning/ }));
    await tap(page, page.getByRole("button", { name: "Then and now", exact: true }));
    await page.getByText("My first explanation", { exact: true }).waitFor();
    await page.getByText("My latest explanation", { exact: true }).waitFor();
  });
}, "phone");

journey("skill: Then and now unfolds both own explanations beside the note", async (page) => {
  await page.route(/\/ore$/, async (route) => {
    const args = (JSON.parse(route.request().postData() ?? "{}") as { args?: string[] }).args ?? [];
    if (args[0] !== "stats") return route.fallback();
    const response = await route.fetch();
    const rows = await response.json();
    if (!Array.isArray(rows)) return route.fulfill({ response, json: rows });
    await route.fulfill({ response, json: rows.map((row) => ({ ...row, then_now: { card: "comparison", question: "How does retrieval help?", then_ts: new Date(Date.now() - 200 * 864e5).toISOString(), then: "My first explanation", now: "My latest explanation" } })) });
  });
  try {
    await page.getByRole("button", { name: /^Learning/ }).first().click();
    const compare = page.getByRole("button", { name: "Then and now", exact: true });
    await compare.focus();
    await page.keyboard.press("Enter");
    await page.getByText("My first explanation", { exact: true }).waitFor();
    await page.getByText("My latest explanation", { exact: true }).waitFor();
    await page.keyboard.press("Enter");
    await page.getByText("My first explanation", { exact: true }).waitFor({ state: "hidden" });
  } finally {
    await page.unroute(/\/ore$/);
  }
});
