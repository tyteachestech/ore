import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createStore } from "../src/store";
import { touches } from "../../../packages/cli/src/answers";

// The sidebar's skills (App.tsx `reloadSkills`): its own code, with `ore skills` held and the window's store given.
type S = { id: string; goal?: string };
function sidebar(store = createStore()) {
  const source = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const start = source.indexOf("  // Which reads of the skills land");
  const end = source.indexOf("  /** Loads the sources and the skills, at launch", start);
  if (start < 0 || end < 0) throw new Error("reloadSkills not found");
  const code = new Bun.Transpiler({ loader: "tsx" }).transformSync(source.slice(start, end));
  let shown: S[] | null = null;
  const replies: ((s: S[]) => void)[] = [];
  const cleanups: (() => void)[] = [];
  const deps = {
    useRef: <T>(current: T) => ({ current }),
    useCallback: <T>(fn: T) => fn,
    useEffect(fn: () => void | (() => void)) { const c = fn(); if (c) cleanups.push(c); },
    store,
    loadSkills: () => new Promise<S[]>((r) => replies.push(r)),
    setSkills: (s: S[]) => void (shown = s), setSkillsLoading: () => {}, save: () => {}, LAST_SKILLS: "x", setSkill: () => {},
    notify: () => {}, errorText: (e: Error) => e.message,
  };
  const reload: () => void = new Function(...Object.keys(deps), code + "; return reloadSkills;")(...Object.values(deps));
  return { reload, asked: () => replies.length, reply: async (n: number, s: S[]) => { replies[n]!(s); await new Promise((r) => setTimeout(r)); }, shown: () => shown };
}

test("a sidebar skills read crossed by a skill's goal saved on its page never lands, and the sidebar reads again once it saved", async () => {
  const store = createStore();
  const h = sidebar(store);
  h.reload();
  let done!: () => void;
  void store.writing(touches(["skills", "set", "s1", "--goal=Explain spacing"]), new Promise<void>((r) => (done = r)));
  await h.reply(0, [{ id: "s1" }]);
  expect(h.shown()).toBeNull();
  done();
  await new Promise((r) => setTimeout(r));
  expect(h.asked()).toBe(2);
  await h.reply(1, [{ id: "s1", goal: "Explain spacing" }]);
  expect(h.shown()).toEqual([{ id: "s1", goal: "Explain spacing" }]);
});

test("every skill write counts under `skills`; reading them counts nothing", () => {
  for (const args of [["skills", "add", "--name=Go"], ["skills", "set", "s1", "--color=red"], ["skills", "arrange", "[]"], ["skills", "rm", "s1"], ["skills", "restore", "s1"], ["skills", "archive", "s1"], ["suggested-skill", "src1", "accept"], ["suggested-skill", "src1", "undo"]]) expect(touches(args)).toContain("skills");
  expect(touches(["skills"])).toEqual([]);
});
