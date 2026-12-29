import { REST, type Pose } from "./mole-shape";

/** The springs from Ore-Mole.gif. Eyes lead, helmet follows. Beats change destinations, never velocities. */
const SPRINGS: Record<keyof Pose, [number, number]> = {
  look: [224, 26], up: [184, 24], turn: [94, 16], open: [1360, 60], wink: [870, 47],
  smile: [306, 30], nod: [235, 21], brim: [128, 16], lean: [172, 19], tip: [205, 19],
  glow: [144, 21], beat: [238, 20], puff: [156, 17], sink: [176, 22],
};
const KEYS = Object.keys(SPRINGS) as (keyof Pose)[];
const zeros = () => Object.fromEntries(KEYS.map((k) => [k, 0])) as Pose;
type Target = Partial<Omit<Pose, "turn" | "brim">>;
type Move = {
  to?: Target;
  at?: [ms: number, pose: Target][];
  /** Thinking and looking down hold their final pose until the caller has something new. */
  end?: number;
  still: Target;
};

export type Mood = "idle" | "peek" | "thinking" | "happy" | "surprised" | "cheer" | "nod" | "shake" | "wink" | "laugh" | "proud" | "curious" | "sad" | "sleepy" | "set" | "shy" | "wave" | "huff" | "lookdown" | "anxious" | "ecstatic" | "hello" | "tip" | "flash" | "peekaboo" | "chuckle" | "dance";
const PLEASED = { look: 0.03, up: 0.1, smile: 1, nod: 0.19, puff: 0.52 };
const TIP = { look: 0.05, nod: 0.79, tip: 0.96, puff: 0.48, wink: 1 };
const WONDER = { look: -0.7, up: 0.84, glow: 1, beat: 0.45 };
const TAP = { beat: 0.85, puff: 0.1955 }, RELEASE = { beat: 0, puff: 0 };

