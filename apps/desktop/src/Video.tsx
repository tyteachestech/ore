import { bufferingState } from "./video-stall";
import { Highlighter, Pause, Play } from "./icons";
import { resizeDrag } from "./drag";
import * as Popover from "@radix-ui/react-popover";
import * as Slider from "@radix-ui/react-slider";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { Hint } from "./Hint";
import { useTapCloses, WithMenu, type MenuAction } from "./Menu";
import { Working } from "./Working";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { load, save } from "./util";
import { clampRate, MAX_RATE, MIN_RATE, PRESETS, snapRate } from "./rate";
import { sectionAt, tickAt, tipX, type Section } from "./sections";
import { PHONE, type Intent } from "./ore";

// The YouTube player for a video source (D48, D50), driven over the embed's postMessage protocol
// (what YouTube's iframe_api script does, without loading a remote script into this webview).
// The embed sits inside a relay page the app serves at http://127.0.0.1:<port>/player
// (src-tauri/src/player.html): YouTube refuses tauri://localhost as an embedder (error 153).

const RATE_KEY = "ore.video.rate";
export { MAX_RATE, MIN_RATE };

const savedRate = () => clampRate(Number(load(RATE_KEY)) || 1);

export type Player = {
  frame: RefObject<HTMLIFrameElement | null>;
  src: string;
  ready: boolean;
  playing: boolean;
  /** Has played (or was resumed) at least once: the transcript dims what is not yet spoken (D49). */
  started: boolean;
  ended: boolean;
  error: number | null;
  /** The webview would not start playback from a command; the next click goes to YouTube itself. */
  blocked: boolean;
  duration: number;
  /** The parts of a book share a timeline even when one file is missing. */
  multipart?: boolean;
  rate: number;
  /** Whole seconds, for the control row; `time()` is the smooth value. */
  elapsed: number;
  time: () => number;
  toggle: () => void;
  play: () => void;
  /** `look`: a place shown to him, not one he went to: where he was listening stays saved until he plays from it. */
  seek: (t: number, look?: boolean) => void;
  skip: (by: number) => void;
  setRate: (r: number) => void;
  /** A recording's file asked for again, after it never came (error -3). */
  retry?: () => void;
};

/** Where a source's video picks up next time: where he stopped, or the start once it played to the
 *  end (YouTube's own resume), so a finished video reopens at 0, paused. */
const LEFT = "ore.time-left";
export const resumeAt = (t: number, duration: number, ended: boolean) => (ended || (duration > 0 && t >= duration - 1) ? 0 : Math.floor(t));

/** How long a player waits for its video or file before it says it hasn't come. */
const LOAD_WAIT = 15000;

