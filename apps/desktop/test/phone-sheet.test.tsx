import { expect, test } from "bun:test";
import { act, StrictMode } from "react";
import { withRoot } from "./fixtures/root";

for (const ask of [true, false]) {
  test(`phone sheet ${ask ? "keeps the new question focused" : "takes focus without an autofocus field"} and returns focus to its opener`, () => withRoot(async (_, slot, root) => {
    const { PhoneSheet } = await import("../src/phone/PhoneSheet");
    const page = document.body.appendChild(document.createElement("div"));
    page.id = "root";
    const opener = page.appendChild(document.createElement("button"));
    opener.focus();
    await act(async () => root.render(
      <StrictMode><PhoneSheet label="Questions" large={false} onLarge={() => {}} onClose={() => {}}>
        {ask && <input autoFocus aria-label="New question" />}
      </PhoneSheet></StrictMode>,
    ));
    expect(page.inert).toBe(true);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(ask ? "New question" : "Questions");
    await act(async () => root.render(null));
    expect(page.inert).toBe(false);
    expect(document.activeElement === opener).toBe(true);
    expect(slot.children).toHaveLength(0);
    await Bun.sleep(5); // Radix dispatches its unmount event in the next task.
  }));
}