export const MOVES: Record<Exclude<Mood, "idle">, Move> = {
  // A single entrance, then the glance and blink from the start of the film.
  peek: { to: { up: 0.55, nod: -0.35 }, at: [[220, { nod: 0.44, tip: 0.18 }], [385, { nod: 0, tip: 0 }], [460, { look: -0.85, up: 0.36 }], [960, { open: 0 }], [1040, { look: -0.35, up: -0.57 }], [1070, { open: 1 }]], end: 1540, still: {} },
  // Look up both ways, then watch the writing. Only new words wake the lamp after that.
  thinking: { to: { look: -0.74, up: 0.8, glow: 1 }, still: WONDER,
    at: [[370, TAP], [500, RELEASE], [860, { look: 0.68, lean: -0.28 }], [1170, TAP], [1280, RELEASE], [1630, { open: 0 }], [1690, { look: 0.22, up: -0.53, lean: 0, nod: 0.35 }], [1740, { open: 1 }]] },
  happy: { to: { look: 0.05, up: 0.1, nod: 0.63, puff: 0.28 }, still: PLEASED, end: 1180,
    at: [[80, { smile: 1, puff: 0.9 }], [95, { nod: -0.46 }], [155, { tip: 0.39, lean: -0.26 }], [290, { nod: 0.5 }], [315, { tip: 0 }], [440, { puff: 0.28 }], [470, { nod: 0, lean: 0 }], [860, { smile: 0 }], [890, REST]] },
  tip: { to: { look: 0.03, up: 0.1, nod: 0.3 }, still: TIP, end: 1180,
    at: [[100, { tip: 0.98 }], [150, { nod: 0.78, lean: 0.3 }], [175, { puff: 0.5 }], [230, { wink: 1 }], [557, { wink: 0 }], [585, { puff: 0 }], [615, { nod: -0.1, lean: 0 }], [680, { tip: 0 }], [805, REST]] },

  // Review and the end screen. A miss gets a gentle nod. Save the double bounce for a new level.
  nod: { to: { look: 0, up: -0.52, nod: 0.95 }, end: 830, still: { look: 0, up: -0.5, nod: 0.75 },
    at: [[190, { nod: -0.12, up: 0.2 }], [430, { nod: 0.55, up: -0.28 }], [585, { nod: 0, up: 0.1 }]] },
  surprised: { to: { look: 0, open: 0.12, nod: 0.53 }, end: 1050, still: { look: 0, up: 0.86, nod: -0.56, tip: 0.35 },
    at: [[100, { open: 1, up: 0.86, nod: -0.58, puff: 0.72 }], [160, { tip: 0.45 }], [345, { tip: 0.1, puff: 0.22, nod: 0 }], [650, { up: 0.25 }]] },
  proud: { to: { look: -0.42, up: 0.86, nod: -0.55, puff: 0.9 }, end: 1250, still: { ...PLEASED, look: -0.4, up: 0.75, nod: -0.45 },
    at: [[230, { smile: 1, lean: -0.42, tip: 0.27 }], [780, { lean: 0, tip: 0 }], [910, { smile: 0, puff: 0.3, nod: 0 }]] },
  cheer: { to: { ...PLEASED, nod: 0.76 }, end: 1650, still: { ...PLEASED, tip: 0.5, puff: 1 },
    at: [[120, { nod: -0.52, tip: 0.32, puff: 0.85, lean: -0.55 }], [340, { nod: 0.86, tip: 0, lean: 0 }], [540, { nod: -0.62, tip: 0.65, lean: 0.62, puff: 1 }], [835, { nod: 0.32, tip: 0, lean: 0 }], [1170, PLEASED]] },
  curious: { to: { look: -0.95, up: 0.8, tip: 0.32 }, end: 1300, still: { look: -0.94, up: 0.69, tip: 0.32 },
    at: [[205, { lean: 0.58 }], [550, { open: 0 }], [660, { open: 1, look: -0.32, tip: 0.55, lean: 0.22 }], [990, { tip: 0, lean: 0 }]] },
  laugh: { to: PLEASED, end: 1930, still: { ...PLEASED, nod: -0.53, tip: 0.27, puff: 1 },
    at: [115, 580, 1130].flatMap((t, i): [number, Target][] => [
      [t, { nod: -0.32 - i * 0.15, puff: 1, tip: 0.14 + i * 0.17, lean: i === 1 ? 0.34 : -0.34 }],
      [t + 190 + i * 45, { nod: 0.7, puff: 0.22, tip: 0, lean: 0 }]]) },
  wave: { to: { look: -0.22, tip: 0.65, nod: 0.35 }, end: 1170, still: { look: -0.2, tip: 0.6, nod: 0.38 },
    at: [[240, { tip: 0, look: 0.37, lean: -0.36 }], [510, { tip: 0.5, look: -0.23, lean: 0.44 }], [720, { tip: 0, look: 0.2, lean: 0, nod: 0 }]] },

  // The rest of his vocabulary, with the brim, lids and whiskers doing the acting (D253).
  shake: { to: { open: 0, look: -0.72 }, end: 940, still: { open: 0, look: -0.55 },
    at: [[180, { look: 0.8 }], [390, { look: -0.5 }], [580, { look: 0 }], [770, { open: 1 }]] },
  sad: { to: { look: -0.3, up: -0.99, nod: 0.7, open: 0.65 }, end: 1830, still: { look: -0.3, up: -0.95, nod: 0.7, open: 0.65 },
    at: [[860, { open: 0 }], [1060, { open: 0.78, nod: 0.48 }], [1430, { look: 0, up: -0.25 }]] },
  sleepy: { to: { open: 0.48, nod: 0.38 }, end: 2370, still: { look: 0.1, open: 0.22, nod: 1, up: -0.5 },
    at: [[480, { open: 0, nod: 1, up: -0.85, lean: -0.52 }], [970, { puff: 0.8 }], [1320, { puff: 0 }],
      [1690, { open: 1, nod: -0.53, up: 0.78, lean: 0 }], [1750, { tip: 0.45 }], [1940, { tip: 0, nod: 0 }], [2050, { open: 0 }], [2160, { open: 1 }]] },
  set: { to: { look: 0, open: 0.74, puff: 0.35 }, end: 1200, still: { look: 0, open: 0.74, puff: 0.35 },
    at: [[280, { nod: 0.9, up: -0.64 }], [480, { nod: -0.08, up: 0.35 }], [620, { open: 1 }]] },
  huff: { to: { look: -0.65, nod: 0.3, open: 0.55 }, end: 1300, still: { look: -0.65, nod: 0.3, open: 0.55, puff: 1 },
    at: [[160, { puff: 1, nod: -0.28 }], [380, { puff: 0, nod: 0.42 }], [690, { puff: 1, nod: -0.45, tip: 0.19 }], [990, { puff: 0, tip: 0, nod: 0 }]] },
  lookdown: { to: { up: -1 }, at: [[85, { nod: 0.5 }]], still: { up: -1, nod: 0.5 } },
  anxious: { to: { look: -0.94, up: -0.3, nod: 0.51 }, end: 1850, still: { look: -0.94, up: -0.3, nod: 0.51 },
    at: [[365, { look: 0.8 }], [600, { open: 0 }], [710, { open: 1, look: -0.87 }], [955, { look: 0.61 }], [1350, { look: 0, nod: 0.3, up: 0 }]] },
  ecstatic: { to: { ...PLEASED, nod: 0.9 }, end: 1850, still: { ...PLEASED, look: 0.7, tip: 0.23, puff: 1 },
    at: [[150, { nod: -0.55, look: -0.62, lean: 0.7, tip: 0.32 }], [405, { nod: 0.86, tip: 0, lean: 0 }],
      [610, { nod: -0.59, look: 0.72, lean: -0.88, puff: 1 }], [695, { tip: 0.62 }], [980, { ...PLEASED, lean: 0 }], [1070, { tip: 0 }], [1340, { nod: -0.32, puff: 1 }]] },

  // Mouse greetings (D320). The two quick flashes are blinks now. Amber always means work.
  wink: { to: { look: 0.35, puff: 0.78 }, end: 860, still: { look: 0.35, wink: 1, puff: 0.78 },
    at: [[105, { wink: 1, lean: -0.38 }], [435, { wink: 0 }], [540, { lean: 0, puff: 0.2 }]] },
  shy: { to: { sink: 0.3, up: 0.75, look: -0.69 }, end: 1340, still: { sink: 0.26, up: 0.75, look: -0.69 },
    at: [[465, { look: 0.68 }], [815, { sink: 0, smile: 0.9, lean: -0.42 }], [1030, { lean: 0, nod: 0.24 }]] },
  hello: { to: { ...PLEASED, look: -0.45, tip: 0.45 }, end: 1070, still: { ...PLEASED, look: -0.45, tip: 0.45 },
    at: [[255, { tip: 0, look: 0.4, lean: -0.6, nod: -0.23 }], [530, { tip: 0.35, look: -0.28, lean: 0.42, nod: 0.45 }], [755, { tip: 0, lean: 0, nod: 0 }]] },
  flash: { to: { look: 0, open: 0 }, end: 920, still: { look: 0, nod: 0.3, wink: 1 },
    at: [[110, { open: 1, puff: 0.35 }], [380, { wink: 1, nod: 0.42, puff: 0.92, tip: 0.26 }], [635, { wink: 0, nod: 0, tip: 0 }]] },
  peekaboo: { to: { sink: 0.71, nod: 0.5 }, end: 1650, still: { ...PLEASED, sink: 0.38 },
    at: [[355, { sink: 0.36, up: 0.95, look: -0.68, nod: 0 }], [610, { look: 0.65 }], [830, { sink: 0.5 }],
      [955, { ...PLEASED, sink: 0, nod: -0.54 }], [1040, { tip: 0.37 }], [1190, { nod: 0.43, tip: 0 }], [1360, { nod: 0 }]] },
  chuckle: { to: PLEASED, end: 1270, still: { ...PLEASED, nod: 0.77, puff: 1 },
    at: [80, 365, 705].flatMap((t, i): [number, Target][] => [
      [t, { nod: -0.24, puff: 1, lean: i === 1 ? -0.26 : 0.26 }], [t + 130 + i * 20, { nod: 0.62, puff: 0.08, lean: 0 }]]) },
  dance: { to: PLEASED, end: 1530, still: { ...PLEASED, look: 0.92, up: 0.72, nod: 0.67 },
    at: [[0, { look: -0.66, lean: 0.82, nod: 0.56 }], [225, { look: 0.75, lean: -0.85, nod: -0.39 }],
      [500, { look: -0.84, lean: 0.96, nod: 0.53 }], [720, { look: 0.72, lean: -0.9, nod: -0.42 }],
      [1030, { look: 0, lean: 0, nod: 0.98, tip: 0.63 }], [1280, { nod: 0, tip: 0 }]] },
};