/** One player per source; the position is saved per source and the rate once for all (D50). */
export function useYouTube(video: string | undefined, id: string): Player {
  const frame = useRef<HTMLIFrameElement>(null);
  const [port, setPort] = useState<number | null>(null);
  const origin = port ? `http://127.0.0.1:${port}` : "";
  const posKey = `ore.video.${id}`;
  const [start] = useState(() => Math.max(0, Math.floor(Number(load(posKey)) || 0)));
  const base = useRef({ t: start, at: performance.now(), playing: false, rate: savedRate() });
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(start > 0);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState<number | null>(null);
  const [blocked, setBlocked] = useState(false);
  const state = useRef(-1);
  const [duration, setDuration] = useState(0);
  const [rate, setRateState] = useState(base.current.rate);
  const [elapsed, setElapsed] = useState(start);
  const durationRef = useRef(0);
  // When the last seek was made: the embed keeps reporting the old position for a moment after one.
  const seekedAt = useRef(0);

  const time = useCallback(() => {
    const b = base.current;
    const t = b.playing ? b.t + ((performance.now() - b.at) / 1000) * b.rate : b.t;
    return durationRef.current ? Math.min(t, durationRef.current) : t;
  }, []);

  const post = useCallback((func: string, args: unknown[] = []) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args, id: 1, channel: "widget" }), origin);
  }, [origin]);

  // Only with a video: on a recording this player sits idle beside the audio's, which shares its key, and
  // saving its opening place would put a later one back (Codex sweep 5).
  const persist = useCallback(() => {
    if (video && base.current.t > 0) save(posKey, String(resumeAt(time(), durationRef.current, state.current === 0)));
  }, [video, posKey, time]);

  useEffect(() => {
    if (video) invoke<number | null>("player_port").then((p) => (p ? setPort(p) : setError(-1)), () => setError(-1));
  }, [video]);

  // Handshake: the embed answers only after it hears "listening"; keep asking until it does.
  useEffect(() => {
    if (!video || !origin) return;
    let heard = false;
    let buffering: number | null = null;
    // A stall is mid-play (F2): the wait before the first frame is the load, which LOAD_WAIT covers.
    let played = false;
    const checkBuffering = () => {
      if (state.current === 1) played = true;
      const next = bufferingState(played ? buffering : null, played ? state.current : -1, performance.now(), seekedAt.current);
      buffering = next.since;
      // A real YouTube failure keeps its own reason; a stall recovers as soon as playback does.
      setError((e) => e === null || e === -4 ? (next.stalled ? -4 : null) : e);
    };
    const stall = setInterval(checkBuffering, 250);
    const hello = setInterval(() => {
      if (heard) return clearInterval(hello);
      frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), origin);
    }, 250);
    const setBase = (patch: Partial<typeof base.current>) => {
      base.current = { ...base.current, t: time(), at: performance.now(), ...patch };
    };
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data !== "string") return;
      let msg: { event?: string; info?: unknown };
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!heard) {
        heard = true;
        for (const ev of ["onReady", "onStateChange", "onPlaybackRateChange", "onError"]) post("addEventListener", [ev]);
      }
      if (msg.event === "onReady") {
        setReady(true);
        setError((e) => (e === -2 ? null : e));
        post("setPlaybackRate", [base.current.rate]);
      } else if (msg.event === "onError") {
        setError(Number(msg.info));
      } else if (msg.event === "onStateChange") {
        applyState(Number(msg.info));
      } else if (msg.event === "onPlaybackRateChange") {
        const r = Number(msg.info);
        if (r > 0) {
          setBase({ rate: r });
          setRateState(r);
        }
      } else if ((msg.event === "infoDelivery" || msg.event === "initialDelivery") && msg.info && typeof msg.info === "object") {
        const info = msg.info as { currentTime?: number; duration?: number; playerState?: number; playbackRate?: number };
        if (info.duration && info.duration > 0) {
          durationRef.current = info.duration;
          setDuration(info.duration);
        }
        if (info.playerState !== undefined) applyState(info.playerState);
        // A report from before the seek landed would pull the clock (and the lit transcript) back
        // to where he was; trust the seek until the embed agrees, or for two seconds.
        if (typeof info.currentTime === "number") {
          const settling = performance.now() - seekedAt.current < 2000;
          if (!settling || Math.abs(info.currentTime - time()) < 1) {
            seekedAt.current = 0;
            setBase({ t: info.currentTime });
          }
        }
        if (info.playbackRate && info.playbackRate > 0) setBase({ rate: info.playbackRate });
      }
    };
    // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued. Only 1 advances the clock.
    const applyState = (s: number) => {
      state.current = s;
      checkBuffering();
      const on = s === 1;
      if (on) setBlocked(false);
      // Captions off (the transcript below shows the words): the URL's cc_load_policy loses to his
      // YouTube account's setting, and the captions module only loads once playback starts.
      if (on && !base.current.playing) for (const m of ["captions", "cc"]) post("unloadModule", [m]);
      if (on !== base.current.playing) {
        setBase({ playing: on });
        if (!on) persist();
      }
      setPlaying(on);
      if (on) setStarted(true);
      setEnded(s === 0);
    };
    window.addEventListener("message", onMessage);
    return () => {
      clearInterval(hello);
      clearInterval(stall);
      window.removeEventListener("message", onMessage);
    };
  }, [video, origin, post, time, persist]);

  // Offline, or YouTube never answers: say so instead of a black frame with dead controls. It
  // clears itself if the embed answers later.
  useEffect(() => {
    if (!video || !origin || ready) return;
    const t = setTimeout(() => setError((e) => e ?? -2), LOAD_WAIT);
    return () => clearTimeout(t);
  }, [video, origin, ready]);

  // A click that went through to the embed (a blocked play) leaves the keyboard inside YouTube's
  // frame, where the app's shortcuts (⌘F, Space, highlight keys) never arrive: take it back.
  useEffect(() => {
    const onBlur = () =>
      setTimeout(() => {
        const f = frame.current;
        if (f && document.activeElement === f) f.parentElement?.closest<HTMLElement>("[tabindex]")?.focus({ preventScroll: true });
      });
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, []);

  // The control row's clock and the saved position, while playing.
  useEffect(() => {
    if (!playing) return;
    let n = 0;
    const t = setInterval(() => {
      setElapsed(Math.floor(time()));
      if (++n % 5 === 0) persist();
    }, 1000);
    return () => clearInterval(t);
  }, [playing, time, persist]);
  useEffect(() => () => persist(), [persist]);

  const seek = useCallback(
    (t: number) => {
      const to = Math.max(0, durationRef.current ? Math.min(t, durationRef.current - 0.5) : t);
      base.current = { ...base.current, t: to, at: performance.now() };
      seekedAt.current = performance.now();
      setElapsed(Math.floor(to));
      setEnded(false);
      setStarted(true);
      post("seekTo", [to, true]);
      save(posKey, String(Math.floor(to)));
    },
    [post, posKey],
  );
  // If a play command does nothing (an autoplay policy wants a click inside the video), let the
  // next click through to the embed.
  const play = useCallback(() => {
    post("playVideo");
    setTimeout(() => {
      if (state.current === -1 || state.current === 5) setBlocked(true);
    }, 1500);
  }, [post]);
  const toggle = useCallback(() => (base.current.playing ? post("pauseVideo") : play()), [post, play]);
  const skip = useCallback((by: number) => seek(time() + by), [seek, time]);
  const setRate = useCallback(
    (r: number) => {
      const next = clampRate(r);
      base.current = { ...base.current, t: time(), at: performance.now(), rate: next };
      setRateState(next);
      save(RATE_KEY, String(next));
      post("setPlaybackRate", [next]);
    },
    [post, time],
  );

  const params = new URLSearchParams({ v: video ?? "", enablejsapi: "1", controls: "0", disablekb: "1", rel: "0", iv_load_policy: "3", cc_load_policy: "0", playsinline: "1", start: String(start) });
  const src = video && origin ? `${origin}/player?${params}` : "";

  return { frame, src, ready, playing, started, ended, error, blocked, duration, rate, elapsed, time, toggle, play, seek, skip, setRate };
}

