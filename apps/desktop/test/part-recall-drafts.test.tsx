import { TooltipProvider } from "@radix-ui/react-tooltip";
import { expect, test } from "bun:test";
import { act } from "react";
import { dropHeld, PartRecall } from "../src/PartRecall";
import type { Skill } from "../src/ore";
import { withRoot } from "./fixtures/root";

for (const outcome of ["saved", "failed", "retyped"] as const) {
  test(`closing Recall while comparing clears only the submitted draft on success (${outcome})`, () => withRoot(async (w, slot, root) => {
    const reply = Promise.withResolvers<unknown>();
    const skill = { id: outcome, name: "Teaching" } as Skill;
    const text = "  Practice retrieval. ";
    let submitted = false;
    Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
      if (args[0] !== "recall-part") return;
      submitted = true;
      return reply.promise;
    } } });
    const show = () => act(async () => root.render(<TooltipProvider><PartRecall
      skill={skill} at={0} part="Retrieval" lines={["Try a quiz."]} blocked={false}
      add={async () => false} onRun={() => {}} onOpenAt={() => {}} onNext={() => {}} onRecap={() => {}} onClose={() => {}}
    /></TooltipProvider>));
    const leave = () => act(async () => {
      root.render(null);
      dropHeld(`${skill.id} `);
    });
    const field = () => slot.querySelector("textarea")!;
    const type = (value: string) => act(async () => {
      field().focus();
      Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field(), value);
      field().dispatchEvent(new Event("input", { bubbles: true }));
      field().dispatchEvent(new w.KeyboardEvent("keyup", { bubbles: true }) as unknown as Event);
    });
    await show();
    await type(text);
    await act(async () => slot.querySelector<HTMLButtonElement>(".pill-btn")!.click());
    expect(submitted).toBe(true);
    await leave();
    if (outcome === "retyped") {
      await show();
      await type("Again");
      await type(text);
      await leave();
    }
    await act(async () => outcome === "failed" ? reply.reject("Offline") : reply.resolve({ text: text.trim(), left_out: [] }));
    await show();
    expect(field().value).toBe(outcome === "saved" ? "" : text);
  }));
}
