import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";

const w = new Window();
for (const k of ["window", "document", "HTMLElement", "HTMLFormElement", "Node", "navigator", "localStorage", "ResizeObserver", "getComputedStyle"] as const) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

/** The Mac's audio element, enough of it: a time, a length once its metadata is read, and events. */
class FakeAudio extends EventTarget {
  static last: FakeAudio;
  currentTime = 0;
  duration = 0;
  paused = true;
  ended = false;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  preload = "";
  played = 0;
  constructor(public src: string) {
    super();
    FakeAudio.last = this;
  }
  play = () => (this.played++, (this.paused = false), Promise.resolve());
  pause = () => void (this.paused = true);
  /** Let go of its file, as an element whose `src` is taken off and loaded again does. */
  released = false;
  removeAttribute = (name: string) => void (name === "src" && (this.released = true));
  /** As the element does: a load puts the speed back to its default. */
  load = () => void ((this.playbackRate = this.defaultPlaybackRate), this.dispatchEvent(new Event("ratechange")));
  /** The file's metadata arrives. */
  loaded(duration: number) {
    this.duration = duration;
    this.dispatchEvent(new Event("loadedmetadata"));
  }
}
(globalThis as Record<string, unknown>).Audio = FakeAudio;

const { createRoot } = await import("react-dom/client");
const { useAudio } = await import("../src/Video");

