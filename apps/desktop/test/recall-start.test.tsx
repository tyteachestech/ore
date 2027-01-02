import { expect, test } from "bun:test";
import { act } from "react";
import type { Skill } from "../src/ore";
import { withRoot } from "./fixtures/root";
import { quiet } from "./fixtures/stub";

for (const move of ["Questions", "another recall", "leave"]) {
  test(`Ten minutes waiting for history cannot take over after choosing ${move}`, () => withRoot(async (w, slot, root) => {
    const { useSkillRecall } = await import("../src/skill/recall-run");
    const history = Promise.withResolvers<never[]>();
    Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) =>
      args[0] === "recall-part" ? history.promise : {} } });
    let recall!: ReturnType<typeof useSkillRecall>;
    let starts = 0;
    function Page({ place }: { place: string }) {
      recall = useSkillRecall({
        skill: { id: move, name: "Teaching" } as Skill, place,
        notes: { text: "Note" } as never, tries: { ts: [] } as never,
        parts: [{ heading: "Retrieval", depth: 2, lines: ["A quiz"] }],
        blocked: false, notify: quiet, host: { current: slot }, toPart() {}, tenButton: () => null,
        onOpenSource() {}, onPassage() {}, onRehearse() {}, onStart() { starts++; },
      });
      return null;
    }
    await act(async () => root.render(<Page place="overview" />));
    await act(async () => recall.onTen!());
    expect(starts).toBe(0);
    await act(async () => {
      if (move === "another recall") recall.start(0);
      else root.render(move === "leave" ? null : <Page place={move} />);
    });
    await act(async () => history.resolve([]));
    expect(starts).toBe(move === "another recall" ? 1 : 0);
    expect(recall.ten).toBe(false);
  }));
}
