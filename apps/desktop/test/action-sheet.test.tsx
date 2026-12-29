import { expect, test } from "bun:test";
import { act } from "react";
import { withRoot } from "./fixtures/root";
import { ActionSheet } from "../src/Menu";

test("an action picked in the iPhone's sheet has run by the end of the tap, with the sheet gone and focus back (F2433)", () => withRoot(async (_w, at, root) => {
  const ran: { sheet: number; focus: string | null | undefined }[] = [];
  const run = () => void ran.push({ sheet: document.querySelectorAll("[role=dialog]").length, focus: document.activeElement?.getAttribute("aria-label") });
  await act(async () => root.render(<ActionSheet label="More actions" className="more" actions={[{ id: "focus", label: "Focus", run }]} />));
  const trigger = at.querySelector("button")!;
  await act(async () => trigger.click());
  const row = [...document.querySelectorAll<HTMLButtonElement>("[role=dialog] button")].find((b) => b.textContent?.includes("Focus"))!;
  // Not awaited: a key pressed next finds the action done, and a field it opens may raise the iPhone's keyboard.
  void act(() => row.click());
  expect(ran).toEqual([{ sheet: 0, focus: "More actions" }]);
}));
