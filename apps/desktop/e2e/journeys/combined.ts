import { journey, ore, TESTING, until, skillTab, tryRow } from "../harness";

journey("one passage: removing its question and then its try preserves the other marks, with Undo", async (page) => {
  const src = ((await ore("ls", "--skill", "learning")) as { id: string; title: string }[]).find((i) => i.title === TESTING)!;
  const { id } = await ore("highlight", src.id, "--exact", "Each successful retrieval changes the memory itself", "--intent", "card") as { id: string };
  const ask = "How does testing change recall?";
  const plan = "Try a closed-book outline";
  await ore("annotate", id, "--marks=card,question,apply", "--field=question", "--note", ask);
  await ore("annotate", id, "--field=apply", "--note", plan);
  const has = async (cmd: string) => ((await ore(cmd)) as { id: string }[]).some((x) => x.id === id);
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await skillTab(page, "Questions");
  const question = page.locator(".desk-row[data-kind=question]", { hasText: ask });
  await question.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete question" }).click();
  await until("the question is gone", async () => !(await has("questions")));
  if (!(await has("tries"))) throw new Error("Deleting the question deleted its try");
  await page.keyboard.press("Meta+z");
  await question.waitFor();
  await until("the question is back", () => has("questions"));
  await skillTab(page, "Tries");
  const row = tryRow(page, plan);
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await until("the try is gone", async () => !(await has("tries")));
  if (!(await has("questions"))) throw new Error("Removing the try deleted its question");
  await page.keyboard.press("Meta+z");
  // The file, not the row: on a slow machine the row has not left yet, and its undo is still to be written.
  await until("Undo restores the three marks", async () => {
    const { annotations } = await ore("show", src.id, "--annotations") as { annotations: { id: string; marks: string[] }[] };
    return annotations.find((a) => a.id === id)?.marks.join() === "card,question,apply";
  });
  await row.waitFor();
});