/** A book's audio in many files (docs/design/audiobook-sync.md): each file's start on the one timeline its words
 *  are timed on, and that timeline's length. */
export type Parts = { files: { file: string; at: number }[]; length: number };
/** The part playing at `t` on the timeline. */
export const partAt = (parts: Parts, t: number) => Math.max(0, parts.files.findLastIndex((f) => f.at <= t));
/** Where the timeline is when part `n` is `local` seconds in. A part's file runs past its words (closing music,
 *  silence): the clock waits just short of the next part until the file ends, and the last at the book's length. */
export const lineTime = (parts: Parts, n: number, local: number) => {
  const next = parts.files[n + 1];
  return Math.min(parts.files[n]!.at + local, next ? next.at - 0.01 : parts.length);
};

/** A kept podcast or recording (D167): the same player as a video's, on the Mac's own audio element, so the
 *  transcript follows it, stamps seek it and the keys drive it as they do a video (D48 to D50). The
 *  position is saved per source and the rate shared with videos. A book in many files (`parts`) plays them in
 *  turn as one recording: one clock, one scrubber, one saved place. */
export function useAudio(file: string | undefined, id: string, parts?: Parts): Player {
  const frame = useRef<HTMLIFrameElement>(null);
  const posKey = `ore.video.${id}`;
  const [start] = useState(() => Math.max(0, Math.floor(Number(load(posKey)) || 0)));
  const el = useRef<HTMLAudioElement | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(start > 0);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState<number | null>(null);
  const [duration, setDuration] = useState(0);
  const [rate, setRateState] = useState(savedRate);
  const [elapsed, setElapsed] = useState(start);
  // A stamp clicked before the file's metadata is read: that is where it plays from, not the saved place.
  const moved = useRef(false);
  /** Bumped by Try again: the file is asked for once more, on a new element. */
  const [attempt, setAttempt] = useState(0);
  const line = useRef(parts);
  line.current = parts;
  /** The recording's clock and its seek, as the element of the moment gives them (a book's parts share one element,
   *  so the part after one that ended plays without a new click: WebKit lets a started element go on). */
  const now = useRef<(() => number) | null>(null);
  const go = useRef<((t: number, look?: boolean) => void) | null>(null);
  /** A book's part on its way in: where on the line it starts, and whether it plays once read (the part before
   *  ended, a seek into another). Until then the clock reads `to`, and Play and Pause set `play`: the element
   *  itself is paused while it loads. */
  const coming = useRef<{ to: number; play: boolean } | null>(null);
  const again = useRef<(() => boolean) | null>(null);
  /** His last press was Pause. */
  const stopped = useRef(false);
  useEffect(() => {
    if (!file) return;
    moved.current = false;
    coming.current = null;
    // His place as last saved: on Try again that is where the part that failed left him, not where he opened it.
    const from = Math.max(0, Math.floor(Number(load(posKey)) || 0));
    setReady(false);
    setError(null); // another file (an episode's kept audio after its address failed) starts clean
    const url = (f: string) => (/^(https?:|data:|blob:)/i.test(f) ? f : convertFileSrc(f));
    let n = line.current ? partAt(line.current, from) : 0;
    const off = () => line.current?.files[n]?.at ?? 0;
    const a = new Audio(url(line.current?.files[n]?.file ?? file));
    a.preload = "metadata";
    // The default too: loading a book's next part puts the speed back to it.
    a.playbackRate = a.defaultPlaybackRate = savedRate();
    el.current = a;
    const total = () => line.current?.length ?? (a.duration || 0);
    const last = () => !line.current || n >= line.current.files.length - 1;
    // Only once the file is read: before then currentTime is 0, not where he stopped.
    let loaded = false;
    // Where a move is going, until the player's word that it landed (F2263): a second L before then counts from there,
    // not from a clock the player has not moved yet, or has moved to the wrong place.
    let aim: number | null = null;
    // When he asked for a move while another was under way; null for one alone, and once it has been asked for again.
    let asked: number | null = null;
    now.current = () => (coming.current ? coming.current.to : aim !== null ? aim : !(a.duration || moved.current) ? from : line.current ? lineTime(line.current, n, a.currentTime) : a.currentTime);
    /** He was shown this place and has not played or moved from it: where he was listening stays saved. */
    let looking = false;
    const persist = () => loaded && !looking && save(posKey, String(resumeAt(now.current!(), total(), a.ended && last())));
    // A file that never comes (a stalled disk or address, a part not yet synced) says so after a video's wait,
    // with Try again (Codex sweep 5).
    let late: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
      clearTimeout(late);
      late = setTimeout(() => (!loaded || coming.current) && (setPlaying(false), setError((e) => e ?? -3)), LOAD_WAIT);
    };
    const part = (k: number, to: number, play: boolean) => {
      n = k;
      aim = null;
      coming.current = { to, play };
      a.src = url(line.current!.files[k]!.file);
      a.load();
      wait();
    };
    go.current = (t: number, look = false) => {
      looking = look;
      const all = line.current;
      const to = Math.max(0, all ? Math.min(t, all.length) : Math.min(t, a.duration || t));
      setElapsed(Math.floor(to));
      if (all && (coming.current || partAt(all, to) !== n)) part(partAt(all, to), to, coming.current ? coming.current.play : !a.paused);
      else {
        asked = aim !== null ? performance.now() : null;
        a.currentTime = to - off();
        aim = a.seeking ? to : null; // Before the file is read nothing moves yet, and no word comes.
      }
      if (!look && (all || a.duration)) save(posKey, String(resumeAt(to, total(), false)));
    };
    const on: Record<string, () => void> = {
      loadedmetadata: () => {
        setDuration(total());
        const local = coming.current ? coming.current.to - off() : from && !moved.current ? from - off() : 0;
        const play = coming.current?.play;
        if (local > 0 && local < a.duration) (a.currentTime = local), (aim = a.seeking ? local + off() : null);
        coming.current = null;
        loaded = true;
        setReady(true);
        setError(null); // A late file or a seek back to a readable part replaces the failed one.
        if (play) void a.play().catch(() => setPlaying(false));
      },
      // The move has landed: the player's own clock is right again, also for a move made some other way. While another
      // is under way, this is the word of the one before it, come late. Skips pressed quickly can lose
      // the last: WebKit says it landed, at the place of the one before. It is asked for once more.
      seeked: () => {
        if (a.seeking || aim === null) return;
        const past = a.currentTime + off() - aim;
        const played = a.paused || asked === null ? 0 : ((performance.now() - asked) / 1000) * a.playbackRate;
        if (asked === null || (past >= -1 && past <= 1 + played)) return void (aim = null);
        asked = null;
        a.currentTime = aim - off();
      },
      // A pause while the sound is still starting is undone by WebKit, which hears late that it plays: pause it again.
      // Every play he asks for comes through `press`; one the system makes itself (after a call) follows no Pause of his.
      play: () => (stopped.current ? a.pause() : ((looking = false), setPlaying(true), setStarted(true), setEnded(false))),
      // Not between a book's parts (a file that plays out says it paused, then that it ended): the next one is on
      // its way, and the player never says it stopped.
      pause: () => !coming.current && !(a.ended && !last()) && (setPlaying(false), persist()),
      ended: () => {
        if (!last()) return part(n + 1, line.current!.files[n + 1]!.at, true);
        setPlaying(false);
        setEnded(true);
        // The whole length, as done: the clock stopped a breath short of it, at the last word.
        setElapsed(Math.floor(total()));
        persist();
      },
      timeupdate: () => !coming.current && setElapsed(Math.floor(now.current!())),
      ratechange: () => setRateState(a.playbackRate),
      // A part that can't be read: his place is kept for Try again.
      error: () => (setError(-2), setPlaying(false), persist()),
    };
    // Play on a book that played to its end starts the book again: the element alone starts its last file
    // again, which is only the last part (real-use round 10).
    again.current = () => !!line.current && line.current.files.length > 1 && a.ended && last() && !coming.current && (setElapsed(0), part(0, 0, true), true);
    for (const [k, f] of Object.entries(on)) a.addEventListener(k, f);
    // As a video's: saved every few seconds while it plays, so a quit or crash keeps the place.
    const every = setInterval(() => !a.paused && persist(), 5000);
    wait();
    return () => {
      clearInterval(every);
      clearTimeout(late);
      persist();
      a.pause();
      for (const [k, f] of Object.entries(on)) a.removeEventListener(k, f);
      // A file still on its way is let go (after its listeners, so the abort says nothing), so Try again's new
      // element isn't one of two waiting on it.
      if (!loaded || coming.current) (a.removeAttribute("src"), a.load());
      coming.current = null;
      el.current = null;
      now.current = go.current = again.current = null;
    };
  }, [file, posKey, start, attempt]);
  const retry = useCallback(() => setAttempt((x) => x + 1), []);
  // Before the file is read (and no stamp moved it), it is at the saved place, though currentTime says 0.
  const time = useCallback(() => now.current?.() ?? start, [start]);
  const press = (on: (was: boolean) => boolean) => {
    const c = coming.current;
    const a = el.current;
    if (!a) return;
    const play = on(c ? c.play : !a.paused);
    stopped.current = !play;
    if (c) return void ((c.play = play), setPlaying(play));
    if (play && again.current?.()) return;
    play ? void a.play().catch(() => {}) : a.pause();
  };
  const play = useCallback(() => press(() => true), []);
  const toggle = useCallback(() => press((was) => !was), []);
  const seek = useCallback((t: number, look = false) => {
    if (!go.current) return;
    moved.current = true;
    go.current(t, look);
    setStarted(true);
    setEnded(false);
  }, []);
  const skip = useCallback((by: number) => seek(time() + by), [seek, time]);
  const setRate = useCallback((r: number) => {
    const next = clampRate(r);
    if (el.current) el.current.playbackRate = el.current.defaultPlaybackRate = next;
    setRateState(next);
    save(RATE_KEY, String(next));
  }, []);
  return { frame, src: "", ready, playing, started, ended, error, blocked: false, duration: parts?.length ?? duration, multipart: !!parts, rate, elapsed, time, toggle, play, seek, skip, setRate, retry };
}

