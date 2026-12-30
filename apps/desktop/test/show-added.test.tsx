import { expect, test } from "bun:test";
import { act } from "react";
import { withRoot } from "./fixtures/root";
import { quiet } from "./fixtures/stub";
import { HintProvider } from "../src/Hint";

for (const mounted of [false, true]) test(`Show an addition opens Reading over the ${mounted ? "mounted" : "remembered"} Note once`, () => withRoot(async (w, slot, root) => {
  const { SkillPage } = await import("../src/SkillPage");
  const { openOnNote } = await import("../src/skill/SkillDesk");
  const id = mounted ? "mounted" : "remembered";
  const noop = () => {};
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async () => new Promise(() => {}) } });
  const show = (reveal?: string) => {
    const sources = { status: "toread", archived: false, go: noop, details: null, reveal };
    return act(async () => root.render(<HintProvider><SkillPage skill={{ id, name: id, priority: "P1" }}
      sources={sources} search={{ value: "", set: noop, keys: noop }} targets={[]} blocked={false}
      onOpen={noop} onQuestion={noop} onReview={noop} onOpenSource={noop} onAdded={noop} onAddSource={noop}
      onSkillChanged={noop} importance={[]} onBringBack={noop} notify={quiet} onFound={noop} sub={null} onSub={noop}>
      <div className="list" tabIndex={0}>The new source</div>
    </SkillPage></HintProvider>));
  };
  const view = () => slot.querySelector(".skill-page")!.getAttribute("data-view");
  openOnNote(id);
  if (mounted) {
    await show();
    expect(view()).toBe("note");
  }
  await show("added");
  expect(view()).toBe("read");
  await show();
  expect(view()).toBe("read");
  await act(async () => slot.querySelector<HTMLButtonElement>(".desk-home")!.click());
  expect(view()).toBe("home");
}));
