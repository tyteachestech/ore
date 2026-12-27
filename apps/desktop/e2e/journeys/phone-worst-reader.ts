// The iPhone's reader on the `worst` library: a paper with fifteen authors and a title of five lines (see worst-reader).
import { journey, phoneSource, tap } from "../harness";
import { dateBesideNames, down, PAPER, renameFrom } from "../worst";

journey("worst case, phone: Rename and Edit author from down a source show their field and go back, and the date stays beside the names", async (page) => {
  await phoneSource(page, PAPER);
  await dateBesideNames(page);
  await down(page, 1800);
  const action = (name: RegExp) => async () => {
    await tap(page, page.getByRole("button", { name: "Source actions" }));
    await tap(page, page.locator(".action-sheet button").filter({ hasText: name }));
  };
  await renameFrom(page, action(/^Rename/), ".title-edit", "Escape");
  await renameFrom(page, action(/^Edit author/), ".author-edit", "Enter");
}, "phone");