/** True once `on` has held for `ms`. */
export function useAfter(on: boolean, ms: number) {
  const [after, setAfter] = useState(false);
  useEffect(() => {
    setAfter(false);
    if (!on) return;
    const t = setTimeout(() => setAfter(true), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  // Not `after` alone: it stays true for the one render before the effect above clears it.
  return on && after;
}

export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

const rateLabel = (r: number) => `${Number(r.toFixed(2))}x`;

const ERRORS: Record<number, string> = {
  [-1]: "The app’s video player could not start. Quit and reopen Ore, or watch it on YouTube.",
  [-4]: "The video has stopped to buffer. Check your internet connection; playback resumes here once YouTube catches up.",
  [-2]: "The video hasn’t loaded. Check your internet connection; the player comes back here once YouTube answers.",
  2: "YouTube rejected this video ID.",
  5: "This video can't play in the app's player.",
  100: "This video was removed or made private.",
  101: "The owner doesn't allow this video to play outside YouTube.",
  150: "The owner doesn't allow this video to play outside YouTube.",
  152: "YouTube refused to play this video here (error 152).",
  153: "YouTube refused to play this video here (error 153).",
};

const WIDTH_KEY = "ore.video.width";
const MIN_WIDTH = 280;

/** The video's width (D48): the column's by default; dragging either edge widens or narrows it
 *  around the column's centre, within the pane and 70% of its height, remembered for every video. */
function useVideoWidth(box: RefObject<HTMLDivElement | null>) {
  const [wanted, setWanted] = useState<number | null>(() => Number(load(WIDTH_KEY)) || null);
  const [fit, setFit] = useState<{ width: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    const col = el?.parentElement;
    const pane = el?.closest<HTMLElement>(".reader-scroll");
    if (!el || !col || !pane) return;
    const layout = () => {
      const c = col.getBoundingClientRect();
      const cw = c.width - parseFloat(getComputedStyle(col).paddingLeft);
      const cl = c.right - cw;
      const p = pane.getBoundingClientRect();
      const most = Math.min(p.width - 32, ((p.height * 0.7) / 9) * 16);
      // In a page's video card (D92) the player stays inside the card's column.
      const cap = el.closest(".video-card") ? cw - parseFloat(getComputedStyle(col).paddingRight) : most;
      const width = Math.round(Math.min(cap, Math.max(Math.min(MIN_WIDTH, p.width - 32), Math.min(wanted ?? Math.min(cw, ((innerHeight * 0.4) / 9) * 16), most))));
      const left = el.closest(".video-card") ? cl : Math.min(Math.max(cl + (cw - width) / 2, p.left + 16), p.right - 16 - width);
      setFit({ width, left: Math.round(left - cl) });
    };
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(pane);
    ro.observe(col);
    return () => ro.disconnect();
  }, [box, wanted]);
  const drag = (side: -1 | 1) => (e: ReactPointerEvent<HTMLElement>) => {
    if (!fit) return;
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = fit.width;
    const before = wanted;
    const at = (ev: PointerEvent) => Math.max(MIN_WIDTH, w0 + side * 2 * (ev.clientX - x0));
    document.body.classList.add("resizing");
    resizeDrag(e, {
      move: (ev) => setWanted(at(ev)),
      end: (ev) => {
        document.body.classList.remove("resizing");
        if (ev) save(WIDTH_KEY, String(Math.round(at(ev))));
        else setWanted(before);
      },
    });
  };
  const reset = () => {
    setWanted(null);
    save(WIDTH_KEY, "");
  };
  return { fit, drag, reset };
}

type Tick = { t: number; mark?: { intent: Intent; text: string } };

/** The pinned video and its control row (D48). Copies Eleven Reader's player: a full-width scrubber,
 *  then −15, play and +30 as plain text and a dot triangle in the middle (D209), time on the left and speed on
 *  the right. YouTube's own controls are off. Every control shows its shortcut on hover (Hint). */
export function VideoPlayer({ player, title, onFinish, onOpen, audio = false, book = false, owed = false, ticks = [], sections = [], menu, onHighlight }: { /** Highlights what was just said, without stopping it. */ onHighlight?: () => void; /** What a right-click on the controls offers for the moment playing. */ menu?: (t: number) => MenuAction[]; player: Player; title: string; onFinish: () => void; onOpen: () => void; audio?: boolean; book?: boolean; owed?: boolean; ticks?: Tick[]; sections?: Section[] }) {
  const [scrub, setScrub] = useState<number | null>(null);
  /** Where the pointer is over the bar, as a share of it; null when it is elsewhere. */
  const [over, setOver] = useState<{ at: number; width: number; below: boolean } | null>(null);
  /** The tip's width once drawn, so it is kept inside the bar from its first frame on a heading. */
  const [tipW, setTipW] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const size = useVideoWidth(box);
  const shown = scrub ?? player.elapsed;
  /** The time left, as he hears it: at his speed (Overcast, YouTube's own tap on the time). */
  const [left, setLeft] = useState(() => load(LEFT) === "1");
  const total = player.duration;
  const off = !player.ready;
  const canSeek = total > 0 && (player.ready || (player.multipart && player.error !== null));
  // Said only once the wait is long enough to see, so a file read at once never flashes it.
  const loading = useAfter(audio && off && player.error === null, 500);
  // Loading and retry text can wrap above the controls. Leave that extra room
  // for the phone's toasts and the end of the transcript until the message clears.
  const message = PHONE && audio && (loading || player.error !== null);
  useLayoutEffect(() => {
    if (!message) return;
    const pin = box.current?.closest<HTMLElement>(".player-pin");
    const app = pin?.closest<HTMLElement>(".phone-app");
    if (!pin || !app) return;
    const measure = () => app.style.setProperty("--audio-bar", `${pin.offsetHeight + 4}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(pin);
    return () => {
      observer.disconnect();
      app.style.removeProperty("--audio-bar");
    };
  }, [message]);
  return (
    <div className={`player${audio ? " audio" : ""}`} ref={box} style={size.fit && !audio ? { width: size.fit.width, marginLeft: size.fit.left } : undefined}>
      {audio ? (
        player.error === -3 ? (
          <div className="video-error">
            {owed ? "This episode hasn’t loaded. Its transcript is on its way." : book ? "The audiobook hasn’t loaded." : PHONE ? "The recording hasn’t loaded. The transcript is available." : "The recording hasn’t loaded. Its transcript is below."}
            <button onClick={player.retry}>Try again</button>
          </div>
        ) : player.error !== null ? (
          <div className="video-error">
            {owed ? "This episode won’t play here. Its transcript is on its way." : book ? "This audiobook won’t play here." : PHONE ? "This recording won’t play here. The transcript is available." : "This recording won’t play here. Its transcript is below."}
            {/* A file that could not be read just now (a drive asleep, a sync still bringing it) may read the next time. */}
            <button onClick={player.retry}>Try again</button>
          </div>
        ) : (
          loading && <div className="video-error"><Working label={book ? "Loading the audiobook…" : "Loading the recording…"} /></div>
        )
      ) : (
      <div className="video-frame">
        <iframe
          ref={player.frame}
          src={player.src || undefined}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture"
          tabIndex={-1}
        />
        {player.error === null ? (
          !player.blocked && <button className="video-hit" aria-label={player.playing ? "Pause" : "Play"} tabIndex={-1} onClick={player.toggle} />
        ) : (
          <div className="video-error">
            {ERRORS[player.error] ?? `YouTube error ${player.error}.`}
            <button onClick={onOpen}>Open on YouTube ↗</button>
          </div>
        )}
        {([-1, 1] as const).map((side) => (
          <Hint key={side} text="Drag to resize · double-click to reset" side={side < 0 ? "left" : "right"}>
            <div
              className={`video-edge ${side < 0 ? "left" : "right"}`}
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize video"
              onPointerDown={size.drag(side)}
              onDoubleClick={size.reset}
            />
          </Hint>
        ))}
      </div>
      )}
      <Slider.Root
        className="scrub"
        min={0}
        max={Math.max(1, total)}
        step={1}
        value={[Math.min(shown, Math.max(1, total))]}
        disabled={!canSeek}
        onValueChange={([v]) => setScrub(v ?? 0)}
        onValueCommit={([v]) => {
          setScrub(null);
          player.seek(v ?? 0);
        }}
        aria-label="Position"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          // At the pinned edge there isn't room for the preview above the track.
          const top = audio && !PHONE ? e.currentTarget.closest(".reader-scroll")?.getBoundingClientRect().top : undefined;
          setOver({ at: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), width: r.width, below: top !== undefined && r.top - top < 44 });
        }}
        onPointerLeave={() => setOver(null)}
      >
        <Slider.Track className="scrub-track">
          <Slider.Range className="scrub-range" />
        </Slider.Track>
        {/* A cut where each section starts, so the bar reads as the talk's parts; his ticks draw over them. */}
        {total > 0 && sections.filter((s) => s.t > 0 && s.t < total).map((s) => <span key={s.t} className="scrub-cut" style={{ left: `${(s.t / total) * 100}%` }} aria-hidden="true" />)}
        {/* His highlights where they are spoken (D167), so he can go back to the moments he marked. */}
        {total > 0 && ticks.filter(({ t }) => t <= total).map(({ t, mark }, i) => (
          <span key={i} className={mark ? "scrub-tick marked" : "scrub-tick"} aria-hidden="true"
            style={{ left: `${(t / total) * 100}%`, background: mark && `var(--${mark.intent}-solid)` }} />
        ))}
        <Slider.Thumb className="scrub-thumb" aria-valuetext={`${clock(shown)} of ${clock(total)}`} />
        {over && canSeek && (() => {
          const t = scrub ?? over.at * total;
          // While dragging, always show the time the slider will seek to.
          const tick = scrub === null && audio ? tickAt(ticks, t, total, over.width) : undefined;
          const mark = tick?.mark;
          const head = mark?.text || sectionAt(sections, t);
          const at = scrub !== null ? (scrub / total) * over.width : over.at * over.width;
          return (
            <div className={`scrub-tip${mark ? " marked" : ""}${over.below ? " below" : ""}`} ref={(el) => {
              if (el && el.offsetWidth !== tipW) setTipW(el.offsetWidth);
            }} style={{ left: tipX(at, over.width, tipW), visibility: tipW ? undefined : "hidden" }} aria-hidden="true">
              <b style={{ color: mark && `var(--${mark.intent}-solid)` }}>{clock(mark ? tick.t : t)}</b>
              {head && <span>{head}</span>}
            </div>
          );
        })()}
      </Slider.Root>
      <WithMenu actions={menu ? () => menu(shown) : []}>
      <div className="controls">
        <Hint text={total ? (left ? "Show the whole length" : "Show the time left at this speed") : undefined} side="top" off={!total}>
          <button className="time" onClick={() => total && setLeft((v) => (save(LEFT, v ? "" : "1"), !v))}>
            {clock(shown)}
            <span className="total"> / {!total ? "–:––" : left ? `${clock(Math.max(0, total - shown) / player.rate)} left` : clock(total)}</span>
          </button>
        </Hint>
        <div className="transport">
          <Hint text="Back 15 seconds" keys={["back", "back-alt"]} side="top">
            <button className="ctl skip" aria-label="Back 15 seconds" onClick={() => player.skip(-15)} disabled={off}>
              <span aria-hidden="true">−15</span>
            </button>
          </Hint>
          <Hint text={player.playing ? "Pause" : "Play"} keys={["play", "play-alt"]} side="top">
            <button className="ctl play" aria-label={player.playing ? "Pause" : "Play"} onClick={player.toggle} disabled={off}>
              {player.playing ? <Pause size={16} weight="fill" /> : <Play size={16} weight="fill" />}
            </button>
          </Hint>
          <Hint text="Forward 30 seconds" keys={["forward", "forward-alt"]} side="top">
            <button className="ctl skip" aria-label="Forward 30 seconds" onClick={() => player.skip(30)} disabled={off}>
              <span aria-hidden="true">+30</span>
            </button>
          </Hint>
        </div>
        <div className="controls-end">
          {player.ended ? (
            <Hint text="Finish source" keys="finish-source" side="top">
              <button className="ctl finish" onClick={onFinish}>
                Finish
              </button>
            </Hint>
          ) : (
            <>
              {onHighlight && player.started && (
                <Hint text="Highlight what was just said" keys="highlight" side="top">
                  <button className="ctl" aria-label="Highlight what was just said" onClick={onHighlight}>
                    <Highlighter size={15} aria-hidden="true" />
                  </button>
                </Hint>
              )}
              <Speed rate={player.rate} onRate={player.setRate} />
            </>
          )}
        </div>
      </div>
      </WithMenu>
    </div>
  );
}

/** Eleven Reader's speed sheet as a popover: a fine slider plus presets, applied at once. */
export function Speed({ rate, onRate }: { rate: number; onRate: (r: number) => void }) {
  /** A drag snaps to the presets; the arrow keys step freely. */
  const dragging = useRef(false);
  const [open, setOpen] = useState(false);
  useTapCloses(open, () => setOpen(false));
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Hint text="Playback speed" keys={["slower", "faster"]} side="top">
        <Popover.Trigger asChild>
          <button className="ctl rate" aria-label={`Playback speed ${rateLabel(rate)}`}>
            {rateLabel(rate)}
          </button>
        </Popover.Trigger>
      </Hint>
      <Popover.Portal>
        <Popover.Content className="popover speed" side="bottom" align="end" sideOffset={6} collisionPadding={12}>
          <div className="speed-head">
            Playback speed <b>{rateLabel(rate)}</b>
          </div>
          <Slider.Root
            className="speed-slider"
            min={MIN_RATE}
            max={MAX_RATE}
            step={0.05}
            value={[rate]}
            onPointerDown={() => (dragging.current = true)}
            onValueChange={([v]) => v && onRate(dragging.current ? snapRate(v) : v)}
            onValueCommit={() => (dragging.current = false)}
            aria-label="Playback speed"
          >
            <Slider.Track className="scrub-track">
              <Slider.Range className="scrub-range" />
            </Slider.Track>
            <Slider.Thumb className="scrub-thumb" aria-valuetext={rateLabel(rate)} />
          </Slider.Root>
          <div className="speed-ticks" aria-hidden="true">
            <span>0.5x</span>
            <span>1x</span>
            <span>1.5x</span>
            <span>2x</span>
          </div>
          <div className="speed-presets">
            {PRESETS.map((r) => (
              <button key={r} className={Math.abs(r - rate) < 0.001 ? "on" : undefined} aria-pressed={Math.abs(r - rate) < 0.001} onClick={() => onRate(r)}>
                {rateLabel(r)}
              </button>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
