import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { endVoice } from "../src/end-says";
import type { SessionEnd } from "../src/ore";
import { inOrder, layer, newSession, rated, setPlayer, setSounds, setVoice, sfx, SFX, take, VOICE } from "../src/sfx";

// Review's sounds (D277, then D336): which moment plays what, read off the player in place of the speakers.
let heard: [string, number][] = [];
beforeEach(() => {
  heard = [];
  setSounds(true);
  setVoice(true);
  newSession();
  setPlayer((id, o) => heard.push([id, Math.round(Math.log2(o.rate) * 12)]));
});
afterEach(() => setPlayer(null));

describe("review sounds", () => {
  test("Again is the miss; Hard, Good and Easy are the recall", () => {
    for (const r of [1, 2, 3, 4]) (newSession(), rated(r));
    expect(heard.map((h) => h[0])).toEqual(["missed", "right", "right", "right"]);
  });

  test("recalls in a row climb a semitone each, up to four; Hard holds the note and a miss starts over", () => {
    for (const r of [3, 4, 3, 2, 3, 3, 3, 1, 3]) rated(r);
    expect(heard).toEqual([["right", 0], ["right", 1], ["right", 2], ["right", 3], ["right", 3], ["right", 4], ["right", 4], ["missed", 0], ["right", 0]]);
  });

  test("a new session starts the climb again", () => {
    rated(3);
    rated(3);
    newSession();
    rated(3);
    expect(heard.at(-1)).toEqual(["right", 0]);
  });

  test("turned off in Settings, nothing plays, and the climb still starts over on a miss", () => {
    setSounds(false);
    setVoice(false);
    for (const id of SFX) sfx(id);
    rated(3);
    rated(1);
    expect(heard).toEqual([]);
    setSounds(true);
    rated(3);
    expect(heard).toEqual([["right", 0]]);
  });

  test("a review's own sounds are these; undo, Later and an edit stay silent", () => {
    expect([...SFX]).toEqual(["tap", "right", "missed", "goal", "cart", "pop", "done"]);
    // Every call in Review and its session (review-session.ts, which plays a saved rating's and the goal's), by the sound it plays.
    const review = ["Review.tsx", "review-session.ts"].map((f) => readFileSync(join(import.meta.dir, "../src", f), "utf8")).join("\n");
    expect([...review.matchAll(/\b(?:sfx|once)\("(\w+)"/g)].map((m) => m[1]).sort()).toEqual(["cart", "done", "goal", "pop", "tap", "tap"]);
    expect(review.match(/\brated\(/g)?.length).toBe(1);
  });

  // D336: Tyler, 2026-11-20, "layered sound effects can be much better, so definitely should not limit that".
  test("a layer plays over what is sounding, higher by its semitones, and the sound effects' switch silences it", () => {
    const got: unknown[] = [];
    setPlayer((id, o) => got.push([id, Math.round(Math.log2(o.rate) * 12), o.level, o.over]));
    sfx("right");
    layer("right", { up: 4, level: 0.5 });
    expect(got).toEqual([["right", 0, 1, false], ["right", 4, 0.5, true]]);
    setSounds(false);
    layer("tap");
    expect(got.length).toBe(2);
  });

  // D330
  test("the mole's switch silences his voice and his pop and nothing else; the sound effects' switch leaves him be", () => {
    setVoice(false);
    for (const id of [...SFX, ...VOICE]) sfx(id);
    expect(heard.map((h) => h[0])).toEqual(SFX.filter((id) => id !== "pop"));
    heard = [];
    setVoice(true);
    setSounds(false);
    for (const id of [...SFX, ...VOICE]) sfx(id);
    expect(heard.map((h) => h[0])).toEqual(["pop", ...VOICE]);
  });

  test("the mole speaks only at a session's end worth a word: a new level, a rare recall, the day's goal met", () => {
    const s = (o: Partial<SessionEnd> = {}) => ({ kept: 5, ...o }) as SessionEnd;
    const voice = (first: Parameters<typeof endVoice>[0], o: Partial<Parameters<typeof endVoice>[1]> = {}) => endVoice(first, { session: s(), closed: false, ...o });
    expect(voice({ text: "", rare: { kind: "level", skill: "x" } })).toBe("cheer");
    expect(voice({ text: "", rare: { kind: "then" } })).toBe("curious");
    expect(voice({ text: "", rare: { kind: "long" } })).toBe("surprised");
    expect(voice({ text: "", rare: { kind: "rescued" } })).toBe("proud");
    expect(voice({ text: "", verdict: true }, { closed: true })).toBe("happy");
    // Silent: an ordinary session, one that only cut gems, a session of misses (even one that met the goal), and
    // the long gap he nods at after falling off the cart.
    expect(voice({ text: "", verdict: true })).toBeNull();
    expect(voice({ text: "", verdict: true }, { session: s({ cut: ["x"] }) })).toBeNull();
    expect(voice({ text: "", verdict: true }, { session: s({ kept: 0 }), closed: true })).toBeNull();
    expect(voice({ text: "", rare: { kind: "long" } }, { napped: true })).toBeNull();
    // Unless the session met the goal: the long gap takes the verdict's place, not its cheer.
    expect(voice({ text: "", rare: { kind: "long" } }, { napped: true, closed: true })).toBe("happy");
    // One place in Review plays it, as he takes his pose; no other screen has his voice.
    const review = readFileSync(join(import.meta.dir, "../src/Review.tsx"), "utf8");
    expect(review.match(/\bendVoice\(/g)?.length).toBe(1);
    expect(review.match(/once\(aloud\b/g)?.length).toBe(1);
  });

  test("the build takes every sound from the Mac's folder, never from git", () => {
    const config = readFileSync(join(import.meta.dir, "../vite.config.ts"), "utf8");
    for (const id of [...SFX, ...VOICE]) expect(config).toContain(`"${id}"`);
    expect(readFileSync(join(import.meta.dir, "../../../.gitignore"), "utf8")).toContain("apps/desktop/public/sounds/");
  });

  // F304: fast ratings stacked up to four sounds, and the goal's chime rang over the rating's.
  test("one review sound at a time: a new one cuts the one still playing, and the goal's chime waits for it to end", () => {
    const cuts: [string, number][] = [];
    const cut = (name: string) => (at: number) => void cuts.push([name, at]);
    // The answer's tick (0.55 s), then a rating 0.08 s in: the tick stops where the rating starts.
    expect(take(100, 0.55, false, cut("tap"))).toBe(100);
    expect(take(100.08, 0.85, false, cut("right"))).toBe(100.08);
    expect(cuts).toEqual([["tap", 100.08]]);
    // The goal asked for half a second after the rating: it starts once the rating's shine has ended, cutting nothing.
    expect(take(100.58, 1, true, cut("goal"))).toBeCloseTo(100.93);
    expect(cuts).toEqual([["tap", 100.08]]);
    // A sound that has ended is not cut.
    take(200, 0.5, false, cut("tap"));
    take(201, 0.5, false, cut("missed"));
    expect(cuts).toEqual([["tap", 100.08]]);
  });

  test("rate again during the goal's wait: the rating cuts the sound still playing, never the chime waiting its turn", () => {
    const cuts: [string, number][] = [];
    const cut = (name: string) => (at: number) => void cuts.push([name, at]);
    take(300, 0.85, false, cut("right"));
    expect(take(300.5, 1, true, cut("goal"))).toBeCloseTo(300.85); // waits for the shine
    // The next answer's tick lands before the chime has started: the shine stops there, the chime still comes.
    take(300.6, 0.55, false, cut("tap"));
    expect(cuts).toEqual([["right", 300.6]]);
    // Once the chime is sounding, the next sound cuts it as any other.
    take(301, 0.85, false, cut("missed"));
    expect(cuts).toEqual([["right", 300.6], ["tap", 301], ["goal", 301]]);
  });

  test("a slow first file still takes its turn first: sounds are placed in the order they were asked for", async () => {
    const placed: string[] = [];
    let load!: (v: string) => void;
    const slow = new Promise<string>((r) => (load = r));
    const a = inOrder(slow, (v) => void placed.push(v));
    const b = inOrder(Promise.resolve("rating"), (v) => void placed.push(v));
    await Promise.resolve();
    expect(placed).toEqual([]);
    load("tick");
    await Promise.all([a, b]);
    expect(placed).toEqual(["tick", "rating"]);
    // One that fails to load never holds up the ones after it.
    await Promise.all([inOrder(Promise.reject(new Error("404")), () => void placed.push("lost")), inOrder(Promise.resolve("next"), (v) => void placed.push(v))]);
    expect(placed).toEqual(["tick", "rating", "next"]);
  });

  // F305: a rating whose save came back after the window was hidden still played.
  test("nothing plays while the page is hidden", () => {
    const g = globalThis as { document?: unknown };
    const was = g.document;
    g.document = { hidden: true };
    try {
      sfx("tap");
      rated(3);
      expect(heard).toEqual([]);
    } finally {
      g.document = was;
    }
    sfx("tap");
    expect(heard.map((h) => h[0])).toEqual(["tap"]);
  });
});

// F2146. Opening an output device can block the WebKit thread for half a second.
// Exercise the real warm-up and first play, supplying only the web APIs and one bundled sound.
test("Review prepares the first tick without opening the speakers", async () => {
  const calls: string[] = [];
  const g = globalThis as Record<string, unknown>;
  class Decoder {
    async decodeAudioData() {
      calls.push("decode");
      return { duration: 0.1 };
    }
  }
  let unavailable = true;
  class Speaker extends Decoder {
    state = "running";
    currentTime = 0;
    constructor() {
      super();
      calls.push("open");
      if (unavailable) throw new Error("No output device");
    }
    createBufferSource() {
      return { playbackRate: {}, connect: () => ({ connect() {} }), start: () => calls.push("play") };
    }
    createGain() { return { gain: {} }; }
  }
  const replacements = {
    __ORE_FX__: ["tap"], AudioContext: Speaker, OfflineAudioContext: Decoder,
    fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }),
  };
  const saved = Object.keys(replacements).map((key) => [key, Object.getOwnPropertyDescriptor(g, key)] as const);
  try {
    Object.assign(g, replacements);
    const sounds: typeof import("../src/sfx") = await import("../src/sfx?prepare" as string);
    sounds.setSounds(true);
    sounds.warm();
    await Bun.sleep(0);
    expect(calls).toEqual(["decode"]);
    // F2147. A missing output must not abort showing the answer.
    expect(() => sounds.sfx("tap")).not.toThrow();
    expect(calls).toEqual(["decode", "open"]);
    unavailable = false;
    sounds.sfx("tap");
    await Bun.sleep(0);
    expect(calls).toEqual(["decode", "open", "open", "play"]);

    // F2148. If WebKit rejects offline decoding, play through
    // the output opened on the first tap as on a device without that API.
    calls.length = 0;
    g.OfflineAudioContext = class {
      constructor() { throw new Error("Decoder unavailable"); }
    };
    const fallback: typeof sounds = await import("../src/sfx?fallback" as string);
    fallback.warm();
    await Bun.sleep(0);
    fallback.sfx("tap");
    await Bun.sleep(0);
    expect(calls).toEqual(["open", "decode", "play"]);

    // The first tap can already be waiting on that decode when it fails.
    calls.length = 0;
    let rejectDecode!: (reason: Error) => void;
    g.OfflineAudioContext = class {
      decodeAudioData() {
        calls.push("preparing");
        return new Promise<never>((_, reject) => { rejectDecode = reject; });
      }
    };
    const pending: typeof sounds = await import("../src/sfx?pending" as string);
    pending.warm();
    await Bun.sleep(0);
    pending.sfx("tap");
    expect(calls).toEqual(["preparing", "open"]);
    rejectDecode(new Error("Decode failed"));
    await Bun.sleep(0);
    expect(calls).toEqual(["preparing", "open", "decode", "play"]);
  } finally {
    for (const [key, was] of saved) {
      if (was) Object.defineProperty(g, key, was);
      else delete g[key];
    }
  }
});