export const HOVER = ["hello", "tip", "wink", "flash", "peekaboo", "chuckle", "dance", "happy", "proud", "shy", "curious", "nod"] as const satisfies readonly Mood[];
export function hoverMove(last: Mood | null, r: number) {
  const choices = HOVER.filter((m) => m !== last);
  return choices[Math.min(choices.length - 1, Math.floor(r * choices.length))]!;
}

export function puppet() {
  return { v: { ...REST }, vel: zeros(), to: { ...REST }, mood: "idle" as Mood, elapsed: 0, next: 0 };
}
type Puppet = ReturnType<typeof puppet>;

/** A cue can interrupt any pose. Only first entrance starts at a prescribed position. */
export function start(s: Puppet, mood: Mood, still = false) {
  s.mood = mood;
  s.elapsed = s.next = 0;
  const move = mood === "idle" ? null : MOVES[mood];
  s.to = { ...REST, ...(still ? move?.still : move?.to) };
  if (still) {
    s.next = move?.at?.length ?? 0; // A pulse can brighten a held lamp without replaying its opening glance.
    s.to.turn = s.to.look;
    s.to.brim = s.to.nod;
    s.v = { ...s.to };
    s.vel = zeros();
  } else if (mood === "peek") s.v.sink = 1;
}

/** Exact damped spring between two beats. All the springs above are underdamped.
 * Sample at the display time, even if the frame is shorter than 1/120 s. */