// He opens a podcast he left at 12:00 and clicks a [03:10] stamp before the file's metadata is read:
// the saved place used to win when the metadata came, so it played from 12:00.
test("a seek made before the metadata loads is where it plays from, not the saved place", () => {
  localStorage.setItem("ore.video.pod", "720");
  let player: ReturnType<typeof useAudio> | undefined;
  const Probe = () => ((player = useAudio("data:audio/mpeg;base64,", "pod")), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  act(() => player!.seek(190));
  act(() => FakeAudio.last.loaded(3600));
  expect(FakeAudio.last.currentTime).toBe(190);
  act(() => root.unmount());
});

test("with no seek first, it picks up at the saved place", () => {
  localStorage.setItem("ore.video.pod2", "720");
  const Probe = () => (useAudio("data:audio/mpeg;base64,", "pod2"), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  act(() => FakeAudio.last.loaded(3600));
  expect(FakeAudio.last.currentTime).toBe(720);
  act(() => root.unmount());
});

test("a skip before the metadata loads goes from the saved place", () => {
  localStorage.setItem("ore.video.pod3", "1500");
  let player: ReturnType<typeof useAudio> | undefined;
  const Probe = () => ((player = useAudio("data:audio/mpeg;base64,", "pod3")), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  act(() => player!.skip(10));
  act(() => FakeAudio.last.loaded(3600));
  expect(FakeAudio.last.currentTime).toBe(1510);
  act(() => root.unmount());
});

// A book whose audiobook came as many files (docs/design/audiobook-sync.md): one recording to him.
const PARTS = { files: [{ file: "data:audio/mpeg;one,", at: 0 }, { file: "data:audio/mpeg;two,", at: 100 }], length: 180 };

test("a book in parts plays one part after the other on one clock", () => {
  let player: ReturnType<typeof useAudio> | undefined;
  const Probe = () => ((player = useAudio(PARTS.files[0]!.file, "parts", PARTS)), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  const a = FakeAudio.last;
  act(() => a.loaded(120));
  expect(player!.duration).toBe(180);
  a.currentTime = 50;
  expect(player!.time()).toBe(50);
  // The first file runs on past its words (closing music): the clock waits just short of the second part.
  a.currentTime = 110;
  expect(player!.time()).toBe(99.99);
  act(() => player!.setRate(1.5));
  act(() => void a.dispatchEvent(new Event("play")));
  // It ends (the element says it paused, then that it ended): the second part comes in on the same element (one
  // he started may go on, a new one may not) and plays, at his speed, and the player never says it stopped.
  a.ended = true;
  act(() => void a.dispatchEvent(new Event("pause")));
  expect(player!.playing).toBe(true);
  act(() => void a.dispatchEvent(new Event("ended")));
  a.ended = false;
  expect(FakeAudio.last).toBe(a);
  expect(a.src).toBe(PARTS.files[1]!.file);
  expect(player!.time()).toBe(100);
  expect(a.playbackRate).toBe(1.5);
  expect(player!.rate).toBe(1.5);
  act(() => void a.dispatchEvent(new Event("pause")));
  expect(player!.playing).toBe(true);
  expect(player!.ended).toBe(false);
  a.currentTime = 0;
  act(() => a.loaded(80));
  expect(a.played).toBe(1);
  a.currentTime = 10;
  expect(player!.time()).toBe(110);
  // The last file's credits run past the book's length: the clock waits there too.
  a.currentTime = 85;
  expect(player!.time()).toBe(180);
  // The last part ends: the book has.
  act(() => void ((a.ended = true), a.dispatchEvent(new Event("ended"))));
  expect(player!.ended).toBe(true);
  act(() => root.unmount());
});

test("a seek into another part of a book loads that part there, and that place is where it opens next", () => {
  let player: ReturnType<typeof useAudio> | undefined;
  const Probe = ({ id }: { id: string }) => ((player = useAudio(PARTS.files[0]!.file, id, PARTS)), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe id="parts2" />));
  const a = FakeAudio.last;
  act(() => a.loaded(120));
  act(() => player!.seek(150));
  expect(a.src).toBe(PARTS.files[1]!.file);
  expect(player!.time()).toBe(150);
  act(() => a.loaded(80));
  expect(a.currentTime).toBe(50);
  expect(a.played).toBe(0); // it was paused: a seek doesn't start it
  // Back within the part: no new file.
  act(() => player!.seek(120));
  expect(a.currentTime).toBe(20);
  act(() => root.unmount());
  expect(localStorage.getItem("ore.video.parts2")).toBe("120");
  // Opened again: straight to the second part.
  const again = createRoot(document.createElement("div"));
  act(() => again.render(<Probe id="parts2" />));
  expect(FakeAudio.last.src).toBe(PARTS.files[1]!.file);
  act(() => FakeAudio.last.loaded(80));
  expect(FakeAudio.last.currentTime).toBe(20);
  act(() => again.unmount());
});

test("Pause pressed while a book's next part is still on its way keeps it paused when the part arrives", () => {
  let player: ReturnType<typeof useAudio> | undefined;
  const Probe = () => ((player = useAudio(PARTS.files[0]!.file, "parts3", PARTS)), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  const a = FakeAudio.last;
  act(() => a.loaded(120));
  act(() => player!.play());
  act(() => void a.dispatchEvent(new Event("play")));
  act(() => void ((a.paused = true), a.dispatchEvent(new Event("ended"))));
  const played = a.played;
  act(() => player!.toggle());
  expect(player!.playing).toBe(false);
  act(() => a.loaded(80));
  expect(a.played).toBe(played);
  act(() => root.unmount());
});

test("seeking away from an unreadable audiobook part brings back the player once the chosen part loads", () => {
  let player: ReturnType<typeof useAudio> | undefined;
  const Probe = () => ((player = useAudio(PARTS.files[0]!.file, "parts-recover", PARTS)), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  const a = FakeAudio.last;
  act(() => a.loaded(120));
  act(() => player!.seek(150));
  act(() => void a.dispatchEvent(new Event("error")));
  expect(player!.error).toBe(-2);
  act(() => player!.seek(10));
  act(() => a.loaded(120));
  expect(player!.time()).toBe(10);
  expect(player!.error).toBeNull();
  act(() => root.unmount());
});

test("a part of a book that fails says so, and Try again asks for that part at his place, not where the book was opened", () => {
  localStorage.setItem("ore.video.parts4", "10");
  let player: ReturnType<typeof useAudio> | undefined;
  const Probe = () => ((player = useAudio(PARTS.files[0]!.file, "parts4", PARTS)), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  const a = FakeAudio.last;
  act(() => a.loaded(120));
  act(() => void a.dispatchEvent(new Event("play")));
  act(() => void a.dispatchEvent(new Event("ended")));
  act(() => void a.dispatchEvent(new Event("error")));
  expect(player!.error).toBe(-2);
  expect(player!.playing).toBe(false);
  expect(player!.time()).toBe(100);
  act(() => player!.retry!());
  expect(FakeAudio.last.src).toBe(PARTS.files[1]!.file);
  expect(player!.time()).toBe(100);
  act(() => root.unmount());
});

// Codex sweep 5: the reader holds a YouTube player for every source, idle on a recording, while the recording's
// own player lives above it (App's, so it plays on across screens). Leaving, the idle one's cleanup saved the
// place it read on opening over the recording's, so a second visit lost its progress.
test("leaving a recording keeps where it got to, not where it opened", async () => {
  const { useYouTube } = await import("../src/Video");
  localStorage.setItem("ore.video.rec", "30");
  let player: ReturnType<typeof useAudio> | undefined;
  const Reader = () => (useYouTube(undefined, "rec"), null);
  const App = ({ reading }: { reading: boolean }) => ((player = useAudio("data:audio/mpeg;base64,", "rec")), reading ? <Reader /> : null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<App reading />));
  act(() => FakeAudio.last.loaded(60));
  act(() => player!.skip(-15));
  act(() => root.render(<App reading={false} />));
  expect(localStorage.getItem("ore.video.rec")).toBe("15");
  act(() => root.unmount());
});

// Codex sweep 5 review: Try again on a recording that never loaded makes a new element; the old one must let go
// of its stalled request, not keep it open beside the new one.
test("Try again lets go of the file the stalled element still waits on", () => {
  let player: ReturnType<typeof useAudio> | undefined;
  const Probe = () => ((player = useAudio("data:audio/mpeg;base64,", "stall")), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  const first = FakeAudio.last;
  act(() => player!.retry!());
  expect(FakeAudio.last).not.toBe(first);
  expect(first.released).toBe(true);
  act(() => root.unmount());
});

// Codex sweep 5 review: the loading line's delay said true for one more render once the wait was over,
// so a frame of "Loading the recording…" could show over a recording that had just loaded.
test("a wait's delayed line is gone in the very render its wait ends", async () => {
  const { useAfter } = await import("../src/Video");
  const seen: boolean[] = [];
  const Probe = ({ on }: { on: boolean }) => (seen.push(useAfter(on, 1)), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe on />));
  await act(() => new Promise((r) => setTimeout(r, 20)));
  expect(seen.at(-1)).toBe(true);
  const from = seen.length;
  act(() => root.render(<Probe on={false} />));
  expect(seen.slice(from)).not.toContain(true);
  act(() => root.unmount());
});

// Codex sweep 5 review: an episode whose transcript is still owed (D227) has none below; its file that never came
// says so as its other error does.
test("an owed episode's file that hasn't loaded says its transcript is on its way", async () => {
  const { VideoPlayer } = await import("../src/Video");
  const { HintProvider } = await import("../src/Hint");
  const said = (owed: boolean) => {
    const box = document.createElement("div");
    const root = createRoot(box);
    const player = { frame: { current: null }, src: "", ready: false, playing: false, started: false, ended: false, error: -3, blocked: false, duration: 0, rate: 1, elapsed: 0, time: () => 0, toggle() {}, play() {}, seek() {}, skip() {}, setRate() {}, retry() {} };
    act(() => root.render(<HintProvider><VideoPlayer player={player} title="Episode" onFinish={() => {}} onOpen={() => {}} audio owed={owed} /></HintProvider>));
    const text = box.querySelector(".video-error")?.textContent ?? "";
    act(() => root.unmount());
    return text;
  };
  expect(said(true)).toContain("Its transcript is on its way.");
  expect(said(false)).toContain("Its transcript is below.");
});

// F2263: a player whose move is still under way can answer with the time it has not left yet (seen on Linux
// WebKit on CI). L pressed twice quickly then went on 30 s, not 60: the second press counted from the old time.
test("a second skip while the first move is still under way counts from where the first is going (F2263)", () => {
  /** A player that keeps answering with its old time until its move lands. */
  class SlowAudio extends FakeAudio {
    seeking = false;
    private at = 0;
    private to = 0;
    constructor(src: string) {
      super(src);
      Object.defineProperty(this, "currentTime", { get: () => this.at, set: (t: number) => ((this.to = t), (this.seeking = true)) });
    }
    land(at = this.to, told = true) {
      this.at = at;
      this.seeking = false;
      if (told) this.dispatchEvent(new Event("seeked"));
    }
  }
  (globalThis as Record<string, unknown>).Audio = SlowAudio;
  try {
    let player: ReturnType<typeof useAudio> | undefined;
    const App = () => ((player = useAudio("data:audio/mpeg;base64,", "slow")), null);
    const root = createRoot(document.createElement("div"));
    act(() => root.render(<App />));
    const a = FakeAudio.last as SlowAudio;
    act(() => a.loaded(600));
    act(() => player!.skip(30));
    act(() => player!.skip(30));
    act(() => a.land());
    expect(a.currentTime).toBe(60);
    expect(player!.time()).toBe(60);
    // The word that a move has landed can come after the next move began: it is not that one's (seen on a busy machine: J at the
    // end of a minute went back to 0:15, not 0:45).
    act(() => player!.skip(30));
    act(() => void a.dispatchEvent(new Event("seeked")));
    act(() => player!.skip(-15));
    act(() => a.land());
    expect(player!.time()).toBe(75);
    // Skips pressed quickly can lose the last one: the player says it landed, at the place of the one before (WebKit, 1 of
    // 120 tries on a busy machine; L after J J J went on from 0:15). It is asked for again, once.
    act(() => player!.skip(-60));
    act(() => player!.skip(30));
    act(() => a.land(15));
    expect([a.seeking, player!.time()]).toEqual([true, 45]);
    act(() => a.land());
    expect(a.currentTime).toBe(45);
    // Once: a second wrong landing stands.
    act(() => player!.skip(-60));
    act(() => player!.skip(30));
    act(() => a.land(15));
    act(() => a.land(15));
    expect([a.seeking, player!.time()]).toEqual([false, 15]);
    // A press between the wrong landing and the word of it counts from where he asked to be, as every press does.
    act(() => player!.skip(-60));
    act(() => player!.skip(30));
    a.land(0, false);
    act(() => player!.skip(30));
    act(() => a.land());
    expect(player!.time()).toBe(60);
    // A lone move that lands short (the end of what has arrived) stands: only overlapping ones lose the last.
    act(() => player!.seek(590));
    act(() => a.land(560));
    expect([a.seeking, player!.time()]).toEqual([false, 560]);
    act(() => root.unmount());
    // A skip while it is still on its way to his saved place counts from there.
    localStorage.setItem("ore.video.slow-saved", "300");
    const Saved = () => ((player = useAudio("data:audio/mpeg;base64,", "slow-saved")), null);
    const saved = createRoot(document.createElement("div"));
    act(() => saved.render(<Saved />));
    const b = FakeAudio.last as SlowAudio;
    act(() => b.loaded(600));
    act(() => player!.skip(30));
    act(() => b.land(300));
    expect([b.seeking, player!.time()]).toEqual([true, 330]);
    act(() => saved.unmount());
  } finally {
    (globalThis as Record<string, unknown>).Audio = FakeAudio;
  }
});

// Space just after a stamp's click: the recording was still starting, and the player's late word that it plays started it
// again after the pause, so it went on talking (WebKit, 3 of 40 tries; F1022's journey on CI, 2026-12-26).
test("a recording he pauses while it is still starting stays paused, and plays again when he asks (F2440)", () => {
  let player: ReturnType<typeof useAudio> | undefined;
  const App = () => ((player = useAudio("data:audio/mpeg;base64,", "undone")), null);
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<App />));
  const a = FakeAudio.last;
  const says = (what: string, paused: boolean) => act(() => ((a.paused = paused), void a.dispatchEvent(new Event(what))));
  act(() => a.loaded(600));
  act(() => player!.play());
  says("play", false);
  act(() => player!.toggle());
  says("pause", true);
  says("play", false); // The engine's own, nobody's press.
  expect([a.paused, player!.playing]).toEqual([true, false]);
  act(() => player!.toggle());
  says("play", false);
  expect([a.paused, player!.playing]).toEqual([false, true]);
  // The iPhone stops it for a call and starts it again after: he never paused it, so it plays on.
  says("pause", true);
  says("play", false);
  expect([a.paused, player!.playing]).toEqual([false, true]);
  act(() => root.unmount());
});

// F1022's other half: a passage looked up from Search or a question moved the player there without saving it, and then
// leaving the source saved it all the same.
test("a place only looked at is never saved as where he was listening, until he plays or moves from it", () => {
  const at = () => localStorage.getItem("ore.video.look");
  localStorage.setItem("ore.video.look", "15");
  let player: ReturnType<typeof useAudio> | undefined;
  const Probe = () => ((player = useAudio("data:audio/mpeg;base64,", "look")), null);
  const open = (then: () => void) => {
    const root = createRoot(document.createElement("div"));
    act(() => root.render(<Probe />));
    act(() => FakeAudio.last.loaded(600));
    act(() => player!.seek(30, true));
    act(then);
    act(() => root.unmount());
    return at();
  };
  expect(open(() => {})).toBe("15");
  expect(open(() => void FakeAudio.last.dispatchEvent(new Event("error")))).toBe("15");
  expect(open(() => player!.skip(-5))).toBe("25");
  expect(open(() => void FakeAudio.last.dispatchEvent(new Event("play")))).toBe("30");
});
