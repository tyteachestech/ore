import { expect, test } from "bun:test";
import { act, StrictMode } from "react";
import { withRoot } from "./fixtures/root";
import { quiet } from "./fixtures/stub";

for (const refresh of [false, true]) test(`a late Feed ${refresh ? "refresh" : "opening"} cannot start polling after close, but a new visit can`, () =>
  withRoot(async (w, _, root) => {
    const { Feed, useFirstFollow } = await import("../src/Feed");
    const { HintProvider } = await import("../src/Hint");
    const checkOut = { current: null as (() => void) | null };
    function Visit() {
      const follow = useFirstFollow(async () => null, quiet, true);
      return <StrictMode><HintProvider><Feed skills={[]} tick={0} blocked={false} reading="post" follow={follow}
        onOpen={() => {}} onFollow={() => {}} onCreateSkill={async () => undefined} notify={quiet} checkOut={checkOut} /></HintProvider></StrictMode>;
    }
    const calls: string[] = [];
    const held = Promise.withResolvers<void>();
    let teaching = false;
    Object.assign(w, { __TAURI_INTERNALS__: {
      async invoke(_: string, { args }: { args: string[] }) {
        const key = args.join(" ");
        if (key === "feed --cached") return null;
        calls.push(key);
        if (key === (refresh ? "feed --refresh" : "feed")) await held.promise;
        return { posts: [], feeds: [], teaching };
      },
    } });
    let next = 0;
    const timers = new Map<number, () => Promise<void>>();
    const clear = globalThis.clearInterval;
    Object.assign(w, { setInterval(fn: () => Promise<void>, ms: number) {
      expect(ms).toBe(10_000);
      timers.set(++next, fn);
      return next;
    } });
    Object.assign(globalThis, { clearInterval: (id: number) => { if (!timers.delete(id)) clear(id); } });
    try {
      await act(async () => root.render(<Visit />));
      if (refresh) await act(async () => checkOut.current!());
      expect(calls.at(-1)).toBe(refresh ? "feed --refresh" : "feed");
      await act(async () => root.render(null));
      teaching = true;
      await act(async () => held.resolve());
      expect(timers.size).toBe(0);

      await act(async () => root.render(<Visit />));
      expect(timers.size).toBe(1);
      const before = calls.length;
      for (let i = 0; i < 13 && timers.size; i++) {
        if (!refresh && i === 2) teaching = false;
        await act(async () => { for (const tick of timers.values()) await tick(); });
      }
      expect(calls.length - before).toBe(refresh ? 12 : 3);
      expect(timers.size).toBe(0);
    } finally {
      globalThis.clearInterval = clear;
    }
  }));