function spring(s: Puppet, dt: number) {
  s.to.turn = s.to.look;
  s.to.brim = s.to.nod;
  for (const k of KEYS) {
    const x = s.v[k] - s.to[k], v = s.vel[k];
    if (!x && !v) continue;
    const [stiffness, damping] = SPRINGS[k];
    const decay = damping / 2, w = Math.sqrt(stiffness - decay * decay);
    const envelope = Math.exp(-decay * dt);
    const cos = envelope * Math.cos(w * dt), sin = envelope * Math.sin(w * dt) / w;
    s.v[k] = s.to[k] + x * cos + (v + decay * x) * sin;
    s.vel[k] = v * cos - (stiffness * x + decay * v) * sin;
  }
}

/** Split only at a change of target. Crossing a blink in one long frame still
 * gives it exactly the same time to close and reopen as on a fast display. */
export function advance(s: Puppet, ms: number, signal = 0) {
  const move = s.mood === "idle" ? null : MOVES[s.mood];
  const until = s.elapsed + ms;
  const runTo = (time: number) => {
    if (time > s.elapsed) spring(s, (time - s.elapsed) / 1000);
    s.elapsed = time;
  };
  if (s.mood === "thinking") s.to.glow = 1 + 0.22 * Math.min(1, Math.max(0, signal));
  const beats = move?.at;
  while (beats && s.next < beats.length && beats[s.next]![0] <= until) {
    const [time, target] = beats[s.next++]!;
    runTo(time);
    Object.assign(s.to, target);
  }
  if (move?.end && until >= move.end) {
    runTo(move.end);
    s.mood = "idle";
    s.to = { ...REST };
  }
  runTo(until);
  if (s.mood !== "idle" && (move?.end || s.next < (beats?.length ?? 0))) return true;
  if (KEYS.some((k) => Math.abs(s.to[k] - s.v[k]) > 0.001 || Math.abs(s.vel[k]) > 0.001)) return true;
  s.v = { ...s.to };
  s.vel = zeros();
  return false;
}
